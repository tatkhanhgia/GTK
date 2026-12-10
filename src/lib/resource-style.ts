// Dấu nhận của từng loại trên trang "Tài nguyên": một màu và một icon nhỏ, dùng ở chip lọc, tiêu đề loại
// và thẻ công cụ. Loại được nhận theo từ khoá trong tên H2 của note (không phân biệt dấu); loại mới chưa
// có từ khoá thì lấy lần lượt các màu còn lại với icon chấm tròn, nên note thêm loại không làm hỏng trang.
// Màu thật (sáng/tối) khai báo trong CSS của trang theo tên hue; độ tương phản đã kiểm ≥4.5:1 trên nền thẻ.

export type Hue = 'violet' | 'plum' | 'rust' | 'blue' | 'teal' | 'ochre' | 'slate' | 'olive'

export interface CategoryStyle {
  hue: Hue
  /** Nội dung SVG (viewBox 0 0 24 24, nét currentColor). */
  icon: string
}

const ICONS = {
  layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  shapes: '<circle cx="7.5" cy="7.5" r="4"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="m17.5 3 4 6.5h-8z"/>',
  sparkle: '<path d="M11 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z"/><path d="M19 16.5v4M17 18.5h4"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  cube: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 10.5h7"/>',
  dot: '<circle cx="12" cy="12" r="5"/>',
}

// Từ khoá so trên tên đã bỏ dấu, chữ thường, tách theo từ.
const RULES: { words: string[]; style: CategoryStyle }[] = [
  { words: ['design', 'ui', 'ux'], style: { hue: 'violet', icon: ICONS.layout } },
  { words: ['icon'], style: { hue: 'plum', icon: ICONS.shapes } },
  { words: ['component', 'hieu'], style: { hue: 'rust', icon: ICONS.sparkle } },
  { words: ['video', '2d'], style: { hue: 'blue', icon: ICONS.film } },
  { words: ['3d', 'game'], style: { hue: 'teal', icon: ICONS.cube } },
  { words: ['avatar', 'lip'], style: { hue: 'ochre', icon: ICONS.person } },
  { words: ['dev', 'web', 'code'], style: { hue: 'slate', icon: ICONS.code } },
  { words: ['ai', 'prompt'], style: { hue: 'olive', icon: ICONS.chat } },
]

const words = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').split(/[^a-z0-9]+/).filter(Boolean)

/** Kiểu cho từng loại theo thứ tự trong note; hai loại không dùng chung một màu khi còn màu trống. */
export function categoryStyles(names: string[]): CategoryStyle[] {
  const used = new Set<Hue>()
  const matched = names.map((name) => {
    const w = new Set(words(name))
    const rule = RULES.find((r) => !used.has(r.style.hue) && r.words.some((k) => w.has(k)))
    if (rule) used.add(rule.style.hue)
    return rule?.style
  })
  const free = RULES.map((r) => r.style.hue).filter((h) => !used.has(h))
  let next = 0
  return matched.map((s) => s ?? { hue: free.length ? free[next++ % free.length] : 'slate', icon: ICONS.dot })
}
