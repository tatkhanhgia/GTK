// Bản kê nội dung public của bản build: bài viết, tài nguyên, mục menu (và trang — hook
// contentManifest() trong src/lib/content-notify.mjs thêm sau khi build xong). Lúc deploy bản chính,
// scripts/discord-notify.mjs so bản này với bản đang chạy trên site để báo Discord cái gì mới.
// Chỉ chứa thông tin vốn đã public trên site.
import type { APIRoute } from 'astro'
import { getImage } from 'astro:assets'
import { entryToPost, getArticles, getResourcePage } from '@/lib/snapshot'
import { getNavLinks } from '@/lib/nav'
import { textOf } from '@/lib/resources'
import { MANIFEST_VERSION } from '@/lib/content-notify.mjs'

// Web Crypto (không node:crypto) để Vite không phải externalize module node khi build.
const sha = async (value: unknown) => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

const json = (value: unknown) =>
  new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json; charset=utf-8' } })

export const GET: APIRoute = async ({ site }) => {
  const abs = (p: string) => new URL(p, site).href
  const base = { version: MANIFEST_VERSION, site: new URL(site!).origin }

  // Build xem trước (GTK_INCLUDE_DRAFTS, cùng điều kiện tắt GA ở Analytics.astro): chỉ mang cờ nháp, không kê gì,
  // để bản kê không thành chỗ liệt kê bài nháp. Cờ này khiến bước báo Discord không báo và không lấy làm mốc.
  if (process.env.GTK_INCLUDE_DRAFTS) {
    return json({ ...base, drafts: true, articles: [], resources: [], menu: [], pages: [] })
  }

  const articles = await Promise.all((await getArticles()).map(async (entry) => {
    const post = entryToPost(entry)
    const slug = entry.id.normalize().split('/').map(encodeURIComponent).join('/')
    // Cùng ảnh xem trước với trang bài (JPEG 1200px, xem blog/[slug].astro): Discord không hiện SVG/WebP ổn định.
    const share = post.featuredImage?.meta
      ? await getImage({ src: post.featuredImage.meta, width: 1200, format: 'jpeg' })
      : null
    return {
      id: entry.id,
      title: post.title ?? entry.id,
      description: entry.data.seoDescription?.trim() || post.excerpt?.trim() || null,
      url: abs(`/vi/blog/${slug}/`),
      image: share ? abs(share.src) : null,
      published: post.publishedAt,
    }
  }))

  // Tài nguyên: id = tên công cụ; hash = những gì người xem thấy trên thẻ. Đổi hash = "tài nguyên cập nhật".
  // Cột "Lọc" (mã bộ câu hỏi) không hiện trên thẻ nên không tính.
  // Tên xuất hiện ở nhiều loại thì mọi lần xuất hiện đều kèm tên loại, để id không phụ thuộc thứ tự các loại.
  const page = await getResourcePage()
  const categories = page?.list.categories ?? []
  const key = (s: string) => s.normalize('NFC').toLowerCase()
  const nameCount = new Map<string, number>()
  for (const c of categories) for (const t of c.tools) nameCount.set(key(t.name), (nameCount.get(key(t.name)) ?? 0) + 1)
  const resources = await Promise.all(categories.flatMap((c) => c.tools.map(async (t) => {
    const id = nameCount.get(key(t.name))! > 1 ? `${key(t.name)} · ${key(c.name)}` : key(t.name)
    const visible = {
      category: c.name, name: t.name, url: t.url, desc: textOf(t.desc), note: textOf(t.note),
      labels: t.labels, detail: textOf(t.detail), usage: t.usage,
    }
    return {
      id,
      name: t.name,
      category: c.name,
      url: abs(`/vi/resources/#${encodeURIComponent(`loai-${c.id}`)}`),
      link: t.url,
      hash: await sha(visible),
    }
  })))

  const menu = (await getNavLinks('vi')).map((l) => ({ id: l.href, title: l.label, url: abs(`/vi${l.href}/`) }))

  return json({ ...base, drafts: false, articles, resources, menu, pages: [] })
}
