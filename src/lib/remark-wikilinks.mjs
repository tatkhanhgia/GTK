// Plugin remark: đổi wikilink Obsidian trong thân bài thành link thật.
//  - [[slug]] / [[slug|alias]] / [[slug#heading]] trỏ tới bài ĐÃ publish -> link /vi/blog/<slug>/
//    (chữ link = alias, không có thì tiêu đề bài đích).
//  - Đích không phải bài đã publish (note nháp, hub như [[Knowledge]]) -> không để lộ ngoặc:
//    trong mục "Liên quan", mục danh sách mở đầu bằng wikilink không giải được bị xoá (hết
//    mục thì xoá luôn tiêu đề); chỗ khác thì rút về chữ thường (alias hoặc tên đích).
// Không phụ thuộc gói ngoài. Chỉ quét file .md ngay trong thư mục vault (không đệ quy):
// id của content collection cho file lồng thư mục có dạng khác, nên coi như chưa publish.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const RELATED_HEADING_RE = /^(liên quan|related)$/i
const WIKILINK_SRC = String.raw`(?<!!)\[\[([^\[\]|#\n]*)(?:#([^\[\]|\n]*))?(?:\|([^\[\]\n]*))?\]\]`

function unquote(v) {
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    try {
      return JSON.parse(v)
    } catch {
      return v.slice(1, -1)
    }
  }
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'")
  return v
}

// Giá trị scalar một dòng: cắt chú thích ` # ...` ngoài dấu nháy rồi bỏ nháy.
function scalar(raw) {
  const v = raw.trim()
  const quoted = v.match(/^"(?:[^"\\]|\\.)*"/) ?? v.match(/^'(?:[^']|'')*'/)
  return unquote(quoted ? quoted[0] : v.replace(/\s+#.*$/, ''))
}

// Chỉ đọc hai khoá `publish` và `title` ở cấp ngoài cùng; đủ cho YAML thật của note:
// `True`/`TRUE`, chú thích, title có nháy, scalar nhiều dòng (`>-`, `|`, hoặc dòng nối thụt lề).
function readFrontmatter(source) {
  const lines = source.split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return {}
  const end = lines.indexOf('---', 1)
  if (end === -1) return {}
  const out = {}
  for (let i = 1; i < end; i++) {
    const m = lines[i].match(/^(publish|title):\s*(.*)$/)
    if (!m) continue
    const continuation = []
    while (i + 1 < end && /^\s+\S/.test(lines[i + 1])) continuation.push(lines[++i].trim())
    const head = m[2].trim()
    if (m[1] === 'publish') {
      // Khớp schema collection (z.boolean()): chỉ boolean không nháy mới là publish; "true" có nháy là chuỗi.
      out.publish = /^true(\s+#.*)?$/i.test(head)
    } else if (/^[>|][+-]?\d*(\s+#.*)?$/.test(head)) out.title = continuation.join(' ')
    else out.title = scalar([head, ...continuation].join(' '))
  }
  return out
}

// GTK_INCLUDE_DRAFTS=<slug,slug>: bản nháp được nạp thêm ở build preview (xem snapshot.ts).
const DRAFT_SLUGS = new Set((process.env.GTK_INCLUDE_DRAFTS ?? '').split(',').map((s) => s.trim()).filter(Boolean))

// stem (chữ thường) -> { slug, title } cho mọi bài publish: true (hoặc nháp được liệt kê).
function buildIndex(dir) {
  const index = new Map()
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.md')) continue
    const slug = file.slice(0, -3)
    if (!SLUG_RE.test(slug)) continue
    const fm = readFrontmatter(readFileSync(path.join(dir, file), 'utf8'))
    if (!fm.publish && !DRAFT_SLUGS.has(slug)) continue
    index.set(slug, { slug, title: fm.title || slug })
  }
  return index
}

function textOf(node) {
  if (typeof node.value === 'string') return node.value
  return (node.children ?? []).map(textOf).join('')
}

function parseWikilinks(text) {
  return [...text.matchAll(new RegExp(WIKILINK_SRC, 'g'))].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    target: (m[1] ?? '').trim(),
    heading: (m[2] ?? '').trim(),
    alias: (m[3] ?? '').trim(),
  }))
}

function lookup(index, link) {
  return link.target ? index.get(link.target.toLowerCase()) : undefined
}

function plainText(link) {
  return link.alias || link.target || link.heading
}

// Mục "Liên quan" chỉ chứa wikilink nội bộ: bắt đầu bằng wikilink không giải được, không có
// wikilink nào giải được và không có danh sách con.
function isInternalOnly(item, index) {
  // Mục có danh sách con mang nội dung thật: không xoá (wikilink không giải được sẽ rút về chữ).
  if (item.children?.some((child) => child.type === 'list')) return false
  const links = parseWikilinks(textOf(item))
  if (links.length === 0 || links.some((l) => lookup(index, l))) return false
  const first = item.children?.[0]?.children?.[0]
  return first?.type === 'text' && new RegExp(`^\\s*${WIKILINK_SRC}`).test(first.value)
}

function pruneRelatedSections(tree, index) {
  const kids = tree.children
  for (let i = 0; i < kids.length; i++) {
    const heading = kids[i]
    if (heading.type !== 'heading' || !RELATED_HEADING_RE.test(textOf(heading).trim())) continue
    let end = i + 1
    while (end < kids.length && !(kids[end].type === 'heading' && kids[end].depth <= heading.depth)) end++

    let pruned = false
    const kept = []
    for (const node of kids.slice(i + 1, end)) {
      if (node.type === 'list') {
        const items = node.children.filter((item) => !isInternalOnly(item, index))
        if (items.length !== node.children.length) pruned = true
        if (items.length === 0) continue
        node.children = items
      }
      kept.push(node)
    }
    const replacement = pruned && kept.length === 0 ? [] : [heading, ...kept]
    kids.splice(i, end - i, ...replacement)
    i += replacement.length - 1
  }
}

function replaceInline(node, index) {
  if (!node.children) return
  const next = []
  for (const child of node.children) {
    if (child.type === 'text') {
      const links = parseWikilinks(child.value)
      if (links.length === 0) {
        next.push(child)
        continue
      }
      let cursor = 0
      const pushText = (value) => value && next.push({ type: 'text', value })
      for (const link of links) {
        pushText(child.value.slice(cursor, link.start))
        const target = lookup(index, link)
        if (target) {
          next.push({
            type: 'link',
            url: `/vi/blog/${target.slug}/`,
            title: null,
            children: [{ type: 'text', value: link.alias || target.title }],
          })
        } else {
          pushText(plainText(link))
        }
        cursor = link.end
      }
      pushText(child.value.slice(cursor))
      continue
    }
    // Không lồng link trong link; code/html giữ nguyên chữ gốc.
    if (child.type !== 'link' && child.type !== 'linkReference') replaceInline(child, index)
    next.push(child)
  }
  node.children = next
}

export default function remarkWikilinks(options = {}) {
  const { dir } = options
  if (!dir) throw new Error('remark-wikilinks: thiếu option `dir` (thư mục Knowledge của vault)')
  return (tree) => {
    const index = buildIndex(dir)
    pruneRelatedSections(tree, index)
    replaceInline(tree, index)
  }
}
