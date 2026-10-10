// Plugin remark: nhúng thẳng hình minh hoạ SVG vào trang thay vì để thẻ <img>.
// Chỉ áp cho file SVG có thuộc tính data-diagram ở thẻ gốc (do scripts/make-diagrams.py sinh):
// (ảnh bìa data-diagram="cover" thì lib/snapshot.ts gọi inlineSvg, không qua plugin này)
// các phần tử trong hình mang tên lớp (d-box, d-line, d-title...) để CSS của trang phủ font,
// màu, chế độ tối và hiệu ứng vẽ dần. SVG khác (ảnh bìa, hình cũ) giữ nguyên là ảnh.
// Cú pháp trong bài không đổi: ![mô tả](thư-mục/hình.svg). Không phụ thuộc gói ngoài.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

export function inlineSvg(svg, alt, key) {
  let out = svg.replace(/<\?xml[^>]*\?>\s*/, '').trim()
  // Thẻ gốc: bỏ width/height cứng (trang tự co theo cột), thêm vai trò + mô tả cho trình đọc màn hình.
  out = out.replace(/<svg\b[^>]*>/, (tag) =>
    tag.replace(/\s(?:width|height)="[^"]*"/g, '').replace(/>$/, alt ? ` role="img" aria-label="${esc(alt)}">` : ' aria-hidden="true">'),
  )
  // Nhiều hình trong một trang: id (marker, gradient...) phải riêng từng hình.
  out = out
    .replace(/\bid="([^"]+)"/g, `id="${key}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${key}-$1)`)
    .replace(/\bhref="#([^"]+)"/g, `href="#${key}-$1"`)
  return out
}

function walk(node, fn) {
  if (!node.children) return
  node.children.forEach((child, i) => {
    fn(child, node, i)
    walk(child, fn)
  })
}

export default function remarkInlineDiagrams({ dir } = {}) {
  return (tree, file) => {
    // Đường dẫn hình tính từ vị trí file note; `dir` là dự phòng khi loader không cho biết path.
    const bases = [file?.path ? path.dirname(file.path) : null, dir].filter(Boolean)
    walk(tree, (node, parent, i) => {
      if (node.type !== 'image' || !/\.svg$/i.test(node.url ?? '') || /^[a-z]+:/i.test(node.url)) return
      let rel = node.url
      try { rel = decodeURI(node.url) } catch {}
      const abs = bases.map((b) => path.resolve(b, rel)).find((p) => existsSync(p))
      if (!abs) return
      const svg = readFileSync(abs, 'utf8')
      if (!/<svg\b[^>]*\bdata-diagram\b/.test(svg)) return
      const key = path.basename(abs, '.svg').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
      parent.children[i] = { type: 'html', value: inlineSvg(svg, node.alt, key) }
    })
  }
}
