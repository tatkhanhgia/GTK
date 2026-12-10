// Chuyển động của trang Tài nguyên, bằng Web Animations API (không thư viện). Chỉ đổi opacity và
// transform nên không đẩy bố cục; không có gì bị CSS ẩn sẵn, nên không có JS hay hiệu ứng lỗi thì
// nội dung vẫn hiện bình thường. Người dùng chọn giảm chuyển động: không hiệu ứng nào chạy, và scrollTo
// nhảy thẳng tới nơi thay vì cuộn mượt.
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)' // --ease-enter của site

// Mỗi phần tử chỉ giữ một hiệu ứng của module này; hiệu ứng mới huỷ hiệu ứng cũ (gõ nhanh, bấm liên tục).
const running = new WeakMap<Element, Animation>()
const play = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
  running.get(el)?.cancel()
  const a = el.animate(frames, options)
  running.set(el, a)
  a.finished.then(() => running.delete(el), () => {})
}

const onScreen = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.height > 0 && r.bottom > 0 && r.top < innerHeight
}

/** Các phần tử nổi dần lên theo thứ tự, cách nhau `step` ms (tối đa `cap`). Bỏ qua phần tử ngoài màn hình. */
export function rise(els: Element[], { y = 12, x = 0, step = 35, cap = 280, duration = 420 } = {}) {
  if (reduce.matches) return
  let i = 0
  for (const el of els) {
    if (!onScreen(el)) continue
    play(el, [{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: 'none' }], {
      duration,
      delay: Math.min(i++ * step, cap),
      easing: EASE,
      fill: 'backwards',
    })
  }
}

/** Chữ vừa đổi giá trị trượt nhẹ lên vào chỗ. */
export function swap(el: Element) {
  if (reduce.matches) return
  play(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: EASE })
}

/** Chip nảy nhẹ vào chỗ, lần lượt. */
export function pop(els: Element[]) {
  if (reduce.matches) return
  els.forEach((el, i) =>
    play(el, [{ opacity: 0, transform: 'scale(0.85)' }, { opacity: 1, transform: 'none' }], {
      duration: 320,
      delay: 120 + i * 50,
      easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
      fill: 'backwards',
    }),
  )
}

/** Cuộn tới phần tử: mượt khi được phép, nhảy thẳng khi người dùng chọn giảm chuyển động. */
export function scrollTo(el: Element) {
  el.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' })
}
