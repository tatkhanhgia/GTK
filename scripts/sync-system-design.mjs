// Đồng bộ bản build tĩnh của web-learning-design-system vào public/assets/ của GTKBlog.
// Chạy lại khi cập nhật nguồn: node scripts/sync-system-design.mjs
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '..')
const defaultSource = path.resolve(repoRoot, '..', 'web-learning-design-system', 'public', 'assets')
const sourceDir = process.env.SYSTEM_DESIGN_ASSETS_DIR || defaultSource
const targetDir = path.join(repoRoot, 'public', 'assets')

if (!existsSync(sourceDir)) {
  console.error(`Không tìm thấy thư mục nguồn: ${sourceDir}`)
  process.exit(1)
}

mkdirSync(targetDir, { recursive: true })
cpSync(sourceDir, targetDir, { recursive: true, force: true })

const count = readdirSync(targetDir).length
console.log(`Đã đồng bộ ${count} tệp vào ${targetDir}`)
