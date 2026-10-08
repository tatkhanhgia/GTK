import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import remarkWikilinks from './remark-wikilinks.mjs'

const vault = mkdtempSync(path.join(tmpdir(), 'wikilinks-'))
const note = (stem, front) => writeFileSync(path.join(vault, `${stem}.md`), `---\n${front}\n---\n\n# x\n`)
note('2026-08-25-tdd-api', `title: '"Mint API" — TDD không ổn định'\npublish: true`)
note('2026-09-14-timezone', `title: "Múi giờ: hai cổng"\npublish: true`)
note('2026-09-15-ci-draft', `title: Bản nháp\npublish: false`)
note('Knowledge', `title: Knowledge`)
note('2026-10-01-yaml-upper', `title: Tiêu đề thường # ghi chú\npublish: True # đã duyệt`)
note('2026-10-02-yaml-quoted', `publish: "true"\ntitle: Có nháy ở publish`)
note('2026-10-05-yaml-title-quoted', `publish: true\ntitle: "Tiêu đề: có nháy" # ghi chú`)
note('2026-10-03-yaml-folded', `title: >-\n  Tiêu đề gập\n  hai dòng\npublish: true`)
note('2026-10-04-yaml-off', `title: Chưa đăng\npublish: false # tạm ẩn`)

const text = (value) => ({ type: 'text', value })
const para = (...children) => ({ type: 'paragraph', children })
const li = (...children) => ({ type: 'listItem', children: [para(...children)] })
const ul = (...items) => ({ type: 'list', ordered: false, children: items })
const h2 = (value) => ({ type: 'heading', depth: 2, children: [text(value)] })
const link = (url, value) => ({ type: 'link', url, title: null, children: [text(value)] })
const run = (children) => {
  const tree = { type: 'root', children }
  remarkWikilinks({ dir: vault })(tree)
  return tree.children
}

test('wikilink tới bài publish thành link /vi/blog/<slug>/ với tiêu đề hoặc alias', () => {
  const out = run([
    para(text('Xem [[2026-08-25-tdd-api]], [[2026-09-14-timezone|bài múi giờ]] và [[2026-09-14-timezone#Ý chính]].')),
  ])
  assert.deepEqual(out, [
    para(
      text('Xem '),
      link('/vi/blog/2026-08-25-tdd-api/', '"Mint API" — TDD không ổn định'),
      text(', '),
      link('/vi/blog/2026-09-14-timezone/', 'bài múi giờ'),
      text(' và '),
      link('/vi/blog/2026-09-14-timezone/', 'Múi giờ: hai cổng'),
      text('.'),
    ),
  ])
})

test('đích chưa publish hoặc là hub rút về chữ thường, không còn ngoặc', () => {
  const out = run([para(text('Đọc [[2026-09-15-ci-draft]], [[Knowledge|kho kiến thức]], [[không-có]].'))])
  assert.deepEqual(out, [
    para(text('Đọc '), text('2026-09-15-ci-draft'), text(', '), text('kho kiến thức'), text(', '), text('không-có'), text('.')),
  ])
})

test('mục Liên quan: bỏ mục chỉ có wikilink nội bộ, giữ mục có link thật và mục không có wikilink', () => {
  const out = run([
    h2('Liên quan'),
    ul(
      li(text('[[2026-08-25-tdd-api]] — cùng nhóm backend.')),
      li(text('[[Knowledge]] — hub nhóm kiến thức.')),
      li(text('Nhóm Cú-AI trên Discord.')),
    ),
  ])
  assert.deepEqual(out, [
    h2('Liên quan'),
    ul(
      li(link('/vi/blog/2026-08-25-tdd-api/', '"Mint API" — TDD không ổn định'), text(' — cùng nhóm backend.')),
      li(text('Nhóm Cú-AI trên Discord.')),
    ),
  ])
})

test('mục Liên quan rỗng sau khi lọc thì bỏ luôn tiêu đề, mục kế tiếp giữ nguyên', () => {
  const out = run([
    para(text('Thân bài.')),
    h2('Liên quan'),
    ul(li(text('[[Knowledge]]')), li(text('[[2026-09-15-ci-draft]] — nháp.'))),
    h2('Phụ lục'),
    para(text('Nội dung phụ lục.')),
  ])
  assert.deepEqual(out, [para(text('Thân bài.')), h2('Phụ lục'), para(text('Nội dung phụ lục.'))])
})

test('mục danh sách ngoài Liên quan bắt đầu bằng wikilink không giải được chỉ rút về chữ', () => {
  const out = run([ul(li(text('[[Knowledge]] là kho chung.')))])
  assert.deepEqual(out, [ul(li(text('Knowledge'), text(' là kho chung.')))])
})

test('publish khớp schema collection (boolean không nháy, True/chú thích ok); title đọc đúng nháy/block scalar; publish có nháy hoặc false thì không link', () => {
  const out = run([
    para(text('[[2026-10-01-yaml-upper]] [[2026-10-05-yaml-title-quoted]] [[2026-10-03-yaml-folded]] [[2026-10-04-yaml-off]] [[2026-10-02-yaml-quoted]]')),
  ])
  assert.deepEqual(out, [
    para(
      link('/vi/blog/2026-10-01-yaml-upper/', 'Tiêu đề thường'),
      text(' '),
      link('/vi/blog/2026-10-05-yaml-title-quoted/', 'Tiêu đề: có nháy'),
      text(' '),
      link('/vi/blog/2026-10-03-yaml-folded/', 'Tiêu đề gập hai dòng'),
      text(' '),
      text('2026-10-04-yaml-off'),
      text(' '),
      text('2026-10-02-yaml-quoted'),
    ),
  ])
})

test('mục Liên quan có danh sách con thì không bị xoá, nội dung con còn nguyên', () => {
  const nested = { type: 'listItem', children: [para(text('[[Knowledge]] — hub.')), ul(li(text('Ghi chú con quan trọng.')))] }
  const out = run([h2('Liên quan'), ul(nested, li(text('[[Knowledge]] — hub khác.')))])
  assert.deepEqual(out, [
    h2('Liên quan'),
    ul({ type: 'listItem', children: [para(text('Knowledge'), text(' — hub.')), ul(li(text('Ghi chú con quan trọng.')))] }),
  ])
})
