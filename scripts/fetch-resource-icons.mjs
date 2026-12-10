// Tải logo cho từng công cụ trong note "Tài nguyên" về src/assets/resource-icons/ (PNG 64×64), để commit.
// Chạy tay khi note có công cụ mới — build KHÔNG chạy script này và không cần mạng:
//   GITHUB_TOKEN=$(gh auth token) node scripts/fetch-resource-icons.mjs [đường-dẫn-note] [--refresh]
// Mặc định bỏ qua công cụ đã có logo; --refresh tải lại tất cả. Công cụ không lấy được logo thì trang
// hiện chữ cái đầu. Nguồn của từng ảnh ghi vào sources.json bên cạnh để kiểm lại.
// Thứ tự thử: icon khai báo trong <head> của trang (apple-touch-icon, icon SVG/PNG lớn nhất), rồi các
// đường dẫn quen thuộc (/apple-touch-icon.png, /favicon.svg, /favicon.ico…). Repo GitHub: trang chủ
// (homepage) của repo trước, không có thì avatar của tổ chức sở hữu (avatar cá nhân không phải logo).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { RESOURCES_DIR } from '../src/lib/vault.mjs'
import { ICON_DIR, iconFile } from '../src/lib/resource-icons.mjs'

const SIZE = 64
const MIN_SOURCE = 32 // ảnh gốc nhỏ hơn thì phóng lên bị nhoè: thà dùng chữ cái.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36'

const args = process.argv.slice(2)
const refresh = args.includes('--refresh')
const notePath = args.find((a) => !a.startsWith('--')) ?? path.join(RESOURCES_DIR, '2026-12-10-tai-nguyen.md')

/** Link của các dòng bảng: cột "Link", không có thì link đầu tiên trong dòng. */
function linksOf(md) {
  const urls = []
  let iLink = -1
  for (const line of md.split('\n')) {
    if (!line.trim().startsWith('|')) { iLink = -1; continue }
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue
    if (iLink < 0 && cells.some((c) => c.toLowerCase() === 'link')) { iLink = cells.findIndex((c) => c.toLowerCase() === 'link'); continue }
    const url = (cells[iLink] ?? '').match(/https?:\/\/\S+/)?.[0] ?? line.match(/https?:\/\/[^\s|)]+/)?.[0]
    if (url) urls.push(url)
  }
  return urls
}

async function get(url, accept = '*/*') {
  const headers = { 'User-Agent': UA, Accept: accept }
  // API GitHub không đăng nhập chỉ cho 60 lượt/giờ; đặt GITHUB_TOKEN (vd `GITHUB_TOKEN=$(gh auth token)`) để chạy đủ.
  if (url.startsWith('https://api.github.com/') && process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res
}

/** Ảnh ICO: lấy ảnh lớn nhất. Bên trong là PNG thì dùng thẳng; là bitmap 32-bit thì đổi sang RGBA. */
function fromIco(buf) {
  if (buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null
  const entries = Array.from({ length: buf.readUInt16LE(4) }, (_, i) => {
    const o = 6 + i * 16
    return { w: buf[o] || 256, size: buf.readUInt32LE(o + 8), offset: buf.readUInt32LE(o + 12) }
  }).sort((a, b) => b.w - a.w)
  const e = entries[0]
  if (!e) return null
  const data = buf.subarray(e.offset, e.offset + e.size)
  if (data.subarray(0, 4).toString('hex') === '89504e47') return sharp(data)
  const w = data.readInt32LE(4), h = data.readInt32LE(8) / 2, bpp = data.readUInt16LE(14), header = data.readUInt32LE(0)
  if (bpp !== 32) return null
  const rgba = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = header + ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4
      rgba[d] = data[s + 2]; rgba[d + 1] = data[s + 1]; rgba[d + 2] = data[s]; rgba[d + 3] = data[s + 3]
    }
  }
  return sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
}

/** Tải một ứng viên, trả PNG 64×64 nếu đủ lớn. */
async function render(url) {
  const res = await get(url, 'image/*,*/*')
  const buf = Buffer.from(await res.arrayBuffer())
  const type = res.headers.get('content-type') ?? ''
  const isSvg = /svg/.test(type) || /\.svg(\?|$)/i.test(url) || /^\s*(<\?xml|<svg)/.test(buf.subarray(0, 200).toString())
  const img = isSvg ? sharp(buf, { density: 384 }) : /icon|\.ico(\?|$)/i.test(type + url) ? fromIco(buf) ?? sharp(buf) : sharp(buf)
  const meta = await img.metadata()
  if (!isSvg && Math.min(meta.width ?? 0, meta.height ?? 0) < MIN_SOURCE) throw new Error(`nhỏ ${meta.width}×${meta.height}`)
  const png = await img.resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  return { png, from: url, source: isSvg ? 'svg' : `${meta.width}×${meta.height}`, light: await isLight(png) }
}

