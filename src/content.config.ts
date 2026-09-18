// Nguồn dữ liệu CMS: đọc thẳng file Markdown trong vault Obsidian (không backend/DB).
// Chỉ chạy lúc build (Astro SSG). Cổng publish: chỉ note có `publish: true` mới ra web.
import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'

const VAULT = '/Users/mac/Documents/Obsidian/GTK'

const cmsSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  created: z.coerce.date().optional(),
  topic: z.string().optional(),
  project: z.string().optional(),
  source: z.string().optional(),
  type: z.string().optional(),
  publish: z.boolean().default(false),
})

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: `${VAULT}/Knowledge` }),
  schema: cmsSchema,
})

export const collections = { articles }
