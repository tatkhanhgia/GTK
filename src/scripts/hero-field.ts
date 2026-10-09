// Trường hạt mực ở nền hero: lúc mở trang ~1.600 hạt nổ tung từ giữa hero rồi đàn hồi về đúng
// chỗ trên lưới chấm của trang sổ (thay lớp giấy kẻ dòng tĩnh). Sau đó rê chuột đẩy hạt dạt ra
// rồi trả về; bấm chuột nổ một cú nhỏ tại chỗ. Một canvas 2D, một vòng rAF chỉ chạy khi còn hạt
// đang động hoặc chuột đang trong hero — đứng yên là nhả. Hạt mảnh, mờ dần ra mép (mask CSS),
// nằm dưới chữ. Giảm chuyển động: vẽ lưới tĩnh một lần. Màn cảm ứng: có cú nổ mở màn, lưới
// thưa hơn, không rê. Lỗi thì gỡ canvas, giấy kẻ dòng cũ hiện lại.

const GAP_FINE = 22 // khoảng cách lưới (px) trên máy có chuột
const GAP_COARSE = 30 // màn cảm ứng: thưa hơn, ít hạt hơn
const SPRING = 0.045 // lực kéo về chỗ
const DAMP = 0.86 // ma sát
// Mở màn: lực kéo tăng dần từ rất yếu, ma sát nhẹ hơn -> hạt văng xa, vượt chỗ rồi dội về
// (~1,5s), đủ chậm để mắt thấy là một vụ nổ chứ không phải một cái giật.
const INTRO_MS = 1600
const INTRO_SPRING = 0.006
const INTRO_DAMP = 0.93
const REPEL_R = 150 // bán kính đẩy của chuột (px)
const REPEL_F = 5
const SETTLE = 0.02 // dưới ngưỡng này coi như đứng yên

type P = { hx: number; hy: number; x: number; y: number; vx: number; vy: number; accent: boolean }

