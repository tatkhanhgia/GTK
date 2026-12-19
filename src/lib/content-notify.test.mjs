// Quy tắc báo Discord (sir chọn 2026-12-20), kiểm trên hai bản kê viết tay: bản đang chạy (live) và bản build
// sắp deploy (next). Báo bài mới, tài nguyên mới hoặc đổi nội dung hiển thị, trang/mục menu mới; không báo bài
// đã có mà sửa, không báo mục bị gỡ; không có mốc tin được thì không báo gì. Kèm giới hạn một tin nhắn Discord.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDiscordMessage, diffManifests } from './content-notify.mjs'

const S = 'https://gtk.ai.vn'
const article = (id, title = id) => ({ id, title, description: `Mô tả ${id}`, url: `${S}/vi/blog/${id}/`, image: null, published: null })
const resource = (name, hash, category = 'Loại') => ({ id: name.toLowerCase(), name, category, url: `${S}/vi/resources/#loai-x`, link: 'https://x.example/', hash })
const menuItem = (id, title) => ({ id, title, url: `${S}/vi${id}/` })
const page = (id, title) => ({ id, title, url: `${S}/vi${id}` })
const manifest = (parts) => ({ version: 1, site: S, drafts: false, articles: [], resources: [], menu: [], pages: [], ...parts })

test('bài viết: bài mới được báo; bài đã có mà đổi tiêu đề/mô tả không báo; bài bị gỡ không báo', () => {
  const live = manifest({ articles: [article('a-cu', 'Tiêu đề cũ'), article('b-se-go')] })
  const next = manifest({ articles: [{ ...article('a-cu', 'Tiêu đề đã sửa'), description: 'Mô tả đã sửa' }, article('c-moi')] })
  const d = diffManifests(live, next)
  assert.equal(d.status, 'ok')
  assert.deepEqual(d.articles.map((a) => a.id), ['c-moi'])
})

test('tài nguyên: mới và đổi nội dung hiển thị (hash khác) được báo riêng; không đổi hoặc bị gỡ thì không', () => {
  const live = manifest({ resources: [resource('Giu', 'h1'), resource('Doi', 'h2'), resource('Go', 'h3')] })
  const next = manifest({ resources: [resource('Giu', 'h1'), resource('Doi', 'h2-moi'), resource('Moi', 'h4')] })
  const d = diffManifests(live, next)
  assert.deepEqual(d.resourcesNew.map((r) => r.name), ['Moi'])
  assert.deepEqual(d.resourcesUpdated.map((r) => r.name), ['Doi'])
})

test('trang và menu: mục menu mới gộp với trang nó trỏ tới thành một tin; trang mới ngoài menu báo riêng; mục bị gỡ không báo', () => {
  const live = manifest({
    menu: [menuItem('/blog', 'Blog'), menuItem('/cu', 'Cũ')],
    pages: [page('/', 'Trang chủ'), page('/blog/', 'Blog'), page('/cu/', 'Cũ')],
  })
  const next = manifest({
    menu: [menuItem('/blog', 'Blog'), menuItem('/resources', 'Tài nguyên')],
    pages: [page('/', 'Trang chủ'), page('/blog/', 'Blog'), page('/resources/', 'Tài nguyên — trang'), page('/gioi-thieu/', 'Giới thiệu')],
  })
  assert.deepEqual(diffManifests(live, next).pages, [
    { id: '/resources', title: 'Tài nguyên', url: `${S}/vi/resources/`, menu: true },
    { id: '/gioi-thieu/', title: 'Giới thiệu', url: `${S}/vi/gioi-thieu/`, menu: false },
  ])
})

test('không có mốc tin được thì không báo gì: site chưa có bản kê, mốc là build nháp, build mới là build nháp, khác phiên bản', () => {
  const published = manifest({ articles: [article('x')] })
  const withNew = manifest({ articles: [article('x'), article('y')], menu: [menuItem('/moi', 'Mới')] })
  const cases = [
    ['no-baseline', null, withNew],
    // Bản preview (GTK_INCLUDE_DRAFTS) lỡ lên site: nháp "y" trong đó không được làm mốc, nếu không lúc
    // publish thật bài "y" sẽ bị coi là đã có và mất thông báo.
    ['untrusted-baseline', { ...withNew, drafts: true }, withNew],
    ['draft-build', published, { ...withNew, drafts: true }],
    ['version-mismatch', { ...published, version: 0 }, withNew],
  ]
  for (const [status, live, next] of cases) {
    const d = diffManifests(live, next)
    assert.deepEqual([d.status, d.articles, d.resourcesNew, d.resourcesUpdated, d.pages], [status, [], [], [], []], status)
    assert.equal(buildDiscordMessage(d), null, status)
  }
})

test('một tin nhắn trong giới hạn Discord dù có rất nhiều mục, và không mục nào biến mất lặng lẽ', () => {
  // Giới hạn webhook của Discord (docs: Execute Webhook / Embed Limits).
  const LIMIT = { content: 2000, embeds: 10, title: 256, description: 4096, total: 6000 }
  const long = 'Rất dài '.repeat(80)
  const live = manifest({ resources: Array.from({ length: 60 }, (_, i) => resource(`Sua${i}`, 'cu')) })
  const next = manifest({
    articles: Array.from({ length: 15 }, (_, i) => ({ ...article(`bai-${i}`, `${long}${i}`), description: long, image: `${S}/_astro/b${i}.jpeg` })),
    resources: [
      ...Array.from({ length: 60 }, (_, i) => resource(`Sua${i}`, 'moi', long)),
      ...Array.from({ length: 60 }, (_, i) => resource(`Moi${i}`, 'h', long)),
    ],
    pages: Array.from({ length: 5 }, (_, i) => page(`/p${i}/`, `Trang ${i}`)),
  })
  const msg = buildDiscordMessage(diffManifests(live, next))
  assert.ok(msg.content.length <= LIMIT.content)
  assert.ok(msg.embeds.length <= LIMIT.embeds)
  for (const e of msg.embeds) {
    assert.ok(e.title.length <= LIMIT.title)
    assert.ok((e.description ?? '').length <= LIMIT.description)
  }
  assert.ok(msg.embeds.reduce((n, e) => n + e.title.length + (e.description ?? '').length, 0) <= LIMIT.total)
  assert.deepEqual(msg.allowed_mentions, { parse: [] })

  // Mỗi mục hoặc hiện ra (embed riêng / dòng có link) hoặc được đếm trong "… và N mục khác".
  const shown = (e) => (e.description ?? '').split('\n').filter((l) => l.startsWith('• ')).length
  const hidden = (e) => Number((e.description ?? '').match(/… và (\d+) mục khác$/)?.[1] ?? 0)
  const group = (name) => msg.embeds.find((e) => e.title.startsWith(name))
  const articleEmbeds = msg.embeds.filter((e) => e.image)
  const otherArticles = group('Bài viết mới khác')
  assert.equal(articleEmbeds.length + shown(otherArticles) + hidden(otherArticles), 15)
  for (const [name, total] of [['Tài nguyên mới (', 60], ['Tài nguyên cập nhật (', 60], ['Trang / mục menu mới (', 5]]) {
    const e = group(name)
    assert.equal(e.title, `${name}${total})`)
    assert.equal(shown(e) + hidden(e), total, name)
  }
})
