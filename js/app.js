/* ===== 狀態與儲存（原型：只存在此瀏覽器） ===== */
const KEY = 'ecasso-proto-v2';
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch(e) { S = seed(); }
let failSave = false, saveTimer, open = new Set(), draft = null, pending = null, flash = '';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(u) ? u : '';
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2,5);
const mem = id => S.members.find(m => m.id === id);
const act = id => S.acts.find(a => a.id === id);
const flowOf = id => S.flow.filter(t => t.aid === id);
const matsOf = id => S.materials.filter(m => m.aid === id);
const titleOf = a => a.title.trim() || '未命名提案';
const coverOf = a => a.cover || a.images[0] || '';
const planList = () => S.acts.filter(a => a.planned && a.year === S.year).sort((a,b) => a.order - b.order);
const openActs = () => S.acts.filter(a => !a.held);          // 提案不分年度，辦過才從清單消失
const unplanned = () => openActs().filter(a => !a.planned);
let isAdmin = () => S.me === 'cc';                          // 正式版由後端依 Members 的 role 驗證
const monthText = a => a.month ? '預計 ' + a.month + ' 月' : '月份未定';
const dateText = a => a.date ? a.date.replace(/-/g,'/') : '確切日期未定';

function setSave(text, err){ const el = $('#save'); el.textContent = text; el.classList.toggle('err', !!err); }
function save(){
  setSave('儲存中…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      if(failSave) throw 0;
      localStorage.setItem(KEY, JSON.stringify(S));
      setSave('已暫存於此瀏覽器');
    } catch(e) { setSave('儲存失敗，內容保留在畫面上', true); }
  }, 400);
}

/* 占位圖：藍圖方格 + 原始 Logo */
const imgOr = (src, cls, alt) => src
  ? `<img class="${cls}" src="${src}" alt="${esc(alt)}">`
  : `<img class="${cls}" src="${PLACEHOLDER}" alt="尚未上傳圖片">`;


function confirmBox(msg, okText, fn){
  const d = $('#dlg');
  d.className = '';
  d.innerHTML = `<div class="stack"><p>${esc(msg)}</p><div class="row between"><button class="btn" data-a="close">取消</button><button class="btn pri" id="ok">${esc(okText)}</button></div></div>`;
  $('#ok').onclick = () => { d.close(); fn(); };
  d.showModal();
}

/* ===== 元件 ===== */
function chips(a){
  return `<div class="row">${S.members.map(m => {
    const on = m.id === a.proposer || S.interests[a.id]?.[m.id];
    return `<span class="mem ${on?'on':''}">${on?'♥':'♡'} ${m.name}</span>`;
  }).join('')}</div>`;
}
function wantBtn(a){
  const mine = a.proposer === S.me, on = mine || !!S.interests[a.id]?.[S.me];
  return `<button class="btn want" data-a="want" data-id="${a.id}" aria-pressed="${on}" ${mine?'disabled':''}>${on?'♥ 已想玩':'♡ 想玩這個'}</button>`;
}
const heldBtn = a => `<button class="btn" data-a="held" data-id="${a.id}">${a.held?'取消已舉辦':'標記為已舉辦'}</button>`;
function pcard(a){
  return `<article class="card pcard">
    <a class="imgbox" href="#p-${a.id}">${imgOr(coverOf(a),'',titleOf(a))}${coverOf(a).startsWith('data:image/svg')?'<span class="tag">示意圖</span>':''}</a>
    <div class="pad"><h3><a href="#p-${a.id}">${esc(titleOf(a))}</a></h3>
      <p class="sum">${esc(a.summary)}</p>
      ${chips(a)}
      <div class="foot">${wantBtn(a)}${a.planned?`<span class="muted">✓ 已排入 ${a.year} 年</span>`:''}</div>
    </div></article>`;
}
const yearSel = () => `<select class="yearsel" id="year" data-c="year" aria-label="年度">${S.dbs.filter(d=>d.active).sort((a,b)=>a.year-b.year).map(d=>`<option value="${d.year}" ${d.year===S.year?'selected':''}>${d.year} 年度</option>`).join('')}</select>`;
const empty = (msg, btn='') => `<div class="card empty stack"><div><img src="${CHAR}" alt=""></div><p>${msg}</p><div>${btn}</div></div>`;

/* ===== 頁面 ===== */
function vHome(){
  const plan = planList().filter(a => !a.held);
  return {cover:`<section class="cover"><img class="scene" src="${COVER}" alt="電卡索在有星系窗景的創作工作室裡工作"><div class="wrap"><div class="copy">
      <p class="eyebrow">E-CASSO STUDIO</p><h1><span>電卡索・</span><span>創作計畫室</span></h1>
      <p class="lead"><span>下一場探索，</span><span>從這裡開始。</span></p><p class="en">Creative Planning Studio</p>
    </div></div></section>`,
  body:`<section class="sec"><div class="head"><h2>年度活動規劃</h2>${yearSel()}</div>
    ${plan.length ? `<ol class="card mini">${plan.slice(0,3).map((a,i)=>`<li><a href="#act-${a.id}-flow"><span class="num">${String(i+1).padStart(2,'0')}</span>${imgOr(coverOf(a),'thumb',titleOf(a))}<span><b>${esc(titleOf(a))}</b><br><span class="muted">${monthText(a)}</span></span><span aria-hidden="true">›</span></a></li>`).join('')}</ol>
    <ol class="roadmap">${plan.slice(0,4).map((a,i)=>`<li><span class="num">${String(i+1).padStart(2,'0')}</span><a class="card" href="#act-${a.id}-flow">${imgOr(coverOf(a),'',titleOf(a))}<div class="pad"><h3>${esc(titleOf(a))}</h3><p>${esc(a.summary)}</p><p class="muted">${monthText(a)}</p></div></a></li>`).join('')}</ol>` : empty('這個年度沒有待舉辦的活動。','<a class="btn pri" href="#proposals">去看提案</a>')}
    <p><a class="btn text" href="#plan">查看完整規劃 →</a></p></section>`};
}
function vProposals(){
  const props = openActs();
  return {body:`<div class="sec"><div class="head"><h1>活動提案</h1><a class="btn pri" href="#new">＋ 新增提案</a></div>
    ${props.length ? `<div class="grid">${props.map(pcard).join('')}</div>` : empty('還沒有提案，把第一個想玩的點子放進來。')}</div>`};
}
function projectShell(a, tab, inner){
  const t = totals(flowOf(a.id));
  return `<a class="back" href="${tab==='info'?'#proposals':'#flow'}">← ${tab==='info'?'所有提案':'所有活動'}</a>
  <div class="phead"><h1>${esc(titleOf(a))}</h1><div class="facts">
    <span><b>${monthText(a)}</b></span><span><b>${dateText(a)}</b></span><span>地點 <b>${locText(a.location)}</b></span>
    <span id="hdr-total">總時長 <b>${totalText(t)}</b></span></div></div>
  <nav class="tabs" aria-label="專案內容">${[['info','提案內容','#p-'+a.id],['flow','活動流程','#act-'+a.id+'-flow'],['mat','材料與費用','#act-'+a.id+'-mat']].map(([k,n,h])=>`<a href="${h}" ${k===tab?'aria-current="page"':''}>${n}</a>`).join('')}</nav>${inner}`;
}
const mins = n => n >= 60 ? Math.floor(n/60)+' 小時' + (n%60 ? ' '+n%60+' 分' : '') : n+' 分鐘';
const totalText = t => t.span != null ? '跨度 ' + mins(t.span) : t.sum ? '已設定 ' + mins(t.sum) : '未定';
const linkList = l => l?.length ? `<ul class="links">${l.filter(x=>safeUrl(x.url)).map(x=>`<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">↗ ${esc(x.label||x.url)}</a></li>`).join('')}</ul>` : '';
const gallery = l => l?.length ? `<div class="gallery">${l.map(s=>`<img src="${s}" alt="參考圖片">`).join('')}</div>` : '';
const block = (h,text,imgs,links) => (text || imgs?.length || links?.length) ? `<section><h2>${h}</h2>${text?`<p class="prose">${esc(text)}</p>`:''}${gallery(imgs)}${linkList(links)}</section>` : '';

