/* ===== 時間計算（純函式，正式版前後端可共用） ===== */
const toMin = s => /^\d{1,2}:\d{2}$/.test(s||'') ? +s.split(':')[0]*60 + +s.split(':')[1] : null;
const toHM = m => String(Math.floor(m/60)).padStart(2,'0') + ':' + String(m%60).padStart(2,'0');
const hasNum = v => v !== '' && v != null && !isNaN(v);

/* 修改開始／結束／時長其中一項，回傳保持一致的新資料；不合理時回傳 {error} */
function editTime(item, field, value){
  const it = {...item};
  if(field === 'dur'){
    if(value === ''){ it.dur=''; if(it.start && it.end) it.end=''; return it; }
    const d = Math.round(+value);
    if(!(d > 0)) return {error:'時長需大於 0 分鐘'};
    const s = toMin(it.start), e = toMin(it.end);
    if(s != null){ if(s+d > 1439) return {error:'結束時間會超過當天 23:59'}; it.end = toHM(s+d); }
    else if(e != null){ if(e-d < 0) return {error:'開始時間會早於當天 00:00'}; it.start = toHM(e-d); }
    it.dur = d; return it;
  }
  it[field] = value;
  if(value === '') return it;               // 清空一欄時，不代填其他欄位
  const s = toMin(it.start), e = toMin(it.end);
  if(field === 'start'){
    if(hasNum(it.dur)){ if(s + +it.dur > 1439) return {error:'結束時間會超過當天 23:59'}; it.end = toHM(s + +it.dur); }
    else if(e != null){ if(e <= s) return {error:'開始時間需早於結束時間'}; it.dur = e-s; }
  } else {
    if(s != null){ if(e <= s) return {error:'結束時間需晚於開始時間'}; it.dur = e-s; }
    else if(hasNum(it.dur)){ if(e - +it.dur < 0) return {error:'開始時間會早於當天 00:00'}; it.start = toHM(e - +it.dur); }
  }
  return it;
}

/* 可連動的後續流程：排在後面，且原本就在此流程結束後才開始（同時進行的不動） */
function followers(list, id, oldEnd){
  const i = list.findIndex(x => x.id === id), end = toMin(oldEnd);
  if(end == null) return [];
  return list.slice(i+1).filter(x => {
    const t = toMin(x.start) ?? toMin(x.end);
    return t != null && t >= end;
  });
}
/* 整體平移，空檔原樣保留；未定時間的流程不會被填入 */
function shiftItems(items, delta){
  const bad = items.some(x => [toMin(x.start),toMin(x.end)].some(t => t != null && (t+delta < 0 || t+delta > 1439)));
  if(bad) return false;
  items.forEach(x => {
    if(x.start) x.start = toHM(toMin(x.start)+delta);
    if(x.end) x.end = toHM(toMin(x.end)+delta);
  });
  return true;
}
function overlaps(list){
  const r = {};
  list.forEach((a,i) => list.forEach((b,j) => {
    const as=toMin(a.start), ae=toMin(a.end), bs=toMin(b.start), be=toMin(b.end);
    if(i!==j && as!=null && ae!=null && bs!=null && be!=null && as<be && bs<ae) (r[a.id] ||= []).push(j+1);
  }));
  return r;
}
function totals(list){
  const sum = list.reduce((n,x) => n + (hasNum(x.dur) ? +x.dur : 0), 0);
  const noDur = list.filter(x => !hasNum(x.dur)).length;
  const st = list.map(x => toMin(x.start)).filter(v => v!=null);
  const en = list.map(x => toMin(x.end)).filter(v => v!=null);
  const from = st.length ? Math.min(...st) : null, to = en.length ? Math.max(...en) : null;
  const span = from!=null && to!=null && to>from ? to-from : null;
  const untimed = list.filter(x => !x.start || !x.end).length;
  return {sum, noDur, from, to, span, untimed};
}
if(typeof module !== 'undefined') module.exports = {toMin,toHM,editTime,followers,shiftItems,overlaps,totals};
