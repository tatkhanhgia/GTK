// Cổng dữ liệu duy nhất của site. Bài viết đọc thẳng từ vault Obsidian qua content
// collection `articles` (xem src/content.config.ts) — không backend/DB. Chỉ chạy lúc build (Astro SSG).
import { getCollection, render, type CollectionEntry } from 'astro:content'
import type { ImageMetadata } from 'astro'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { topicLabel } from './topics'
import { KNOWLEDGE_DIR, RESOURCES_DIR } from './vault.mjs'
import { inlineSvg } from './remark-inline-diagrams.mjs'

export type Locale = 'vi' | 'en'

export interface MediaRef {
  url: string
  filename: string
  alt: string | null
  width: number | null
  height: number | null
  /** Ảnh bìa dạng SVG nhúng thẳng (đã theo theme của trang); null thì dùng `url` như ảnh thường. */
  svg?: string | null
  /** Ảnh gốc đã qua astro:assets, để <Image> sinh nhiều cỡ WebP cho từng vị trí hiển thị. */
  meta?: ImageMetadata | null
}

export interface Post {
  id: string
  title: string | null
  slug: string | null
  excerpt: string | null
  content: any
  featuredImage: MediaRef | null
  category: { name: string | null; slug: string | null } | null
  tags: string[]
  author: { name: string | null } | null
  publishedAt: string | null
  readingTime: number | null
}

// ── Bài viết: nguồn = vault Obsidian ────────────────────────────────────────
// Vault hiện tiếng Việt; hai locale tạm đọc CÙNG nguồn (residual: chưa có bản dịch).
// Tên tác giả hiển thị: blog cá nhân, luôn là GTK (field `source` trong note chỉ là máy ghi note).
const AUTHOR_NAME = 'GTK'

export type ArticleEntry = CollectionEntry<'articles'>

function readingTimeOf(body: string | undefined): number | null {
  if (!body) return null
  const words = body.trim().split(/\s+/).filter(Boolean).length
  return words > 0 ? Math.max(1, Math.round(words / 200)) : null
}

// Ảnh bìa do scripts/make-diagrams.py sinh (data-diagram="cover") được nhúng thẳng vào trang để
// ăn màu theo theme. Đọc lại dòng `image:` trong note vì schema đã đổi nó thành ảnh đã xử lý.
function coverSvg(id: string, alt: string | null): string | null {
  try {
    const note = readFileSync(path.join(KNOWLEDGE_DIR, `${id}.md`), 'utf8')
    const m = note.match(/^image:\s*["']?(?:\[\[)?([^\]"'|\n]+?)(?:\|[^\]\n]*)?(?:\]\])?["']?\s*$/m)
    if (!m || !/\.svg$/i.test(m[1])) return null
    const file = path.resolve(KNOWLEDGE_DIR, m[1].trim())
    if (!existsSync(file)) return null
    const svg = readFileSync(file, 'utf8')
    return /<svg\b[^>]*\bdata-diagram="cover"/.test(svg) ? inlineSvg(svg, alt ?? '', `cover-${id}`) : null
  } catch {
    return null
  }
}

export function entryToPost(entry: ArticleEntry): Post {
  const d = entry.data
  return {
    id: entry.id,
    title: d.title ?? entry.id,
    slug: entry.id,
    excerpt: d.description ?? null,
    content: null, // Markdown render qua render(entry) tại trang bài, không nhồi vào đây.
    // Ảnh bìa từ frontmatter vault (image/imageAlt). Thiếu -> null, BlogCard tự hiện
    // placeholder sổ tay sẵn có.
    featuredImage: d.image
      ? {
          url: d.image.src,
          width: d.image.width,
          height: d.image.height,
          alt: d.imageAlt ?? null,
          svg: coverSvg(entry.id, d.imageAlt ?? null),
          meta: d.image,
        }
      : null,
    category: d.topic ? { name: topicLabel(d.topic), slug: d.topic } : null,
    tags: [],
    author: { name: AUTHOR_NAME },
    publishedAt: d.created ? new Date(d.created).toISOString() : null,
    readingTime: readingTimeOf(entry.body),
  }
}

// Bài đã publish, mới nhất trước. GTK_INCLUDE_DRAFTS=<slug,slug> (chỉ cho build preview) nạp
// thêm đúng các note publish: false được liệt kê, để xem thử trước khi bật publish trong vault.
const DRAFT_SLUGS = new Set((process.env.GTK_INCLUDE_DRAFTS ?? '').split(',').map((s) => s.trim()).filter(Boolean))

export async function getArticles(): Promise<ArticleEntry[]> {
  const entries = await getCollection('articles', ({ id, data }) => data.publish === true || DRAFT_SLUGS.has(id))
  return entries.sort((a, b) => (b.data.created?.valueOf() ?? 0) - (a.data.created?.valueOf() ?? 0))
}

export async function getPosts(_locale: Locale): Promise<Post[]> {
  return (await getArticles()).map(entryToPost)
}

export async function getArticleEntry(slug: string): Promise<ArticleEntry | undefined> {
  return (await getArticles()).find((e) => e.id === slug)
}

export async function getPost(locale: Locale, slug: string): Promise<Post | undefined> {
  const entry = await getArticleEntry(slug)
  return entry ? entryToPost(entry) : undefined
}

export { render }

// ── Trang "Tài nguyên": nguồn = note trong vault Resources/ ─────────────────
// Hai bản của cùng danh sách link, để so sánh trên preview: bản tách (chỉ phần công khai) và
// nguyên note gốc. Cùng cổng publish với bài viết: chỉ note publish: true, hoặc slug được liệt kê
// trong GTK_INCLUDE_DRAFTS (build preview). Bản hiện được đầu tiên nằm ở /<locale>/resources/,
// bản còn lại ở /<locale>/resources/<path>/. Không bản nào hiện được thì trang và mục menu đều không có.
export type ResourceEntry = CollectionEntry<'resources'>

export const RESOURCE_VARIANTS = [
  { slug: '2026-12-10-tai-nguyen', path: 'tach', label: 'Bản tách', hint: 'chỉ phần link công khai' },
  { slug: '2026-11-06-kho-resource-tham-khao', path: 'full', label: 'Nguyên note', hint: 'note gốc trong vault, giữ nguyên' },
] as const

export interface ResourcePage {
  /** undefined = trang chính /resources/; còn lại là đoạn URL con. */
  path: string | undefined
  slug: string
  label: string
  hint: string
  entry: ResourceEntry
}

export async function getResourcePages(): Promise<ResourcePage[]> {
  // Vault không có thư mục Resources/ (vd máy khác): không có trang, và tránh Astro cảnh báo collection rỗng ở mọi trang.
  if (!existsSync(RESOURCES_DIR)) return []
  const entries = await getCollection('resources', ({ id, data }) => data.publish === true || DRAFT_SLUGS.has(id))
  return RESOURCE_VARIANTS.flatMap((v) => {
    const entry = entries.find((e) => e.id === v.slug)
    return entry ? [{ ...v, path: v.path as string | undefined, entry }] : []
  }).map((p, i) => ({ ...p, path: i === 0 ? undefined : p.path }))
}
