#!/usr/bin/env node
// Báo Discord khi deploy bản chính. Chỉ `npm run deploy` gọi script này, theo thứ tự:
//   npm run build && node scripts/discord-notify.mjs prepare && wrangler deploy … && node scripts/discord-notify.mjs send
// - prepare (trước deploy): đọc dist/content-manifest.json, tải bản kê đang chạy trên site, so ra cái mới,
//   cất tin nhắn chờ vào node_modules/.cache/. Site chưa có bản kê (lần deploy đầu) thì chỉ lập mốc, không báo.
// - send (chỉ chạy khi wrangler deploy thành công nhờ `&&`): gửi tin nhắn đã cất rồi xoá.
// Deploy preview (`wrangler deploy --name gtk-web-preview-*`) không gọi script; build có GTK_INCLUDE_DRAFTS
// cũng bị prepare từ chối. Lỗi gì ở đây cũng chỉ in cảnh báo và thoát 0: Discord không bao giờ chặn deploy.
// Webhook: biến môi trường DISCORD_WEBHOOK_URL hoặc dòng DISCORD_WEBHOOK_URL=… trong .env ở gốc repo.
// Không bao giờ in webhook ra log.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  MANIFEST_FILE, buildDiscordMessage, diffManifests, diffSize, diffSummary, postDiscord, redact, resolveWebhook,
} from '../src/lib/content-notify.mjs'

const cwd = process.cwd()
const MANIFEST = path.join(cwd, 'dist', MANIFEST_FILE)
const PENDING = path.join(cwd, 'node_modules', '.cache', 'gtk-discord-notify', 'pending.json')

const say = (msg) => console.log(`[discord] ${msg}`)
const warn = (msg) => console.warn(`[discord] Cảnh báo: ${msg}`)
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')

const STATUS_TEXT = {
  'no-baseline': 'site chưa có bản kê nội dung (lần deploy đầu): lần này chỉ lập mốc, không báo.',
  'draft-build': 'bản build có GTK_INCLUDE_DRAFTS (bản xem trước): không báo Discord.',
  'untrusted-baseline': 'bản kê đang chạy trên site là build có nháp, không dùng làm mốc: lần này không báo.',
  'version-mismatch': 'bản kê trên site khác phiên bản định dạng: lần này chỉ lập mốc, không báo.',
}

async function fetchLive(site) {
  const url = new URL(`/${MANIFEST_FILE}`, site)
  url.searchParams.set('t', String(Date.now())) // né bản cache cũ
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`tải bản kê đang chạy bị HTTP ${res.status}`)
  return res.json()
}

async function prepare() {
  rmSync(PENDING, { force: true })
  if (!existsSync(MANIFEST)) return warn(`không thấy dist/${MANIFEST_FILE}; bỏ qua thông báo.`)
  const bytes = readFileSync(MANIFEST)
  const next = JSON.parse(bytes.toString('utf8'))

  const hook = resolveWebhook({ cwd })
  if (hook.status === 'missing') return say('chưa cấu hình DISCORD_WEBHOOK_URL (biến môi trường hoặc .env); bỏ qua thông báo.')
  if (hook.status === 'invalid') return warn('DISCORD_WEBHOOK_URL không phải URL https hợp lệ; bỏ qua thông báo.')

  let live
  try {
    live = await fetchLive(next.site)
  } catch (err) {
    return warn(`không đọc được bản kê đang chạy (${err?.message ?? err}); lần này không báo.`)
  }
  const diff = diffManifests(live, next)
  if (diff.status !== 'ok') return say(STATUS_TEXT[diff.status])
  if (diffSize(diff) === 0) return say('không có bài viết, tài nguyên hay trang mới; không báo.')

  mkdirSync(path.dirname(PENDING), { recursive: true })
  writeFileSync(PENDING, JSON.stringify({ manifest: digest(bytes), payload: buildDiscordMessage(diff) }))
  say(`sẽ báo sau khi deploy xong: ${diffSummary(diff)}.`)
}

async function send() {
  if (!existsSync(PENDING)) return
  const pending = JSON.parse(readFileSync(PENDING, 'utf8'))
  rmSync(PENDING, { force: true })
  // Chỉ gửi cho đúng bản build đã so ở bước prepare.
  if (!existsSync(MANIFEST) || digest(readFileSync(MANIFEST)) !== pending.manifest) {
    return warn('dist đã đổi kể từ bước prepare; không gửi.')
  }
  const hook = resolveWebhook({ cwd })
  if (hook.status !== 'ok') return warn('không còn DISCORD_WEBHOOK_URL hợp lệ; không gửi.')
  const res = await postDiscord(hook.url, pending.payload)
  if (res.ok) return say('đã gửi thông báo lên Discord.')
  warn(`Discord không nhận tin (${res.status ? `HTTP ${res.status}` : res.error}); deploy vẫn thành công.`)
}

const command = process.argv[2]
const run = { prepare, send }[command]
if (!run) {
  warn(`lệnh không hợp lệ "${command ?? ''}" (dùng prepare hoặc send).`)
} else {
  let secret
  try {
    secret = resolveWebhook({ cwd }).url
    await run()
  } catch (err) {
    warn(`${redact(err?.stack ?? err, secret)}; bỏ qua thông báo.`)
  }
}
process.exitCode = 0