function vDetail(id){
  const a = act(id); if(!a) return vProposals();
  return {body: projectShell(a,'info',`<article class="article">
    <p class="big">${esc(a.summary)}</p>
    ${imgOr(coverOf(a),'hero-img',titleOf(a))}
    <div class="stack">${a.held?'<p class="notice">這個活動已舉辦，不再列在提案清單。</p>':''}${chips(a)}
      <div class="row">${wantBtn(a)}${a.planned?`<a class="btn" href="#plan">✓ 已排入 ${a.year} 年</a>`:a.held?'':`<button class="btn pri" data-a="addplan" data-id="${a.id}">加入 ${S.year} 活動規劃</button>`}${heldBtn(a)}<a class="btn" href="#edit-${a.id}">編輯提案</a></div></div>
    ${block('破冰遊戲',a.ice,a.iceImages,a.iceLinks)}
    ${block('主內容',a.main,a.images,a.mainLinks)}
    ${block('參考網站、內容',a.refNotes,a.refImages,a.links)}
  </article>`)};
}

/* ----- 提案編輯 ----- */
function startDraft(id){
  const key = id || 'new';
  if(draft?.key === key) return;
  const a = id ? act(id) : {title:'',summary:'',ice:'',main:'',refNotes:'',cover:'',iceImages:[],images:[],refImages:[],iceLinks:[],mainLinks:[],links:[]};
  draft = {key, data: JSON.parse(JSON.stringify(a)), errors:{}};
}
const lines = l => (l||[]).map(x => x.label ? x.label+' '+x.url : x.url).join('\n');
const parseLinks = t => t.split('\n').map(s=>s.trim()).filter(Boolean).map(s => { const m = s.match(/https?:\/\/\S+/); return m ? {label:s.replace(m[0],'').trim(), url:m[0]} : null; }).filter(Boolean);
function media(imgKey, linkKey){
  const d = draft.data;
  return `<div class="imgs">${d[imgKey].map((s,i)=>`<figure><img src="${s}" alt="已加入圖片"><button type="button" class="btn" data-a="cover" data-k="${imgKey}" data-i="${i}">${d.cover===s?'✓ 目前封面':'設為封面'}</button><button type="button" class="btn danger" data-a="rmimg" data-k="${imgKey}" data-i="${i}">移除</button></figure>`).join('')}</div>
  <label class="f">加入圖片<input type="file" accept="image/*" multiple data-c="upload" data-k="${imgKey}" id="up-${imgKey}"></label>
  <label class="f">參考連結（一行一個，需以 https:// 開頭）<textarea data-d="${linkKey}" id="d-${linkKey}">${esc(draft.raw?.[linkKey] ?? lines(d[linkKey]))}</textarea></label>`;
}
function vEdit(id){
  if(id && !act(id)) return vProposals();
  startDraft(id); const d = draft.data, er = draft.errors;
  const ta = (k,label,ph='') => `<label class="f">${label}<textarea data-d="${k}" id="d-${k}" placeholder="${ph}">${esc(d[k])}</textarea></label>${er[k]?`<p class="err-text">${er[k]}</p>`:''}`;
  return {body:`<div class="editing stack"><div class="editbar">${id?'編輯提案':'新增提案'}・按「儲存提案」後才會生效</div>
    <div class="card formsec"><label class="f">活動名稱（選填）<input data-d="title" id="d-title" value="${esc(d.title)}" placeholder="未填會顯示「未命名提案」"></label>
      <label class="f">一句話介紹玩什麼（必填）<input data-d="summary" id="d-summary" value="${esc(d.summary)}" maxlength="60" placeholder="例如：捏出一隻守護小怪獸"></label>${er.summary?`<p class="err-text">${er.summary}</p>`:''}</div>
    <div class="card formsec"><h2>主內容</h2>${ta('main','怎麼玩、怎麼創作（必填）')}${media('images','mainLinks')}</div>
    <div class="card formsec"><h2>破冰遊戲（選填）</h2>${ta('ice','內容')}${media('iceImages','iceLinks')}</div>
    <div class="card formsec"><h2>參考網站、內容（選填）</h2>${ta('refNotes','補充文字')}${media('refImages','links')}</div>
    ${id?'<button class="btn danger" data-a="delact" data-id="'+id+'">刪除這個提案</button>':''}
    <div class="sticky-actions"><button class="btn" data-a="cancel">取消</button><button class="btn pri" data-a="saveprop">儲存提案</button></div></div>`};
}

/* ----- 場地庫：不分年度，一直保留 ----- */
const venues = () => S.venues || (S.venues = []);
const venueById = id => venues().find(v => v.id === id);
const venueByName = n => n ? venues().find(v => v.name === n) : null;
const locText = n => { const v = venueByName(n); return v ? `<a href="#v-${v.id}">${esc(n)}</a>` : esc(n) || '未定'; };
function vVenues(){
  const list = venues();
  return {body:`<div class="sec"><div class="head"><h1>場地</h1><a class="btn pri" href="#vnew">＋ 新增場地</a></div>
    ${list.length ? `<div class="grid">${list.map(v=>`<article class="card pcard"><a class="imgbox" href="#v-${v.id}">${imgOr(v.images[0],'',v.name)}</a>
      <div class="pad"><h3><a href="#v-${v.id}">${esc(v.name)}</a></h3>${v.location?`<p class="muted">${esc(v.location)}</p>`:''}${v.pros?`<p class="sum">${esc(v.pros)}</p>`:''}</div></article>`).join('')}</div>`
    : empty('還沒有場地，把喜歡的地方收進來。')}</div>`};
}
function vVenue(id){
  const v = venueById(id); if(!v) return vVenues();
  const menu = v.menuImages.length || safeUrl(v.menuUrl);
  return {body:`<a class="back" href="#venues">← 所有場地</a><article class="article">
    ${imgOr(v.images[0],'hero-img',v.name)}
    <div class="stack"><h1>${esc(v.name)}</h1>${v.location?`<p>地點　<b>${esc(v.location)}</b></p>`:''}
      <div class="row">${safeUrl(v.booking)?`<a class="btn pri" href="${esc(v.booking)}" target="_blank" rel="noopener noreferrer">訂位網站 ↗</a>`:''}<a class="btn" href="#vedit-${v.id}">編輯場地</a></div></div>
    ${block('優點',v.pros)}${block('限制',v.limits)}
    ${menu?`<section><h2>菜單</h2><div class="menuimgs">${v.menuImages.map(s=>`<img src="${s}" alt="菜單">`).join('')}</div>${safeUrl(v.menuUrl)?linkList([{label:'線上菜單',url:v.menuUrl}]):''}</section>`:''}
    ${v.images.length?`<section><h2>環境照片</h2>${gallery(v.images)}</section>`:''}
  </article>`};
}
const photos = k => `<div class="imgs">${draft.data[k].map((s,i)=>`<figure><img src="${s}" alt="已加入圖片"><button type="button" class="btn danger" data-a="rmimg" data-k="${k}" data-i="${i}">移除</button></figure>`).join('')}</div>
  <label class="f">加入照片<input type="file" accept="image/*" multiple data-c="upload" data-k="${k}" id="up-${k}"></label>`;
