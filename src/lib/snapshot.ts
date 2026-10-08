// Cổng dữ liệu duy nhất của site. Bài viết đọc thẳng từ vault Obsidian qua content
// collection `articles` (xem src/content.config.ts) — không backend/DB. Chỉ chạy lúc build (Astro SSG).
import { getCollection, render, type CollectionEntry } from 'astro:content'
import { topicLabel } from './topics'

export type Locale = 'vi' | 'en'

export interface MediaRef {
  url: string
  filename: string
  alt: string | null
  width: number | null
  height: number | null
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
        }
      : null,
    category: d.topic ? { name: topicLabel(d.topic), slug: d.topic } : null,
    tags: [],
    author: { name: AUTHOR_NAME },
    publishedAt: d.created ? new Date(d.created).toISOString() : null,
    readingTime: readingTimeOf(entry.body),
  }
}

// Bài đã publish, mới nhất trước.
export async function getArticles(): Promise<ArticleEntry[]> {
  const entries = await getCollection('articles', ({ data }) => data.publish === true)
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