function init() {
  const frame = document.getElementById('hero-frame')
  const canvas = frame?.querySelector<HTMLCanvasElement>('.hero-field')
  if (!frame || !canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = matchMedia('(pointer: fine)').matches
  const gap = fine ? GAP_FINE : GAP_COARSE
  const root = document.documentElement

  let w = 0
  let h = 0
  let dpr = 1
  let ps: P[] = []
  let ink = '#000'
  let accent = '#c00'
  const mouse = { x: -9999, y: -9999, inside: false }
  let raf = 0
  let introAt = -Infinity

  const readColors = () => {
    const cs = getComputedStyle(root)
    ink = cs.getPropertyValue('--foreground').trim() || '#1a1715'
    accent = cs.getPropertyValue('--primary').trim() || '#d97757'
  }

  const layout = () => {
    const r = frame.getBoundingClientRect()
    w = r.width
    h = r.height
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cols = Math.ceil(w / gap) + 1
    const rows = Math.ceil(h / gap) + 1
    const ox = (w - (cols - 1) * gap) / 2
    const oy = (h - (rows - 1) * gap) / 2
    const next: P[] = []
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const hx = ox + i * gap
        const hy = oy + j * gap
        const old = ps[next.length]
        next.push(old ? { ...old, hx, hy } : { hx, hy, x: hx, y: hy, vx: 0, vy: 0, accent: (i * 7 + j * 3) % 9 === 0 })
      }
    }
    ps = next
  }

  // Hạt gần chuột sáng lên (vùng đang bị “gạt”), còn lại mờ.
  const glowR2 = (REPEL_R * 1.4) ** 2
  const draw = () => {
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = ink
    for (const p of ps) {
      if (p.accent) continue
      const d2 = mouse.inside ? (p.x - mouse.x) ** 2 + (p.y - mouse.y) ** 2 : glowR2
      ctx.globalAlpha = d2 < glowR2 ? 0.34 + 0.4 * (1 - d2 / glowR2) : 0.34
      ctx.fillRect(p.x - 0.8, p.y - 0.8, 1.6, 1.6)
    }
    ctx.globalAlpha = 0.75
    ctx.fillStyle = accent
    for (const p of ps) if (p.accent) ctx.fillRect(p.x - 1, p.y - 1, 2, 2)
    ctx.globalAlpha = 1
  }

  const step = () => {
    raf = 0
    let moving = false
    const r2 = REPEL_R * REPEL_R
    const ti = Math.min(1, (performance.now() - introAt) / INTRO_MS)
    const ease = ti * ti * (3 - 2 * ti)
    const k = INTRO_SPRING + (SPRING - INTRO_SPRING) * ease
    const damp = INTRO_DAMP + (DAMP - INTRO_DAMP) * ease
    for (const p of ps) {
      p.vx += (p.hx - p.x) * k
      p.vy += (p.hy - p.y) * k
      if (mouse.inside) {
        const dx = p.x - mouse.x
        const dy = p.y - mouse.y
        const d2 = dx * dx + dy * dy
        if (d2 < r2 && d2 > 0.01) {
          const d = Math.sqrt(d2)
          const f = (1 - d / REPEL_R) * REPEL_F
          p.vx += (dx / d) * f
          p.vy += (dy / d) * f
        }
      }
      p.vx *= damp
      p.vy *= damp
      p.x += p.vx
      p.y += p.vy
      if (!moving && (Math.abs(p.vx) > SETTLE || Math.abs(p.vy) > SETTLE || Math.abs(p.hx - p.x) > 0.3 || Math.abs(p.hy - p.y) > 0.3)) moving = true
    }
    draw()
    if (moving || mouse.inside || ti < 1) raf = requestAnimationFrame(step)
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(step) }

  // Cú nổ: hạt bị hất ra khỏi tâm (cx, cy) với vận tốc giảm theo khoảng cách, kèm chút nhiễu.
  const burst = (cx: number, cy: number, power: number, radius: number, fromCenter: boolean) => {
    for (const p of ps) {
      if (fromCenter) {
        // Mở màn: mọi hạt xuất phát gần tâm, văng ra rồi đàn hồi về chỗ.
        const a = Math.random() * Math.PI * 2
        const s = Math.random() * 18
        p.x = cx + Math.cos(a) * s
        p.y = cy + Math.sin(a) * s
        const dx = p.hx - cx
        const dy = p.hy - cy
        const d = Math.hypot(dx, dy) || 1
        const v = power * (0.55 + Math.random() * 0.8) * (0.35 + d / Math.max(w, h))
        const swirl = power * 0.18 * (Math.random() - 0.3) // chút xoáy để không thẳng tắp như pháo bông
        p.vx = (dx / d) * v - (dy / d) * swirl
        p.vy = (dy / d) * v + (dx / d) * swirl
      } else {
        const dx = p.x - cx
        const dy = p.y - cy
        const d = Math.hypot(dx, dy)
        if (d < radius && d > 0.01) {
          const f = (1 - d / radius) * power
          p.vx += (dx / d) * f + (Math.random() - 0.5)
          p.vy += (dy / d) * f + (Math.random() - 0.5)
        }
      }
    }
    kick()
  }

  readColors()
  layout()
  frame.setAttribute('data-field', '')

  if (reduce) {
    draw()
  } else {
    // Bắt nhịp với màn chào: chờ màn chào nhả (data-entry-splash bị gỡ) rồi mới nổ.
    const go = () => { introAt = performance.now(); burst(w / 2, h * 0.42, 30, 0, true) }
    if (root.hasAttribute('data-entry-splash')) {
      // Đặt hạt ở tâm, ẩn, chờ màn chào.
      for (const p of ps) { p.x = w / 2; p.y = h * 0.42 }
      ctx.clearRect(0, 0, w, h)
      const mo = new MutationObserver(() => {
        if (!root.hasAttribute('data-entry-splash')) { mo.disconnect(); setTimeout(go, 120) }
      })
      mo.observe(root, { attributes: true, attributeFilter: ['data-entry-splash'] })
    } else {
      setTimeout(go, 120)
    }

    if (fine) {
      frame.addEventListener('pointermove', (e) => {
        const r = frame.getBoundingClientRect()
        mouse.x = e.clientX - r.left
        mouse.y = e.clientY - r.top
        mouse.inside = true
        kick()
      }, { passive: true })
      frame.addEventListener('pointerleave', () => { mouse.inside = false; mouse.x = mouse.y = -9999; kick() })
      frame.addEventListener('pointerdown', (e) => {
        if ((e.target as Element).closest('a, button')) return
        const r = frame.getBoundingClientRect()
        burst(e.clientX - r.left, e.clientY - r.top, 16, 240, false)
      })
    }
  }

  // Đổi kích thước: dựng lại lưới (giữ hạt cũ), vẽ lại. Đổi theme: đọc lại màu.
  let resizeT = 0
  new ResizeObserver(() => {
    clearTimeout(resizeT)
    resizeT = window.setTimeout(() => { layout(); if (reduce) draw(); else kick() }, 80)
  }).observe(frame)
  new MutationObserver(() => { readColors(); if (!raf) draw() }).observe(root, { attributes: true, attributeFilter: ['class'] })
}

try {
  init()
} catch {
  document.querySelector('.hero-field')?.remove()
  document.getElementById('hero-frame')?.removeAttribute('data-field')
}
