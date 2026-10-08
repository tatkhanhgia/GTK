// Cổng dữ liệu duy nhất của site. Bài viết đọc thẳng từ vault Obsidian qua content
// collection `articles` (xem src/content.config.ts) — không backend/DB. Author/marquee
// vẫn lấy từ snapshot src/data cũ (chrome trang chủ). Chỉ chạy lúc build (Astro SSG).
import { readFileSync } from 'fs'
import path from 'path'
import { getCollection, render, type CollectionEntry } from 'astro:content'

// Đọc từ src/data (đã sync) theo gốc project — ổn định cả lúc build (module bị bundle vào dist).
const DATA = path.resolve(process.cwd(), 'src', 'data')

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

function read<T>(locale: Locale, file: string): T {
  return JSON.parse(readFileSync(path.join(DATA, locale, file), 'utf8')) as T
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
    category: d.topic ? { name: d.topic, slug: d.topic } : null,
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

export function getAuthor(locale: Locale): any {
  try {
    return read<any>(locale, 'author.json')
  } catch {
    return null
  }
}

export interface HomepageMarquee {
  eyebrow: string
  items: string[]
  durationSeconds: number
}

const MARQUEE_DEFAULTS: Record<Locale, Pick<HomepageMarquee, 'eyebrow' | 'items'>> = {
  vi: { eyebrow: 'Đang tập trung', items: ['AI thực chiến', 'Next.js và Payload', 'Sản phẩm số'] },
  en: { eyebrow: 'Now exploring', items: ['Practical AI', 'Next.js and Payload', 'Digital products'] },
}

// Port từ get-homepage-marquee.ts: dùng data author, fallback mặc định theo locale.
export function getHomepageMarquee(locale: Locale): HomepageMarquee | null {
  const defaults = MARQUEE_DEFAULTS[locale] ?? MARQUEE_DEFAULTS.vi
  const marquee = getAuthor(locale)?.homepageMarquee
  if (marquee?.enabled === false) return null

  const pick = (v: unknown): string | undefined =>
    typeof v === 'string' ? v : v && typeof v === 'object' ? (((v as any)[locale] ?? Object.values(v as any).find((x) => typeof x === 'string')) as string | undefined) : undefined

  const eyebrow = pick(marquee?.eyebrow)?.trim() || defaults.eyebrow
  const items = (Array.isArray(marquee?.items) ? marquee.items : [])
    .map((it: any) => pick(it?.label)?.trim())
    .filter((x: unknown): x is string => Boolean(x))
  const raw = marquee?.durationSeconds
  const durationSeconds = typeof raw === 'number' && Number.isFinite(raw) ? Math.min(Math.max(raw, 12), 180) : 48

  return { eyebrow, items: items.length > 0 ? items : defaults.items, durationSeconds }
}
