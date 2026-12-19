// Bước báo Discord của `npm run deploy`, chạy đúng script thật (node scripts/discord-notify.mjs <lệnh deploy>)
// trong một thư mục tạm có dist/content-manifest.json, với một server local đóng vai site đang chạy (phục vụ bản
// kê cũ) và vai Discord (nhận webhook). Lệnh deploy là một tiến trình node giả thay wrangler: ghi file `deployed`
// rồi thoát với mã FAKE_DEPLOY_EXIT. Không gọi Discord thật, không deploy thật. Hợp đồng: đúng một tin với payload
// chính xác, gửi sau khi lệnh deploy thoát 0; deploy lỗi thì không gửi và giữ exit code; build nháp hoặc site chưa
// có bản kê thì không gửi; phần báo Discord lỗi không chặn hay làm hỏng deploy; webhook không bao giờ lộ ra log.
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
let currentDir = null // thư mục đang deploy: biết tin tới lúc lệnh deploy đã chạy xong hay chưa
const server = createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/content-manifest.json')) {
    if (!live) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify(live))
  }
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    received.push({
      method: req.method, url: req.url, type: req.headers['content-type'], body: JSON.parse(body),
      afterDeploy: existsSync(path.join(currentDir, 'deployed')),
    })
    // Webhook "chuyển hướng": 307 giữ nguyên POST sang một địa chỉ khác.
    if (req.url.startsWith('/redirect/')) return res.writeHead(307, { Location: `${origin}/api/webhooks/9/followed` }).end()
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

/** Thư mục giống gốc repo lúc deploy: dist/content-manifest.json (object hoặc chữ thô) và (tuỳ chọn) .env. */
function project(next, dotenv) {
  const dir = mkdtempSync(path.join(tmpdir(), 'discord-notify-'))
  mkdirSync(path.join(dir, 'dist'))
  writeFileSync(path.join(dir, 'dist/content-manifest.json'), typeof next === 'string' ? next : JSON.stringify(next))
  if (dotenv !== undefined) writeFileSync(path.join(dir, '.env'), dotenv)
  test.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const webhook = `${origin}/api/webhooks/123/${FAKE_TOKEN}`
// Lệnh deploy giả thay `wrangler deploy …`: ghi lại tham số nhận được vào file `deployed`, thoát với FAKE_DEPLOY_EXIT.
const FAKE_DEPLOY = [process.execPath, '-e',
  "require('fs').writeFileSync('deployed', process.argv.slice(1).join(' ')); process.exit(Number(process.env.FAKE_DEPLOY_EXIT || 0))",
  'deploy', '--domain', 'gtk.ai.vn']
/**
 * Chạy như `npm run deploy` sau bước build: node scripts/discord-notify.mjs <lệnh deploy>. Tiến trình con chạy bất
 * đồng bộ: server giả nằm trong chính tiến trình test, chặn event loop thì nó không trả lời được.
 */
function deploy(dir, env = {}) {
  const base = { ...process.env, ...env }
  if (!('DISCORD_WEBHOOK_URL' in env)) delete base.DISCORD_WEBHOOK_URL
  currentDir = dir
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, ...FAKE_DEPLOY], { cwd: dir, env: base }, (err, stdout, stderr) => resolve({
      status: err ? err.code : 0,
      log: stdout + stderr,
      deployed: existsSync(path.join(dir, 'deployed')) ? readFileSync(path.join(dir, 'deployed'), 'utf8') : null,
    }))
  })
}

test('có nội dung mới: deploy chạy rồi mới gửi đúng một tin với payload chính xác tới webhook lấy từ .env; log không lộ webhook', async () => {
  live = BASE
  received.length = 0
  const dir = project(NEXT, `# Discord\nDISCORD_WEBHOOK_URL="${webhook}"\n`)
  const r = await deploy(dir)
  assert.equal(r.status, 0)
  assert.equal(r.deployed, 'deploy --domain gtk.ai.vn')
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
    afterDeploy: true,
  }])
  assert.equal(r.log.includes(FAKE_TOKEN), false)
})

test('lệnh deploy lỗi: không gửi gì và giữ nguyên exit code của deploy', async () => {
  live = BASE
  received.length = 0
  const r = await deploy(project(NEXT), { DISCORD_WEBHOOK_URL: webhook, FAKE_DEPLOY_EXIT: '3' })
  assert.equal(r.status, 3)
  assert.equal(r.deployed, 'deploy --domain gtk.ai.vn')
  assert.deepEqual(received, [])
})

