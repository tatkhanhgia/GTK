// Đọc HTML đã render của note "Tài nguyên" (vault Resources/) thành danh sách công cụ theo loại.
// Cấu trúc note — sir thêm công cụ bằng cách thêm một dòng bảng trong Obsidian, không sửa code:
//   - Phần trước H2 đầu tiên (bỏ H1) là lời dẫn của trang.
//   - Mỗi H2 có bảng là một loại. Bảng cần cột "Tên" và "Link"; "Dùng để làm gì", "Ghi chú" và "Nhãn"
//     tuỳ chọn. Mỗi dòng có tên và link http(s) là một công cụ (link lấy ở cột Link, không có thì lấy link
//     trong ô Tên). Ô "Nhãn" là vài chữ ngắn cách nhau bằng dấu phẩy (vd "Thư viện code, Mã nguồn mở"),
//     hiện thành nhãn trên thẻ. Chữ khác trong mục H2 (ngoài bảng) là lời dẫn của loại.
//   - H2 "Chi tiết": mỗi H3 đặt tên trùng đúng tên một công cụ là phần "Chi tiết" mở ra trong thẻ đó.
//   - H2 "Bộ câu hỏi" (tuỳ chọn): chữ trước H3 đầu là lời mời; mỗi H3 là một câu hỏi, đoạn văn dưới H3 là
//     gợi ý, mỗi mục danh sách là một lựa chọn — chữ `code` trong mục là mã của lựa chọn, phần còn lại là
//     chữ hiện ra. Cột tuỳ chọn "Lọc" của bảng ghi mã của công cụ (cách nhau bằng dấu phẩy). Quy tắc lọc:
//     src/lib/resource-quiz.mjs. Không có mục này thì trang không có bộ câu hỏi; dòng không ghi "Lọc" vẫn build.
//   - Cột tuỳ chọn "Dùng": "Đã dùng" (chủ trang dùng trong dự án thật) hoặc "Đã thử" (cài chạy thử); để
//     trống là chưa dùng. Thẻ hiện huy hiệu tương ứng; chữ khác bị báo lúc build và coi như trống.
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
  /** Mã trong ô "Lọc" (chữ thường), dùng cho bộ câu hỏi; rỗng nếu ô trống hoặc bảng không có cột này. */
  tokens: string[]
  /** Ô "Dùng": 'used' = đã dùng trong dự án thật, 'tried' = đã thử, '' = chưa dùng hoặc không ghi. */
  usage: Usage
}

export type Usage = 'used' | 'tried' | ''

/** Chữ trong ô "Dùng" (chữ thường) → trạng thái. */
const USAGE = new Map<string, Usage>([['đã dùng', 'used'], ['đã thử', 'tried']])

export interface QuizOption {
  label: string
  tokens: string[]
}

export interface Question {
  text: string
  /** Gợi ý dưới câu hỏi (chữ thuần); rỗng nếu không có. */
  hint: string
  options: QuizOption[]
}

export interface Quiz {
  /** HTML lời mời trước câu hỏi đầu; rỗng nếu note không viết. */
  intro: string
  questions: Question[]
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
  /** Bộ câu hỏi; null nếu note không có mục "Bộ câu hỏi" có câu hỏi dùng được. */
  quiz: Quiz | null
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

const tokensOf = (text: string) => [...new Set(text.normalize('NFC').toLowerCase().split(/[\s,·]+/).filter(Boolean))]

/** Mục "Bộ câu hỏi": mỗi H3 một câu; câu ít hơn hai lựa chọn bị bỏ (báo lúc build). */
function quizOf(body: string): Quiz | null {
  const { head, sections } = splitBy(body, 'h3')
  const questions = sections.flatMap(({ title, body }) => {
    const list = body.match(/<ul\b[\s\S]*?<\/ul>/)?.[0] ?? ''
    const options = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(([, li]) => ({
      label: textOf(li.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, '')).replace(/^[\s:—–-]+|[\s:—–-]+$/g, ''),
      tokens: tokensOf([...li.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/g)].map((m) => textOf(m[1])).join(' ')),
    }))
    const text = textOf(title)
    if (options.length < 2) {
      console.warn(`[resources] Câu hỏi cần ít nhất hai lựa chọn, bỏ qua: ${text}`)
      return []
    }
    const hint = textOf(body.slice(0, list ? body.indexOf(list) : body.length))
    return [{ text, hint, options }]
  })
  return questions.length ? { intro: head.trim(), questions } : null
}

