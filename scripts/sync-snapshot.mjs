// Kéo snapshot mới nhất từ repo GTK vào app này (data JSON + media tĩnh).
// Chạy trước dev/build. App public KHÔNG chạm Payload/DB — chỉ đọc snapshot.
import { promises as fs } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const APP = path.resolve(HERE, '..')
const SRC = path.resolve(APP, '..', 'GTK', 'snapshot')
const DATA_OUT = path.join(APP, 'src', 'data')
const MEDIA_OUT = path.join(APP, 'public', 'media')

async function exists(p) {
  try { await fs.access(p); return true } catch { return false }
}

if (!(await exists(SRC))) {
  console.error(`[sync] Không thấy snapshot ở ${SRC}. Chạy \`npm run export:snapshot\` trong repo GTK trước.`)
  process.exit(1)
}

await fs.rm(DATA_OUT, { recursive: true, force: true })
await fs.mkdir(DATA_OUT, { recursive: true })
await fs.rm(MEDIA_OUT, { recursive: true, force: true })
await fs.mkdir(MEDIA_OUT, { recursive: true })

for (const locale of ['vi', 'en']) {
  const from = path.join(SRC, locale)
  const to = path.join(DATA_OUT, locale)
  await fs.mkdir(to, { recursive: true })
  for (const f of await fs.readdir(from)) {
    await fs.copyFile(path.join(from, f), path.join(to, f))
  }
}
await fs.copyFile(path.join(SRC, 'manifest.json'), path.join(DATA_OUT, 'manifest.json'))

const mediaSrc = path.join(SRC, 'media')
let mediaCount = 0
if (await exists(mediaSrc)) {
  for (const f of await fs.readdir(mediaSrc)) {
    await fs.copyFile(path.join(mediaSrc, f), path.join(MEDIA_OUT, f))
    mediaCount++
  }
}

console.log(`[sync] snapshot -> src/data (vi,en) + public/media (${mediaCount} file)`)
