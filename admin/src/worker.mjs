import {verifyAccess} from './access.mjs';
import {backup, budget, entry, InputError, maxBackupBytes, subscription, validMonth} from './model.mjs';

const headers = {
  'Cache-Control':'private, no-store',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow',
  'Referrer-Policy':'no-referrer'
};
const fields = 'id, kind, day, title, category, amount, note, rev';
const subscriptionFields = 'id, name, amount, first_day, last_day, method, note, rev';
const json = (value, status = 200) => Response.json(value,{status,headers});
const error = (message,status) => json({message},status);

async function body(request, limit = 8192) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body) {
    throw new InputError('Yêu cầu phải chứa dữ liệu JSON.');
  }
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8',{fatal:true});
  let bytes = 0, text = '';
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        throw new InputError('Dữ liệu vượt quá dung lượng cho phép.');
      }
      text += decoder.decode(value,{stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } catch (e) {
    if (e instanceof InputError) throw e;
    throw new InputError('Dữ liệu JSON không hợp lệ.');
  }
}

const insert = 'INSERT INTO ledger (id, kind, day, title, category, amount, note)';
const insertSubscription = 'INSERT INTO subscriptions (id, name, amount, first_day, last_day, method, note)';
function getMonth(url) {
  const month = url.searchParams.get('month');
  if (!validMonth(month)) throw new InputError('Chọn tháng hợp lệ.');
  return month;
}

