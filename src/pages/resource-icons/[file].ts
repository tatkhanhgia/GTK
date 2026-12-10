// Logo của các công cụ trên trang "Tài nguyên", phục vụ từ chính site (ảnh commit ở src/assets/resource-icons/).
// Cùng cổng với trang: note không qua cổng publish thì build không xuất ra logo nào. Chỉ xuất logo của
// công cụ đang có trong note, không xuất cả thư mục.
import type { APIRoute } from 'astro'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { getResourcePage } from '@/lib/snapshot'
import { ICON_DIR, iconOf } from '@/lib/resource-icons.mjs'

export async function getStaticPaths() {
  const page = await getResourcePage()
  if (!page) return []
  const files = new Set(page.list.categories.flatMap((c) => c.tools).flatMap((t) => iconOf(t.url)?.file ?? []))
  return [...files].map((file) => ({ params: { file } }))
}

export const GET: APIRoute = ({ params }) =>
  new Response(readFileSync(path.join(ICON_DIR, params.file!)), { headers: { 'Content-Type': 'image/png' } })
