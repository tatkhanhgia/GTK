// Lớp chuyển động GSAP — dùng chung cho mọi trang (bundle + defer qua Astro <script>).
// Nguyên tắc an toàn: KHÔNG bao giờ ẩn nội dung vĩnh viễn. GSAP chỉ animate FROM một
// trạng thái tạm về trạng thái thật; JS lỗi/không tải -> nội dung vẫn hiện nguyên.
// Mọi thứ nằm trong gsap.matchMedia(); nhánh reduced-motion đặt thẳng trạng thái cuối.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

// Báo cho failsafe trong <head> biết GSAP đã tải: khỏi cần gỡ .js-reveal thủ công.
;(window as any).__gsapReady = true

const mm = gsap.matchMedia()
const EASE = 'power3.out'

mm.add(
  { motion: '(prefers-reduced-motion: no-preference)' },
  (ctx) => {
    const { motion } = ctx.conditions as { motion: boolean }
    if (!motion) return

    /* ---------- Hero: timeline mở màn ---------- */
    const hero = document.querySelector<HTMLElement>('#hero-frame')
    if (hero) {
      const title = hero.querySelector('.hero-title')
      const sub = hero.querySelector('.hero-subtitle')
      const chips = hero.querySelectorAll('.hero-chip')
      const ctas = hero.querySelectorAll('.hero-cta')
      const decor = hero.querySelectorAll('.hero-notebook-spread, .hero-notebook-sheet')

      const tl = gsap.timeline({ defaults: { ease: EASE } })
      // Nền sổ (.from: dùng đúng opacity thật của nó, không bị CSS ẩn trước).
      tl.from(decor, { autoAlpha: 0, scale: 0.96, duration: 0.9, stagger: 0.06 }, 0)
      // Chữ/CTA đã bị CSS ẩn (html.js-reveal) -> fromTo để dựng vào, tránh nháy.
      if (title) tl.fromTo(title, { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.15)
      if (sub) tl.fromTo(sub, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.32)
      if (chips.length) tl.fromTo(chips, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05 }, 0.44)
      if (ctas.length) tl.fromTo(ctas, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.08 }, 0.56)
    }

    /* ---------- Reveal khi cuộn: ScrollTrigger.batch có stagger ----------
       Trạng thái ẩn ban đầu do CSS (html.js-reveal [data-reveal]) lo -> không nháy.
       Ở đây chỉ animate VỀ trạng thái thật; phần tử đã trong khung -> onEnter chạy ngay. */
    const reveals = gsap.utils.toArray<HTMLElement>('[data-reveal]')
    if (reveals.length) {
      ScrollTrigger.batch(reveals, {
        start: 'top 92%',
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            ease: EASE,
            stagger: 0.08,
            overwrite: true,
          }),
      })
    }

    ScrollTrigger.refresh()

    return () => {
      // matchMedia tự revert tween/ScrollTrigger tạo trong context này.
    }
  }
)

// Reduced-motion (hoặc mọi trường hợp khác): đảm bảo không có gì kẹt ẩn.
mm.add('(prefers-reduced-motion: reduce)', () => {
  gsap.set('[data-reveal]', { clearProps: 'all' })
})

// Thanh tiến độ đọc: phản ánh vị trí cuộn thật, kể cả khi reduced-motion (không làm mượt, không
// animation — chỉ là chỉ báo vị trí). Trang không có thanh thì bỏ qua.
const bar = document.querySelector<HTMLElement>('#reading-bar')
if (bar) {
  let frame = 0
  const update = () => {
    const range = document.documentElement.scrollHeight - window.innerHeight
    const progress = range > 0 ? Math.min(Math.max(window.scrollY / range, 0), 1) : 0
    bar.style.transform = `scaleX(${progress})`
  }
  const onScroll = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }
  update()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
}
