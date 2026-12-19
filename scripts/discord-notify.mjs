#!/usr/bin/env node
// Báo Discord khi deploy bản chính. `npm run deploy` gọi:
//   npm run build && node scripts/discord-notify.mjs wrangler deploy --domain …
// Script bọc lệnh deploy trong cùng một tiến trình:
// 1. Trước deploy: đọc dist/content-manifest.json, tải bản kê đang chạy trên site, so ra cái mới, dựng tin nhắn
//    và giữ trong bộ nhớ. Site chưa có bản kê (lần deploy đầu) thì chỉ lập mốc, không báo.
// 2. Chạy lệnh deploy (wrangler) làm tiến trình con; exit code của nó là exit code của cả lệnh.
// 3. Chỉ khi chính lệnh deploy đó thoát 0 mới gửi đúng tin nhắn của chính lần chạy này. Không có file chờ trên
//    đĩa, nên hai lần deploy chạy chồng nhau không lấy nhầm tin của nhau.
// Deploy preview (`wrangler deploy --name gtk-web-preview-*`) không đi qua script; build có GTK_INCLUDE_DRAFTS
// cũng không báo. Lỗi ở phần báo Discord chỉ in một dòng cảnh báo: không bao giờ chặn hay làm hỏng deploy.
// Webhook: biến môi trường DISCORD_WEBHOOK_URL hoặc dòng DISCORD_WEBHOOK_URL=… trong .env ở gốc repo.
// Không bao giờ in webhook ra log.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  MANIFEST_FILE, buildDiscordMessage, diffManifests, diffSize, diffSummary, postDiscord, redact, resolveWebhook,
} from '../src/lib/content-notify.mjs'

const cwd = process.cwd()
const MANIFEST = path.join(cwd, 'dist', MANIFEST_FILE)

const oneLine = (text) => String(text).replace(/\s*\n\s*/g, ' ').trim()
const say = (msg) => console.log(`[discord] ${msg}`)
const warn = (msg) => console.warn(`[discord] Cảnh báo: ${oneLine(msg)}`)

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

/** Trước deploy: trả { url, payload } nếu có tin cần gửi sau khi deploy thành công, ngược lại null. */
async function prepare(hook) {
  if (!existsSync(MANIFEST)) return warn(`không thấy dist/${MANIFEST_FILE}; bỏ qua thông báo.`), null
  const next = JSON.parse(readFileSync(MANIFEST, 'utf8'))

  if (hook.status === 'missing') return say('chưa cấu hình DISCORD_WEBHOOK_URL (biến môi trường hoặc .env); bỏ qua thông báo.'), null
  if (hook.status === 'invalid') return warn('DISCORD_WEBHOOK_URL không phải URL https hợp lệ; bỏ qua thông báo.'), null

  let live
  try {
    live = await fetchLive(next.site)
  } catch (err) {
    return warn(`không đọc được bản kê đang chạy (${err?.message ?? err}); lần này không báo.`), null
  }
  const diff = diffManifests(live, next)
  if (diff.status !== 'ok') return say(STATUS_TEXT[diff.status]), null
  if (diffSize(diff) === 0) return say('không có bài viết, tài nguyên hay trang mới; không báo.'), null

  say(`sẽ báo sau khi deploy xong: ${diffSummary(diff)}.`)
  return { url: hook.url, payload: buildDiscordMessage(diff) }
}

/** Chạy lệnh deploy, chuyển nguyên output; trả exit code (bị tín hiệu dừng hoặc không chạy được = 1). */
function runDeploy([cmd, ...args]) {
  return new Promise((resolve) => {
    // Windows: wrangler là wrangler.cmd, chỉ chạy được qua shell. Tham số là chữ cố định trong package.json.
    const child = process.platform === 'win32'
      ? spawn([cmd, ...args].join(' '), { stdio: 'inherit', shell: true })
      : spawn(cmd, args, { stdio: 'inherit' })
    child.on('error', (err) => {
      console.error(`[discord] không chạy được lệnh deploy "${cmd}": ${err.message}`)
      resolve(1)
    })
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

const deployCmd = process.argv.slice(2)
if (!deployCmd.length) {
  console.error('[discord] thiếu lệnh deploy, vd: node scripts/discord-notify.mjs wrangler deploy --domain …')
  process.exit(2)
}

let secret
let pending = null
try {
  const hook = resolveWebhook({ cwd })
  secret = hook.url
  pending = await prepare(hook)
} catch (err) {
  warn(`${redact(err?.message ?? err, secret)}; bỏ qua thông báo.`)
}

const code = await runDeploy(deployCmd)
if (code !== 0) {
  if (pending) say('deploy không thành công: không báo Discord.')
} else if (pending) {
  try {
    const res = await postDiscord(pending.url, pending.payload)
    if (res.ok) say('đã gửi thông báo lên Discord.')
    else warn(`Discord không nhận tin (${res.status ? `HTTP ${res.status}` : res.error}); deploy vẫn thành công.`)
  } catch (err) {
    warn(`${redact(err?.message ?? err, secret)}; deploy vẫn thành công.`)
  }
}
process.exitCode = code
