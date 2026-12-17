// Cổng publish của trang "Tài nguyên", kiểm trên output build thật: dựng một vault mẫu rồi chạy
// `astro build` vào thư mục tạm. Build thường (production) không được để lọt note Resources
// publish: false; công tắc preview GTK_INCLUDE_DRAFTS mở đúng note được liệt kê và không mở
// note Knowledge chưa publish. Kèm hợp đồng note → thẻ: mỗi dòng bảng có link thành một thẻ trong đúng
// loại (H2), mục "Chi tiết" gắn vào thẻ cùng tên, ô "Nhãn" thành nhãn, ô "Dùng" thành huy hiệu đã dùng,
// logo commit sẵn phục vụ từ chính site.
// Và hợp đồng note → bộ câu hỏi: mục "Bộ câu hỏi" thành các câu và lựa chọn kèm mã, ô "Lọc" thành mã của
// thẻ; bảng không có cột "Lọc" vẫn build được.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const RESOURCE_SLUG = '2026-12-10-tai-nguyen'
const RESOURCE_TEXT = 'cau-chot-resource-chua-publish-7f3a'
const DRAFT_TEXT = 'cau-chot-knowledge-chua-publish-91c2'
const DETAIL_TEXT = 'cau-chot-chi-tiet-cong-cu-b-5d0e'
const QUIZ_HINT = 'cau-chot-goi-y-cau-hoi-2b8c'

const vault = mkdtempSync(path.join(tmpdir(), 'resources-gate-'))
const note = (dir, stem, front, body) => {
  mkdirSync(path.join(vault, dir), { recursive: true })
  writeFileSync(path.join(vault, dir, `${stem}.md`), `---\n${front}\n---\n\n${body}\n`)
}
note('Knowledge', '2026-01-01-bai-mau', 'title: Bài mẫu\npublish: true', 'Nội dung đã publish.')
note('Knowledge', '2026-01-02-nhap', 'title: Nháp\npublish: false', DRAFT_TEXT)
note('Resources', RESOURCE_SLUG, 'title: "Tài nguyên"\npublish: false', [
  '## Loại một', '',
  '| Tên | Link | Dùng để làm gì |', '|---|---|---|',
  `| Công cụ A | https://a.example/ | ${RESOURCE_TEXT} |`,
  '| Không link | | dòng-thiếu-link-bị-bỏ |', '',
  '## Loại hai', '',
  // Link có logo commit sẵn trong src/assets/resource-icons/ (Three.js); Công cụ A không có logo.
  // Chỉ bảng này có cột "Lọc"; bảng "Loại một" thiếu cột là trường hợp note cũ.
  // Chỉ bảng này có cột "Dùng": Công cụ B đã dùng, Công cụ A (bảng không có cột) thì không huy hiệu.
  '| Tên | Link | Dùng để làm gì | Ghi chú | Nhãn | Lọc | Dùng |', '|---|---|---|---|---|---|---|',
  '| Công cụ B | https://github.com/mrdoob/three.js | Mô tả B | Ghi chú B | Nhãn một, Nhãn hai | 3d, gpu | Đã dùng |', '',
  '## Bộ câu hỏi', '', 'Lời mời làm bộ câu hỏi.', '',
  '### Bạn cần gì?', '', QUIZ_HINT, '',
  '- `3d` Làm 3D', '- `video` `anh` Làm video', '',
  '### Câu một lựa chọn bị bỏ', '', '- `le` Chỉ một', '',
  '### Câu không công cụ nào có mã bị bỏ', '', '- `x1` Một', '- `x2` Hai', '',
  '### Bạn có GPU không?', '', '- `gpu` Có', '- Không', '',
  '## Chi tiết', '', '### Công cụ B', '', DETAIL_TEXT,
].join('\n'))

