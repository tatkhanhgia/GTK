// Thẻ SEO của trang bài viết, kiểm trên output build thật: dựng vault mẫu (một bài có ảnh bìa, một bài
// không), chạy `astro build` vào thư mục tạm rồi đọc HTML. Hợp đồng: mỗi bài đúng một <h1> (dòng "# Tiêu đề"
// đầu note không in lặp), bài có bìa khai ảnh xem trước JPEG 1200px tồn tại thật trong bản build, và dữ liệu
// có cấu trúc BlogPosting khớp frontmatter.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'

const vault = mkdtempSync(path.join(tmpdir(), 'seo-meta-'))
const knowledge = path.join(vault, 'Knowledge')
mkdirSync(knowledge, { recursive: true })
const note = (stem, front, body) => writeFileSync(path.join(knowledge, `${stem}.md`), `---\n${front}\n---\n\n${body}\n`)

note('2026-02-01-co-bia', [
  'title: Bài có bìa',
  'description: Mô tả ngắn của bài có bìa.',
  'created: 2026-02-01',
  'publish: true',
  'image: "[[bia-mau.png]]"',
  'imageAlt: Ảnh bìa mẫu',
].join('\n'), '# Bài có bìa\n\n## Mục một\n\nNội dung.')
note('2026-02-03-co-seo', [
  'title: Một tiêu đề rất dài viết cho người đọc trong bài',
  'description: Mô tả dài dành cho danh sách bài.',
  'seoTitle: Tiêu đề ngắn cho Google',
  'seoDescription: Mô tả ngắn cho Google.',
  'created: 2026-02-03',
  'publish: true',
].join('\n'), '# Một tiêu đề rất dài viết cho người đọc trong bài\n\nNội dung.')
// Để trống seoTitle/seoDescription (YAML đọc thành null) phải rơi về title, không làm hỏng build.
note('2026-02-02-khong-bia', 'title: Bài không bìa\nseoTitle:\nseoDescription:\ncreated: 2026-02-02\npublish: true', '# Bài không bìa\n\nNội dung.')

let out
test.after(() => rmSync(out, { recursive: true, force: true }))
test.before(async () => {
  await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#335577' } })
    .png().toFile(path.join(knowledge, 'bia-mau.png'))
  // Thư mục build phải nằm trong project: bước xử lý ảnh của bản build import `sharp` từ chính thư mục
  // output, đặt ở /tmp thì không thấy node_modules và build lỗi MissingSharp.
  const cache = path.join(process.cwd(), 'node_modules', '.cache')
  mkdirSync(cache, { recursive: true })
  out = mkdtempSync(path.join(cache, 'seo-meta-dist-'))
  const env = { ...process.env, GTK_VAULT: vault, PUBLIC_GA_MEASUREMENT_ID: '' }
  delete env.GTK_INCLUDE_DRAFTS
  execFileSync('npx', ['astro', 'build', '--force', '--outDir', out], { env, stdio: 'pipe' })
})

const page = (slug) => readFileSync(path.join(out, `vi/blog/${slug}/index.html`), 'utf8')
const meta = (html, attr, key) => html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1]
const h1Texts = (html) => [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim())

test('mỗi bài chỉ một <h1>, là tiêu đề trong frontmatter; heading cấp 2 vẫn còn', () => {
  const html = page('2026-02-01-co-bia')
  assert.deepEqual(h1Texts(html), ['Bài có bìa'])
  assert.match(html, /<h2\b[^>]*>Mục một<\/h2>/)
  assert.deepEqual(h1Texts(page('2026-02-02-khong-bia')), ['Bài không bìa'])
})

test('bài có bìa: ảnh xem trước là JPEG 1200px có thật trong bản build, thẻ Twitter dạng ảnh lớn', async () => {
  const html = page('2026-02-01-co-bia')
  const url = new URL(meta(html, 'property', 'og:image'))
  assert.equal(url.origin, 'https://gtk.ai.vn')
  const file = path.join(out, decodeURIComponent(url.pathname))
  assert.ok(existsSync(file), `thiếu file ảnh ${url.pathname}`)
  const info = await sharp(file).metadata()
  assert.equal(info.format, 'jpeg')
  assert.equal(info.width, 1200)
  assert.equal(meta(html, 'property', 'og:image:width'), '1200')
  assert.equal(meta(html, 'property', 'og:image:height'), String(info.height))
  assert.equal(meta(html, 'property', 'og:image:alt'), 'Ảnh bìa mẫu')
  assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image')
  assert.equal(meta(html, 'name', 'twitter:image'), url.href)
})

test('bài không bìa: không khai ảnh xem trước, thẻ Twitter dạng thường', () => {
  const html = page('2026-02-02-khong-bia')
  assert.equal(meta(html, 'property', 'og:image'), undefined)
  assert.equal(meta(html, 'name', 'twitter:card'), 'summary')
})

test('dữ liệu có cấu trúc BlogPosting khớp frontmatter và URL bài', () => {
  const html = page('2026-02-01-co-bia')
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  assert.equal(blocks.length, 1)
  const ld = JSON.parse(blocks[0][1])
  assert.equal(ld['@type'], 'BlogPosting')
  assert.equal(ld.headline, 'Bài có bìa')
  assert.equal(ld.description, 'Mô tả ngắn của bài có bìa.')
  assert.equal(ld.datePublished, '2026-02-01T00:00:00.000Z')
  assert.equal(ld.mainEntityOfPage, 'https://gtk.ai.vn/vi/blog/2026-02-01-co-bia/')
  assert.deepEqual(ld.image, [meta(html, 'property', 'og:image')])
})

test('seoTitle/seoDescription thay tiêu đề và mô tả cho Google, thẻ chia sẻ, JSON-LD; <h1> giữ tiêu đề đầy đủ', () => {
  const html = page('2026-02-03-co-seo')
  assert.equal(html.match(/<title>([^<]*)<\/title>/)?.[1], 'Tiêu đề ngắn cho Google — GTK Blog')
  assert.equal(meta(html, 'property', 'og:title'), 'Tiêu đề ngắn cho Google — GTK Blog')
  assert.equal(meta(html, 'name', 'twitter:title'), 'Tiêu đề ngắn cho Google — GTK Blog')
  assert.equal(meta(html, 'name', 'description'), 'Mô tả ngắn cho Google.')
  assert.equal(meta(html, 'property', 'og:description'), 'Mô tả ngắn cho Google.')
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  assert.equal(ld.headline, 'Tiêu đề ngắn cho Google')
  assert.equal(ld.description, 'Mô tả ngắn cho Google.')
  assert.deepEqual(h1Texts(html), ['Một tiêu đề rất dài viết cho người đọc trong bài'])
  // Note không có hai trường này thì vẫn dùng title/description như cũ.
  const plain = page('2026-02-01-co-bia')
  assert.equal(plain.match(/<title>([^<]*)<\/title>/)?.[1], 'Bài có bìa — GTK Blog')
  assert.equal(meta(plain, 'name', 'description'), 'Mô tả ngắn của bài có bìa.')
  assert.equal(page('2026-02-02-khong-bia').match(/<title>([^<]*)<\/title>/)?.[1], 'Bài không bìa — GTK Blog')
})
