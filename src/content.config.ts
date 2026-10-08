// Nguồn dữ liệu CMS: đọc thẳng file Markdown trong vault Obsidian (không backend/DB).
// Chỉ chạy lúc build (Astro SSG). Cổng publish: chỉ note có `publish: true` mới ra web.
import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'

const VAULT = '/Users/mac/Documents/Obsidian/GTK'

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
  loader: glob({ pattern: '**/*.md', base: `${VAULT}/Knowledge` }),
  schema: ({ image }) => cmsSchema(image),
})

export const collections = { articles }
