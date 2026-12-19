// Bước báo Discord của `npm run deploy`, chạy đúng script thật (node scripts/discord-notify.mjs prepare|send)
// trong một thư mục tạm có dist/content-manifest.json, với một server local đóng vai site đang chạy (phục vụ bản
// kê cũ) và vai Discord (nhận webhook). Không gọi Discord thật. Hợp đồng: đúng một tin với payload chính xác;
// build nháp hoặc site chưa có bản kê thì không gửi; Discord lỗi không làm hỏng deploy (thoát 0); webhook không
// bao giờ lộ ra log.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SCRIPT = path.join(ROOT, 'scripts/discord-notify.mjs')
// Chuỗi đánh dấu giả, không phải secret thật: chỉ gửi tới server mock local. ggignore
const FAKE_TOKEN = 'fake-test-token' // ggignore

// Server local: GET /content-manifest.json trả bản kê "đang chạy"; POST /api/webhooks/... ghi lại tin nhắn.
let live = null
let webhookStatus = 204
const received = []
const server = createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/content-manifest.json')) {
    if (!live) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify(live))
  }
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    received.push({ method: req.method, url: req.url, type: req.headers['content-type'], body: JSON.parse(body) })
    res.writeHead(webhookStatus).end()
  })
})
// Nghe cả IPv4 lẫn IPv6 để địa chỉ [::ffff:127.0.0.1] (http, không thuộc danh sách máy local) cũng tới được đây.
await new Promise((r) => server.listen(0, '::', r))
const origin = `http://127.0.0.1:${server.address().port}`
test.after(() => server.close())

const manifest = (parts) => ({ version: 1, site: origin, drafts: false, articles: [], resources: [], menu: [], pages: [], ...parts })
const BASE = manifest({
  articles: [{ id: 'bai-cu', title: 'Bài cũ', description: null, url: `${origin}/vi/blog/bai-cu/`, image: null, published: null }],
  resources: [{ id: 'sua', name: 'Sửa', category: 'Thiết kế', url: `${origin}/vi/resources/#loai-thiet-ke`, link: 'https://sua.example/', hash: 'cu' }],
  menu: [{ id: '/blog', title: 'Blog', url: `${origin}/vi/blog/` }],
  pages: [{ id: '/blog/', title: 'Blog', url: `${origin}/vi/blog/` }],
})
const NEXT = manifest({
  articles: [
    { id: 'bai-moi', title: 'Bài mới', description: 'Mô tả bài mới.', url: `${origin}/vi/blog/bai-moi/`, image: `${origin}/_astro/bia.jpeg`, published: null },
    { id: 'bai-cu', title: 'Bài cũ đã sửa', description: null, url: `${origin}/vi/blog/bai-cu/`, image: null, published: null },
  ],
  resources: [
    { id: 'sua', name: 'Sửa', category: 'Thiết kế', url: `${origin}/vi/resources/#loai-thiet-ke`, link: 'https://sua.example/', hash: 'moi' },
    { id: 'moi [1]', name: 'Mới [1]', category: 'Thiết kế', url: `${origin}/vi/resources/#loai-thiet-ke`, link: 'https://moi.example/', hash: 'h' },
  ],
  menu: [{ id: '/blog', title: 'Blog', url: `${origin}/vi/blog/` }, { id: '/resources', title: 'Tài nguyên', url: `${origin}/vi/resources/` }],
  pages: [{ id: '/blog/', title: 'Blog', url: `${origin}/vi/blog/` }, { id: '/resources/', title: 'Tài nguyên', url: `${origin}/vi/resources/` }],
})

