// Chuột như ngòi bút trên trang sổ: con trỏ hệ thống giữ nguyên, đi tới đâu một vệt màu
// nước (terracotta/hổ phách) nở ra rồi tan trong ~1,6s, kèm một quầng mềm bám theo chuột.
// Vẽ trên MỘT canvas cố định dưới header, pointer-events none, blend multiply (tối: screen)
// nên chữ vẫn đen/đọc rõ — mực chỉ nhuộm giấy. Canvas nửa độ phân giải: vệt vốn mềm, rẻ GPU.
// rAF chỉ chạy khi còn vệt đang tan hoặc quầng đang trôi; đứng yên là nhả.
// Kèm nam châm CTA hero (spring tự tính trên gsap.ticker) — giữ từ bản con trỏ cũ.
// Gate kép: chỉ chạy khi (pointer: fine) VÀ không prefers-reduced-motion; flip giữa phiên
// -> teardown/re-init sạch. Lỗi thì không có gì tồn tại, trang như thường.
import gsap from 'gsap'

const fine = matchMedia('(pointer: fine)')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')

const MAGNET_RADIUS = 80 // bán kính hút (px)
const MAGNET_MAX = 7 // dịch tối đa (px)

const SCALE = 0.5 // độ phân giải canvas so với CSS px
const SPAWN_GAP = 22 // px chuột phải đi thêm mới nhỏ một giọt
const LIFE = 1600 // ms một giọt từ nở tới tan
const MAX_BLOBS = 80
// Màu mực: [r, g, b]. Sáng: nhân màu trên giấy kem; tối: cộng sáng trên nền tối.
const INKS: [number, number, number][] = [
  [217, 119, 87], // terracotta
  [232, 161, 92], // hổ phách
  [201, 98, 74], // gạch
]

type Blob = { x: number; y: number; r0: number; r1: number; born: number; ink: number; spots: [number, number, number][] }

let running = false
let teardown: Array<() => void> = []

