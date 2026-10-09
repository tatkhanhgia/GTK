// Phản ứng theo chuột — con trỏ hệ thống luôn giữ nguyên (sir chốt “đèn rọi” 2026-10-10):
// chỉ khi chuột nằm trên thẻ bài, một quầng sáng rất nhẹ theo chuột trong thẻ và viền thẻ sáng
// phía gần chuột (CSS .blog-card[data-spot], biến --mx/--my). Ra khỏi thẻ là hết.
// Thêm quầng sáng toàn trang (.page-glow) nằm DƯỚI nội dung, chỉ nhuộm nền trống quanh chuột —
// ở trang lướt (trang chủ, danh sách); trang đọc bài (.article-prose) tắt để không kéo mắt khỏi
// dòng đang đọc.
// Kèm nam châm CTA hero (spring tự tính trên gsap.ticker). Mọi ghi style gộp trong một rAF.
// Gate: chỉ chạy khi (pointer: fine); đèn rọi là chỉ báo vị trí tĩnh nên giữ khi giảm chuyển
// động, nam châm thì tắt. Lỗi thì không có gì tồn tại.
import gsap from 'gsap'

const fine = matchMedia('(pointer: fine)')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')

const MAGNET_RADIUS = 80 // bán kính hút (px)
const MAGNET_MAX = 7 // dịch tối đa (px)

let running = false
let teardown: Array<() => void> = []

function start() {
  running = true
  const root = document.documentElement

  const mouse = { x: -999, y: -999 }
  let shown = false
  let frame = 0
  let spotCard: HTMLElement | null = null
  let spotDirty = false

  let glow: HTMLDivElement | null = null
  if (!document.querySelector('.article-prose')) {
    glow = document.createElement('div')
    glow.className = 'page-glow'
    glow.setAttribute('aria-hidden', 'true')
    document.body.appendChild(glow)
  }

  const paint = () => {
    frame = 0
    if (spotCard && spotDirty) {
      const r = spotCard.getBoundingClientRect()
      spotCard.style.setProperty('--mx', `${mouse.x - r.left}px`)
      spotCard.style.setProperty('--my', `${mouse.y - r.top}px`)
      spotDirty = false
    }
    if (glow) {
      glow.style.setProperty('--mx', `${mouse.x}px`)
      glow.style.setProperty('--my', `${mouse.y}px`)
      glow.toggleAttribute('data-on', shown)
    }
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint) }

  const onMove = (e: PointerEvent) => {
    mouse.x = e.clientX
    mouse.y = e.clientY
    shown = true
    const card = e.target instanceof Element ? e.target.closest<HTMLElement>('.blog-card') : null
    if (card !== spotCard) {
      spotCard?.removeAttribute('data-spot')
      spotCard = card
      spotCard?.setAttribute('data-spot', '')
    }
    spotDirty = !!spotCard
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
      glow?.remove()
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