function vVenueEdit(id){
  if(id && !venueById(id)) return vVenues();
  const key = 'venue:' + (id || 'new');
  if(draft?.key !== key) draft = {key, vid:id||'', errors:{}, data: id ? JSON.parse(JSON.stringify(venueById(id))) : {name:'',location:'',pros:'',limits:'',booking:'',menuUrl:'',images:[],menuImages:[]}};
  const d = draft.data, er = draft.errors;
  const err = k => er[k] ? `<p class="err-text">${er[k]}</p>` : '';
  const input = (k,label,ph='') => `<label class="f">${label}<input data-d="${k}" id="d-${k}" value="${esc(d[k])}" placeholder="${ph}"></label>${err(k)}`;
  const ta = (k,label,ph) => `<label class="f">${label}<textarea data-d="${k}" id="d-${k}" placeholder="${ph}">${esc(d[k])}</textarea></label>`;
  return {body:`<div class="editing stack"><div class="editbar">${id?'編輯場地':'新增場地'}・按「儲存場地」後才會生效</div>
    <div class="card formsec">${input('name','名稱（必填）')}${input('location','地點','地址或附近捷運站')}${input('booking','訂位網站','https://')}</div>
    <div class="card formsec">${ta('pros','優點','例如：採光好、可包場')}${ta('limits','限制','例如：人數上限、低消、用餐時間')}</div>
    <div class="card formsec"><h2>環境照片</h2><p class="muted">第一張會當封面。</p>${photos('images')}</div>
    <div class="card formsec"><h2>菜單</h2>${photos('menuImages')}${input('menuUrl','菜單連結（選填）','https://')}</div>
    ${id?`<button class="btn danger" data-a="delvenue" data-id="${id}">刪除這個場地</button>`:''}
    <div class="sticky-actions"><button class="btn" data-a="vcancel">取消</button><button class="btn pri" data-a="savevenue">儲存場地</button></div></div>`};
}

