// Bộ câu hỏi trên trang "Tài nguyên": quy tắc lọc dùng chung cho script trên trình duyệt và cho test.
// Mỗi công cụ có một danh sách mã (cột "Lọc" trong note), mỗi lựa chọn của một câu hỏi có vài mã.
// Quy tắc (cũng ghi trong mục "Cách thêm công cụ" của note):
//   - Công cụ không có mã nào thuộc một câu thì câu đó không áp dụng: công cụ còn lại dù chọn gì.
//   - Công cụ có mã thuộc câu đó thì chỉ còn khi lựa chọn chứa ít nhất một mã ấy. Lựa chọn không có mã
//     nào (vd "Không") vì thế chỉ giữ các công cụ không có mã của câu đó.
// Câu hỏi có dạng { options: [{ tokens: string[] }] }; công cụ là mảng mã; câu trả lời là mảng cùng độ
// dài với danh sách câu hỏi, mỗi phần tử là số thứ tự lựa chọn hoặc null (chưa trả lời / bỏ qua).

/** Công cụ có mã `tokens` còn lại sau khi chọn `option` ở câu `question` không. */
function keeps(tokens, question, option) {
  const own = tokens.filter((t) => question.options.some((o) => o.tokens.includes(t)))
  return own.length === 0 || own.some((t) => option.tokens.includes(t))
}

/** Công cụ còn lại sau mọi câu đã trả lời. */
export function passes(tokens, questions, answers) {
  return questions.every((q, i) => answers[i] == null || keeps(tokens, q, q.options[answers[i]]))
}

/** Số công cụ trong `pool` còn lại nếu chọn từng lựa chọn của `question`. */
export function optionCounts(pool, question) {
  return question.options.map((o) => pool.filter((tokens) => keeps(tokens, question, o)).length)
}

/**
 * Câu kế tiếp, tính từ `from`, đáng hỏi với `pool`; hết câu: -1. Câu đáng hỏi khi có lựa chọn để lại một
 * phần khác rỗng của danh sách, hoặc khi lựa chọn không mã (vd "Không", "Chỉ dùng miễn phí") bỏ bớt công
 * cụ: đó là điều kiện bắt buộc, nên vẫn hỏi dù mọi công cụ còn lại đều cần nó (lựa chọn ấy hiện số 0).
 * Câu chỉ giữ nguyên danh sách, hoặc chỉ làm rỗng nó bằng lựa chọn có mã, thì bỏ qua.
 */
export function nextQuestion(pool, questions, from) {
  for (let i = from; i < questions.length; i++) {
    const q = questions[i]
    const asks = optionCounts(pool, q).some((n, k) => n < pool.length && (n > 0 || q.options[k].tokens.length === 0))
    if (asks && pool.length > 0) return i
  }
  return -1
}
