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

// Bắt tay với màn chào trang chủ: EntryLoader (1 lần/phiên) đặt data-entry-splash + mốc
// __entrySplashAt khi màn chào thật sự chạy và gỡ cờ lúc overlay bị dỡ (580ms). Nội dung
// trang chỉ cần "tiếp nối" lúc overlay đang nhả (~380ms), không đợi gỡ DOM. Không splash
// (phiên đã chào, back/forward, link nội bộ...) -> hold = 0, vào ngay như cũ.
const SPLASH_HANDOFF_S = 0.42
function entrySplashHold(): number {
  const w = window as any
  if (!document.documentElement.hasAttribute('data-entry-splash')) return 0
  if (typeof w.__entrySplashAt !== 'number') return 0
  return Math.max(0, SPLASH_HANDOFF_S - (performance.now() - w.__entrySplashAt) / 1000)
}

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

      const hold = entrySplashHold()
      const tl = gsap.timeline({ defaults: { ease: EASE } })
      // Nền sổ (.from: dùng đúng opacity thật của nó, không bị CSS ẩn trước).
      tl.from(decor, { autoAlpha: 0, scale: 0.96, duration: 0.45, stagger: 0.06 }, hold)
      // Chữ/CTA đã bị CSS ẩn (html.js-reveal) -> fromTo để dựng vào, tránh nháy.
      // Tiêu đề -> mô tả -> chip -> CTA vào lần lượt; +hold để tiếp nối sau màn chào.
      if (title) tl.fromTo(title, { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.45 }, hold + 0.12)
      if (sub) tl.fromTo(sub, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.4 }, hold + 0.26)
      if (chips.length) tl.fromTo(chips, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.05 }, hold + 0.38)
      if (ctas.length) tl.fromTo(ctas, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.07, clearProps: 'transform' }, hold + 0.48)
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
            duration: 0.45,
            ease: EASE,
            stagger: 0.06,
            // Phần tử đã trong khung lúc mở trang vẫn đợi màn chào nhả hẳn cảm giác.
            delay: entrySplashHold(),
            overwrite: true,
            onComplete: () => {
              // Nhả inline transform để CSS hover/active của phần tử reveal (thẻ bài nâng
              // lên...) hoạt động trở lại. Phải gỡ luôn data-reveal: class js-reveal còn
              // trên <html>, nếu chỉ clearProps thì CSS ẩn translateY(18px) áp lại.
              gsap.set(batch, { clearProps: 'transform' })
              batch.forEach((el) => el.removeAttribute('data-reveal'))
            },
          }),
      })
    }

    ScrollTrigger.refresh()
// Font swap (Google Fonts, display=swap) đổi chiều cao -> vị trí trigger lệch;
// skill gsap-scrolltrigger: refresh lại sau khi layout đổi vì fonts.
document.fonts?.ready.then(() => ScrollTrigger.refresh())

    return () => {
      // matchMedia tự revert tween/ScrollTrigger tạo trong context này.
    }
  }
)

// Reduced-motion (hoặc mọi trường hợp khác): đảm bảo không có gì kẹt ẩn.
mm.add('(prefers-reduced-motion: reduce)', () => {
  gsap.set('[data-reveal]', { clearProps: 'all' })
  // Flip reduce GIỮA PHIÊN: context vừa revert inline của hero timeline -> hero rơi về
  // CSS ẩn html.js-reveal … {opacity:0} và kẹt vĩnh viễn (failsafe 2.5s đã qua). Gỡ class
  // ẩn là fix gốc; clearProps hero là phòng hờ cho inline còn sót.
  document.documentElement.classList.remove('js-reveal')
  gsap.set('.hero-title, .hero-subtitle, .hero-chip, .hero-cta', { clearProps: 'all' })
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
