export const maxAmount = 999999999999;
export const maxBackupRows = 5000;
export const maxBackupBytes = 4_000_000;
export const validMonth = s => typeof s === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(s);
const validAmount = n => Number.isSafeInteger(n) && n > 0 && n <= maxAmount;
const validDay = s => typeof s === 'string' && /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) &&
  new Date(s + 'T12:00:00Z').toISOString().slice(0,10) === s;
const validId = s => typeof s === 'string' && /^[a-z0-9-]{5,75}$/.test(s);

export class InputError extends Error {}

export function entry(input) {
  const {kind, day, title, category, amount, note = ''} = input ?? {};
  if (!['income','expense'].includes(kind)) throw new InputError('Chọn khoản thu hoặc chi.');
  if (!validDay(day)) throw new InputError('Chọn ngày giao dịch hợp lệ.');
  if (typeof title !== 'string' || !title.trim() || title.length > 100) throw new InputError('Nhập nội dung tối đa 100 ký tự.');
  if (typeof category !== 'string' || !category.trim() || category.length > 40) throw new InputError('Nhập danh mục tối đa 40 ký tự.');
  if (!validAmount(amount)) throw new InputError('Nhập số tiền VND nguyên, lớn hơn 0.');
  if (typeof note !== 'string' || note.length > 300) throw new InputError('Ghi chú không quá 300 ký tự.');
  return {kind, day, title:title.trim(), category:category.trim(), amount, note:note.trim()};
}

export function subscription(input) {
  const {name, amount, first_day, method = '', note = ''} = input ?? {};
  const last_day = input?.last_day || null;
  if (typeof name !== 'string' || !name.trim() || name.length > 100) throw new InputError('Nhập tên subscription tối đa 100 ký tự.');
  if (!validAmount(amount)) throw new InputError('Nhập số tiền VND nguyên, lớn hơn 0.');
  if (!validDay(first_day)) throw new InputError('Chọn ngày trừ tiền đầu tiên hợp lệ.');
  if (last_day !== null && (!validDay(last_day) || last_day < first_day)) {
    throw new InputError('Ngày hủy phải hợp lệ và không trước ngày trừ tiền đầu tiên.');
  }
  if (typeof note !== 'string' || note.length > 300) throw new InputError('Ghi chú không quá 300 ký tự.');
  if (typeof method !== 'string' || method.length > 40) throw new InputError('Phương thức thanh toán không quá 40 ký tự.');
  return {name:name.trim(), amount, first_day, last_day, method:method.trim(), note:note.trim()};
}

export function budget(value) {
  if (!validAmount(value)) throw new InputError('Nhập ngân sách AI bằng số VND nguyên, lớn hơn 0.');
  return value;
}

export function backup(data) {
  const legacy = data?.version === 1 && !data.format;
  const rows = legacy ? data.expenses : data?.entries;
  const budgets = legacy ? data.budgets : data?.aiBudgets;
  if ((!legacy && (data?.format !== 'gtk-ledger' || data.version !== 1)) ||
      !Array.isArray(rows) || rows.length > maxBackupRows || !budgets || typeof budgets !== 'object' || Array.isArray(budgets)) {
    throw new InputError('Chọn tệp JSON xuất từ Sổ thu chi hoặc Sổ chi AI, tối đa 5.000 giao dịch mỗi tệp.');
  }
  const seen = new Set();
  const entries = rows.map(source => {
    if (!source || typeof source.id !== 'string') throw new InputError('Có giao dịch thiếu mã trong tệp.');
    const id = legacy ? 'ai-' + source.id.toLowerCase() : source.id;
    if (!validId(id) || seen.has(id)) throw new InputError('Tệp có mã giao dịch không hợp lệ hoặc bị trùng.');
    seen.add(id);
    const values = legacy ? {
      kind:'expense', day:source.date, title:source.name, category:'AI', amount:source.value,
      note:[source.category,source.note].filter(Boolean).join(' · ')
    } : source;
    return {id, ...entry(values)};
  });
  const aiBudgets = Object.entries(budgets).map(([month, amount]) => {
    if (!validMonth(month)) throw new InputError('Có tháng ngân sách không hợp lệ trong tệp.');
    return {month, amount:budget(amount)};
  });
  // Files exported before subscriptions existed have no such list.
  const subs = legacy ? [] : data.subscriptions ?? [];
  if (!Array.isArray(subs) || subs.length > maxBackupRows) throw new InputError('Danh sách subscription trong tệp không hợp lệ.');
  const subIds = new Set();
  const subscriptions = subs.map(source => {
    const id = source?.id;
    if (!validId(id) || subIds.has(id)) throw new InputError('Tệp có mã subscription không hợp lệ hoặc bị trùng.');
    subIds.add(id);
    return {id, ...subscription(source)};
  });
  return {entries, aiBudgets, subscriptions};
}