/** Thư mục giống gốc repo lúc deploy: dist/content-manifest.json và (tuỳ chọn) .env. */
function project(next, dotenv) {
  const dir = mkdtempSync(path.join(tmpdir(), 'discord-notify-'))
  mkdirSync(path.join(dir, 'dist'))
  writeFileSync(path.join(dir, 'dist/content-manifest.json'), JSON.stringify(next))
  if (dotenv !== undefined) writeFileSync(path.join(dir, '.env'), dotenv)
  test.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const webhook = `${origin}/api/webhooks/123/${FAKE_TOKEN}`
// Tiến trình con chạy bất đồng bộ: server giả nằm trong chính tiến trình test, chặn event loop thì nó không trả lời được.
const run = (dir, env, cmd) => new Promise((resolve) => {
  execFile(process.execPath, [SCRIPT, cmd], { cwd: dir, env }, (err, stdout, stderr) =>
    resolve({ status: err ? err.code : 0, log: stdout + stderr }))
})
/** Chạy như npm: prepare, (wrangler deploy), send. Trả exit code và log của cả hai bước. */
async function deploy(dir, env = {}) {
  const base = { ...process.env, ...env }
  if (!('DISCORD_WEBHOOK_URL' in env)) delete base.DISCORD_WEBHOOK_URL
  return [await run(dir, base, 'prepare'), await run(dir, base, 'send')]
}

test('có nội dung mới: đúng một tin với payload chính xác gửi tới webhook lấy từ .env; log không lộ webhook', async () => {
  live = BASE
  received.length = 0
  const dir = project(NEXT, `# Discord\nDISCORD_WEBHOOK_URL="${webhook}"\n`)
  const steps = await deploy(dir)
  assert.deepEqual(steps.map((s) => s.status), [0, 0])
  assert.deepEqual(received, [{
    method: 'POST',
    url: `/api/webhooks/123/${FAKE_TOKEN}`,
    type: 'application/json',
    body: {
      content: '**GTK Blog vừa cập nhật** — 1 bài viết mới · 1 tài nguyên mới · 1 tài nguyên cập nhật · 1 trang/mục menu mới',
      embeds: [
        { title: 'Bài mới', url: `${origin}/vi/blog/bai-moi/`, description: 'Mô tả bài mới.', image: { url: `${origin}/_astro/bia.jpeg` }, color: 0x2f6fde },
        { title: 'Tài nguyên mới (1)', description: `• [Mới \\[1\\]](${origin}/vi/resources/#loai-thiet-ke) — Thiết kế`, color: 0x2f6fde },
        { title: 'Tài nguyên cập nhật (1)', description: `• [Sửa](${origin}/vi/resources/#loai-thiet-ke) — Thiết kế`, color: 0x2f6fde },
        { title: 'Trang / mục menu mới (1)', description: `• [Tài nguyên](${origin}/vi/resources/) — mục menu`, color: 0x2f6fde },
      ],
      allowed_mentions: { parse: [] },
    },
  }])
  for (const s of steps) assert.equal(s.log.includes(FAKE_TOKEN), false)
  // Tin đã gửi thì không còn tin chờ: chạy lại send không gửi lần hai.
  await run(dir, { ...process.env, DISCORD_WEBHOOK_URL: webhook }, 'send')
  assert.equal(received.length, 1)
})

test('Discord lỗi hoặc không kết nối được: deploy vẫn thoát 0, có cảnh báo, không lộ webhook', async () => {
  live = BASE
  // Cổng vừa mở rồi đóng: chắc chắn không ai nghe.
  const probe = createServer()
  await new Promise((r) => probe.listen(0, '127.0.0.1', r))
  const closedPort = probe.address().port
  await new Promise((r) => probe.close(r))
  for (const [name, url, expect] of [
    ['HTTP 500', webhook, /HTTP 500/],
    ['cổng đóng', `http://127.0.0.1:${closedPort}/api/webhooks/1/${FAKE_TOKEN}`, /ECONNREFUSED/],
  ]) {
    webhookStatus = 500
    received.length = 0
    const steps = await deploy(project(NEXT), { DISCORD_WEBHOOK_URL: url })
    assert.deepEqual(steps.map((s) => s.status), [0, 0], name)
    assert.match(steps[1].log, expect, name)
    assert.match(steps[1].log, /deploy vẫn thành công/, name)
    for (const s of steps) assert.equal(s.log.includes(FAKE_TOKEN), false, name)
  }
  webhookStatus = 204
})

test('không gửi gì khi: build nháp (preview), site chưa có bản kê (lần đầu), chưa cấu hình webhook, không có gì mới', async () => {
  for (const [name, baseline, next, env] of [
    ['build nháp', BASE, { ...NEXT, drafts: true }, { DISCORD_WEBHOOK_URL: webhook }],
    ['site chưa có bản kê', null, NEXT, { DISCORD_WEBHOOK_URL: webhook }],
    ['chưa cấu hình webhook', BASE, NEXT, {}],
    // http tới một địa chỉ thật sự đến được server giả, nhưng không thuộc danh sách localhost: phải bị từ chối.
    ['webhook http không phải localhost', BASE, NEXT, { DISCORD_WEBHOOK_URL: `http://[::ffff:127.0.0.1]:${server.address().port}/api/webhooks/1/${FAKE_TOKEN}` }],
    ['không có gì mới', BASE, BASE, { DISCORD_WEBHOOK_URL: webhook }],
  ]) {
    live = baseline
    received.length = 0
    const dir = project(next)
    const steps = await deploy(dir, env)
    assert.deepEqual(steps.map((s) => s.status), [0, 0], name)
    assert.deepEqual(received, [], name)
    assert.equal(existsSync(path.join(dir, 'node_modules/.cache/gtk-discord-notify/pending.json')), false, name)
    for (const s of steps) assert.equal(s.log.includes(FAKE_TOKEN), false, name)
  }
})

test('lệnh deploy: báo Discord chỉ sau khi wrangler deploy thành công, danh sách domain bản chính giữ nguyên', () => {
  // Kiểm tĩnh (lint) chuỗi lệnh trong package.json: `&&` đảm bảo send chỉ chạy khi wrangler thoát 0.
  const deployCmd = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.deploy
  assert.deepEqual(deployCmd.split(' && '), [
    'npm run build',
    'node scripts/discord-notify.mjs prepare',
    'wrangler deploy --domain gtk.ai.vn --domain www.gtk.ai.vn --domain tkgia.tech --domain www.tkgia.tech',
    'node scripts/discord-notify.mjs send',
  ])
})
