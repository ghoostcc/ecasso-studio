/* ===== 正式資料串接：config.js 填入 API_URL 後啟用 ===== */
const LIVE = !!window.API_URL;
if (LIVE) (() => {
  const TOKEN = 'ecasso-token', YEAR = 'ecasso-year';
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  };
  let token = store.get(TOKEN), snap = new Map(), ver = {}, timer, busy = false, ready = false, admin = false, conflict = false;
  const images = new Map();
  let gen = 0, last = '';

  async function api(action, body = {}) {
    // text/plain 可避免跨網域預檢，Apps Script 不支援 OPTIONS
    const res = await fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token, ...body }) });
    const out = await res.json();
    if (out.error === 'AUTH') { signOut(); throw new Error('登入已失效，請重新驗證'); }
    return out;
  }
  async function must(action, body) {
    const out = await api(action, body);
    if (!out.ok) throw new Error(out.error);
    return out;
  }

  /* ----- 登入畫面 ----- */
  function showLogin(choose, keyword = '', msg = '') {
    const box = $('#login');
    box.hidden = false;
    box.innerHTML = `<form class="card formsec">
      <h1>電卡索・創作計畫室</h1>
      ${choose
        ? `<p>你是哪一位？</p>${choose.map(m => `<button type="button" class="btn pri" data-who="${esc(m.id)}">${esc(m.name)}</button>`).join('')}`
        : `<label class="f">關鍵字<input id="li-key" type="password" autocomplete="current-password" autocapitalize="none" required></label><button class="btn pri">進入</button>`}
      <p class="err-text" role="alert">${esc(msg)}</p></form>`;
    const form = box.querySelector('form');
    const send = async (key, member) => {
      form.querySelectorAll('button').forEach(b => b.disabled = true);
      try {
        const out = await must('login', { keyword: key, member });
        if (out.choose) return showLogin(out.choose, key);
        token = out.token; store.set(TOKEN, token);
        box.hidden = true;
        await reload();
      } catch (err) { showLogin(null, '', err.message || '連線失敗'); }
    };
    form.onsubmit = e => { e.preventDefault(); send($('#li-key').value); };
    form.querySelectorAll('[data-who]').forEach(b => b.onclick = () => send(keyword, b.dataset.who));
  }
  function signOut() {
    token = null; store.set(TOKEN, null); ready = false;
    S = blank(); snap = new Map(); render(); showLogin();
  }

  /* ----- 伺服器資料 <-> 畫面資料 ----- */
  const blank = () => ({ me: '', year: new Date().getFullYear(), members: [], dbs: [], acts: [], interests: {}, flow: [], materials: [], venues: [] });
  const imgRef = r => 'drive:' + r.drive_file_id;
  const num = v => v === '' ? '' : Number(v);
  const list = v => v ? v.split(',') : [];
  function build(d) {
    const refs = d.refs.slice().sort((a, b) => a.sort_order - b.sort_order);
    const pick = (aid, section, type) => refs.filter(r => r.activity_id === aid && !r.timeline_id && r.section === section && r.type === type);
    const links = rs => rs.map(r => ({ label: r.title, url: r.url }));
    const plans = {};
    d.plan.sort((a, b) => a.year - b.year).forEach(p => plans[p.activity_id] = p);
    const acts = d.activities.map(a => {
      const p = plans[a.activity_id], id = a.activity_id;
      return {
        id, title: a.title, summary: a.summary, ice: a.icebreaker, main: a.main_content, refNotes: a.reference_notes,
        cover: a.cover_image, proposer: a.proposer_id, heldAt: a.held_at, held: !!a.held_at,
        iceImages: pick(id, 'icebreaker', 'image').map(imgRef), iceLinks: links(pick(id, 'icebreaker', 'link')),
        images: pick(id, 'main_content', 'image').map(imgRef), mainLinks: links(pick(id, 'main_content', 'link')),
        refImages: pick(id, 'references', 'image').map(imgRef), links: links(pick(id, 'references', 'link')),
        planned: !!p, year: p ? p.year : 0, order: p ? Number(p.sort_order) : 0,
        month: p ? num(p.planned_month) : '', date: p ? p.event_date : '', location: p ? p.location : ''
      };
    }).reverse();
    const bySort = (a, b) => a.sort_order - b.sort_order;
    const flow = d.timeline.sort(bySort).map(t => {
      const mine = refs.filter(r => r.timeline_id === t.timeline_id);
      return { id: t.timeline_id, aid: t.activity_id, y: t.year, so: Number(t.sort_order), start: t.start_time, end: t.end_time, dur: num(t.duration_minutes),
        title: t.title, content: t.content, notes: t.notes, who: list(t.assignee_ids),
        images: mine.filter(r => r.type === 'image').map(imgRef), links: links(mine.filter(r => r.type === 'link')) };
    });
    const materials = d.materials.sort(bySort).map(m => ({ id: m.material_id, aid: m.activity_id, y: m.year, so: Number(m.sort_order), name: m.name,
      qty: num(m.quantity), unit: m.unit, who: list(m.assignee_ids), cost: num(m.cost), ready: m.is_ready.toUpperCase() === 'TRUE', notes: m.notes }));
    const interests = {};
    d.interests.forEach(i => (interests[i.activity_id] ||= {})[i.member_id] = i.is_interested.toUpperCase() === 'TRUE');
    const imgs = s => list(s).map(x => 'drive:' + x);
    const venues = (d.venues || []).map(v => ({ id: v.venue_id, name: v.name, location: v.location, pros: v.pros, limits: v.limits,
      booking: v.booking_url, menuUrl: v.menu_url, images: imgs(v.env_images), menuImages: imgs(v.menu_images) })).reverse();
    const active = d.dbs.filter(x => x.active).map(x => x.year).sort((a, b) => a - b);
    const want = Number(store.get(YEAR)), thisYear = new Date().getFullYear();
    const year = [S.year && ready ? S.year : want, thisYear].find(y => active.includes(y)) || active.find(y => y > thisYear) || active.at(-1) || thisYear;
    return { me: d.me, year, members: d.members, dbs: d.dbs.map(x => ({ ...x, sid: '' })), acts, interests, flow, materials, venues };
  }
  const refsOf = (section, images, links) => [
    ...images.map(s => ({ section, type: 'image', drive_file_id: s.replace('drive:', '') })),
    ...links.map(l => ({ section, type: 'link', title: l.label, url: l.url }))];
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(new Date());
  function records() {
    const out = new Map(), put = (type, id, data, year = 0) => out.set(`${type}:${year}:${id}`, { type, id, year, data });
    S.acts.forEach(a => {
      put('activity', a.id, { title: a.title, summary: a.summary, icebreaker: a.ice, main_content: a.main, reference_notes: a.refNotes,
        cover_image: a.cover, proposer_id: a.proposer, held_at: a.held ? (a.heldAt ||= today()) : (a.heldAt = ''),
        refs: [...refsOf('icebreaker', a.iceImages, a.iceLinks), ...refsOf('main_content', a.images, a.mainLinks), ...refsOf('references', a.refImages, a.links)] });
      if (a.planned) put('plan', a.id, { sort_order: a.order, planned_month: a.month, event_date: a.date, location: a.location }, a.year);
    });
    const home = x => { const a = act(x.aid); return x.y ||= (a && a.planned ? a.year : S.year); };
    const count = {};
    const order = (kind, x) => (count[kind + x.aid] = (count[kind + x.aid] ?? -1) + 1);
    S.flow.forEach(t => put('timeline', t.id, { activity_id: t.aid, sort_order: order('t', t), start_time: t.start, end_time: t.end, duration_minutes: t.dur,
      title: t.title, content: t.content, notes: t.notes, assignee_ids: t.who.join(','), refs: refsOf('timeline', t.images, t.links) }, home(t)));
    S.materials.forEach(m => put('material', m.id, { activity_id: m.aid, sort_order: order('m', m), name: m.name, quantity: m.qty, unit: m.unit,
      assignee_ids: m.who.join(','), cost: m.cost, is_ready: m.ready, notes: m.notes }, home(m)));
    const ids = a => a.map(s => s.replace('drive:', '')).join(',');
    (S.venues || []).forEach(v => put('venue', v.id, { name: v.name, location: v.location, pros: v.pros, limits: v.limits,
      booking_url: v.booking, menu_url: v.menuUrl, env_images: ids(v.images), menu_images: ids(v.menuImages) }));
    Object.entries(S.interests).forEach(([aid, v]) => { if (S.me in v && act(aid)) put('interest', aid, { is_interested: !!v[S.me] }); });
    return out;
  }

  async function reload() {
    setSave('讀取中…');
    apply(await must('load'));
  }
  function apply(d) {
    gen++; last = JSON.stringify(d);
    admin = d.admin;
    S = build(d); ready = true; conflict = false;
    ver = {};
    d.activities.forEach(r => ver['activity:0:' + r.activity_id] = Number(r.version));
    d.plan.forEach(r => ver[`plan:${r.year}:${r.activity_id}`] = Number(r.version));
    d.timeline.forEach(r => ver[`timeline:${r.year}:${r.timeline_id}`] = Number(r.version));
    d.materials.forEach(r => ver[`material:${r.year}:${r.material_id}`] = Number(r.version));
    (d.venues || []).forEach(r => ver['venue:0:' + r.venue_id] = Number(r.version));
    snap = records();
    // 快照保留試算表中實際的排序值，下次儲存時一併校正
    [...S.flow.map(x => ['timeline', x]), ...S.materials.map(x => ['material', x])].forEach(([type, x]) => snap.get(`${type}:${x.y}:${x.id}`).data.sort_order = x.so);
    render();
    setSave(d.warnings.length ? d.warnings.join('；') : '已同步', d.warnings.length);
  }

  function changes() {
    const cur = records(), ops = [];
    cur.forEach((r, k) => {
      if (snap.has(k) && JSON.stringify(snap.get(k).data) === JSON.stringify(r.data)) return;
      ops.push({ ...r, key: k, version: snap.has(k) ? ver[k] : 0 });
    });
    snap.forEach((r, k) => { if (!cur.has(k) && r.type !== 'interest') ops.push({ type: r.type, id: r.id, year: r.year, key: k, del: true, version: ver[k] }); });
    return { cur, ops };
  }
  async function flush() {
    if (busy || !ready || conflict) return;
    const { cur, ops } = changes();
    if (!ops.length) return setSave('已儲存');
    busy = true; gen++; setSave('儲存中…');
    try {
      const out = await api('save', { ops });
      if (out.error === 'CONFLICT') {
        conflict = true;
        setSave('儲存失敗：別人剛改過', true);
        confirmBox('其他成員剛修改了相同的資料，這次的變更沒有寫入。你的內容還在畫面上，可以先複製，再重新載入最新資料。', '重新載入', () => reload().catch(fail));
      } else if (!out.ok) throw new Error(out.error);
      else {
        ops.forEach(o => {
          if (o.del) { snap.delete(o.key); delete ver[o.key]; return; }
          snap.set(o.key, cur.get(o.key));
          const v = out.versions[`${o.type}:${o.id}`];
          if (v) ver[o.key] = v;
        });
        busy = false;
        if (changes().ops.length) schedule(); else setSave('已儲存');
      }
    } catch (err) { setSave('儲存失敗，內容保留中：' + err.message + '（點此重試）', true); }
    busy = false;
  }
  function schedule() { setSave('尚未儲存…'); clearTimeout(timer); timer = setTimeout(flush, 900); }
  const fail = err => setSave((err.message || '連線失敗') + '（點此重試）', true);

  /* ----- 覆寫原型行為 ----- */
  S = blank();
  save = schedule;
  isAdmin = () => admin;
  actions.switchuser = () => { confirmBox('要登出嗎？下次需要重新輸入關鍵字。', '登出', () => api('logout').catch(() => {}).finally(signOut)); return 'none'; };
  $('#who').title = '登出';
  $('#who').setAttribute('aria-label', '登出');
  $('#banner').hidden = true;
  $('#save').onclick = () => { if (ready) conflict ? reload().catch(fail) : flush(); else if (token) reload().catch(fail); };
  addEventListener('change', e => { if (e.target.id === 'year') store.set(YEAR, e.target.value); });

  storeImage = async dataUrl => {
    setSave('圖片上傳中…');
    try {
      const out = await must('upload', { dataUrl });
      images.set(out.id, Promise.resolve(dataUrl));
      setSave('圖片已上傳');
      return 'drive:' + out.id;
    } catch (err) { setSave('圖片上傳失敗：' + err.message, true); throw err; }
  };
  /* drive: 開頭的圖片由後端讀取（Drive 檔案保持私人） */
  function hydrate() {
    document.querySelectorAll('img[src^="drive:"]').forEach(img => {
      const id = img.getAttribute('src').slice(6);
      img.src = PLACEHOLDER;
      if (!images.has(id)) images.set(id, must('image', { id }).then(o => o.dataUrl).catch(() => { images.delete(id); return PLACEHOLDER; }));
      images.get(id).then(url => img.src = url);
    });
  }
  new MutationObserver(hydrate).observe(document.body, { childList: true, subtree: true });

  /* 資料庫設定（僅管理者） */
  vDb = () => ({ body: `<div class="editing stack"><h1>資料庫設定</h1>
    ${S.dbs.slice().sort((a, b) => a.year - b.year).map(d => `<div class="card pad row between"><div><h3>${d.year} 年度資料庫</h3><p class="muted">${esc(d.name)}・${d.active ? '啟用中' : '已停用'}</p></div><button class="btn" data-a="dbtoggle" data-y="${d.year}">${d.active ? '停用' : '啟用'}</button></div>`).join('')}
    <div class="card formsec"><h2>新增年度資料庫</h2>
      <label class="f">年度<input id="db-year" data-db="year" inputmode="numeric" placeholder="2028" value="${esc(dbForm.year)}"></label>
      <label class="f">資料庫名稱<input id="db-name" data-db="name" placeholder="2028 電卡索工作室" value="${esc(dbForm.name)}"></label>
      <label class="f">Google Sheets 網址<input id="db-url" data-db="url" value="${esc(dbForm.url)}"></label>
      <label class="row"><input type="checkbox" data-db="init" id="db-init" ${dbForm.init ? 'checked' : ''}>這是空白試算表，幫我初始化</label>
      <button class="btn pri" data-a="dbadd">驗證並連結</button>${dbForm.msg}</div>
    <div class="card formsec"><h2>團隊成員</h2><p class="muted">在主資料庫的 Members 分頁新增或停用。</p>${S.members.map(m => `<b>${esc(m.name)}</b>`).join('')}</div></div>` });
  document.addEventListener('change', e => { if (e.target.dataset.db === 'init') dbForm.init = e.target.checked; });
  const dbCall = async (action, body, okMsg) => {
    try {
      await flush();
      await must(action, body);
      if (okMsg) dbForm = { name: '', year: '', url: '', msg: `<p class="notice">${okMsg}</p>` };
      await reload();
    } catch (err) { dbForm.msg = `<p class="err-text">${esc(err.message)}</p>`; render(); setSave('操作失敗：' + err.message, true); }
  };
  actions.dbadd = () => { dbForm.msg = '<p class="muted">驗證中…</p>'; render(); dbCall('dbAdd', { year: dbForm.year, name: dbForm.name, url: dbForm.url, init: dbForm.init }, '驗證通過，已連結。'); return 'none'; };
  actions.dbtoggle = d => { dbCall('dbToggle', { year: +d.y }); return 'none'; };

  /* 回到分頁時更新資料；有未儲存內容或正在輸入時不打斷 */
  document.addEventListener('visibilitychange', () => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (document.visibilityState === 'visible' && ready && !busy && !draft && !typing && !changes().ops.length) reload().catch(fail);
  });
  /* 停在畫面上時定時抓其他人的修改；正在輸入、編輯中或開著視窗時不打斷 */
  const idle = () => ready && !busy && !conflict && !draft && document.visibilityState === 'visible'
    && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector('dialog[open]') && !changes().ops.length;
  async function poll() {
    try {
      if (idle()) {
        const before = gen, d = await must('load');
        // 抓取期間若有新操作，這份資料可能是舊的，丟掉等下一輪
        if (before === gen && idle() && JSON.stringify(d) !== last) apply(d);
      }
    } catch (e) { /* 網路暫時中斷，下一輪再試 */ }
    setTimeout(poll, window.POLL_MS || 10000);
  }
  setTimeout(poll, window.POLL_MS || 10000);
  addEventListener('beforeunload', e => { if (ready && (busy || changes().ops.length)) e.preventDefault(); });

  render();
  if (token) reload().catch(err => { if (token) fail(err); }); else showLogin();
})();
