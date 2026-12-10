// Logo của các công cụ trên trang "Tài nguyên". Ảnh được tải sẵn bằng scripts/fetch-resource-icons.mjs
// và commit vào src/assets/resource-icons/, rồi phục vụ từ chính site (/resource-icons/<tên>.png):
// trình duyệt người xem không gọi tới trang của công cụ hay dịch vụ favicon nào, và build không cần mạng.
// Dùng chung cho script tải và cho lúc build trang, để hai bên đặt tên file giống nhau.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

export const ICON_DIR = path.resolve(process.cwd(), 'src/assets/resource-icons')
export const ICON_URL = '/resource-icons/'

/** Tên file logo của một link: tên miền, riêng github.com thêm owner và repo. */
export function iconFile(url) {
  const u = new URL(url)
  const host = u.hostname.replace(/^www\./, '')
  const parts = host === 'github.com' ? [host, ...u.pathname.split('/').filter(Boolean).slice(0, 2)] : [host]
  return `${parts.join('-').toLowerCase().replace(/[^a-z0-9.-]+/g, '-')}.png`
}

let sources
/** Logo đã commit của một link: { file, src, tile } ('dark' khi logo màu sáng cần ô tối); không có thì null. */
export function iconOf(url) {
  const file = iconFile(url)
  if (!existsSync(path.join(ICON_DIR, file))) return null
  sources ??= existsSync(path.join(ICON_DIR, 'sources.json')) ? JSON.parse(readFileSync(path.join(ICON_DIR, 'sources.json'), 'utf8')) : {}
  return { file, src: ICON_URL + file, tile: sources[file]?.tile === 'dark' ? 'dark' : 'light' }
}
