// Nhãn chủ đề hiển thị cho badge: một định nghĩa duy nhất. `topic` trong frontmatter là slug
// ổn định (dùng làm khoá); ở đây chỉ đổi sang chữ người đọc. Slug lạ thì tự "người hoá".
const LABELS: Record<string, string> = {
  'java-jdbc-timezone': 'Java và JDBC',
  'cu-ai': 'Nhóm Cú-AI',
  'ai-agent-harness': 'AI agent',
  tdd: 'Kiểm thử TDD',
  'elk-prd-log-pipeline': 'Log và ELK',
  'game-3d-ai': 'Game 3D & AI',
}

// Ba chủ đề đang có bài, theo thứ tự hiển thị ở trang chủ (chip hero, màn chào).
export const HOME_TOPICS = ['java-jdbc-timezone', 'tdd', 'ai-agent-harness'].map(topicLabel)

export function topicLabel(slug: string): string {
  const known = LABELS[slug]
  if (known) return known
  const words = slug.replace(/[-_]+/g, ' ').trim()
  return words.charAt(0).toLocaleUpperCase('vi') + words.slice(1)
}
