import {chargeIn, overview} from './subscriptions.js';

const $ = id => document.getElementById(id);
const vnd = new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0});
const text = (id,value) => { $(id).textContent=value; };
const money = value => vnd.format(value);
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format();
const month = $('month');
month.value = today().slice(0,7);
let data = null, loadNumber = 0, editing = null;
let subscriptions = null, subscriptionLoad = 0, editingSubscription = null;
let currentView = location.hash === '#sub-ai' ? 'ai' : 'ledger';
const accessError = 'Phiên đăng nhập không còn hiệu lực. Tải lại trang để đăng nhập lại.';

async function api(path,method='GET',payload) {
  let response;
  try {
    response = await fetch('/api/'+path,{
      method, redirect:'manual',
      ...(payload === undefined ? {} : {headers:{'Content-Type':'application/json','X-GTK-Request':'ledger'},body:JSON.stringify(payload)})
    });
  } catch {
    throw new Error('Không kết nối được với sổ. Kiểm tra mạng rồi thử lại.');
  }
  if (response.type === 'opaqueredirect' || [401,403].includes(response.status)) throw new Error(accessError);
  let result;
  try { result = await response.json(); } catch { throw new Error('Không đọc được phản hồi. Tải lại sổ rồi thử lại.'); }
  if (!response.ok) throw new Error(result.message);
  return result;
}
function append(parent,tag,value,cls) {
  const element = document.createElement(tag);
  element.textContent=value;
  if (cls) element.className=cls;
  parent.append(element);
  return element;
}
function setView(view, updateHash = true) {
  currentView = view === 'ai' ? 'ai' : 'ledger';
  const isAi = currentView === 'ai';
  $('view-ledger').hidden = isAi;
  $('view-ai').hidden = !isAi;
  $('nav-ledger').classList.toggle('is-active', !isAi);
  $('nav-ai').classList.toggle('is-active', isAi);
  if (isAi) {
    $('nav-ai').setAttribute('aria-current', 'page');
    $('nav-ledger').removeAttribute('aria-current');
  } else {
    $('nav-ledger').setAttribute('aria-current', 'page');
    $('nav-ai').removeAttribute('aria-current');
  }
  text('page-heading', isAi ? 'Sub AI' : 'Thu chi tháng');
  text('page-subtitle', isAi
    ? 'Theo dõi subscription & ngân sách AI riêng. Tiền chi cho subscription của tháng vẫn tính vào Tổng chi.'
    : 'Tổng hợp thu chi cá nhân trong tháng (tiền chi cho subscription cũng tính vào Tổng chi).');
  $('new').hidden = isAi;
  document.title = (isAi ? 'Sub AI' : 'Thu chi tháng') + ' · GTK Admin';
  if (updateHash) {
    const targetHash = isAi ? '#sub-ai' : '#thu-chi';
    if (location.hash !== targetHash) history.pushState(null, '', targetHash);
  }
}
function monthlySubscriptions(period) {
  if (!subscriptions || !period) return [];
  return subscriptions.filter(sub => chargeIn(sub, period));
}
function visibleRows() {
  return (data?.entries ?? []).filter(e => (!$('kind-filter').value || e.kind === $('kind-filter').value) &&
    (!$('category-filter').value || e.category === $('category-filter').value));
}
function renderRows() {
  const root=$('entries'), entries=visibleRows();
  root.replaceChildren();
  if (!data) {
    text('count','Chưa có dữ liệu hiển thị');
    $('empty').hidden=true;
    return;
  }
  text('count',entries.length+' giao dịch');
  $('empty').hidden=entries.length!==0;
  text('empty',data.entries.length ? 'Không có giao dịch khớp bộ lọc.' : 'Tháng này chưa có giao dịch.');
  for (const e of entries) {
    const row=append(root,'li','', 'entry');
    const time=append(row,'time',e.day.split('-').reverse().join('/'));
    time.dateTime=e.day;
    const name=append(row,'div','','entry-name');
    append(name,'strong',e.title);
    if (e.note) append(name,'small',e.note);
    append(row,'span',e.category,'category');
    append(row,'span',(e.kind==='income' ? '+' : '−')+money(e.amount),'amount '+e.kind);
    const edit=append(row,'button','Sửa');
    edit.type='button';
    edit.setAttribute('aria-label','Sửa '+e.title);
    edit.addEventListener('click',()=>openEditor(e));
  }
}
function renderBreakdown(totalExpense, monthSubs) {
  const root = $('breakdown-list');
  root.replaceChildren();
  if (!data || !totalExpense) {
    $('breakdown-empty').hidden = !data;
    return;
  }
  $('breakdown-empty').hidden = true;
  const map = new Map();
  for (const e of data.entries) {
    if (e.kind !== 'expense') continue;
    const item = map.get(e.category) ?? {label: e.category, amount: 0, count: 0, isSub: false};
    item.amount += e.amount;
    item.count += 1;
    map.set(e.category, item);
  }
  if (monthSubs.length) {
    const subAmount = monthSubs.reduce((sum, s) => sum + s.amount, 0);
    map.set('__subscription__', {label: 'Subscription', amount: subAmount, count: monthSubs.length, isSub: true});
  }
  const items = [...map.values()].sort((a,b) => b.amount - a.amount || a.label.localeCompare(b.label,'vi'));
  for (const item of items) {
    const pct = Math.round((item.amount / totalExpense) * 100);
    const li = append(root, 'li', '', 'breakdown-item' + (item.isSub ? ' is-sub' : ''));
    const top = append(li, 'div', '', 'breakdown-top');
    const name = append(top, 'span', '', 'breakdown-name');
    append(name, 'span', item.label);
    if (item.isSub) append(name, 'span', 'Trang Sub AI', 'breakdown-badge');
    append(top, 'span', money(item.amount), 'breakdown-amount');
    const meta = append(li, 'div', '', 'breakdown-meta');
    append(meta, 'span', `${item.count} khoản · ${pct}%`);
    if (item.isSub) {
      const link = append(meta, 'a', 'Mở Sub AI →', 'breakdown-link');
      link.href = '#sub-ai';
      link.addEventListener('click', ev => { ev.preventDefault(); setView('ai'); });
    }
    const bar = append(li, 'div', '', 'breakdown-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = append(bar, 'span', '');
    fill.style.setProperty('--share', Math.min(item.amount / totalExpense, 1));
  }
}
function render() {
  const select=$('category-filter'), saved=select.value;
  select.replaceChildren(new Option('Tất cả',''));
  const categories = [...new Set(data?.entries.map(e=>e.category))].sort((a,b)=>a.localeCompare(b,'vi'));
  for (const c of categories) select.add(new Option(c,c));
  if (categories.includes(saved)) select.value=saved;
  const amount=(kind,category)=>data?.entries.reduce((sum,e)=>sum+(e.kind===kind && (!category || e.category.toLowerCase()===category) ? e.amount : 0),0);
  const period = month.checkValidity() ? month.value : '';
  const monthSubs = monthlySubscriptions(period);
  const subExpense = monthSubs.reduce((sum, s) => sum + s.amount, 0);
  const income = amount('income');
  const ledgerExpense = amount('expense');
  const expense = data ? ledgerExpense + subExpense : 0;
  const ai = amount('expense','ai'), budget = data?.aiBudget;
  text('income',data ? money(income) : '—');
  text('expense',data ? money(expense) : '—');
  text('net',data ? money(income-expense) : '—');
  const subNote = $('expense-sub-note');
  if (data && subExpense > 0) {
    subNote.hidden = false;
    subNote.textContent = 'Gồm ' + money(subExpense) + ' chi subscription';
  } else {
    subNote.hidden = true;
    subNote.textContent = '';
  }
  text('ai-amount',data ? money(ai)+' đã chi' : '—');
  text('budget-text',!data ? '—' : budget === null ? 'Chưa đặt ngân sách' :
    (ai>budget ? 'Vượt '+money(ai-budget) : 'Còn '+money(budget-ai))+' / '+money(budget));
  const meter=$('budget-meter');
  const hasBudget=budget>0;
  meter.hidden=!hasBudget;
  meter.classList.toggle('is-over',hasBudget && ai>budget);
  meter.style.setProperty('--budget-use',hasBudget ? Math.min(ai/budget,1) : 0);
  text('set-budget',hasBudget ? 'Sửa ngân sách AI' : 'Đặt ngân sách AI');
  $('set-budget').disabled=!data;
  renderRows();
  renderBreakdown(expense, monthSubs);
}
async function load(clear=false) {
  const sequence=++loadNumber, period=month.value;
  $('previous-month').disabled=period===month.min;
  $('next-month').disabled=period===month.max;
  if (clear) { data=null;render(); }
  $('load-error').hidden=$('retry').hidden=true;
  text('count','Đang tải…');
  try {
    if (!month.checkValidity() || !period) throw new Error('Chọn tháng từ năm 2000 đến 2099.');
    const result=await api('ledger?month='+encodeURIComponent(period));
    if (sequence!==loadNumber) return;
    data=result;render();
  } catch (error) {
    if (sequence!==loadNumber) return;
    data=null;render();
    text('load-error',error.message);$('load-error').hidden=$('retry').hidden=false;
  }
}
function open(id) {
  const dlg=$(id);
  dlg.querySelector('.error').textContent='';
  dlg.showModal();
}
function bindForm(id,save) {
  const form=$(id), dialog=form.closest('dialog');
  let pending=false;
  dialog.addEventListener('cancel',e=>{if(pending)e.preventDefault();});
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(pending)return;
    pending=true;
    const values=new FormData(form);
    const buttons=[...form.querySelectorAll('button')].filter(b=>!b.disabled);
    for(const b of buttons)b.disabled=true;
    const error=form.querySelector('.error');
    error.textContent='';
    try { await save(values,dialog); }
    catch(e) { error.textContent=e.message; }
    finally { pending=false;for(const b of buttons)b.disabled=false; }
  });
}
for(const d of document.querySelectorAll('dialog')) {
  d.setAttribute('aria-labelledby',d.id+'-title');
  d.querySelector('h2').id=d.id+'-title';
}
for(const b of document.querySelectorAll('[data-close]')) b.addEventListener('click',()=>b.closest('dialog').close());
function openEditor(e) {
  editing=e;
  const form=$('entry-form');
  form.reset();
  const day=today();
  const selected=month.value && month.checkValidity() ? month.value : day.slice(0,7);
  for(const [key,value] of Object.entries(e ?? {day:day.startsWith(selected) ? day : selected+'-01'})) {
    const input=form.elements.namedItem(key);
    if(input) input.value=value;
  }
  document.querySelector('#edit h2').textContent=e?'Sửa giao dịch':'Thêm giao dịch';
  $('ask-delete').hidden=!e;
  open('edit');
  form.elements.namedItem('title').focus();
}
$('new').addEventListener('click',()=>openEditor(null));
$('ask-delete').addEventListener('click',()=>{
  text('delete-name',editing.title+' · '+money(editing.amount));
  open('remove');
  $('delete-form').querySelector('button').focus();
});
bindForm('entry-form',async(values,dialog)=>{
  const next={...Object.fromEntries(values),amount:Number(values.get('amount'))};
  if(editing) await api('ledger/'+editing.id,'PUT',{...next,rev:editing.rev});
  else await api('ledger','POST',next);
  const changingPeriod=month.value!==next.day.slice(0,7);
  month.value=next.day.slice(0,7);
  $('kind-filter').value='';$('category-filter').value='';
  dialog.close();
  text('notice','Đã lưu giao dịch.');
  await load(changingPeriod);
});
bindForm('delete-form',async(_values,dialog)=>{
  await api('ledger/'+editing.id,'DELETE',{rev:editing.rev});
  dialog.close();$('edit').close();
  $('new').focus();
  text('notice','Đã xóa giao dịch.');
  await load();
});
const shortDay=day=>day.slice(8)+'/'+day.slice(5,7);
const fullDay=day=>day.split('-').reverse().join('/');
function subscriptionRow(root,{sub,day,paidDay}) {
  const row=append(root,'li','','entry subscription-row');
  const time=append(row,'time',fullDay(day ?? sub.last_day));
  time.dateTime=day ?? sub.last_day;
  const name=append(row,'div','','entry-name');
  append(name,'strong',sub.name);
  const details=[
    sub.method && 'Qua '+sub.method,
    paidDay && 'Đã trừ '+shortDay(paidDay),
    day && sub.last_day && 'Hủy từ '+fullDay(sub.last_day),
    sub.note
  ].filter(Boolean).join(' · ');
  if(details) append(name,'small',details);
  append(row,'span',money(sub.amount),'amount');
  const edit=append(row,'button','Sửa');
  edit.type='button';
  edit.setAttribute('aria-label','Sửa subscription '+sub.name);
  edit.addEventListener('click',()=>openSubscription(sub));
}
function renderSubscriptions() {
  const state=subscriptions && overview(subscriptions,today());
  const label=m=>'tháng '+Number(m.slice(5))+'/'+m.slice(0,4);
  if(state) {
    text('paid-label','Đã tốn '+label(state.month));
    text('next-label','Dự kiến '+label(state.following));
  }
  for(const [id,key] of [['subscription-paid','paid'],['subscription-remaining','remaining'],['subscription-next','next']]) {
    text(id,state ? money(state[key]) : '—');
  }
  $('upcoming').replaceChildren();$('stopped').replaceChildren();
  for(const item of state?.upcoming ?? []) subscriptionRow($('upcoming'),item);
  for(const item of state?.stopped ?? []) subscriptionRow($('stopped'),item);
  $('stopped-group').hidden=!state?.stopped.length;
  text('stopped-count','Đã hủy ('+(state?.stopped.length ?? 0)+')');
  $('subscriptions-empty').hidden=!state || state.upcoming.length>0;
  text('subscriptions-empty',subscriptions?.length ? 'Không còn khoản nào sắp trừ.' : 'Chưa có subscription nào.');
  $('new-subscription').disabled=!state;
  render();
}
async function loadSubscriptions() {
  const sequence=++subscriptionLoad;
  $('subscriptions-failed').hidden=true;
  try {
    const result=await api('subscriptions');
    if(sequence!==subscriptionLoad)return;
    subscriptions=result.subscriptions;
    renderSubscriptions();
  } catch(e) {
    if(sequence!==subscriptionLoad)return;
    subscriptions=null;
    renderSubscriptions();
    text('subscriptions-error',e.message);$('subscriptions-failed').hidden=false;
  }
}
const commonMethods=['Thẻ tín dụng','Thẻ ghi nợ','Chuyển khoản','MoMo','ZaloPay','PayPal','Apple Pay','Google Pay'];
function openSubscription(sub) {
  const methods=new Set([...subscriptions.map(s=>s.method).filter(Boolean).sort((a,b)=>a.localeCompare(b,'vi')),...commonMethods]);
  $('payment-methods').replaceChildren(...[...methods].map(m=>new Option('',m)));
  editingSubscription=sub;
  const form=$('subscription-form');
  form.reset();
  for(const [key,value] of Object.entries(sub ?? {first_day:today()})) {
    const input=form.elements.namedItem(key);
    if(input) input.value=value ?? '';
  }
  document.querySelector('#subscription h2').textContent=sub?'Sửa subscription':'Thêm subscription';
  $('ask-delete-subscription').hidden=!sub;
  open('subscription');
  form.elements.namedItem('name').focus();
}
$('new-subscription').addEventListener('click',()=>openSubscription(null));
$('retry-subscriptions').addEventListener('click',loadSubscriptions);
$('ask-delete-subscription').addEventListener('click',()=>{
  text('delete-subscription-name',editingSubscription.name+' · '+money(editingSubscription.amount)+' mỗi tháng');
  open('remove-subscription');
  $('delete-subscription-form').querySelector('button').focus();
});
bindForm('subscription-form',async(values,dialog)=>{
  const next={...Object.fromEntries(values),amount:Number(values.get('amount')),last_day:values.get('last_day') || null};
  if(editingSubscription) await api('subscriptions/'+editingSubscription.id,'PUT',{...next,rev:editingSubscription.rev});
  else await api('subscriptions','POST',next);
  dialog.close();
  text('notice','Đã lưu subscription.');
  await loadSubscriptions();
});
bindForm('delete-subscription-form',async(_values,dialog)=>{
  await api('subscriptions/'+editingSubscription.id,'DELETE',{rev:editingSubscription.rev});
  dialog.close();$('subscription').close();
  $('new-subscription').focus();
  text('notice','Đã xóa subscription.');
  await loadSubscriptions();
});
// A tab left open overnight must not keep yesterday's paid and upcoming split.
document.addEventListener('visibilitychange',()=>{if(!document.hidden && subscriptions)renderSubscriptions();});
let budgetMonth='';
$('set-budget').addEventListener('click',()=>{
  budgetMonth=month.value;
  text('budget-period','Kỳ '+budgetMonth.split('-').reverse().join('/'));
  $('budget-form').elements.namedItem('amount').value=data.aiBudget ?? '';
  open('budget');
});
bindForm('budget-form',async(values,dialog)=>{
  const value=values.get('amount');
  await api('ai-budget?month='+encodeURIComponent(budgetMonth),'PUT',{amount:value===''?null:Number(value)});
  dialog.close();
  text('notice','Đã cập nhật ngân sách AI.');
  await load();
});
$('import').addEventListener('click',()=>{$('import-form').reset();open('restore');});
bindForm('import-form',async(values,dialog)=>{
  const file=values.get('file');
  if(!file?.size || file.size>4_000_000)throw new Error('Chọn tệp JSON có dung lượng tối đa 4 MB.');
  let raw;
  try{raw=JSON.parse(await file.text());}catch{throw new Error('Tệp không phải JSON hợp lệ.');}
  const result=await api('backup','POST',raw);
  dialog.close();
  text('notice','Đã nhập '+result.added+'/'+result.total+' giao dịch và '+result.budgetsAdded+' ngân sách AI, '+result.subscriptionsAdded+' subscription mới.');
  await Promise.all([load(),loadSubscriptions()]);
});
$('export').addEventListener('click', async e=>{
  const button=e.currentTarget;
  button.disabled=true;
  try{
    const state=await api('backup');
    const url=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;link.download='gtk-thu-chi-'+today()+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    text('notice','Đã tải bản sao. Giữ tệp ở nơi riêng tư.');
  }catch(e){$('load-error').hidden=false;text('load-error',e.message);}
  finally{button.disabled=false;}
});
function changeMonth() {
  text('notice','');
  load(true);
}
month.addEventListener('change',changeMonth);
$('previous-month').addEventListener('click',()=>{
  if (!month.checkValidity()) month.value=today().slice(0,7);
  month.stepDown();
  changeMonth();
});
$('next-month').addEventListener('click',()=>{
  if (!month.checkValidity()) month.value=today().slice(0,7);
  month.stepUp();
  changeMonth();
});
$('retry').addEventListener('click',()=>load());
for(const id of ['kind-filter','category-filter'])$(id).addEventListener('change',renderRows);

for (const link of document.querySelectorAll('[data-view]')) {
  link.addEventListener('click', e => {
    e.preventDefault();
    setView(link.dataset.view);
  });
}
$('go-ledger').addEventListener('click', e => {
  e.preventDefault();
  setView('ledger');
});
document.querySelector('.brand').addEventListener('click', e => {
  e.preventDefault();
  setView('ledger');
});
window.addEventListener('hashchange', () => {
  setView(location.hash === '#sub-ai' ? 'ai' : 'ledger', false);
});

setView(currentView, false);
load(true);
loadSubscriptions();
