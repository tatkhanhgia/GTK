// Bản kê nội dung (dist/content-manifest.json) mà bước báo Discord dùng làm mốc, kiểm trên output build thật
// của một vault mẫu. Hợp đồng: build production chỉ kê nội dung đã publish và không mang cờ nháp; build preview
// (GTK_INCLUDE_DRAFTS) chỉ mang cờ nháp, không kê gì (không bao giờ được tin làm mốc, không lộ bài nháp); link
// trong bản kê trỏ tới thứ có thật trên site; hash tài nguyên chỉ đổi khi chữ hiện trên thẻ đổi; id bài giữ nguyên
// khi sửa bài; id tài nguyên không đổi khi đổi thứ tự các loại.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

// Gọi thẳng CLI của Astro bằng node: chạy được cả trên Windows (npx là file .cmd, execFile không có shell không chạy được).
const ASTRO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../node_modules/astro/astro.js')

const PUBLISHED = '2026-03-01-bai-da-publish'
const DRAFT = '2026-03-02-bai-nhap'
const RESOURCE_NOTE = '2026-12-10-tai-nguyen'

const vault = mkdtempSync(path.join(tmpdir(), 'content-manifest-'))
const note = (dir, stem, front, body) => {
  mkdirSync(path.join(vault, dir), { recursive: true })
  writeFileSync(path.join(vault, dir, `${stem}.md`), `---\n${front}\n---\n\n${body}\n`)
}
const writeVault = ({ title, descA, tokensB, swap = false }) => {
  note('Knowledge', PUBLISHED, [
    `title: ${title}`, 'description: Mô tả bài.', 'created: 2026-03-01', 'publish: true', 'image: "[[bia.png]]"',
  ].join('\n'), 'Nội dung.')
  note('Knowledge', DRAFT, 'title: Bài nháp\ncreated: 2026-03-02\npublish: false', 'Nháp.')
  // "Trùng" có ở cả hai loại; swap đảo thứ tự hai loại.
  const design = [
    '## Thiết kế', '',
    '| Tên | Link | Dùng để làm gì |', '|---|---|---|',
    `| Công cụ A | https://a.example/ | ${descA} |`, '| Trùng | https://t.example/ | Mô tả T |', '',
  ]
  const threeD = [
    '## Ba chiều', '',
    '| Tên | Link | Dùng để làm gì | Lọc |', '|---|---|---|---|',
    `| Công cụ B | https://b.example/ | Mô tả B | ${tokensB} |`, '| Trùng | https://t.example/ | Mô tả T | 3d |', '',
  ]
  note('Resources', RESOURCE_NOTE, 'title: "Tài nguyên"\npublish: true', [
    ...(swap ? [...threeD, ...design] : [...design, ...threeD]),
    '## Bộ câu hỏi', '', '### Cần gì?', '', '- `3d` Làm 3D', '- `web` Làm web', '- `gpu` Có GPU',
  ].join('\n'))
}

// Thư mục build nằm trong project: bước xử lý ảnh bìa import `sharp` từ chính thư mục output (xem seo-meta.test.mjs).
const cache = path.join(process.cwd(), 'node_modules', '.cache')
const outs = []
test.after(() => {
  for (const out of outs) rmSync(out, { recursive: true, force: true })
  rmSync(vault, { recursive: true, force: true })
})
const build = (drafts) => {
  mkdirSync(cache, { recursive: true })
  const out = mkdtempSync(path.join(cache, 'content-manifest-dist-'))
  outs.push(out)
  const env = { ...process.env, GTK_VAULT: vault, PUBLIC_GA_MEASUREMENT_ID: '' }
  delete env.GTK_INCLUDE_DRAFTS
  if (drafts) env.GTK_INCLUDE_DRAFTS = drafts
  execFileSync(process.execPath, [ASTRO, 'build', '--force', '--outDir', out], { env, stdio: 'pipe' })
  return { out, manifest: JSON.parse(readFileSync(path.join(out, 'content-manifest.json'), 'utf8')) }
}

let prod, preview, edited
test.before(async () => {
  mkdirSync(path.join(vault, 'Knowledge'), { recursive: true })
  await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#335577' } }).png().toFile(path.join(vault, 'Knowledge/bia.png'))
  writeVault({ title: 'Bài đã publish', descA: 'Mô tả A', tokensB: '3d' })
  prod = build(null)
  preview = build(DRAFT)
  // Sửa bài, sửa mô tả A (chữ hiện trên thẻ), sửa mã "Lọc" của B (không hiện trên thẻ), đảo thứ tự hai loại.
  writeVault({ title: 'Bài đã publish (sửa)', descA: 'Mô tả A đã sửa', tokensB: 'web, gpu', swap: true })
  edited = build(null)
})