/* ----- 年度規劃 ----- */
function mismatch(list){
  const out = []; let last = 0;
  list.forEach(a => {
    const m = a.date ? +a.date.slice(5,7) : +a.month;
    if(a.date && a.month && +a.date.slice(5,7) !== +a.month) out.push(`「${titleOf(a)}」的日期和預計月份不同月`);
    if(m){ if(m < last) out.push(`「${titleOf(a)}」排在較晚月份的活動之後`); last = Math.max(last,m); }
  });
  return out;
}
function planItem(a,i,n){
  const key = 'pl-'+a.id, on = !a.held && open.has(key), num = `<span class="num">${String(i+1).padStart(2,'0')}</span>`, v = venueByName(a.location);
  return `<li class="card" data-id="${a.id}"><div class="ph">
    ${on?`<button class="handle" data-drag="${a.id}" aria-label="拖曳排序 ${esc(titleOf(a))}">${num}⠿</button>`:num}${imgOr(coverOf(a),'thumb',titleOf(a))}
    <a href="#act-${a.id}-flow"><b>${esc(titleOf(a))} ›</b><span class="muted">${a.held?'已舉辦・'+(a.date?dateText(a):monthText(a)):monthText(a)+'・'+(a.date?dateText(a):'日期未定')}</span></a>
    ${a.held?'':`<button class="chev" id="ch-${a.id}" data-a="toggle" data-id="${key}" aria-expanded="${on}" aria-label="${on?'收合':'展開'} ${esc(titleOf(a))}">${on?'▴':'▾'}</button>`}</div>
    ${on?`<div class="fields">
      <label class="f">預計月份<select id="mo-${a.id}" data-c="plan" data-id="${a.id}" data-f="month"><option value="">未定</option>${Array.from({length:12},(_,m)=>`<option value="${m+1}" ${+a.month===m+1?'selected':''}>${m+1} 月</option>`).join('')}</select></label>
      <label class="f">確切日期<input type="date" id="dt-${a.id}" data-c="plan" data-id="${a.id}" data-f="date" value="${a.date}"></label>
      <label class="f wide">活動地點<input id="lo-${a.id}" data-c="plan" data-id="${a.id}" data-f="location" value="${esc(a.location)}" placeholder="未定"></label>
      ${venues().length?`<label class="f wide">從場地庫挑<select id="vp-${a.id}" data-c="venuepick" data-id="${a.id}"><option value="">選一個場地…</option>${venues().map(x=>`<option value="${x.id}" ${x.name===a.location?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:''}
      ${v?`<a class="btn text wide" href="#v-${v.id}">查看場地 ›</a>`:''}</div>
    <div class="row"><button class="btn" data-a="move" data-id="${a.id}" data-n="-1" ${i?'':'disabled'}>↑ 上移</button><button class="btn" data-a="move" data-id="${a.id}" data-n="1" ${i<n-1?'':'disabled'}>↓ 下移</button><button class="btn text" data-a="unplan" data-id="${a.id}">移出規劃</button>${heldBtn(a)}</div>`:''}</li>`;
}
function vPlan(){
  const list = planList(), rest = unplanned(), w = mismatch(list);
  return {body:`<div class="sec"><div class="head"><h1>活動規劃</h1>${yearSel()}</div>
    ${w.length?`<p class="notice">順序與月份提醒（不影響操作）：${w.map(esc).join('；')}</p>`:''}
    ${list.length?`<p class="muted">點右側箭頭可以修改時間、地點和順序。</p><ol class="plan" id="plan">${list.map((a,i)=>planItem(a,i,list.length)).join('')}</ol>`
    : empty('這個年度還沒有排入活動，從下面的提案加入。')}</div>
    ${rest.length?`<div class="sec"><div class="head"><h2>尚未排入的提案</h2></div><ul class="plan">${rest.map(a=>`<li class="card"><div class="ph rest">${imgOr(coverOf(a),'thumb',titleOf(a))}<a href="#p-${a.id}"><b>${esc(titleOf(a))} ›</b></a><button class="btn" data-a="addplan" data-id="${a.id}">加入規劃</button></div></li>`).join('')}</ul></div>`:''}`};
}
function vFlowIndex(){
  const list = planList().concat(unplanned());
  return {body:`<div class="sec"><div class="head"><h1>活動流程</h1>${yearSel()}</div><p class="muted" style="margin-bottom:10px">選一個活動開始編輯。</p>
    ${list.length?`<ul class="card mini" style="display:block">${list.map(a=>`<li><a href="#act-${a.id}-flow" style="grid-template-columns:76px minmax(0,1fr) auto">${imgOr(coverOf(a),'thumb',titleOf(a))}<span><b>${esc(titleOf(a))}</b><br><span class="muted">${a.held?'已舉辦':a.planned?monthText(a):'尚未排入規劃'}・${flowOf(a.id).length} 個流程</span></span><span>›</span></a></li>`).join('')}</ul>`:empty('這個年度還沒有活動。')}</div>`};
}

/* ----- 活動流程 ----- */
const isWide = () => matchMedia('(min-width:1024px)').matches;
const timeText = t => t.start && t.end ? `${t.start}–${t.end}` : t.start ? `${t.start} 開始` : t.end ? `${t.end} 結束` : '時間未定';
const durText = t => hasNum(t.dur) ? (t.start&&t.end?'':'預計 ') + t.dur + ' 分鐘' : '';
const whoText = w => !w.length ? '未指派' : w.length === S.members.length ? '全員' : w.map(i=>mem(i).name).join('、');
const people = (kind,x) => `<div class="people" role="group" aria-label="負責人">${S.members.map(m=>`<button type="button" id="w-${x.id}-${m.id}" data-a="who" data-kind="${kind}" data-id="${x.id}" data-m="${m.id}" aria-pressed="${x.who.includes(m.id)}">${m.name}</button>`).join('')}</div>`;
const fin = (t,f,type,extra='') => `<input id="${f}-${t.id}" data-c="flow" data-id="${t.id}" data-f="${f}" type="${type}" value="${esc(t[f])}" aria-label="${({start:'開始時間',end:'結束時間',dur:'時長（分鐘）',title:'流程名稱'})[f]}" ${extra}>`;
const ftxt = (t,f,label) => `<textarea id="${f}-${t.id}" data-c="flow" data-id="${t.id}" data-f="${f}" aria-label="${label}" rows="1">${esc(t[f])}</textarea>`;
const extras = t => `<div class="stack">${t.images.length?`<div class="imgs">${t.images.map((s,i)=>`<figure><img src="${s}" alt="流程參考圖片"><button class="btn danger" data-a="rmfimg" data-id="${t.id}" data-i="${i}">移除</button></figure>`).join('')}</div>`:''}
  <label class="f">參考圖片<input type="file" accept="image/*" data-c="fupload" data-id="${t.id}" id="fu-${t.id}"></label>
  <label class="f">參考連結（一行一個）<textarea id="ln-${t.id}" data-c="flow" data-id="${t.id}" data-f="links">${esc(lines(t.links))}</textarea></label>${linkList(t.links)}</div>`;
const fops = (t,i,n) => `<div class="row"><button class="btn" data-a="fmove" data-id="${t.id}" data-n="-1" ${i?'':'disabled'}>↑ 上移</button><button class="btn" data-a="fmove" data-id="${t.id}" data-n="1" ${i<n-1?'':'disabled'}>↓ 下移</button><button class="btn" data-a="fcopy" data-id="${t.id}">複製</button><button class="btn danger" data-a="fdel" data-id="${t.id}">刪除</button></div>`;
const warnText = (ov,id) => ov[id] ? `與第 ${ov[id].join('、')} 項時間重疊` : '';

function totalsBox(list){
  const t = totals(list);
  return `<div><span>各流程時長加總</span><b>${t.sum?mins(t.sum):'—'}</b><span>${t.noDur?t.noDur+' 項未設定時長':'皆已設定'}</span></div>
  <div><span>最早開始到最晚結束</span><b>${t.span!=null?mins(t.span):'—'}</b><span>${t.span!=null?toHM(t.from)+'–'+toHM(t.to)+(t.untimed?`，${t.untimed} 項時間未定未計入`:''):'尚無完整時間'}</span></div>`;
}
function vFlow(id){
  const a = act(id); if(!a) return vFlowIndex();
  const list = flowOf(id), ov = overlaps(list), n = list.length;
  const ins = i => `<div class="ins"><button data-a="fins" data-aid="${id}" data-i="${i}">＋ 在此插入流程</button></div>`;
  let inner;
  if(!n) inner = empty('還沒有流程。可以先只寫名稱，時間之後再填。');
  else if(isWide()){
    inner = `<div class="card pad"><table class="tbl"><colgroup><col style="width:46px"><col style="width:72px"><col style="width:72px"><col style="width:64px"><col style="width:17%"><col><col style="width:14%"><col style="width:148px"><col style="width:50px"></colgroup>
    <thead><tr><th>順序</th><th>開始</th><th>結束</th><th>分鐘</th><th>流程名稱</th><th>活動內容</th><th>備註</th><th>負責人</th><th></th></tr></thead><tbody>
    ${list.map((t,i)=>`${i?`<tr class="ir"><td colspan="9"><button data-a="fins" data-aid="${id}" data-i="${i}">＋ 在此插入</button></td></tr>`:''}
    <tr><td><span class="num">${i+1}</span></td>
      <td>${fin(t,'start','text','placeholder="—" inputmode="numeric"')}</td><td>${fin(t,'end','text','placeholder="—" inputmode="numeric"')}</td><td>${fin(t,'dur','text','placeholder="—" inputmode="numeric"')}</td>
      <td>${fin(t,'title','text')}<span class="warn-line" id="ov-${t.id}">${warnText(ov,t.id)}</span></td><td>${ftxt(t,'content','活動內容')}</td><td>${ftxt(t,'notes','備註')}</td><td>${people('flow',t)}</td>
      <td><button class="btn text" data-a="toggle" data-id="${t.id}" aria-expanded="${open.has(t.id)}" aria-label="更多操作">⋯</button></td></tr>
    ${open.has(t.id)?`<tr class="more"><td colspan="9"><div class="stack">${fops(t,i,n)}${extras(t)}</div></td></tr>`:''}`).join('')}
    </tbody></table></div>`;
  } else {
    inner = `<div class="flow">${list.map((t,i)=>`${i?ins(i):''}<div class="card">
      <button class="fhead" id="h-${t.id}" data-a="toggle" data-id="${t.id}" aria-expanded="${open.has(t.id)}"><span class="num">${i+1}</span>
        <span><span class="t" id="ht-${t.id}">${timeText(t)}${durText(t)?'・'+durText(t):''}</span><span class="n" id="hn-${t.id}">${esc(t.title)||'未命名流程'}</span><span class="muted">${whoText(t.who)}</span><br><span class="warn-line" id="ov-${t.id}">${warnText(ov,t.id)}</span></span><span aria-hidden="true">${open.has(t.id)?'▴':'▾'}</span></button>
      ${open.has(t.id)?`<div class="fbody"><div class="times"><label class="f">開始時間${fin(t,'start','time')}</label><label class="f">結束時間${fin(t,'end','time')}</label><label class="f dur">時長（分鐘）${fin(t,'dur','number','min="1" inputmode="numeric" placeholder="未定"')}</label></div>
        <label class="f">流程名稱${fin(t,'title','text')}</label><label class="f">活動內容${ftxt(t,'content','活動內容')}</label><label class="f">備註${ftxt(t,'notes','備註')}</label>
        <div><p class="muted">負責人（可多選）</p>${people('flow',t)}</div>${extras(t)}${fops(t,i,n)}</div>`:''}</div>`).join('')}</div>`;
  }
  return {body: projectShell(a,'flow',`<div class="card totals" id="totals">${totalsBox(list)}</div>${n?`<p style="margin-bottom:12px"><button class="btn" data-a="export" data-aid="${id}">確定流程，輸出行程圖</button></p>`:''}${inner}
    <p style="margin-top:14px"><button class="btn pri" data-a="fins" data-aid="${id}" data-i="${n}">＋ 新增流程</button></p>`)};
}
/* 只更新時間相關欄位，避免編輯中畫面重繪 */
function refreshFlow(aid){
  const list = flowOf(aid), ov = overlaps(list);
  list.forEach(t => {
    ['start','end','dur'].forEach(f => { const el = $(`#${f}-${t.id}`); if(el) el.value = t[f]; });
    const ht = $('#ht-'+t.id); if(ht) ht.textContent = timeText(t) + (durText(t)?'・'+durText(t):'');
    const hn = $('#hn-'+t.id); if(hn) hn.textContent = t.title || '未命名流程';
    const o = $('#ov-'+t.id); if(o) o.textContent = warnText(ov,t.id);
  });
  $('#totals').innerHTML = totalsBox(list);
  $('#hdr-total').innerHTML = `總時長 <b>${totalText(totals(list))}</b>`;
}
function showShift(){
  const box = $('#shift');
  let ok = false;
  if(pending){
    const t = S.flow.find(x=>x.id===pending.id);
    if(t && t.end){
      const delta = toMin(t.end) - toMin(pending.oldEnd), f = followers(flowOf(t.aid), t.id, pending.oldEnd);
      if(delta && f.length){
        ok = true;
        box.innerHTML = `<div><p>「${esc(t.title)||'此流程'}」結束時間${delta<0?'提早':'延後'} ${Math.abs(delta)} 分鐘。後續 ${f.length} 個流程要一起調整嗎？</p>
        <div class="row"><button class="btn" data-a="only">僅修改此流程</button><button class="btn pri" data-a="shift">連動後續流程</button></div></div>`;
      }
    }
  }
  box.hidden = !ok;
}

/* ----- 材料與費用 ----- */
const total = id => matsOf(id).reduce((n,m)=>n+(+m.cost||0),0);
const nt = n => 'NT$ ' + Number(n||0).toLocaleString('zh-TW');
const min_ = (m,f,type,label,extra='') => `<input id="m${f}-${m.id}" data-c="mat" data-id="${m.id}" data-f="${f}" type="${type}" value="${esc(m[f])}" aria-label="${label}" ${extra}>`;
const ready = m => `<input type="checkbox" id="mready-${m.id}" data-c="mat" data-id="${m.id}" data-f="ready" ${m.ready?'checked':''} aria-label="已準備：${esc(m.name)}">`;
function vMat(id){
  const a = act(id); if(!a) return vFlowIndex();
  const list = matsOf(id);
  let inner;
  if(!list.length) inner = empty('還沒有材料。');
  else if(isWide()){
    inner = `<div class="card pad"><table class="tbl"><colgroup><col style="width:64px"><col style="width:20%"><col style="width:80px"><col style="width:80px"><col style="width:200px"><col style="width:120px"><col><col style="width:60px"></colgroup>
    <thead><tr><th>已準備</th><th>材料名稱</th><th>數量</th><th>單位</th><th>負責人</th><th>費用 NT$</th><th>備註</th><th></th></tr></thead><tbody>
    ${list.map(m=>`<tr><td>${ready(m)}</td><td>${min_(m,'name','text','材料名稱')}</td><td>${min_(m,'qty','number','數量','min="0"')}</td><td>${min_(m,'unit','text','單位')}</td><td>${people('mat',m)}</td><td>${min_(m,'cost','number','費用','min="0"')}</td><td>${min_(m,'notes','text','備註')}</td><td><button class="btn text danger" data-a="mdel" data-id="${m.id}" aria-label="刪除 ${esc(m.name)}">✕</button></td></tr>`).join('')}
    </tbody></table></div>`;
  } else {
    inner = `<div class="mat">${list.map(m=>`<div class="card"><div class="mh"><label class="check">${ready(m)}</label>
      <button id="h-${m.id}" data-a="toggle" data-id="${m.id}" aria-expanded="${open.has(m.id)}"><b>${esc(m.name)||'未命名材料'}</b><br><span class="muted">${esc(m.qty)} ${esc(m.unit)}・${whoText(m.who)}・${m.ready?'已準備':'未準備'}</span></button><span class="money">${nt(m.cost)}</span></div>
      ${open.has(m.id)?`<div class="fbody"><label class="f">材料名稱${min_(m,'name','text','材料名稱')}</label><div class="times"><label class="f">數量${min_(m,'qty','number','數量','min="0" inputmode="decimal"')}</label><label class="f">單位（選填）${min_(m,'unit','text','單位')}</label></div>
        <label class="f">費用 NT$（此項總額）${min_(m,'cost','number','費用','min="0" inputmode="numeric"')}</label><div><p class="muted">負責人</p>${people('mat',m)}</div><label class="f">備註${min_(m,'notes','text','備註')}</label><button class="btn danger" data-a="mdel" data-id="${m.id}">刪除材料</button></div>`:''}</div>`).join('')}</div>`;
  }
  return {body: projectShell(a,'mat',`${inner}<div class="card total" style="margin-top:12px"><span>總費用</span><span class="money" id="mtotal">${nt(total(id))}</span></div>
    <p style="margin-top:14px"><button class="btn pri" data-a="madd" data-aid="${id}">＋ 新增材料</button></p>`)};
}

/* ----- 資料庫設定 ----- */
let dbForm = {name:'',year:'',url:'',msg:''};
function vDb(){
  return {body:`<div class="editing stack"><h1>資料庫設定</h1>
    <p class="notice">這一頁是介面示範。目前沒有連接任何 Google Sheets，也不會檢查存取權限。</p>
    ${S.dbs.slice().sort((a,b)=>a.year-b.year).map(d=>`<div class="card pad row between"><div><h3>${d.year} 年度資料庫</h3><p class="muted">${esc(d.name)}<br>${d.active?'示範資料・啟用中':'已停用（原始資料不刪除）'}</p></div><button class="btn" data-a="dbtoggle" data-y="${d.year}">${d.active?'停用':'啟用'}</button></div>`).join('')}
    <div class="card formsec"><h2>新增年度資料庫</h2>
      <label class="f">年度<input id="db-year" data-db="year" inputmode="numeric" placeholder="2028" value="${esc(dbForm.year)}"></label>
      <label class="f">資料庫名稱<input id="db-name" data-db="name" placeholder="2028 電卡索活動資料庫" value="${esc(dbForm.name)}"></label>
      <label class="f">Google Sheets 網址<input id="db-url" data-db="url" placeholder="https://docs.google.com/spreadsheets/d/…" value="${esc(dbForm.url)}"></label>
      <button class="btn pri" data-a="dbadd">檢查並加入示範清單</button>${dbForm.msg}
      <button class="btn" disabled>初始化資料庫（第三階段開放）</button></div>
    <div class="card formsec"><h2>團隊成員</h2>${S.members.map(m=>`<div class="row between"><b>${m.name}</b><span class="muted">${m.id==='cc'?'管理者':'成員'}・Email 記錄在 Members 分頁</span></div>`).join('')}</div>
    <div class="card formsec"><h2>原型測試工具</h2><label class="row"><input type="checkbox" data-c="fail" id="fail" ${failSave?'checked':''}>模擬儲存失敗</label><button class="btn danger" data-a="reset">重設示範資料</button></div></div>`};
}

/* ----- 輸出行程圖（備註不會放進圖片） ----- */
function wrapText(ctx, text, width){
  const out = [];
  String(text).split('\n').forEach(par => {
    let line = '';
    // 英文單字不拆開，中文逐字換行
    (par.match(/[A-Za-z0-9:\/.\-_'’]+\s?|./gu) || []).forEach(w => {
      if(line && ctx.measureText(line + w).width > width){ out.push(line); line = w.trimStart(); }
      else line += w;
      while(ctx.measureText(line).width > width){       // 超長網址
        let i = line.length - 1;
        while(i > 1 && ctx.measureText(line.slice(0,i)).width > width) i--;
        out.push(line.slice(0,i)); line = line.slice(i);
      }
    });
    out.push(line);
  });
  return out;
}
function drawItinerary(a, opt){
  const W = 1080, X = 300, TW = W - X - 60, font = (s,w=400) => `${w} ${s}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const lines = (text, f) => { g.font = f; return wrapText(g, text, TW); };
  g.font = font(56,700); const title = wrapText(g, titleOf(a), W - 120);
  g.font = font(30); const place = a.location ? wrapText(g, '地點　' + a.location, W - 120) : [];
  const rows = flowOf(a.id).map(t => {
    const r = { t, title: lines(t.title || '未命名流程', font(38,700)),
      body: opt.content && t.content ? lines(t.content, font(28)) : [],
      who: opt.who && t.who.length ? lines('負責：' + whoText(t.who), font(26)) : [] };
    r.h = Math.max(120, 56 + r.title.length*54 + r.body.length*42 + r.who.length*40);
    return r;
  });
  const head = 190 + title.length*72 + place.length*44;
  c.width = W; c.height = head + rows.reduce((n,r)=>n+r.h, 0) + 130;
  g.textBaseline = 'top';
  g.fillStyle = '#FAF9F6'; g.fillRect(0,0,W,c.height);
  g.fillStyle = '#063C8C'; g.fillRect(0,0,W,head);
  g.strokeStyle = '#ffffff22'; g.lineWidth = 1.5;
  for(let x=0;x<=W;x+=45){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,head); g.stroke(); }
  for(let y=0;y<=head;y+=45){ g.beginPath(); g.moveTo(0,y); g.lineTo(W,y); g.stroke(); }
  g.fillStyle = '#D5DFEE'; g.font = font(26,500); g.fillText('E-CASSO STUDIO｜行程表', 60, 54);
  let y = 110;
  g.fillStyle = '#fff'; g.font = font(56,700); title.forEach(l => { g.fillText(l,60,y); y += 72; });
  g.font = font(30); g.fillText(a.date ? dateText(a) : monthText(a), 60, y+8); y += 52;
  place.forEach(l => { g.fillText(l,60,y); y += 44; });
  y = head;
  rows.forEach(r => {
    const t = r.t;
    g.strokeStyle = '#DEDCD5'; g.lineWidth = 2; g.beginPath(); g.moveTo(60,y+r.h); g.lineTo(W-60,y+r.h); g.stroke();
    g.fillStyle = '#205A96'; g.font = font(40,700); g.fillText(t.start || (t.end ? '～' : '—'), 60, y+30);
    g.fillStyle = '#5B6472'; g.font = font(26);
    const sub = t.end ? '– ' + t.end : hasNum(t.dur) ? t.dur + ' 分鐘' : '';
    g.fillText(sub, 60, y+84);
    let ty = y + 28;
    g.fillStyle = '#14264A'; g.font = font(38,700); r.title.forEach(l => { g.fillText(l,X,ty); ty += 54; });
    g.fillStyle = '#252C36'; g.font = font(28); r.body.forEach(l => { g.fillText(l,X,ty); ty += 42; });
    g.fillStyle = '#5B6472'; g.font = font(26); r.who.forEach(l => { g.fillText(l,X,ty+4); ty += 40; });
    y += r.h;
  });
  g.fillStyle = '#5B6472'; g.font = font(26); g.textAlign = 'center';
  g.fillText('電卡索・創作計畫室', W/2, y+50);
  return c;
}
function exportDialog(aid){
  const a = act(aid), d = $('#dlg');
  d.className = 'export';
  d.innerHTML = `<div class="stack"><h2>行程圖</h2>
    <label class="row"><input type="checkbox" id="ex-content">顯示活動內容</label>
    <label class="row"><input type="checkbox" id="ex-who">顯示負責人</label>
    <div class="preview"><img id="ex-img" alt="行程圖預覽"></div>
    <p class="muted">手機也可以長按圖片儲存。</p>
    <div class="row between"><button class="btn" data-a="close">關閉</button><a class="btn pri" id="ex-dl">下載圖片</a></div></div>`;
  const update = () => {
    const url = drawItinerary(a, {content: $('#ex-content').checked, who: $('#ex-who').checked}).toDataURL('image/png');
    $('#ex-img').src = url; $('#ex-dl').href = url;
    $('#ex-dl').download = titleOf(a).replace(/[\\/:*?"<>|]/g,'') + ' 行程表.png';
  };
  $('#ex-content').onchange = $('#ex-who').onchange = update;
  update();
  d.showModal();
}

/* ===== 路由與繪製 ===== */
function route(){ return location.hash.slice(1) || 'home'; }
function render(){
  const r = route(), keep = document.activeElement?.id;
  let v, nav = 'home', m;
  if((m = r.match(/^p-(\w+)$/))){ v = vDetail(m[1]); nav='proposals'; }
  else if((m = r.match(/^edit-(\w+)$/))){ v = vEdit(m[1]); nav='proposals'; }
  else if(r==='new'){ v = vEdit(); nav='proposals'; }
  else if((m = r.match(/^act-(\w+)-(flow|mat)$/))){ v = m[2]==='flow'?vFlow(m[1]):vMat(m[1]); nav='flow'; }
  else if(r==='venues'){ v = vVenues(); nav=r; }
  else if((m = r.match(/^v-(\w+)$/))){ v = vVenue(m[1]); nav='venues'; }
  else if(r==='vnew'){ v = vVenueEdit(); nav='venues'; }
  else if((m = r.match(/^vedit-(\w+)$/))){ v = vVenueEdit(m[1]); nav='venues'; }
  else if(r==='proposals'){ v = vProposals(); nav=r; }
  else if(r==='plan'){ v = vPlan(); nav=r; }
  else if(r==='flow'){ v = vFlowIndex(); nav=r; }
  else if(r==='db' && isAdmin()){ v = vDb(); nav=r; }
  else v = vHome();
  $('#cover').innerHTML = v.cover || '';
  $('#view').innerHTML = v.body;
  document.querySelectorAll('[data-nav]').forEach(a => a.toggleAttribute('aria-current', a.dataset.nav === nav) );
  $('#who').textContent = mem(S.me)?.name || '';
  $('#gear').hidden = !isAdmin();
  if(keep) document.getElementById(keep)?.focus({preventScroll:true});
  showShift();
}
addEventListener('hashchange', () => {
  if(!/^(new|edit-|vnew|vedit-)/.test(route())) draft = null;
  pending = null; render(); scrollTo(0,0);
});
matchMedia('(min-width:1024px)').addEventListener('change', render);

/* ===== 操作 ===== */
let storeImage = async dataUrl => dataUrl;
function readImage(file, done, max = 900){
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const k = Math.min(1, max/Math.max(img.width,img.height)), c = document.createElement('canvas');
    c.width = img.width*k; c.height = img.height*k;
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    URL.revokeObjectURL(url); storeImage(c.toDataURL('image/jpeg',.8)).then(done).catch(()=>{});
  };
  img.onerror = () => setSave('這個圖片格式無法讀取', true);
  img.src = url;
}
function reorder(ids){ ids.forEach((id,i) => act(id).order = i+1); }
function moveFlow(id, n){
  const t = S.flow.find(x=>x.id===id), list = flowOf(t.aid), o = list[list.indexOf(t)+n];
  if(!o) return;
  const i = S.flow.indexOf(t), j = S.flow.indexOf(o); [S.flow[i],S.flow[j]] = [S.flow[j],S.flow[i]];
}
const actions = {
  export(d){ exportDialog(d.aid); return 'none'; },
  close(){ $('#dlg').close(); },
  switchuser(){ const i = S.members.findIndex(m=>m.id===S.me); S.me = S.members[(i+1)%S.members.length].id; if(!isAdmin() && route()==='db') location.hash = 'home'; },
  want(d){ (S.interests[d.id] ||= {})[S.me] = !S.interests[d.id][S.me]; },
  addplan(d){ const a = act(d.id); a.year = S.year; a.order = planList().length+1; a.planned = true; },
  held(d){
    const a = act(d.id);
    if(a.held){ a.held = false; return; }
    confirmBox('標記為已舉辦後，它會從活動提案清單消失。之後仍可取消。', '標記為已舉辦', () => { a.held = true; save(); render(); });
    return 'none';
  },
  unplan(d){ act(d.id).planned = false; reorder(planList().map(a=>a.id)); },
  move(d){ const ids = planList().map(a=>a.id), i = ids.indexOf(d.id), j = i + +d.n; if(ids[j]){ [ids[i],ids[j]]=[ids[j],ids[i]]; reorder(ids); } },
  toggle(d){ open.has(d.id) ? open.delete(d.id) : open.add(d.id); return 'view'; },
  who(d){ const x = (d.kind==='flow'?S.flow:S.materials).find(v=>v.id===d.id); x.who = x.who.includes(d.m) ? x.who.filter(v=>v!==d.m) : S.members.map(m=>m.id).filter(v=>v===d.m||x.who.includes(v)); },
  fins(d){
    const list = flowOf(d.aid), t = {id:uid('t'),aid:d.aid,start:'',end:'',dur:'',title:'',content:'',notes:'',who:[],images:[],links:[]};
    const before = list[+d.i];
    before ? S.flow.splice(S.flow.indexOf(before),0,t) : S.flow.push(t);
    open.add(t.id);
  },
  fmove(d){ pending = null; moveFlow(d.id, +d.n); },
  fcopy(d){ const t = S.flow.find(x=>x.id===d.id), c = {...JSON.parse(JSON.stringify(t)), id:uid('t'), title:t.title+'（複製）'}; S.flow.splice(S.flow.indexOf(t)+1,0,c); open.add(c.id); },
  fdel(d){ confirmBox('刪除這個流程？', '刪除流程', () => { S.flow = S.flow.filter(x=>x.id!==d.id); pending=null; save(); render(); }); return 'none'; },
  rmfimg(d){ S.flow.find(x=>x.id===d.id).images.splice(+d.i,1); },
  only(){ pending = null; showShift(); return 'none'; },
  shift(){
    const t = S.flow.find(x=>x.id===pending.id);
    const ok = shiftItems(followers(flowOf(t.aid),t.id,pending.oldEnd), toMin(t.end)-toMin(pending.oldEnd));
    pending = null; showShift();
    if(!ok){ setSave('連動後會超出當天時間，未調整後續流程', true); return 'none'; }
    refreshFlow(t.aid); save(); return 'none';
  },
  madd(d){ const m = {id:uid('m'),aid:d.aid,name:'',qty:1,unit:'',who:[],cost:0,ready:false,notes:''}; S.materials.push(m); open.add(m.id); },
  mdel(d){ confirmBox('刪除這項材料？', '刪除材料', () => { S.materials = S.materials.filter(x=>x.id!==d.id); save(); render(); }); return 'none'; },
  cover(d){ draft.data.cover = draft.data[d.k][+d.i]; return 'view'; },
  rmimg(d){ const [s] = draft.data[d.k].splice(+d.i,1); if(draft.data.cover===s) draft.data.cover=''; return 'view'; },
  cancel(){ const k = draft.key; draft = null; location.hash = k==='new'?'proposals':'p-'+k; return 'none'; },
  saveprop(){
    const d = draft.data;
    draft.errors = {};
    if(!d.summary.trim()) draft.errors.summary = '請填寫一句話介紹';
    if(!d.main.trim()) draft.errors.main = '請填寫主內容';
    if(Object.keys(draft.errors).length){ render(); $('#d-'+Object.keys(draft.errors)[0]).focus(); return 'none'; }
    if(failSave){ setSave('儲存失敗，你填的內容還在', true); return 'none'; }
    let id = draft.key;
    if(id==='new'){ id = uid('a'); S.acts.unshift({id,proposer:S.me,year:S.year,held:false,planned:false,order:0,month:'',date:'',location:'',...d}); }
    else Object.assign(act(id), d);
    draft = null; save(); location.hash = 'p-'+id; return 'none';
  },
  vcancel(){ const id = draft.vid; draft = null; location.hash = id ? 'v-'+id : 'venues'; return 'none'; },
  savevenue(){
    const d = draft.data, er = draft.errors = {};
    d.name = d.name.trim(); d.booking = d.booking.trim(); d.menuUrl = d.menuUrl.trim();
    if(!d.name) er.name = '請填寫名稱';
    ['booking','menuUrl'].forEach(k => { if(d[k] && !safeUrl(d[k])) er[k] = '網址需以 http:// 或 https:// 開頭'; });
    if(Object.keys(er).length){ render(); $('#d-'+Object.keys(er)[0]).focus(); return 'none'; }
    let id = draft.vid;
    if(id) Object.assign(venueById(id), d);
    else venues().unshift({...d, id: id = uid('v')});
    draft = null; save(); location.hash = 'v-'+id; return 'none';
  },
  delvenue(d){
    confirmBox('刪除這個場地？無法復原。活動已填的地點文字會保留。', '刪除場地', () => {
      S.venues = venues().filter(v=>v.id!==d.id); draft = null; save(); location.hash = 'venues';
    }); return 'none';
  },
  delact(d){
    confirmBox('刪除提案會一併刪除它的流程、材料和參考資料，無法復原。', '刪除提案', () => {
      S.acts = S.acts.filter(a=>a.id!==d.id); S.flow = S.flow.filter(x=>x.aid!==d.id);
      S.materials = S.materials.filter(x=>x.aid!==d.id); delete S.interests[d.id];
      reorder(planList().map(a=>a.id)); draft = null; save(); location.hash = 'proposals';
    }); return 'none';
  },
  dbadd(){
    const sid = dbForm.url.match(/\/spreadsheets\/d\/([\w-]{20,})/)?.[1], y = +dbForm.year;
    const err = !(y>=2000 && y<=2100) ? '請輸入四位數年度' : !dbForm.name.trim() ? '請輸入資料庫名稱' : !sid ? '這不是有效的 Google Sheets 網址' : S.dbs.some(d=>d.sid===sid) ? '這份試算表已經連結過' : S.dbs.some(d=>d.year===y) ? '這個年度已經有資料庫' : '';
    if(err){ dbForm.msg = `<p class="err-text">${err}</p>`; return 'view'; }
    S.dbs.push({year:y,name:dbForm.name.trim(),sid,active:true});
    dbForm = {name:'',year:'',url:'',msg:`<p class="notice">網址格式與重複檢查通過，已加入示範清單。存取權限與工作表欄位尚未檢查（第三階段串接後才會驗證）。</p>`};
  },
  dbtoggle(d){
    const db = S.dbs.find(x=>x.year===+d.y);
    if(db.active && S.dbs.filter(x=>x.active).length===1){ setSave('至少需保留一個啟用的年度', true); return 'none'; }
    db.active = !db.active;
    if(!S.dbs.find(x=>x.year===S.year)?.active) S.year = S.dbs.find(x=>x.active).year;
  },
  reset(){ confirmBox('清除你在原型裡做的修改，回到示範資料？','重設', () => { S = seed(); open.clear(); save(); render(); }); return 'none'; }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if(!b || b.disabled) return;
  const res = actions[b.dataset.a](b.dataset);
  if(res === 'none') return;
  if(res !== 'view' && b.dataset.a !== 'switchuser') save();
  render();
});
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if(d.d){
    if(/Links$|^links$/.test(d.d)){ (draft.raw ||= {})[d.d] = e.target.value; draft.data[d.d] = parseLinks(e.target.value); }
    else draft.data[d.d] = e.target.value;
  }
  if(d.db){ dbForm[d.db] = e.target.value; }
});
document.addEventListener('change', e => {
  const el = e.target, d = el.dataset;
  if(d.c==='year'){ S.year = +el.value; save(); render(); }
  if(d.c==='fail'){ failSave = el.checked; if(!failSave) save(); }
  if(d.c==='upload'){ const dr = draft; [...el.files].forEach(f => readImage(f, url => { dr.data[d.k].push(url); if(draft===dr) render(); }, d.k==='menuImages'?1600:900)); }
  if(d.c==='fupload' && el.files[0]) readImage(el.files[0], url => { S.flow.find(x=>x.id===d.id).images.push(url); save(); render(); });
  if(d.c==='venuepick' && el.value){ act(d.id).location = venueById(el.value).name; save(); render(); }
  if(d.c==='plan'){ act(d.id)[d.f] = el.value; save(); render(); }
  if(d.c==='mat'){
    const m = S.materials.find(x=>x.id===d.id);
    m[d.f] = d.f==='ready' ? el.checked : ['qty','cost'].includes(d.f) ? Math.max(0, +el.value||0) : el.value;
    save();
    if(d.f==='ready') render();
    else {
      $('#mtotal').textContent = nt(total(m.aid));
      const h = $('#h-'+m.id);
      if(h){ h.innerHTML = `<b>${esc(m.name)||'未命名材料'}</b><br><span class="muted">${esc(m.qty)} ${esc(m.unit)}・${whoText(m.who)}・${m.ready?'已準備':'未準備'}</span>`; h.nextElementSibling.textContent = nt(m.cost); }
    }
  }
  if(d.c==='flow'){
    const t = S.flow.find(x=>x.id===d.id);
    if(d.f==='links'){ t.links = parseLinks(el.value); save(); return; }
    if(!['start','end','dur'].includes(d.f)){ t[d.f] = el.value; refreshFlow(t.aid); save(); return; }
    let v = el.value.trim().replace('：',':');
    if(d.f!=='dur' && v){
      const m = v.match(/^([01]?\d|2[0-3]):?([0-5]\d)$/);
      if(!m){ setSave('時間請輸入 00:00–23:59，例如 14:30', true); el.value = t[d.f]; return; }
      v = m[1].padStart(2,'0')+':'+m[2];
    }
    const oldEnd = t.end, next = editTime(t, d.f, v);
    if(next.error){ setSave(next.error, true); el.value = t[d.f]; return; }
    Object.assign(t, next);
    if(oldEnd && t.end && pending?.id !== t.id) pending = {id:t.id, oldEnd};
    refreshFlow(t.aid); showShift(); save();
  }
});

/* 拖曳排序（滑鼠與觸控共用） */
document.addEventListener('pointerdown', e => {
  const h = e.target.closest('[data-drag]'); if(!h) return;
  e.preventDefault();
  const li = h.closest('li'), ul = li.parentNode; li.classList.add('dragging');
  const move = ev => {
    if(ev.clientY < 90) scrollBy(0,-12); else if(ev.clientY > innerHeight-90) scrollBy(0,12);
    const after = [...ul.children].find(c => c!==li && ev.clientY < c.getBoundingClientRect().top + c.offsetHeight/2);
    after ? ul.insertBefore(li, after) : ul.appendChild(li);
  };
  const up = () => {
    removeEventListener('pointermove',move); removeEventListener('pointerup',up); removeEventListener('pointercancel',up);
    reorder([...ul.children].map(c=>c.dataset.id)); save(); render();
  };
  addEventListener('pointermove',move); addEventListener('pointerup',up); addEventListener('pointercancel',up);
});
render();