/**
 * Báo lúc build những mã gõ nhầm (mã của công cụ không thuộc câu nào, một mã nằm ở hai câu) và bỏ câu
 * không công cụ nào mang mã của nó: câu ấy không lọc được gì. Không còn câu nào thì trang như cũ.
 */
function fitQuiz(quiz: Quiz, tools: Tool[]): Quiz | null {
  const owner = new Map<string, number>()
  quiz.questions.forEach((q, i) => {
    for (const t of new Set(q.options.flatMap((o) => o.tokens))) {
      if (owner.has(t) && owner.get(t) !== i) console.warn(`[resources] Mã "${t}" nằm ở hai câu hỏi; mỗi mã chỉ thuộc một câu.`)
      owner.set(t, i)
    }
  })
  for (const tool of tools) {
    for (const t of tool.tokens) if (!owner.has(t)) console.warn(`[resources] ${tool.name}: mã "${t}" không thuộc câu hỏi nào.`)
  }
  const used = new Set(tools.flatMap((t) => t.tokens))
  const questions = quiz.questions.filter((q) => {
    if (q.options.some((o) => o.tokens.some((t) => used.has(t)))) return true
    console.warn(`[resources] Không công cụ nào có mã của câu hỏi, bỏ qua: ${q.text}`)
    return false
  })
  return questions.length ? { ...quiz, questions } : null
}

function toolsOf(table: string): Tool[] {
  const head = cells(table.match(/<thead\b[\s\S]*?<\/thead>/)?.[0] ?? '').map(key)
  const col = (test: (h: string) => boolean) => head.findIndex(test)
  const iName = col((h) => h === 'tên')
  const iLink = col((h) => h === 'link')
  const iDesc = col((h) => h.startsWith('dùng để') || h === 'mô tả')
  const iNote = col((h) => h === 'ghi chú')
  const iLabels = col((h) => h === 'nhãn')
  const iTokens = col((h) => h === 'lọc')
  const iUsage = col((h) => h === 'dùng')
  if (iName < 0) return []
  const body = table.match(/<tbody\b[\s\S]*?<\/tbody>/)?.[0] ?? ''
  return [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(([, row]) => {
    const c = cells(row)
    const name = textOf(c[iName] ?? '')
    const url = hrefOf(c[iLink] ?? '') ?? hrefOf(c[iName] ?? '')
    if (!name || !url || !/^https?:\/\//i.test(url)) return []
    const labels = textOf(c[iLabels] ?? '').split(/[,·]/).map((l) => l.trim()).filter(Boolean)
    const tokens = tokensOf(textOf(c[iTokens] ?? ''))
    const usageText = key(c[iUsage] ?? '')
    const usage = USAGE.get(usageText) ?? ''
    if (usageText && !usage) console.warn(`[resources] ${name}: ô "Dùng" chỉ nhận "Đã dùng" hoặc "Đã thử", bỏ qua "${usageText}".`)
    return [{ name, url, host: hostOf(url), desc: c[iDesc] ?? '', note: c[iNote] ?? '', labels, detail: '', tokens, usage }]
  })
}

export function parseResources(html: string): ResourceList {
  const { head, sections } = splitBy(html, 'h2')
  const details = new Map<string, string>()
  const categories: Category[] = []
  let quiz: Quiz | null = null

  for (const s of sections) {
    if (key(s.title) === 'bộ câu hỏi') {
      quiz = quizOf(s.body)
      continue
    }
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
  if (quiz) quiz = fitQuiz(quiz, categories.flatMap((c) => c.tools))

  return { intro: head.replace(/<h1\b[\s\S]*?<\/h1>/, '').trim(), categories, quiz }
}
