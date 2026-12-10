// Quy tắc lọc của bộ câu hỏi trang "Tài nguyên" (src/lib/resource-quiz.mjs), đúng các hàm script trên
// trang gọi. Giá trị mong đợi suy tay từ quy tắc ghi trong note (mục "Cách thêm công cụ"):
//   - công cụ không có mã nào của một câu thì câu đó không lọc nó;
//   - có mã thì chỉ còn khi lựa chọn chứa một trong các mã ấy; lựa chọn không mã chỉ giữ công cụ không mã;
//   - câu nào không thu hẹp được danh sách đang còn (mọi lựa chọn giữ nguyên hoặc làm rỗng) thì bỏ qua,
//     trừ khi lựa chọn không mã bỏ bớt công cụ: đó là điều kiện bắt buộc (GPU, trả phí) nên vẫn hỏi.
import test from 'node:test'
import assert from 'node:assert/strict'
import { nextQuestion, optionCounts, passes } from './resource-quiz.mjs'

const opt = (...tokens) => ({ tokens })
// Câu 0: việc cần làm. Câu 1: ngôn ngữ, lựa chọn "React" mang cả `react` và `js`. Câu 2: GPU có/không.
const questions = [
  { options: [opt('video'), opt('3d')] },
  { options: [opt('react', 'js'), opt('js'), opt('python')] },
  { options: [opt('gpu'), opt()] },
]
const tools = {
  remotion: ['video', 'react'],
  manim: ['video', 'python'],
  three: ['3d', 'js'],
  blender: ['3d'],
  avatar: ['video', 'gpu'],
  untagged: [],
}
const names = (answers) => Object.keys(tools).filter((n) => passes(tools[n], questions, answers))

test('passes: công cụ thiếu mã của một câu luôn còn sau câu đó; có mã thì phải trùng lựa chọn', () => {
  const cases = [
    { answers: [null, null, null], want: ['remotion', 'manim', 'three', 'blender', 'avatar', 'untagged'] },
    { answers: [0, null, null], want: ['remotion', 'manim', 'avatar', 'untagged'] },
    // "React" có cả `js`: thư viện JS thuần vẫn còn; Manim (python) bị bỏ; Blender, avatar không có mã ngôn ngữ nên còn.
    { answers: [null, 0, null], want: ['remotion', 'three', 'blender', 'avatar', 'untagged'] },
    { answers: [null, 1, null], want: ['three', 'blender', 'avatar', 'untagged'] },
    // Lựa chọn không mã ("Không"): chỉ bỏ công cụ mang mã của câu này.
    { answers: [null, null, 1], want: ['remotion', 'manim', 'three', 'blender', 'untagged'] },
    { answers: [1, 2, null], want: ['blender', 'untagged'] },
  ]
  for (const { answers, want } of cases) assert.deepEqual(names(answers), want, JSON.stringify(answers))
})

test('optionCounts: đếm số công cụ còn lại cho từng lựa chọn, kể cả lựa chọn làm rỗng', () => {
  const pool = Object.values(tools)
  assert.deepEqual(optionCounts(pool, questions[0]), [4, 3])
  assert.deepEqual(optionCounts(pool, questions[2]), [6, 5])
  assert.deepEqual(optionCounts([tools.blender, tools.three], questions[1]), [2, 2, 1])
  assert.deepEqual(optionCounts([tools.remotion], questions[1]), [1, 0, 0])
})

test('nextQuestion: bỏ qua câu không thu hẹp được danh sách đang còn, vẫn hỏi điều kiện bắt buộc; hết câu trả -1', () => {
  const all = Object.values(tools)
  assert.equal(nextQuestion(all, questions, 0), 0)
  // Đồ 3D: câu việc cần làm chỉ giữ nguyên (3D) hoặc làm rỗng (video) nên nhảy sang câu ngôn ngữ.
  assert.equal(nextQuestion([tools.three, tools.blender], questions, 0), 1)
  // Chỉ còn avatar (cần GPU): "Không" làm rỗng danh sách nhưng vẫn hỏi, để người không có GPU biết.
  assert.equal(nextQuestion([tools.avatar], questions, 0), 2)
  // Chỉ còn đồ 3D không mã GPU: câu ngôn ngữ còn thu hẹp được (Python bỏ Three.js), câu GPU thì không.
  assert.equal(nextQuestion([tools.three, tools.blender], questions, 1), 1)
  assert.equal(nextQuestion([tools.three, tools.blender], questions, 2), -1)
  // Một công cụ: mọi lựa chọn giữ nguyên (1) hoặc làm rỗng (0), không câu nào đáng hỏi.
  assert.equal(nextQuestion([tools.remotion], questions, 0), -1)
  assert.equal(nextQuestion([], questions, 0), -1)
})