/** Logo gần như toàn màu sáng (vd bản trắng cho nền tối): đặt trên ô trắng sẽ biến mất. */
async function isLight(png) {
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  let opaque = 0, bright = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    opaque++
    if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] > 215) bright++
  }
  return opaque > 0 && bright / opaque > 0.9
}

/** Ứng viên icon của một trang: khai báo trong <head> trước, đường dẫn quen thuộc sau. */
async function candidatesOf(pageUrl) {
  const out = []
  let base = new URL(pageUrl)
  try {
    const res = await get(pageUrl, 'text/html')
    base = new URL(res.url)
    const html = (await res.text()).slice(0, 400000)
    const links = [...html.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => {
      const attr = (n) => tag.match(new RegExp(`\\b${n}\\s*=\\s*["']([^"']+)["']`, 'i'))?.[1] ?? ''
      return { rel: attr('rel').toLowerCase(), href: attr('href'), sizes: attr('sizes'), type: attr('type') }
    }).filter((l) => l.href && /(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/.test(l.rel))
    const score = (l) => (l.rel.includes('apple') ? 2000 : 0) + (/svg/.test(l.type) || /\.svg/i.test(l.href) ? 1500 : 0) + (parseInt(l.sizes) || 0)
    for (const l of links.sort((a, b) => score(b) - score(a))) out.push(new URL(l.href, base).href)
  } catch (e) {
    console.warn(`  (không đọc được trang ${pageUrl}: ${e.message})`)
  }
  for (const p of ['/apple-touch-icon.png', '/favicon.svg', '/favicon.png', '/favicon.ico']) out.push(new URL(p, base.origin).href)
  return [...new Set(out)]
}

async function githubCandidates(url) {
  const [owner, repo] = new URL(url).pathname.split('/').filter(Boolean)
  const res = await get(`https://api.github.com/repos/${owner}/${repo}`, 'application/vnd.github+json')
  const info = await res.json()
  const out = []
  const home = info.homepage && /^https?:\/\//.test(info.homepage) && !/arxiv\.org|goo\.gle|github\.com/.test(info.homepage) ? info.homepage : null
  if (home) out.push(...(await candidatesOf(home)))
  if (info.owner?.type === 'Organization') out.push(`https://github.com/${owner}.png?size=128`)
  return out
}

const md = readFileSync(notePath, 'utf8')
const urls = [...new Set(linksOf(md))]
mkdirSync(ICON_DIR, { recursive: true })
const sourcesPath = path.join(ICON_DIR, 'sources.json')
const sources = existsSync(sourcesPath) ? JSON.parse(readFileSync(sourcesPath, 'utf8')) : {}
let got = 0, kept = 0
const done = new Set() // file đã có logo; nhiều link cùng một trang (vd hai trang w3.org) dùng chung.
const missed = new Set()

for (const url of urls) {
  const file = iconFile(url)
  if (done.has(file)) continue
  if (!refresh && existsSync(path.join(ICON_DIR, file))) { kept++; done.add(file); continue }
  let result = null
  const tried = []
  try {
    const list = new URL(url).hostname === 'github.com' ? await githubCandidates(url) : await candidatesOf(url)
    // Logo sáng chỉ dùng khi không còn bản nào khác; khi đó trang đặt nó trên ô tối (tile: "dark").
    let light = null
    for (const c of list) {
      try {
        const r = await render(c)
        if (!r.light) { result = r; break }
        light ??= r
      } catch (e) { tried.push(`${c} (${e.message})`) }
    }
    result ??= light
  } catch (e) {
    tried.push(`${url} (${e.message})`)
  }
  if (result) {
    writeFileSync(path.join(ICON_DIR, file), result.png)
    sources[file] = { page: url, icon: result.from, source: result.source, ...(result.light && { tile: 'dark' }) }
    got++
    done.add(file)
    missed.delete(file)
    console.log(`✓ ${file}  ← ${result.from} (${result.source}${result.light ? ', ô tối' : ''})`)
  } else {
    // Không xoá logo cũ (nếu có): lần tải lại hỏng vì mạng không được làm mất logo đang dùng.
    missed.add(file)
    console.log(`✗ ${file} (${url}) — ${existsSync(path.join(ICON_DIR, file)) ? 'giữ logo cũ' : 'dùng chữ cái'}. Đã thử: ${tried.slice(0, 4).join('; ')}`)
  }
}
writeFileSync(sourcesPath, JSON.stringify(Object.fromEntries(Object.entries(sources).sort()), null, 2) + '\n')
const files = new Set(urls.map(iconFile))
console.log(`\n${urls.length} link, ${files.size} logo cần có: ${got} tải mới, ${kept} giữ nguyên, ${[...missed].filter((f) => !done.has(f)).length} không lấy được.`)