const build = (drafts) => {
  const out = mkdtempSync(path.join(tmpdir(), 'resources-gate-dist-'))
  const env = { ...process.env, GTK_VAULT: vault }
  delete env.GTK_INCLUDE_DRAFTS
  // Một ID hợp lệ vẫn không được bật tracking trong bản xem trước.
  env.PUBLIC_GA_MEASUREMENT_ID = drafts ? 'G-CLOUDTEST01' : ''
  if (drafts) env.GTK_INCLUDE_DRAFTS = drafts
  execFileSync('npx', ['astro', 'build', '--force', '--outDir', out], { env, stdio: 'pipe' })
  return out
}
const filesContaining = (dir, needle) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && readFileSync(path.join(e.parentPath, e.name), 'utf8').includes(needle))
    .map((e) => path.join(e.parentPath, e.name))
let previewOut
const preview = () => (previewOut ??= build(RESOURCE_SLUG))
const navHasResources = (out) => readFileSync(path.join(out, 'vi/index.html'), 'utf8').includes('href="/vi/resources/"')

test('build không bật công tắc: không có trang, không có mục menu, không lọt nội dung Resources', () => {
  const out = build(null)
  assert.equal(existsSync(path.join(out, 'vi/resources')), false)
  assert.equal(navHasResources(out), false)
  assert.deepEqual(filesContaining(out, RESOURCE_TEXT), [])
  assert.deepEqual(filesContaining(out, DRAFT_TEXT), [])
  // Logo đi cùng cổng với trang: không có trang thì không xuất logo nào.
  assert.equal(existsSync(path.join(out, 'resource-icons')), false)
  assert.match(readFileSync(path.join(out, 'robots.txt'), 'utf8'), /^Sitemap: https:\/\/gtk\.ai\.vn\/sitemap\.xml$/m)
  const sitemap = readFileSync(path.join(out, 'sitemap.xml'), 'utf8')
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]), [
    'https://gtk.ai.vn/vi/',
    'https://gtk.ai.vn/vi/blog/',
    'https://gtk.ai.vn/vi/blog/2026-01-01-bai-mau/',
  ])
  const article = readFileSync(path.join(out, 'vi/blog/2026-01-01-bai-mau/index.html'), 'utf8')
  assert.match(article, /<link rel="canonical" href="https:\/\/gtk\.ai\.vn\/vi\/blog\/2026-01-01-bai-mau\/"/)
  assert.doesNotMatch(article, /googletagmanager\.com/)
})

