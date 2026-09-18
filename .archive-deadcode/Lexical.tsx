import { createElement, type ReactNode } from 'react'

// Renderer Lexical -> React tối giản nhưng đủ node thật của Payload:
// text (format bitmask), paragraph, heading, list/listitem, quote, link, linebreak, upload(ảnh).
const IS_BOLD = 1
const IS_ITALIC = 1 << 1
const IS_STRIKE = 1 << 2
const IS_UNDERLINE = 1 << 3
const IS_CODE = 1 << 4

function renderText(node: any, key: number): ReactNode {
  let el: ReactNode = node.text
  const f = node.format ?? 0
  if (f & IS_CODE) el = <code>{el}</code>
  if (f & IS_BOLD) el = <strong>{el}</strong>
  if (f & IS_ITALIC) el = <em>{el}</em>
  if (f & IS_UNDERLINE) el = <u>{el}</u>
  if (f & IS_STRIKE) el = <s>{el}</s>
  return <span key={key}>{el}</span>
}

function renderChildren(children: any[] | undefined): ReactNode {
  if (!Array.isArray(children)) return null
  return children.map((c, i) => renderNode(c, i))
}

function renderNode(node: any, key: number): ReactNode {
  if (!node) return null
  switch (node.type) {
    case 'text':
      return renderText(node, key)
    case 'linebreak':
      return <br key={key} />
    case 'paragraph':
      return <p key={key}>{renderChildren(node.children)}</p>
    case 'heading': {
      const tag = /^h[1-6]$/.test(node.tag) ? node.tag : 'h2'
      return createElement(tag, { key }, renderChildren(node.children))
    }
    case 'quote':
      return <blockquote key={key}>{renderChildren(node.children)}</blockquote>
    case 'list': {
      const tag = node.tag === 'ol' ? 'ol' : 'ul'
      return createElement(tag, { key }, renderChildren(node.children))
    }
    case 'listitem':
      return <li key={key}>{renderChildren(node.children)}</li>
    case 'link': {
      const url = node.fields?.url ?? node.url ?? '#'
      const target = node.fields?.newTab ? '_blank' : undefined
      return (
        <a key={key} href={url} target={target} rel={target ? 'noopener noreferrer' : undefined}>
          {renderChildren(node.children)}
        </a>
      )
    }
    case 'upload': {
      const m = node.value
      if (!m?.url) return null
      return (
        <img
          key={key}
          src={m.url}
          alt={m.alt ?? ''}
          width={m.width ?? undefined}
          height={m.height ?? undefined}
          loading="lazy"
        />
      )
    }
    default:
      // Node lạ: cố render con để không mất chữ
      return node.children ? <span key={key}>{renderChildren(node.children)}</span> : null
  }
}

export function Lexical({ content }: { content: any }) {
  const root = content?.root
  if (!root) return null
  return <>{renderChildren(root.children)}</>
}
