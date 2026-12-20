// Báo Discord khi deploy bản chính: so bản kê nội dung (dist/content-manifest.json) của bản build mới
// với bản đang chạy trên site, rồi dựng đúng một tin nhắn. JS thuần (không TS) vì script deploy
// scripts/discord-notify.mjs chạy bằng node trần, cả trên Mac lẫn Windows.
//
// Báo: bài viết mới; tài nguyên mới hoặc đổi nội dung hiển thị; trang mới hoặc mục menu mới.
// Không báo: bài đã có mà sửa lại; mục bị gỡ (sir chọn, 2026-12-20).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const MANIFEST_VERSION = 1
export const MANIFEST_FILE = 'content-manifest.json'

// ── Trang: quét HTML đã build (hook astro:build:done) ───────────────────────

const LOCALES = ['vi', 'en']
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" }
const decode = (s) => s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e) => ENTITIES[e])

/**
 * Trang người xem điều hướng tới: mọi index.html dưới thư mục locale, trừ trang bài viết (đã kê ở `articles`)
 * và trang chuyển hướng. Hai locale cùng một path chỉ tính một trang (ưu tiên vi).
 */
export function pagesOf(distDir, site, skipUrls = new Set()) {
  const byId = new Map()
  const files = readdirSync(distDir, { recursive: true })
    .map((f) => String(f).split(/[\\/]/))
    .filter((parts) => parts.at(-1) === 'index.html' && LOCALES.includes(parts[0]))
    .sort((a, b) => LOCALES.indexOf(a[0]) - LOCALES.indexOf(b[0]) || a.join('/').localeCompare(b.join('/')))
  for (const parts of files) {
    const rest = parts.slice(1, -1)
    const url = new URL(`/${[parts[0], ...rest].map(encodeURIComponent).join('/')}/`, site).href
    if (skipUrls.has(url)) continue
    const html = readFileSync(path.join(distDir, ...parts), 'utf8')
    if (/<meta\s+http-equiv="refresh"/i.test(html)) continue
    const id = rest.length ? `/${rest.join('/')}/` : '/'
    if (byId.has(id)) continue
    const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').replace(/\s+—\s+GTK Blog$/, '').trim()
    byId.set(id, { id, title: title || id, url })
  }
  return [...byId.values()]
}

/** Integration Astro: endpoint content-manifest.json.ts ghi phần nội dung, hook này thêm danh sách trang. */
export function contentManifest() {
  return {
    name: 'gtk-content-manifest',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const distDir = fileURLToPath(dir)
        const file = path.join(distDir, MANIFEST_FILE)
        const manifest = JSON.parse(readFileSync(file, 'utf8'))
        // Build nháp chỉ mang cờ nháp (xem content-manifest.json.ts): không kê trang.
        manifest.pages = manifest.drafts ? [] : pagesOf(distDir, manifest.site, new Set(manifest.articles.map((a) => a.url)))
        writeFileSync(file, JSON.stringify(manifest))
        logger.info(`${MANIFEST_FILE}: ${manifest.articles.length} bài, ${manifest.resources.length} tài nguyên, ${manifest.menu.length} mục menu, ${manifest.pages.length} trang`)
      },
    },
  }
}

// ── So hai bản kê ───────────────────────────────────────────────────────────

/**
 * `live` = bản kê đang chạy (null nếu site chưa có), `next` = bản build sắp deploy.
 * `status` khác 'ok' nghĩa là không có mốc tin được, không báo gì.
 */
export function diffManifests(live, next) {
  const empty = { articles: [], resourcesNew: [], resourcesUpdated: [], pages: [] }
  // Build có GTK_INCLUDE_DRAFTS (bản xem trước) không bao giờ báo, và không bao giờ làm mốc:
  // nháp có trong mốc thì lúc publish thật sẽ bị coi là "đã có".
  if (next.drafts) return { status: 'draft-build', ...empty }
  if (!live) return { status: 'no-baseline', ...empty }
  if (live.version !== MANIFEST_VERSION || next.version !== MANIFEST_VERSION) return { status: 'version-mismatch', ...empty }
  if (live.drafts) return { status: 'untrusted-baseline', ...empty }

  const ids = (list) => new Set((list ?? []).map((x) => x.id))
  const liveArticles = ids(live.articles)
  const liveResources = new Map((live.resources ?? []).map((r) => [r.id, r.hash]))
  const liveMenu = ids(live.menu)
  const livePages = ids(live.pages)

  const menu = next.menu.filter((m) => !liveMenu.has(m.id))
  const menuUrls = new Set(menu.map((m) => m.url))
  return {
    status: 'ok',
    articles: next.articles.filter((a) => !liveArticles.has(a.id)),
    resourcesNew: next.resources.filter((r) => !liveResources.has(r.id)),
    resourcesUpdated: next.resources.filter((r) => liveResources.has(r.id) && liveResources.get(r.id) !== r.hash),
    // Mục menu mới và trang nó trỏ tới là một tin, không phải hai.
    pages: [
      ...menu.map((m) => ({ id: m.id, title: m.title, url: m.url, menu: true })),
      ...next.pages.filter((p) => !livePages.has(p.id) && !menuUrls.has(p.url)).map((p) => ({ ...p, menu: false })),
    ],
  }
}

export const diffSize = (d) => d.articles.length + d.resourcesNew.length + d.resourcesUpdated.length + d.pages.length

export function diffSummary(d) {
  return [
    d.articles.length && `${d.articles.length} bài viết mới`,
    d.resourcesNew.length && `${d.resourcesNew.length} tài nguyên mới`,
    d.resourcesUpdated.length && `${d.resourcesUpdated.length} tài nguyên cập nhật`,
    d.pages.length && `${d.pages.length} trang/mục menu mới`,
  ].filter(Boolean).join(' · ')
}