test('công tắc preview mở đúng note Resources được liệt kê, cổng Knowledge giữ nguyên', () => {
  const out = preview()
  const html = readFileSync(path.join(out, 'vi/resources/index.html'), 'utf8')
  assert.ok(html.includes(RESOURCE_TEXT))
  assert.match(html, /<meta name="robots" content="noindex"/)
  assert.doesNotMatch(readFileSync(path.join(out, 'sitemap.xml'), 'utf8'), /\/vi\/resources\//)
  assert.doesNotMatch(readFileSync(path.join(out, 'vi/index.html'), 'utf8'), /googletagmanager\.com/)
  assert.equal(navHasResources(out), true)
  assert.deepEqual(filesContaining(out, DRAFT_TEXT), [])
})

test('mỗi dòng bảng có link thành một thẻ trong đúng loại; "Chi tiết", nhãn và logo gắn đúng thẻ', () => {
  const html = readFileSync(path.join(preview(), 'vi/resources/index.html'), 'utf8')
  const sections = html.split('<section').slice(1).map((s) => s.split('</section>')[0])
  const cardsIn = (heading) => {
    const section = sections.find((s) => s.includes(heading)) ?? ''
    return section.split('<li class="tool"').slice(1).map((card) => ({ name: card.match(/data-tool="([^"]+)"/)?.[1], card }))
  }
  const [a, ...restOne] = cardsIn('Loại một')
  const [b, ...restTwo] = cardsIn('Loại hai')
  assert.deepEqual([a?.name, restOne.length, b?.name, restTwo.length], ['Công cụ A', 0, 'Công cụ B', 0])
  assert.match(a.card, /<a href="https:\/\/a\.example\/" target="_blank"/)
  assert.ok(a.card.includes(RESOURCE_TEXT))
  assert.match(b.card, /<details[\s\S]*cau-chot-chi-tiet-cong-cu-b-5d0e/)
  assert.ok(b.card.includes('Ghi chú B'))
  assert.equal(a.card.includes(DETAIL_TEXT), false)
  assert.equal(html.includes('dòng-thiếu-link-bị-bỏ'), false)
  // Nhãn: mỗi mục trong ô "Nhãn" (cách nhau bằng dấu phẩy) là một nhãn, theo thứ tự trong note.
  assert.deepEqual([...b.card.matchAll(/<li class="label"[^>]*>([^<]*)</g)].map((m) => m[1]), ['Nhãn một', 'Nhãn hai'])
  assert.equal(a.card.includes('class="label"'), false)
  // Cột "Dùng": "Đã dùng" thành huy hiệu trên thẻ và đếm vào nút lọc; thẻ không ghi thì không có.
  // Cột "Dùng" không bị nhầm thành cột "Dùng để làm gì".
  assert.match(b.card, /class="usage usage--used"[^>]*>[\s\S]*?Đã dùng\s*</)
  assert.match(b.card, /data-usage="used"/)
  assert.ok(b.card.includes('Mô tả B'))
  assert.equal(a.card.includes('usage'), false)
  assert.match(html, /data-used-only[\s\S]*?Chỉ hiện cái tôi đã dùng[\s\S]*?chip__n[^>]*>1</)
  // Logo: ảnh lấy từ chính site và có thật trong output; không có logo thì ô chữ cái đầu.
  assert.match(b.card, /<img src="\/resource-icons\/github\.com-mrdoob-three\.js\.png"/)
  const png = readFileSync(path.join(preview(), 'resource-icons/github.com-mrdoob-three.js.png'))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(a.card.includes('<img'), false)
  assert.match(a.card, /tool__logo--letter[^>]*>C</)
  // Trình duyệt người xem không tải ảnh từ trang khác.
  assert.doesNotMatch(html, /<img[^>]+src="(https?:)?\/\//)
})

test('mục "Bộ câu hỏi" thành câu hỏi kèm mã (bỏ câu thiếu lựa chọn hoặc không lọc được ai); ô "Lọc" thành mã của thẻ; không có JS thì bộ câu hỏi ẩn', () => {
  const html = readFileSync(path.join(preview(), 'vi/resources/index.html'), 'utf8')
  const quiz = html.match(/<section[^>]*data-quiz[^>]*>[\s\S]*?<\/section>/)?.[0] ?? ''
  // Ẩn sẵn trong HTML; script mới bỏ ẩn. Không có JS người xem thấy cả danh sách như cũ.
  assert.match(quiz, /^<section[^>]*\shidden[\s>]/)
  assert.ok(quiz.includes('Lời mời làm bộ câu hỏi.'))
  assert.deepEqual([...quiz.matchAll(/<h3[^>]*id="quiz-q-\d+"[^>]*>([^<]*)</g)].map((m) => m[1]), ['Bạn cần gì?', 'Bạn có GPU không?'])
  assert.ok(quiz.includes(QUIZ_HINT))
  // Mỗi lựa chọn: mã (các chữ `code` đầu dòng) và chữ hiện ra; lựa chọn không mã có mã rỗng.
  const options = [...quiz.matchAll(/<button[^>]*data-quiz-option[^>]*>/g)].map((m) => [
    m[0].match(/data-tokens="([^"]*)"/)?.[1] ?? '',
    m[0].match(/data-label="([^"]*)"/)?.[1],
  ])
  assert.deepEqual(options, [['3d', 'Làm 3D'], ['video anh', 'Làm video'], ['gpu', 'Có'], ['', 'Không']])
  // Mã của thẻ: B lấy từ ô "Lọc"; A ở bảng không có cột "Lọc" thì không có mã (câu hỏi không lọc nó).
  const tokensOf = (tool) => {
    const tag = html.match(new RegExp(`<li class="tool"[^>]*data-tool="${tool}"[^>]*>`))?.[0] ?? ''
    return tag.match(/data-tokens="([^"]*)"/)?.[1] ?? ''
  }
  assert.deepEqual([tokensOf('Công cụ A'), tokensOf('Công cụ B')], ['', '3d gpu'])
  // Mục "Bộ câu hỏi" không thành một loại công cụ: chỉ hai loại có bảng.
  assert.equal(html.match(/<section class="cat"/g)?.length, 2)
})