function start() {
  running = true
  const root = document.documentElement

  const canvas = document.createElement('canvas')
  canvas.className = 'ink-layer'
  canvas.setAttribute('aria-hidden', 'true')
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) { canvas.remove(); running = false; return }

  let w = 0
  let h = 0
  const resize = () => {
    w = window.innerWidth
    h = window.innerHeight
    canvas.width = Math.ceil(w * SCALE)
    canvas.height = Math.ceil(h * SCALE)
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    schedule()
  }

  const blobs: Blob[] = []
  const mouse = { x: -999, y: -999 }
  const halo = { x: -999, y: -999, a: 0 }
  let shown = false
  let last = { x: -999, y: -999 }
  let frame = 0

  // Một giọt = vài đốm lệch tâm, bán kính khác nhau -> mép loang lổ như màu nước thấm giấy.
  const spawn = (x: number, y: number, speed: number) => {
    const size = Math.min(1.8, 0.8 + speed / 60)
    const spots: [number, number, number][] = Array.from({ length: 3 }, () => [
      (Math.random() - 0.5) * 34 * size,
      (Math.random() - 0.5) * 34 * size,
      0.55 + Math.random() * 0.6,
    ])
    blobs.push({ x, y, r0: 14 * size, r1: (46 + Math.random() * 30) * size, born: performance.now(), ink: Math.floor(Math.random() * INKS.length), spots })
    if (blobs.length > MAX_BLOBS) blobs.shift()
  }

  const dot = (x: number, y: number, r: number, [cr, cg, cb]: [number, number, number], a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`)
    g.addColorStop(0.55, `rgba(${cr},${cg},${cb},${a * 0.45})`)
    g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const draw = () => {
    frame = 0
    const now = performance.now()
    const dark = root.classList.contains('dark')
    const peak = dark ? 0.09 : 0.12
    ctx.clearRect(0, 0, w, h)

    // Quầng bám chuột: trôi trễ, mờ dần khi chuột rời cửa sổ.
    halo.x += (mouse.x - halo.x) * 0.14
    halo.y += (mouse.y - halo.y) * 0.14
    halo.a += ((shown ? 1 : 0) - halo.a) * 0.12
    if (halo.a > 0.01) dot(halo.x, halo.y, 130, INKS[0], (dark ? 0.06 : 0.07) * halo.a)

    for (let i = blobs.length - 1; i >= 0; i--) {
      const b = blobs[i]
      const t = (now - b.born) / LIFE
      if (t >= 1) { blobs.splice(i, 1); continue }
      const grow = 1 - Math.pow(1 - t, 3) // nở nhanh rồi chậm lại như mực thấm
      const r = b.r0 + (b.r1 - b.r0) * grow
      const a = peak * Math.pow(1 - t, 1.6)
      for (const [dx, dy, k] of b.spots) dot(b.x + dx * grow, b.y + dy * grow, r * k, INKS[b.ink], a)
    }

    const drifting = Math.abs(mouse.x - halo.x) > 0.5 || Math.abs(mouse.y - halo.y) > 0.5 || Math.abs((shown ? 1 : 0) - halo.a) > 0.01
    if (blobs.length || drifting) frame = requestAnimationFrame(draw)
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(draw) }

  const onMove = (e: PointerEvent) => {
    mouse.x = e.clientX
    mouse.y = e.clientY
    if (!shown) { shown = true; halo.x = mouse.x; halo.y = mouse.y; last = { x: mouse.x, y: mouse.y } }
    const dist = Math.hypot(mouse.x - last.x, mouse.y - last.y)
    if (dist >= SPAWN_GAP) {
      spawn(mouse.x, mouse.y, dist)
      last = { x: mouse.x, y: mouse.y }
    }
    schedule()
  }
  const onLeaveDoc = () => { shown = false; schedule() }

  // Nam châm CTA hero: hút tối đa 7px trong bán kính 80px, thả overshoot đàn hồi về 0.
  // Đọc rect trước, ghi transform sau; trừ offset hiện tại vì rect gồm translate đã áp.
  const magnets = Array.from(document.querySelectorAll<HTMLElement>('.hero-cta')).map((el) => {
    gsap.set(el, { force3D: true })
    return { el, x: 0, y: 0, vx: 0, vy: 0 }
  })
  const update = () => {
    if (!magnets.length) return
    const rects = magnets.map((m) => m.el.getBoundingClientRect())
    magnets.forEach((m, i) => {
      const r = rects[i]
      const dx = mouse.x - (r.left + r.width / 2 - m.x)
      const dy = mouse.y - (r.top + r.height / 2 - m.y)
      let tx = 0
      let ty = 0
      if (shown && dx * dx + dy * dy < MAGNET_RADIUS * MAGNET_RADIUS) {
        tx = Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, dx * 0.18))
        ty = Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, dy * 0.18))
      }
      m.vx = (m.vx + (tx - m.x) * 0.14) * 0.72
      m.vy = (m.vy + (ty - m.y) * 0.14) * 0.72
      m.x += m.vx
      m.y += m.vy
    })
    magnets.forEach((m) => {
      const active =
        Math.abs(m.x) > 0.05 || Math.abs(m.y) > 0.05 ||
        Math.abs(m.vx) > 0.05 || Math.abs(m.vy) > 0.05
      if (active) gsap.set(m.el, { x: m.x, y: m.y })
      else if (m.x !== 0 || m.y !== 0) {
        m.x = m.y = m.vx = m.vy = 0
        gsap.set(m.el, { x: 0, y: 0 })
      }
    })
  }
  if (magnets.length) gsap.ticker.add(update)

  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('pointermove', onMove, { passive: true })
  root.addEventListener('mouseleave', onLeaveDoc)

  teardown = [
    () => {
      if (magnets.length) gsap.ticker.remove(update)
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      document.removeEventListener('pointermove', onMove)
      root.removeEventListener('mouseleave', onLeaveDoc)
      canvas.remove()
      magnets.forEach((m) => {
        gsap.killTweensOf(m.el)
        gsap.set(m.el, { clearProps: 'x,y' })
      })
    },
  ]
}

function stop() {
  if (!running) return
  running = false
  teardown.forEach((fn) => fn())
  teardown = []
}

function sync() {
  try {
    if (fine.matches && !reduce.matches) {
      if (!running) start()
    } else {
      stop()
    }
  } catch {
    stop() // lỗi -> không để lại canvas nửa vời
  }
}
fine.addEventListener('change', sync)
reduce.addEventListener('change', sync)
sync()
