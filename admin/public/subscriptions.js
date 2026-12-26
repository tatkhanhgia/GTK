// Monthly billing on plain YYYY-MM-DD strings, which sort chronologically.
const pad = n => String(n).padStart(2,'0');

export function shiftMonth(month,offset) {
  const [y,m] = month.split('-').map(Number);
  const index = y*12 + m-1 + offset;
  return Math.floor(index/12)+'-'+pad(index%12+1);
}

// A subscription started on the 31st is charged on the last day of shorter months.
export function chargeIn(sub,month) {
  const [y,m] = month.split('-').map(Number);
  const lastOfMonth = new Date(Date.UTC(y,m,0)).getUTCDate();
  const day = month+'-'+pad(Math.min(Number(sub.first_day.slice(8)),lastOfMonth));
  return day < sub.first_day || (sub.last_day && day > sub.last_day) ? null : day;
}

export function nextCharge(sub,today) {
  const month = sub.first_day > today ? sub.first_day.slice(0,7) : today.slice(0,7);
  return [month,shiftMonth(month,1)].map(m=>chargeIn(sub,m)).find(day=>day && day > today) ?? null;
}

// A charge dated today counts as paid.
export function overview(subs,today) {
  const month = today.slice(0,7), following = shiftMonth(month,1);
  const result = {month,following,paid:0,remaining:0,next:0,upcoming:[],stopped:[]};
  for (const sub of subs) {
    const current = chargeIn(sub,month), day = nextCharge(sub,today);
    const paidDay = current && current <= today ? current : null;
    if (paidDay) result.paid += sub.amount;
    else if (current) result.remaining += sub.amount;
    if (chargeIn(sub,following)) result.next += sub.amount;
    (day ? result.upcoming : result.stopped).push({sub,day,paidDay});
  }
  result.upcoming.sort((a,b)=>a.day.localeCompare(b.day) || a.sub.name.localeCompare(b.sub.name,'vi'));
  result.stopped.sort((a,b)=>b.sub.last_day.localeCompare(a.sub.last_day));
  return result;
}