test('Discord lỗi, không kết nối được hoặc chuyển hướng: deploy vẫn thoát 0, có cảnh báo, không theo chuyển hướng, không lộ webhook', async () => {
  live = BASE
  // Cổng vừa mở rồi đóng: chắc chắn không ai nghe.
  const probe = createServer()
  await new Promise((r) => probe.listen(0, '127.0.0.1', r))
  const closedPort = probe.address().port
  await new Promise((r) => probe.close(r))
  for (const [name, url, expect, posts] of [
    ['HTTP 500', webhook, /HTTP 500/, [`/api/webhooks/123/${FAKE_TOKEN}`]],
    ['cổng đóng', `http://127.0.0.1:${closedPort}/api/webhooks/1/${FAKE_TOKEN}`, /ECONNREFUSED/, []],
    // 307 sang chỗ khác: chỉ có đúng một POST tới URL đã cấu hình, không có POST thứ hai tới đích chuyển hướng.
    ['chuyển hướng 307', `${origin}/redirect/api/webhooks/1/${FAKE_TOKEN}`, /Discord không nhận tin/, [`/redirect/api/webhooks/1/${FAKE_TOKEN}`]],
  ]) {
    webhookStatus = 500
    received.length = 0
    const r = await deploy(project(NEXT), { DISCORD_WEBHOOK_URL: url })
    assert.equal(r.status, 0, name)
    assert.equal(r.deployed, 'deploy --domain gtk.ai.vn', name)
    assert.deepEqual(received.map((x) => x.url), posts, name)
    assert.match(r.log, expect, name)
    assert.match(r.log, /deploy vẫn thành công/, name)
    assert.equal(r.log.includes(FAKE_TOKEN), false, name)
  }
  webhookStatus = 204
})

test('không gửi gì nhưng vẫn deploy khi: build nháp, site chưa có bản kê (lần đầu), chưa cấu hình webhook, webhook http lạ, bản kê hỏng, không có gì mới', async () => {
  for (const [name, baseline, next, env] of [
    ['build nháp', BASE, { ...NEXT, drafts: true }, { DISCORD_WEBHOOK_URL: webhook }],
    ['site chưa có bản kê', null, NEXT, { DISCORD_WEBHOOK_URL: webhook }],
    ['chưa cấu hình webhook', BASE, NEXT, {}],
    // http tới một địa chỉ thật sự đến được server giả, nhưng không thuộc danh sách localhost: phải bị từ chối.
    ['webhook http không phải localhost', BASE, NEXT, { DISCORD_WEBHOOK_URL: `http://[::ffff:127.0.0.1]:${server.address().port}/api/webhooks/1/${FAKE_TOKEN}` }],
    // dist/content-manifest.json không phải JSON: lỗi bất ngờ chỉ thành một dòng cảnh báo, không in stack.
    ['bản kê trong dist hỏng', BASE, '{ hỏng', { DISCORD_WEBHOOK_URL: webhook }],
    ['không có gì mới', BASE, BASE, { DISCORD_WEBHOOK_URL: webhook }],
  ]) {
    live = baseline
    received.length = 0
    const r = await deploy(project(next), env)
    assert.equal(r.status, 0, name)
    assert.equal(r.deployed, 'deploy --domain gtk.ai.vn', name)
    assert.deepEqual(received, [], name)
    assert.equal(r.log.includes(FAKE_TOKEN), false, name)
    const lines = r.log.split('\n').filter(Boolean)
    assert.ok(lines.length >= 1 && lines.every((l) => l.startsWith('[discord] ')), `${name}: ${r.log}`)
  }
})

test('lệnh deploy: script báo Discord bọc đúng wrangler deploy bản chính, danh sách domain giữ nguyên', () => {
  // Kiểm tĩnh (lint) chuỗi lệnh trong package.json; hành vi bọc lệnh đã kiểm ở các test trên.
  const deployCmd = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.deploy
  assert.deepEqual(deployCmd.split(' && '), [
    'npm run build',
    'node scripts/discord-notify.mjs wrangler deploy --domain gtk.ai.vn --domain www.gtk.ai.vn --domain tkgia.tech --domain www.tkgia.tech',
  ])
})
