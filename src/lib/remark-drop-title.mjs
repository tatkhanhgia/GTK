// Plugin remark: bỏ heading cấp 1 đứng đầu thân note. Note trong vault mở đầu bằng "# Tiêu đề"
// để đọc trong Obsidian, nhưng trang web đã in tiêu đề (frontmatter `title`) làm <h1> của trang;
// giữ lại thì mỗi bài có hai <h1>. Heading cấp 1 nằm giữa bài không bị đụng tới.
export default function remarkDropTitle() {
  return (tree) => {
    const first = tree.children.findIndex((node) => node.type !== 'yaml' && node.type !== 'html')
    if (first >= 0 && tree.children[first].type === 'heading' && tree.children[first].depth === 1) {
      tree.children.splice(first, 1)
    }
  }
}
