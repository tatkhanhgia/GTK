// Đọc HTML đã render của note "Tài nguyên" (vault Resources/) thành danh sách công cụ theo loại.
// Cấu trúc note — sir thêm công cụ bằng cách thêm một dòng bảng trong Obsidian, không sửa code:
//   - Phần trước H2 đầu tiên (bỏ H1) là lời dẫn của trang.
//   - Mỗi H2 có bảng là một loại. Bảng cần cột "Tên" và "Link"; "Dùng để làm gì", "Ghi chú" và "Nhãn"
//     tuỳ chọn. Mỗi dòng có tên và link http(s) là một công cụ (link lấy ở cột Link, không có thì lấy link
//     trong ô Tên). Ô "Nhãn" là vài chữ ngắn cách nhau bằng dấu phẩy (vd "Thư viện code, Mã nguồn mở"),
//     hiện thành nhãn trên thẻ. Chữ khác trong mục H2 (ngoài bảng) là lời dẫn của loại.
//   - H2 "Chi tiết": mỗi H3 đặt tên trùng đúng tên một công cụ là phần "Chi tiết" mở ra trong thẻ đó.
//   - H2 không có bảng (vd "Liên quan") bị bỏ qua.

export interface Tool {
  name: string
  url: string
  /** Tên miền hiển thị dưới tên công cụ (github.com kèm owner/repo). */
  host: string
  /** HTML (inline) của ô "Dùng để làm gì". */
  desc: string
  /** HTML (inline) của ô "Ghi chú". */
  note: string
  /** Nhãn ngắn từ ô "Nhãn", theo thứ tự trong note; rỗng nếu ô trống. */
  labels: string[]
  /** HTML của mục H3 cùng tên trong "Chi tiết"; rỗng nếu không có. */
  detail: string
}

export interface Category {
  id: string
  name: string
  intro: string
  tools: Tool[]
}

export interface ResourceList {
  intro: string
  categories: Category[]
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Chữ thuần của một đoạn HTML (bỏ thẻ, giải mã entity). */
export function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m
      return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
    })
    .replace(/\s+/g, ' ')
    .trim()
}

const key = (html: string) => textOf(html).normalize('NFC').toLowerCase()

/** Cắt `html` theo một cấp heading: phần trước heading đầu và từng cặp (attrs, tiêu đề, thân). */
function splitBy(html: string, tag: 'h2' | 'h3') {
  const re = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g')
  const marks = [...html.matchAll(re)]
  const head = html.slice(0, marks[0]?.index ?? html.length)
  const sections = marks.map((m, i) => ({
    attrs: m[1],
    title: m[2],
    body: html.slice(m.index! + m[0].length, marks[i + 1]?.index ?? html.length),
  }))
  return { head, sections }
}

const cells = (row: string) => [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => m[1].trim())

function hrefOf(html: string): string | undefined {
  const href = html.match(/<a\b[^>]*\bhref="([^"]+)"/)?.[1]
  return href ? textOf(href) : undefined
}

function hostOf(url: string): string {
  const u = new URL(url)
  const host = u.hostname.replace(/^www\./, '')
  return host === 'github.com' ? host + u.pathname.replace(/\/+$/, '') : host
}

function toolsOf(table: string): Tool[] {
  const head = cells(table.match(/<thead\b[\s\S]*?<\/thead>/)?.[0] ?? '').map(key)
  const col = (test: (h: string) => boolean) => head.findIndex(test)
  const iName = col((h) => h === 'tên')
  const iLink = col((h) => h === 'link')
  const iDesc = col((h) => h.startsWith('dùng để') || h === 'mô tả')
  const iNote = col((h) => h === 'ghi chú')
  const iLabels = col((h) => h === 'nhãn')
  if (iName < 0) return []
  const body = table.match(/<tbody\b[\s\S]*?<\/tbody>/)?.[0] ?? ''
  return [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(([, row]) => {
    const c = cells(row)
    const name = textOf(c[iName] ?? '')
    const url = hrefOf(c[iLink] ?? '') ?? hrefOf(c[iName] ?? '')
    if (!name || !url || !/^https?:\/\//i.test(url)) return []
    const labels = textOf(c[iLabels] ?? '').split(/[,·]/).map((l) => l.trim()).filter(Boolean)
    return [{ name, url, host: hostOf(url), desc: c[iDesc] ?? '', note: c[iNote] ?? '', labels, detail: '' }]
  })
}

export function parseResources(html: string): ResourceList {
  const { head, sections } = splitBy(html, 'h2')
  const details = new Map<string, string>()
  const categories: Category[] = []

  for (const s of sections) {
    if (key(s.title) === 'chi tiết') {
      for (const d of splitBy(s.body, 'h3').sections) details.set(textOf(d.title), d.body.trim())
      continue
    }
    const tables = s.body.match(/<table\b[\s\S]*?<\/table>/g) ?? []
    const tools = tables.flatMap(toolsOf)
    if (tools.length === 0) continue
    const name = textOf(s.title)
    categories.push({
      id: s.attrs.match(/\bid="([^"]+)"/)?.[1] ?? name.toLowerCase().replace(/\s+/g, '-'),
      name,
      intro: s.body.replace(/<table\b[\s\S]*?<\/table>/g, '').trim(),
      tools,
    })
  }

  for (const tool of categories.flatMap((c) => c.tools)) {
    tool.detail = details.get(tool.name) ?? ''
    details.delete(tool.name)
  }
  // Mục "Chi tiết" không khớp tên công cụ nào: báo lúc build thay vì lặng lẽ biến mất.
  for (const name of details.keys()) console.warn(`[resources] "Chi tiết" không khớp công cụ nào: ${name}`)

  return { intro: head.replace(/<h1\b[\s\S]*?<\/h1>/, '').trim(), categories }
}