test('build production: chỉ bài đã publish, không cờ nháp; ảnh bìa trong bản kê là JPEG có thật trong bản build', async () => {
  const m = prod.manifest
  assert.deepEqual([m.version, m.site, m.drafts], [1, 'https://gtk.ai.vn', false])
  assert.deepEqual(m.articles.map((a) => [a.id, a.title, a.description, a.url]), [
    [PUBLISHED, 'Bài đã publish', 'Mô tả bài.', `https://gtk.ai.vn/vi/blog/${PUBLISHED}/`],
  ])
  const image = new URL(m.articles[0].image)
  assert.equal(image.origin, 'https://gtk.ai.vn')
  assert.equal((await sharp(path.join(prod.out, decodeURIComponent(image.pathname))).metadata()).format, 'jpeg')
})

test('build preview (GTK_INCLUDE_DRAFTS): bản kê chỉ mang cờ nháp, không kê bài (kể cả bài nháp), tài nguyên, menu hay trang', () => {
  assert.deepEqual(preview.manifest, {
    version: 1, site: 'https://gtk.ai.vn', drafts: true, articles: [], resources: [], menu: [], pages: [],
  })
  // Bản preview thật sự có bài nháp: bản kê im lặng là do cờ nháp, không phải vì build thiếu bài.
  assert.ok(readFileSync(path.join(preview.out, `vi/blog/${DRAFT}/index.html`), 'utf8').includes('Bài nháp'))
  assert.equal(prod.manifest.articles.some((a) => a.id === DRAFT), false)
})

test('tài nguyên, menu và trang trong bản kê khớp thứ có thật trên site', () => {
  const m = prod.manifest
  const resourcesHtml = readFileSync(path.join(prod.out, 'vi/resources/index.html'), 'utf8')
  assert.deepEqual(m.resources.map((r) => [r.id, r.name, r.category, r.link]), [
    ['công cụ a', 'Công cụ A', 'Thiết kế', 'https://a.example/'],
    ['trùng · thiết kế', 'Trùng', 'Thiết kế', 'https://t.example/'],
    ['công cụ b', 'Công cụ B', 'Ba chiều', 'https://b.example/'],
    ['trùng · ba chiều', 'Trùng', 'Ba chiều', 'https://t.example/'],
  ])
  // Link tài nguyên trỏ tới heading của đúng loại trên trang Tài nguyên.
  for (const r of m.resources) {
    const url = new URL(r.url)
    assert.equal(url.origin + url.pathname, 'https://gtk.ai.vn/vi/resources/')
    const heading = resourcesHtml.match(new RegExp(`<h2[^>]*id="${decodeURIComponent(url.hash.slice(1))}"[^>]*>([\\s\\S]*?)</h2>`))
    assert.ok(heading?.[1].includes(r.category), r.name)
  }
  // Menu: đúng các link trên header của trang chủ.
  const navHrefs = [...readFileSync(path.join(prod.out, 'vi/index.html'), 'utf8').matchAll(/<a href="([^"]+)" class="site-nav__link"/g)].map((x) => x[1])
  assert.deepEqual(navHrefs, ['/vi/blog/', '/vi/system-design/', '/vi/resources/'])
  assert.deepEqual(m.menu.map((x) => [x.id, x.title, x.url]), [
    ['/blog', 'Blog', 'https://gtk.ai.vn/vi/blog/'],
    ['/system-design', 'System Design', 'https://gtk.ai.vn/vi/system-design/'],
    ['/resources', 'Tài nguyên', 'https://gtk.ai.vn/vi/resources/'],
  ])
  // Trang: có các trang thật; không có trang chuyển hướng hay trang bài viết (bài đã kê riêng).
  const pages = new Map(m.pages.map((p) => [p.id, p]))
  assert.deepEqual(pages.get('/resources/'), { id: '/resources/', title: 'Tài nguyên', url: 'https://gtk.ai.vn/vi/resources/' })
  for (const id of ['/', '/blog/', '/system-design/']) assert.ok(pages.has(id), id)
  for (const id of ['/products/', '/login/', `/blog/${PUBLISHED}/`]) assert.equal(pages.has(id), false, id)
})

test('sửa bài giữ nguyên id bài; hash tài nguyên đổi khi chữ trên thẻ đổi, không đổi khi chỉ sửa mã "Lọc" hay đảo thứ tự loại', () => {
  assert.deepEqual(edited.manifest.articles.map((a) => [a.id, a.title]), [[PUBLISHED, 'Bài đã publish (sửa)']])
  const hashes = (m) => Object.fromEntries(m.resources.map((r) => [r.id, r.hash]))
  const before = hashes(prod.manifest)
  const after = hashes(edited.manifest)
  // Cùng một tập id dù hai loại đã đổi chỗ; chỉ A (mô tả đổi) có hash mới.
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort())
  assert.notEqual(after['công cụ a'], before['công cụ a'])
  for (const id of ['công cụ b', 'trùng · thiết kế', 'trùng · ba chiều']) assert.equal(after[id], before[id], id)
})
