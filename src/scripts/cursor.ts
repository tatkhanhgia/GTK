// Con trỏ tuỳ chỉnh MỘT hệ (dot + ring đuôi + pill "Đọc" trên thẻ bài + CTA nam châm).
// Gate kép: chỉ chạy khi (pointer: fine) VÀ không prefers-reduced-motion; flip giữa phiên
// -> teardown/re-init sạch (bài học reduced-motion giữa phiên).
// An toàn hạ tầng: html.cursor-ready (ẩn con trỏ hệ thống) CHỈ đặt sau khi mọi thứ init
// xong — JS lỗi thì không có class, con trỏ thường còn nguyên.
// Vị trí chỉ qua transform (GSAP quickTo cho dot/ring, spring tự tính cho nam châm) —
// tất cả nằm trong MỘT gsap.ticker (một rAF loop), không scroll listener.
import gsap from 'gsap'

const fine = matchMedia('(pointer: fine)')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')

const MAGNET_RADIUS = 80 // bán kính hút (px)
const MAGNET_MAX = 7 // dịch tối đa (px) — trong khoảng 6-8 theo brief
let running = false
let teardown: Array<() => void> = []

function start() {
  running = true
  const label = document.documentElement.lang.startsWith('vi') ? 'Đọc' : 'Read'

  const dot = document.createElement('div')
  dot.className = 'cursor-dot'
  const ring = document.createElement('div')
  ring.className = 'cursor-ring'
  const ringLabel = document.createElement('span')
  ringLabel.className = 'cursor-ring__label'
  ringLabel.textContent = label
  ring.appendChild(ringLabel)
  document.body.append(dot, ring)

  // Tâm element nằm đúng toạ độ chuột; force3D -> translate3d.
  gsap.set([dot, ring], { xPercent: -50, yPercent: -50, force3D: true })

  // quickTo tái dùng một tween duy nhất mỗi trục, render trên ticker GSAP chung
  // (một rAF loop). Dot ~ tức thì; ring trễ hơn = cảm giác lerp ~0.18.
  const dotX = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power3.out' })
  const dotY = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power3.out' })
  const ringX = gsap.quickTo(ring, 'x', { duration: 0.4, ease: 'power3.out' })
  const ringY = gsap.quickTo(ring, 'y', { duration: 0.4, ease: 'power3.out' })

  const mouse = { x: -100, y: -100 }
  let shown = false
  let state: 'default' | 'hover' | 'pill' = 'default'

  const onMove = (e: MouseEvent) => {
    mouse.x = e.clientX
    mouse.y = e.clientY
    if (!shown) {
      shown = true
      gsap.to([dot, ring], { opacity: 1, duration: 0.2 })
    }
    dotX(e.clientX)
    dotY(e.clientY)
    ringX(e.clientX)
    ringY(e.clientY)
  }

  // Trạng thái ring: thường / phóng to trên tương tác / pill "Đọc" trên thẻ bài.
  // Pill đổi mix-blend sang normal + nền terracotta: chữ phải đọc được trên thẻ.
  function applyState(next: typeof state) {
    if (next === state) return
    state = next
    if (state === 'pill') {
      ring.classList.add('cursor-ring--pill')
      gsap.to(ring, { scale: 1, width: 56, height: 30, duration: 0.18, ease: 'power2.out' })
      gsap.to(ringLabel, { opacity: 1, duration: 0.12 })
    } else if (state === 'hover') {
      ring.classList.remove('cursor-ring--pill')
      gsap.to(ring, { scale: 1.5, width: 36, height: 36, duration: 0.2, ease: 'power2.out' })
      gsap.to(ringLabel, { opacity: 0, duration: 0.1 })
    } else {
      ring.classList.remove('cursor-ring--pill')
      gsap.to(ring, { scale: 1, width: 36, height: 36, duration: 0.25, ease: 'power2.out' })
      gsap.to(ringLabel, { opacity: 0, duration: 0.1 })
    }
  }
  const stateFrom = (el: Element | null): typeof state => {
    if (el?.closest('.blog-card')) return 'pill'
    if (el?.closest('a, button, [data-cursor]')) return 'hover'
    return 'default'
  }
  const onOver = (e: MouseEvent) => applyState(stateFrom(e.target as Element))
  const onOut = (e: MouseEvent) => applyState(stateFrom(e.relatedTarget as Element | null))

  // Ẩn khi chuột rời cửa sổ để dot không lơ lửng.
  const onLeaveDoc = () => {
    shown = false
    gsap.to([dot, ring], { opacity: 0, duration: 0.15 })
  }

  // Nam châm CTA hero: spring bậc hai tự tính trong ticker — hút tối đa 7px trong
  // bán kính 80px, thả overshoot đàn hồi về 0. Đọc rect trước, ghi transform sau
  // (batch reads/writes); trừ offset hiện tại vì rect bao gồm translate đã áp.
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
  gsap.ticker.add(update)

  document.addEventListener('mousemove', onMove, { passive: true })
  document.addEventListener('mouseover', onOver, { passive: true })
  document.addEventListener('mouseout', onOut, { passive: true })
  document.documentElement.addEventListener('mouseleave', onLeaveDoc)

  teardown = [
    () => {
      gsap.ticker.remove(update)
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseover', onOver)
      document.removeEventListener('mouseout', onOut)
      document.documentElement.removeEventListener('mouseleave', onLeaveDoc)
      gsap.killTweensOf([dot, ring, ringLabel])
      dot.remove()
      ring.remove()
      magnets.forEach((m) => {
        gsap.killTweensOf(m.el)
        gsap.set(m.el, { clearProps: 'x,y' })
      })
    },
  ]

  // Bước cuối cùng: init thành công mới ẩn con trỏ hệ thống.
  document.documentElement.classList.add('cursor-ready')
}

function stop() {
  if (!running) return
  running = false
  teardown.forEach((fn) => fn())
  teardown = []
  document.documentElement.classList.remove('cursor-ready')
}

function sync() {
  if (fine.matches && !reduce.matches) {
    if (!running) start()
  } else {
    stop()
  }
}
fine.addEventListener('change', sync)
reduce.addEventListener('change', sync)
sync()
