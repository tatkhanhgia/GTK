// Cổng publish của trang "Tài nguyên", kiểm trên output build thật: dựng một vault mẫu rồi chạy
// `astro build` vào thư mục tạm. Build thường (production) không được để lọt note Resources
// publish: false; công tắc preview GTK_INCLUDE_DRAFTS mở đúng note được liệt kê và không mở
// note Knowledge chưa publish. Kèm hợp đồng note → thẻ: mỗi dòng bảng có link thành một thẻ trong đúng
// loại (H2), mục "Chi tiết" gắn vào thẻ cùng tên, ô "Nhãn" thành nhãn, logo commit sẵn phục vụ từ chính site.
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
  '| Tên | Link | Dùng để làm gì | Ghi chú | Nhãn |', '|---|---|---|---|---|',
  '| Công cụ B | https://github.com/mrdoob/three.js | Mô tả B | Ghi chú B | Nhãn một, Nhãn hai |', '',
  '## Chi tiết', '', '### Công cụ B', '', DETAIL_TEXT,
].join('\n'))

const build = (drafts) => {
  const out = mkdtempSync(path.join(tmpdir(), 'resources-gate-dist-'))
  const env = { ...process.env, GTK_VAULT: vault }
  delete env.GTK_INCLUDE_DRAFTS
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
})

test('công tắc preview mở đúng note Resources được liệt kê, cổng Knowledge giữ nguyên', () => {
  const out = preview()
  assert.ok(readFileSync(path.join(out, 'vi/resources/index.html'), 'utf8').includes(RESOURCE_TEXT))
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
  // Logo: ảnh lấy từ chính site và có thật trong output; không có logo thì ô chữ cái đầu.
  assert.match(b.card, /<img src="\/resource-icons\/github\.com-mrdoob-three\.js\.png"/)
  const png = readFileSync(path.join(preview(), 'resource-icons/github.com-mrdoob-three.js.png'))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(a.card.includes('<img'), false)
  assert.match(a.card, /tool__logo--letter[^>]*>C</)
  // Trình duyệt người xem không tải ảnh từ trang khác.
  assert.doesNotMatch(html, /<img[^>]+src="(https?:)?\/\//)
})
