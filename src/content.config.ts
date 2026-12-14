// Nguồn dữ liệu CMS: đọc thẳng file Markdown trong vault Obsidian (không backend/DB).
// Chỉ chạy lúc build (Astro SSG). Cổng publish: chỉ note có `publish: true` mới ra web.
import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'
import { pathToFileURL } from 'node:url'
import { KNOWLEDGE_DIR, RESOURCES_DIR } from './lib/vault.mjs'

// Ảnh bìa bài viết: path TƯƠNG ĐỐI từ file note (vd: "anh-bia.png" khi ảnh nằm cạnh
// note, hoặc "ten-folder-note/anh.png"). Wikilink "[[anh-bia.png]]" cũng chấp nhận
// khi ảnh cùng thư mục với note (default attachments của Obsidian).
// `image` helper lấy từ schema context (cơ chế Astro 5 content layer).
const coverImage = (image: () => any) =>
  z.preprocess((v) => {
    if (typeof v === 'string') {
      const m = v.match(/^\[\[(.+?)(?:\|.*)?]\]$/)
      if (m) return m[1].trim()
    }
    return v
  }, image().optional())

const cmsSchema = (image: () => any) =>
  z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    // Bản ngắn cho Google và thẻ chia sẻ (tiêu đề ~48 ký tự vì site tự nối " — GTK Blog", mô tả ~155).
    // Bỏ trống thì dùng title/description; trong bài vẫn hiện title đầy đủ.
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    created: z.coerce.date().optional(),
    topic: z.string().optional(),
    project: z.string().optional(),
    source: z.string().optional(),
    type: z.string().optional(),
    publish: z.boolean().default(false),
    image: coverImage(image),
    imageAlt: z.string().optional(),
  })

const articles = defineCollection({
  // URL file:// thay vì path thô: Astro resolve base bằng new URL(), nên "D:\\..." trên Windows bị hiểu thành scheme "d:".
  loader: glob({ pattern: '**/*.md', base: pathToFileURL(KNOWLEDGE_DIR) }),
  schema: ({ image }) => cmsSchema(image),
})

// Note Resources/ (danh sách link) cho trang "Tài nguyên". Cùng cổng publish với bài viết:
// getResourcePage() trong snapshot.ts chỉ cho ra web note publish: true (hoặc slug trong GTK_INCLUDE_DRAFTS).
const resources = defineCollection({
  loader: glob({ pattern: '*.md', base: pathToFileURL(RESOURCES_DIR) }),
  schema: ({ image }) => cmsSchema(image),
})

export const collections = { articles, resources }
