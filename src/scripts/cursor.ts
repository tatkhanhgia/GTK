// Phản ứng theo chuột — con trỏ hệ thống luôn giữ nguyên. Ba phương án để sir so trên preview,
// chọn bằng ?fx= trên URL (nhớ trong phiên khi chuyển trang):
//   spot (mặc định) — đèn rọi trong thẻ bài: quầng sáng nhẹ + viền sáng phía gần chuột, chỉ
//                      khi chuột nằm trên thẻ (CSS .blog-card[data-spot], biến --mx/--my).
//   grid            — lưới chấm trên nền trang chỉ lộ ra quanh chuột (lớp .fx-grid dưới nội dung).
//   none            — không gì cả.
// Kèm nam châm CTA hero (spring tự tính trên gsap.ticker). Mọi ghi style gộp trong một rAF.
// Gate: chỉ chạy khi (pointer: fine); grid tắt khi giảm chuyển động (spot là chỉ báo vị trí
// tĩnh, không chuyển động tự thân, nên giữ). Lỗi thì không có gì tồn tại.
import gsap from 'gsap'

const fine = matchMedia('(pointer: fine)')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')

const MAGNET_RADIUS = 80 // bán kính hút (px)
const MAGNET_MAX = 7 // dịch tối đa (px)

type Fx = 'spot' | 'grid' | 'none'
function pickFx(): Fx {
  const valid = (v: string | null): v is Fx => v === 'spot' || v === 'grid' || v === 'none'
  const fromUrl = new URLSearchParams(location.search).get('fx')
  try {
    if (valid(fromUrl)) sessionStorage.setItem('gtk-fx', fromUrl)
    const saved = sessionStorage.getItem('gtk-fx')
    if (valid(saved)) return saved
  } catch {}
  return valid(fromUrl) ? fromUrl : 'spot'
}

let running = false
let teardown: Array<() => void> = []

function start() {
  running = true
  const fx = pickFx()
  const root = document.documentElement
  root.dataset.fx = fx

  const mouse = { x: -999, y: -999 }
  let shown = false
  let frame = 0
  let spotCard: HTMLElement | null = null
  let spotDirty = false

  let grid: HTMLDivElement | null = null
  if (fx === 'grid' && !reduce.matches) {
    grid = document.createElement('div')
    grid.className = 'fx-grid'
    grid.setAttribute('aria-hidden', 'true')
    document.body.appendChild(grid)
  }

  const paint = () => {
    frame = 0
    if (spotCard && spotDirty) {
      const r = spotCard.getBoundingClientRect()
      spotCard.style.setProperty('--mx', `${mouse.x - r.left}px`)
      spotCard.style.setProperty('--my', `${mouse.y - r.top}px`)
      spotDirty = false
    }
    if (grid) {
      grid.style.setProperty('--mx', `${mouse.x}px`)
      grid.style.setProperty('--my', `${mouse.y}px`)
      grid.toggleAttribute('data-on', shown)
    }
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint) }

  const onMove = (e: PointerEvent) => {
    mouse.x = e.clientX
    mouse.y = e.clientY
    shown = true
    if (fx === 'spot') {
      const card = e.target instanceof Element ? e.target.closest<HTMLElement>('.blog-card') : null
      if (card !== spotCard) {
        spotCard?.removeAttribute('data-spot')
        spotCard = card
        spotCard?.setAttribute('data-spot', '')
      }
      spotDirty = !!spotCard
    }
    schedule()
  }
  const onLeaveDoc = () => {
    shown = false
    spotCard?.removeAttribute('data-spot')
    spotCard = null
    schedule()
  }

  // Nam châm CTA hero: hút tối đa 7px trong bán kính 80px, thả overshoot đàn hồi về 0.
  // Đọc rect trước, ghi transform sau; trừ offset hiện tại vì rect gồm translate đã áp.
  // Nam châm là chuyển động thật -> tắt khi giảm chuyển động.
  const magnets = (reduce.matches ? [] : Array.from(document.querySelectorAll<HTMLElement>('.hero-cta'))).map((el) => {
    gsap.set(el, { force3D: true })
    return { el, x: 0, y: 0, vx: 0, vy: 0 }
  })
  const update = () => {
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

  document.addEventListener('pointermove', onMove, { passive: true })
  root.addEventListener('mouseleave', onLeaveDoc)

  teardown = [
    () => {
      if (magnets.length) gsap.ticker.remove(update)
      cancelAnimationFrame(frame)
      document.removeEventListener('pointermove', onMove)
      root.removeEventListener('mouseleave', onLeaveDoc)
      spotCard?.removeAttribute('data-spot')
      grid?.remove()
      delete root.dataset.fx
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
    stop()
    if (fine.matches) start()
  } catch {
    stop()
  }
}
fine.addEventListener('change', sync)
reduce.addEventListener('change', sync)
sync()
