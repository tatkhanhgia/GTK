// Cổng publish của trang "Tài nguyên", kiểm trên output build thật: dựng một vault mẫu rồi chạy
// `astro build` vào thư mục tạm. Build thường (production) không được để lọt note Resources
// publish: false; công tắc preview GTK_INCLUDE_DRAFTS mở đúng note được liệt kê và không mở
// note Knowledge chưa publish.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const RESOURCE_SLUG = '2026-12-10-tai-nguyen'
const RESOURCE_TEXT = 'cau-chot-resource-chua-publish-7f3a'
const DRAFT_TEXT = 'cau-chot-knowledge-chua-publish-91c2'

const vault = mkdtempSync(path.join(tmpdir(), 'resources-gate-'))
const note = (dir, stem, front, body) => {
  mkdirSync(path.join(vault, dir), { recursive: true })
  writeFileSync(path.join(vault, dir, `${stem}.md`), `---\n${front}\n---\n\n${body}\n`)
}
note('Knowledge', '2026-01-01-bai-mau', 'title: Bài mẫu\npublish: true', 'Nội dung đã publish.')
note('Knowledge', '2026-01-02-nhap', 'title: Nháp\npublish: false', DRAFT_TEXT)
note('Resources', RESOURCE_SLUG, 'title: "Tài nguyên"\npublish: false', `## Nhóm\n\n${RESOURCE_TEXT}`)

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
const navHasResources = (out) => readFileSync(path.join(out, 'vi/index.html'), 'utf8').includes('href="/vi/resources/"')

test('build không bật công tắc: không có trang, không có mục menu, không lọt nội dung Resources', () => {
  const out = build(null)
  assert.equal(existsSync(path.join(out, 'vi/resources')), false)
  assert.equal(navHasResources(out), false)
  assert.deepEqual(filesContaining(out, RESOURCE_TEXT), [])
  assert.deepEqual(filesContaining(out, DRAFT_TEXT), [])
})

test('công tắc preview mở đúng note Resources được liệt kê, cổng Knowledge giữ nguyên', () => {
  const out = build(RESOURCE_SLUG)
  assert.ok(readFileSync(path.join(out, 'vi/resources/index.html'), 'utf8').includes(RESOURCE_TEXT))
  assert.equal(navHasResources(out), true)
  assert.deepEqual(filesContaining(out, DRAFT_TEXT), [])
})