async function api(request,url,db) {
  const path = url.pathname;
  const method = request.method;
  if (method !== 'GET' &&
      (request.headers.get('Origin') !== url.origin || request.headers.get('X-GTK-Request') !== 'ledger')) {
    return error('Thao tác phải được gửi từ GTK Admin.',403);
  }
  if (method === 'GET' && path === '/api/ledger') {
    const month = getMonth(url);
    const [rows, budgets] = await db.batch([
      db.prepare('SELECT '+fields+' FROM ledger WHERE day BETWEEN ? AND ? ORDER BY day DESC, id').bind(month+'-01',month+'-31'),
      db.prepare('SELECT amount FROM ai_budgets WHERE month = ?').bind(month)
    ]);
    return json({entries:rows.results, aiBudget:budgets.results[0]?.amount ?? null});
  }
  if (method === 'POST' && path === '/api/ledger') {
    const {kind,day,title,category,amount,note} = entry(await body(request));
    const id = crypto.randomUUID();
    await db.prepare(insert+' VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id,kind,day,title,category,amount,note).run();
    return json({id,rev:1},201);
  }
  if (method === 'GET' && path === '/api/subscriptions') {
    const rows = await db.prepare('SELECT '+subscriptionFields+' FROM subscriptions ORDER BY id').all();
    return json({subscriptions:rows.results});
  }
  if (method === 'POST' && path === '/api/subscriptions') {
    const {name,amount,first_day,last_day,method,note} = subscription(await body(request));
    const id = crypto.randomUUID();
    await db.prepare(insertSubscription+' VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id,name,amount,first_day,last_day,method,note).run();
    return json({id,rev:1},201);
  }
  const subscriptionMatch = path.match(/^\/api\/subscriptions\/([a-z0-9-]{5,75})$/);
  if (subscriptionMatch && ['PUT','DELETE'].includes(method)) {
    const data = await body(request);
    const rev = data?.rev;
    if (!Number.isSafeInteger(rev) || rev < 1) throw new InputError('Tải lại trang rồi thử lại subscription này.');
    const id = subscriptionMatch[1];
    let statement;
    if (method === 'PUT') {
      const {name,amount,first_day,last_day,method,note} = subscription(data);
      statement = db.prepare('UPDATE subscriptions SET name=?, amount=?, first_day=?, last_day=?, method=?, note=?, rev=rev+1 WHERE id=? AND rev=?')
        .bind(name,amount,first_day,last_day,method,note,id,rev);
    } else {
      statement = db.prepare('DELETE FROM subscriptions WHERE id=? AND rev=?').bind(id,rev);
    }
    const result = await statement.run();
    return result.meta.changes === 1 ? json({ok:true}) : error('Subscription đã thay đổi trên máy khác. Đóng cửa sổ và tải lại trang trước khi sửa.',409);
  }
  const match = path.match(/^\/api\/ledger\/([a-z0-9-]{5,75})$/);
  if (match && ['PUT','DELETE'].includes(method)) {
    const data = await body(request);
    const rev = data?.rev;
    if (!Number.isSafeInteger(rev) || rev < 1) throw new InputError('Tải lại sổ rồi thử lại giao dịch này.');
    const id = match[1];
    let statement;
    if (method === 'PUT') {
      const {kind,day,title,category,amount,note} = entry(data);
      statement = db.prepare('UPDATE ledger SET kind=?, day=?, title=?, category=?, amount=?, note=?, rev=rev+1 WHERE id=? AND rev=?')
        .bind(kind,day,title,category,amount,note,id,rev);
    } else {
      statement = db.prepare('DELETE FROM ledger WHERE id=? AND rev=?').bind(id,rev);
    }
    const result = await statement.run();
    return result.meta.changes === 1 ? json({ok:true}) : error('Giao dịch đã thay đổi trên máy khác. Đóng cửa sổ và tải lại sổ trước khi sửa.',409);
  }
  if (path === '/api/ai-budget' && method === 'PUT') {
    const month = getMonth(url);
    const data = await body(request);
    if (data?.amount === null) {
      await db.prepare('DELETE FROM ai_budgets WHERE month=?').bind(month).run();
    } else {
      await db.prepare('INSERT INTO ai_budgets (month,amount) VALUES (?,?) ON CONFLICT(month) DO UPDATE SET amount=excluded.amount')
        .bind(month,budget(data?.amount)).run();
    }
    return json({ok:true});
  }
  if (path === '/api/backup' && method === 'GET') {
    const [rows, budgets, subs] = await db.batch([
      db.prepare('SELECT '+fields+' FROM ledger ORDER BY day DESC, id'),
      db.prepare('SELECT month, amount FROM ai_budgets ORDER BY month'),
      db.prepare('SELECT '+subscriptionFields+' FROM subscriptions ORDER BY id')
    ]);
    return json({format:'gtk-ledger',version:1,entries:rows.results,aiBudgets:Object.fromEntries(budgets.results.map(r=>[r.month,r.amount])),subscriptions:subs.results});
  }
  if (path === '/api/backup' && method === 'POST') {
    const data = backup(await body(request,maxBackupBytes));
    const commands = [];
    for (let i=0; i<data.entries.length; i+=150) {
      commands.push(db.prepare(insert+`
        SELECT value->>'id', value->>'kind', value->>'day', value->>'title', value->>'category', value->>'amount', value->>'note'
        FROM json_each(?) WHERE 1 ON CONFLICT(id) DO NOTHING`).bind(JSON.stringify(data.entries.slice(i,i+150))));
    }
    const entryCommands = commands.length;
    for (let i=0; i<data.aiBudgets.length; i+=150) {
      commands.push(db.prepare(`INSERT INTO ai_budgets (month,amount)
        SELECT value->>'month', value->>'amount' FROM json_each(?) WHERE 1 ON CONFLICT(month) DO NOTHING`)
        .bind(JSON.stringify(data.aiBudgets.slice(i,i+150))));
    }
    const budgetCommands = commands.length;
    for (let i=0; i<data.subscriptions.length; i+=150) {
      commands.push(db.prepare(insertSubscription+`
        SELECT value->>'id', value->>'name', value->>'amount', value->>'first_day', value->>'last_day', value->>'method', value->>'note'
        FROM json_each(?) WHERE 1 ON CONFLICT(id) DO NOTHING`).bind(JSON.stringify(data.subscriptions.slice(i,i+150))));
    }
    const result = commands.length ? await db.batch(commands) : [];
    const changes = (from,to) => result.slice(from,to).reduce((n,r)=>n+r.meta.changes,0);
    return json({
      added:changes(0,entryCommands),
      budgetsAdded:changes(entryCommands,budgetCommands),
      subscriptionsAdded:changes(budgetCommands),
      total:data.entries.length
    });
  }
  return error('Không tìm thấy thao tác này.',404);
}

export function createHandler(access = verifyAccess) {
  return async function fetch(request,env) {
    const auth = await access(request,env);
    if (auth.status !== 200) return error(auth.status === 503 ? 'Khu quản trị chưa được cấu hình.' : 'Đăng nhập bằng tài khoản được cấp quyền.',auth.status);
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(request,url,env.DB);
      if (!['GET','HEAD'].includes(request.method)) return error('Thao tác không được hỗ trợ.',405);
      const asset = await env.ASSETS.fetch(request);
      const response = new Response(asset.body,asset);
      for (const [key,value] of Object.entries(headers)) response.headers.set(key,value);
      response.headers.delete('etag');
      return response;
    } catch (e) {
      if (e instanceof InputError) return error(e.message,400);
      if (String(e?.cause ?? e).includes('ledger_capacity') || String(e).includes('ledger_capacity')) {
        return error('Sổ đã đạt giới hạn 5.000 giao dịch; không có thay đổi nào được lưu.',409);
      }
      return error('Chưa lưu hoặc tải được dữ liệu. Thử lại sau.',503);
    }
  };
}

export default {fetch:createHandler()};