// ── Tin nhắn Discord ────────────────────────────────────────────────────────

// Giới hạn của Discord cho một tin nhắn webhook.
export const DISCORD_LIMITS = { content: 2000, embeds: 10, title: 256, description: 4096, total: 6000 }
const COLOR = 0x2f6fde
const ARTICLE_DESC = 280

const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, Math.max(0, n - 1)).trimEnd()}…`)
// Chữ đưa vào markdown của Discord: không để tên tài nguyên phá cú pháp [chữ](link).
const md = (s) => s.replace(/([\\[\]()*_~`|>])/g, '\\$1')
const embedChars = (e) => (e.title?.length ?? 0) + (e.description?.length ?? 0)

/** Giữ các dòng vừa `max` ký tự; dòng bị bỏ gom thành "… và N mục khác". */
function fitLines(lines, max) {
  const out = []
  let used = 0
  for (let i = 0; i < lines.length; i++) {
    const more = lines.length - i - 1
    const tail = more ? `\n… và ${more} mục khác`.length : 0
    if (used + lines[i].length + 1 + tail > max) {
      out.push(`… và ${lines.length - i} mục khác`)
      break
    }
    out.push(lines[i])
    used += lines[i].length + 1
  }
  return out.join('\n')
}

/** Đúng một tin nhắn cho một lần deploy; null nếu không có gì mới. */
export function buildDiscordMessage(diff) {
  if (diffSize(diff) === 0) return null
  const groups = [
    ['Tài nguyên mới', diff.resourcesNew, (r) => `• [${md(r.name)}](${r.url}) — ${md(r.category)}`],
    ['Tài nguyên cập nhật', diff.resourcesUpdated, (r) => `• [${md(r.name)}](${r.url}) — ${md(r.category)}`],
    ['Trang / mục menu mới', diff.pages, (p) => `• [${md(p.title)}](${p.url})${p.menu ? ' — mục menu' : ''}`],
  ].filter(([, items]) => items.length)

  // Mỗi bài một embed có ảnh bìa; quá số embed thì các bài dư gom vào một embed danh sách.
  const articleSlots = DISCORD_LIMITS.embeds - groups.length
  const fullArticles = diff.articles.length <= articleSlots ? diff.articles : diff.articles.slice(0, articleSlots - 1)
  const extraArticles = diff.articles.slice(fullArticles.length)
  if (extraArticles.length) groups.unshift(['Bài viết mới khác', extraArticles, (a) => `• [${md(a.title)}](${a.url})`])

  const embeds = fullArticles.map((a) => ({
    title: cut(a.title, DISCORD_LIMITS.title),
    url: a.url,
    ...(a.description ? { description: cut(a.description, ARTICLE_DESC) } : {}),
    ...(a.image ? { image: { url: a.image } } : {}),
    color: COLOR,
  }))
  // Phần chữ còn lại chia đều cho các embed danh sách, trong giới hạn tổng của Discord.
  let budget = DISCORD_LIMITS.total - embeds.reduce((n, e) => n + embedChars(e), 0)
  groups.forEach(([name, items, line], i) => {
    const title = `${name} (${items.length})`
    const share = Math.floor((budget - title.length) / (groups.length - i))
    const description = fitLines(items.map(line), Math.min(DISCORD_LIMITS.description, share))
    embeds.push({ title, description, color: COLOR })
    budget -= title.length + description.length
  })

  return {
    content: cut(`**GTK Blog vừa cập nhật** — ${diffSummary(diff)}`, DISCORD_LIMITS.content),
    embeds,
    // Không để chữ trong bài (vd "@everyone") ping cả kênh.
    allowed_mentions: { parse: [] },
  }
}

// ── Webhook ────────────────────────────────────────────────────────────────

export const WEBHOOK_ENV = 'DISCORD_WEBHOOK_URL'

/** Đọc `KEY=VALUE` trong file .env (bỏ dòng trống, dòng #, dấu nháy bao ngoài). */
function readDotEnv(file) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return {}
  }
  const vars = {}
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m) vars[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return vars
}

/**
 * Webhook lấy từ biến môi trường DISCORD_WEBHOOK_URL, không có thì từ file .env ở gốc repo (gitignore).
 * Nhận https; http chỉ cho máy local (127.0.0.1/localhost) để chạy thử với bộ nhận giả.
 */
export function resolveWebhook({ env = process.env, cwd = process.cwd() } = {}) {
  const raw = (env[WEBHOOK_ENV] || readDotEnv(path.join(cwd, '.env'))[WEBHOOK_ENV] || '').trim()
  if (!raw) return { status: 'missing' }
  let url
  try {
    url = new URL(raw)
  } catch {
    return { status: 'invalid' }
  }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return { status: 'invalid' }
  return { status: 'ok', url: url.href }
}

/** Thay mọi lần xuất hiện của bí mật trong chữ log. */
export const redact = (text, secret) => (secret ? String(text).split(secret).join('[webhook]') : String(text))

/** Gửi tin; không bao giờ ném lỗi. Trả { ok, status } hoặc { ok: false, error }. */
export async function postDiscord(url, payload, { timeoutMs = 15000 } = {}) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
      // Không đi theo chuyển hướng: tin (và token trong path) chỉ tới đúng URL đã kiểm ở resolveWebhook.
      redirect: 'error',
    })
    return { ok: res.ok, status: res.status }
  } catch (err) {
    return { ok: false, error: redact(err?.cause?.code ?? err?.cause?.message ?? err?.name ?? 'Error', url) }
  }
}
