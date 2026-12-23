/**
 * E-CASSO 創作工作台後端（綁定在「主資料庫」試算表的 Apps Script）
 * 部署：網頁應用程式／執行身分：我／存取權：所有人
 * 登入：Email 驗證碼 → 長效登入憑證。成員名單在 Members 分頁。
 */
const SESSION_DAYS = 180;          // 登入記住的天數（有使用會自動展延）
const CODE_MINUTES = 10;
const MAX_TEXT = 20000;
const FOLDER_NAME = 'E-CASSO 圖片';

const HEAD = {
  Members: 'member_id|display_name|email|avatar|is_active|role',
  Databases: 'database_id|year|display_name|spreadsheet_id|is_active|schema_version|created_at|updated_at',
  Activities: 'activity_id|title|summary|icebreaker|main_content|reference_notes|cover_image|proposer_id|held_at|created_at|updated_at|version',
  Interests: 'activity_id|member_id|is_interested|updated_at',
  Plan: 'activity_id|sort_order|planned_month|event_date|location|created_at|updated_at|version',
  Timeline: 'timeline_id|activity_id|sort_order|start_time|end_time|duration_minutes|title|content|notes|assignee_ids|created_at|updated_at|version',
  Materials: 'material_id|activity_id|name|quantity|unit|assignee_ids|cost|is_ready|notes|sort_order|created_at|updated_at|version',
  References: 'reference_id|activity_id|timeline_id|section|type|title|content|url|drive_file_id|sort_order|created_at|updated_at'
};
const YEAR_TABS = ['Plan', 'Timeline', 'Materials', 'References'];

/* 可寫入的紀錄類型與欄位（白名單） */
const TYPES = {
  activity: { tab: 'Activities', id: 'activity_id', fields: ['title','summary','icebreaker','main_content','reference_notes','cover_image','proposer_id','held_at'] },
  plan:     { tab: 'Plan', id: 'activity_id', fields: ['sort_order','planned_month','event_date','location'] },
  timeline: { tab: 'Timeline', id: 'timeline_id', fields: ['activity_id','sort_order','start_time','end_time','duration_minutes','title','content','notes','assignee_ids'] },
  material: { tab: 'Materials', id: 'material_id', fields: ['activity_id','name','quantity','unit','assignee_ids','cost','is_ready','notes','sort_order'] }
};

/* ===== 入口 ===== */
function doGet() { return json({ ok: true, service: 'E-CASSO' }); }

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.action === 'requestCode') return json(requestCode(req.email));
    if (req.action === 'verify') return json(verifyCode(req.email, req.code));
    const me = auth(req.token);
    if (!me) return json({ ok: false, error: 'AUTH' });
    const actions = {
      load: () => load(me),
      save: () => save(me, req.ops),
      upload: () => upload(req.dataUrl),
      image: () => image(req.id),
      logout: () => logout(req.token),
      dbAdd: () => dbAdd(me, req),
      dbToggle: () => dbToggle(me, req)
    };
    if (!actions.hasOwnProperty(req.action)) throw new Error('未知的操作');
    return json(actions[req.action]());
  } catch (err) {
    console.error(err && err.stack || err);
    return json({ ok: false, error: String(err && err.message || err) });
  }
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* 第一次安裝時在編輯器手動執行一次：授權、建立缺少的分頁與圖片資料夾 */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEAD).forEach(name => ensureTab(ss, name));
  folder();
  MailApp.getRemainingDailyQuota();
  console.log('完成');
}

/* ===== 試算表存取：一律用 ID 找資料，不使用固定列號 ===== */
function main() { return SpreadsheetApp.getActiveSpreadsheet(); }
function ensureTab(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    const h = HEAD[name].split('|');
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function readTable(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('缺少工作表：' + name);
  const values = sh.getDataRange().getDisplayValues();
  const head = values[0];
  const missing = HEAD[name].split('|').filter(h => head.indexOf(h) < 0);
  if (missing.length) throw new Error(name + ' 缺少欄位：' + missing.join('、'));
  const rows = values.slice(1).filter(r => r.some(v => v !== '')).map(r => {
    const o = {};
    head.forEach((h, i) => o[h] = unsafe(r[i]));
    return o;
  });
  return { sh, head, rows, dirty: false };
}
/* 防止公式注入 */
function safe(v) {
  const s = v === undefined || v === null ? '' : String(v);
  return /^[=+\-@\t\r']/.test(s) ? "'" + s : s;
}
function unsafe(s) { return /^'[=+\-@\t\r']/.test(s) ? s.slice(1) : s; }
function writeTable(t) {
  const n = t.rows.length, w = t.head.length, last = t.sh.getLastRow();
  if (n) {
    if (t.sh.getMaxRows() < n + 1) t.sh.insertRowsAfter(t.sh.getMaxRows(), n + 1 - t.sh.getMaxRows());
    t.sh.getRange(2, 1, n, w).setNumberFormat('@')
      .setValues(t.rows.map(r => t.head.map(h => safe(r[h]))));
  }
  // 先寫入新資料，再清掉多出來的舊列
  if (last > n + 1) t.sh.getRange(n + 2, 1, last - n - 1, w).clearContent();
}
function now() { return Utilities.formatDate(new Date(), 'Asia/Taipei', "yyyy-MM-dd'T'HH:mm:ss"); }
function isTrue(v) { return String(v).toUpperCase() === 'TRUE'; }

/* ===== 登入 ===== */
function members() {
  return readTable(main(), 'Members').rows.filter(m => isTrue(m.is_active));
}
function findByEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  return members().filter(m => m.email.trim().toLowerCase() === e)[0];
}
function hash(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s));
}
function requestCode(email) {
  // 不論信箱是否在名單內都回覆相同內容，避免被探測
  const done = { ok: true };
  const m = findByEmail(email);
  if (!m) return done;
  const cache = CacheService.getScriptCache();
  if (cache.get('wait_' + m.member_id)) return done;
  const day = 'sent_' + m.member_id + '_' + now().slice(0, 10);
  const sent = Number(cache.get(day) || 0);
  if (sent >= 10) return done;
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid());
  const num = bytes.slice(0, 4).reduce((n, b) => n * 256 + (b & 255), 0);
  const code = ('000000' + (num % 1000000)).slice(-6);
  cache.put('code_' + m.member_id, JSON.stringify({ h: hash(code), tries: 0, exp: Date.now() + CODE_MINUTES * 60000 }), CODE_MINUTES * 60);
  cache.put('wait_' + m.member_id, '1', 60);
  cache.put(day, String(sent + 1), 21600);
  MailApp.sendEmail(m.email, 'E-CASSO 登入驗證碼：' + code,
    '你的登入驗證碼是 ' + code + '，' + CODE_MINUTES + ' 分鐘內有效。\n如果不是你本人操作，忽略這封信即可。');
  return done;
}
function verifyCode(email, code) {
  const fail = { ok: false, error: '驗證碼不正確或已過期' };
  const m = findByEmail(email);
  if (!m) return fail;
  return withLock(() => {
    const cache = CacheService.getScriptCache(), key = 'code_' + m.member_id;
    const rec = JSON.parse(cache.get(key) || 'null');
    if (!rec || Date.now() > rec.exp || rec.tries >= 5) return fail;
    if (hash(String(code || '').trim()) !== rec.h) {
      rec.tries++;
      cache.put(key, JSON.stringify(rec), Math.max(1, Math.ceil((rec.exp - Date.now()) / 1000)));
      return fail;
    }
    cache.remove(key);
    const token = Utilities.getUuid() + Utilities.getUuid();
    const props = PropertiesService.getScriptProperties();
    const all = props.getProperties();   // 順便清掉過期的登入
    Object.keys(all).forEach(k => { if (k.indexOf('s_') === 0 && JSON.parse(all[k]).exp < Date.now()) props.deleteProperty(k); });
    props.setProperty('s_' + hash(token), JSON.stringify({ m: m.member_id, exp: Date.now() + SESSION_DAYS * 86400000 }));
    return { ok: true, token };
  });
}
function auth(token) {
  if (!token) return null;
  const props = PropertiesService.getScriptProperties(), key = 's_' + hash(String(token));
  const s = JSON.parse(props.getProperty(key) || 'null');
  if (!s || s.exp < Date.now()) return null;
  const m = members().filter(x => x.member_id === s.m)[0];   // 停用成員立即失效
  if (!m) return null;
  if (s.exp - Date.now() < (SESSION_DAYS - 7) * 86400000) {
    s.exp = Date.now() + SESSION_DAYS * 86400000;
    props.setProperty(key, JSON.stringify(s));
  }
  return m;
}
function logout(token) {
  PropertiesService.getScriptProperties().deleteProperty('s_' + hash(String(token)));
  return { ok: true };
}
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

/* ===== 讀取 ===== */
function databases() { return readTable(main(), 'Databases').rows; }
function openYear(db) {
  return db.spreadsheet_id === main().getId() ? main() : SpreadsheetApp.openById(db.spreadsheet_id);
}
function load(me) {
  const out = {
    ok: true,
    me: me.member_id,
    admin: me.role === 'admin',
    members: members().map(m => ({ id: m.member_id, name: m.display_name })),   // 不回傳 email
    activities: readTable(main(), 'Activities').rows,
    interests: readTable(main(), 'Interests').rows,
    refs: readTable(main(), 'References').rows,
    plan: [], timeline: [], materials: [], dbs: [], warnings: []
  };
  databases().forEach(db => {
    const info = { year: Number(db.year), name: db.display_name, active: isTrue(db.is_active) };
    out.dbs.push(info);
    if (!info.active) return;
    try {
      const ss = openYear(db);
      const tag = rows => rows.map(r => Object.assign(r, { year: info.year }));
      out.plan = out.plan.concat(tag(readTable(ss, 'Plan').rows));
      out.timeline = out.timeline.concat(tag(readTable(ss, 'Timeline').rows));
      out.materials = out.materials.concat(tag(readTable(ss, 'Materials').rows));
      if (ss.getId() !== main().getId()) out.refs = out.refs.concat(readTable(ss, 'References').rows);
    } catch (err) {
      info.active = false;
      out.warnings.push(info.year + ' 年度資料庫讀取失敗：' + err.message);
    }
  });
  return out;
}

/* ===== 寫入 ===== */
function text(v) {
  const s = v === undefined || v === null ? '' : String(v);
  if (s.length > MAX_TEXT) throw new Error('文字過長（上限 ' + MAX_TEXT + ' 字）');
  return s;
}
function validate(op) {
  if (!/^[\w-]{1,40}$/.test(op.id)) throw new Error('ID 格式錯誤');
  if (op.del) return;
  const d = op.data || {};
  if (op.type === 'activity' && (!String(d.summary || '').trim() || !String(d.main_content || '').trim()))
    throw new Error('一句話介紹與主內容為必填');
  ['start_time', 'end_time'].forEach(k => {
    if (d[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d[k])) throw new Error('時間格式錯誤');
  });
  if (d.event_date && !/^\d{4}-\d{2}-\d{2}$/.test(d.event_date)) throw new Error('日期格式錯誤');
  ['duration_minutes', 'cost', 'quantity', 'sort_order'].forEach(k => {
    if (d[k] !== undefined && d[k] !== '' && !(Number(d[k]) >= 0)) throw new Error('數字欄位錯誤');
  });
  (d.refs || []).forEach(r => {
    if (r.url && !/^https?:\/\//i.test(r.url)) throw new Error('連結需以 http 開頭');
  });
}
/**
 * ops: [{type, id, year, version, del, data}]
 * 版本號不符代表別人先改過：整批不寫入，回報衝突。
 */
function save(me, ops) {
  if (!Array.isArray(ops) || !ops.length || ops.length > 300) throw new Error('沒有可儲存的內容');
  return withLock(() => {
    const dbs = databases().filter(d => isTrue(d.is_active));
    const books = {}, tables = {};
    const book = year => {
      if (year === 0) return main();
      if (!books[year]) {
        const db = dbs.filter(d => Number(d.year) === year)[0];
        if (!db) throw new Error('沒有啟用中的 ' + year + ' 年度資料庫');
        books[year] = openYear(db);
      }
      return books[year];
    };
    const table = (year, name) => {
      const ss = book(year), key = ss.getId() + '/' + name;
      return tables[key] || (tables[key] = readTable(ss, name));
    };
    const where = op => table(op.type === 'activity' ? 0 : Number(op.year), TYPES[op.type].tab);

    // 第一輪：驗證與比對版本
    const conflicts = [];
    ops.forEach(op => {
      if (op.type === 'interest') return;
      if (!TYPES.hasOwnProperty(op.type)) throw new Error('未知的資料類型');
      validate(op);
      const def = TYPES[op.type], row = where(op).rows.filter(r => r[def.id] === op.id)[0];
      const current = row ? Number(row.version) || 0 : 0;
      if (op.del && !row) return;                       // 已經刪掉了
      if (current !== Number(op.version || 0) || (!row && op.version)) conflicts.push(op.type + ':' + op.id);
    });
    if (conflicts.length) return { ok: false, error: 'CONFLICT', conflicts };

    // 第二輪：套用（只在記憶體）
    const versions = {};
    ops.forEach(op => {
      if (op.type === 'interest') {
        const t = table(0, 'Interests');
        const aid = text(op.id);
        let row = t.rows.filter(r => r.activity_id === aid && r.member_id === me.member_id)[0];
        if (!row) t.rows.push(row = { activity_id: aid, member_id: me.member_id });   // 只能改自己的
        row.is_interested = op.data && op.data.is_interested ? 'TRUE' : 'FALSE';
        row.updated_at = now();
        t.dirty = true;
        return;
      }
      const def = TYPES[op.type], t = where(op);
      const i = t.rows.findIndex(r => r[def.id] === op.id);
      if (op.del) {
        if (i >= 0) t.rows.splice(i, 1);
        t.dirty = true;
        if (op.type === 'activity') cascade(op.id, table, dbs);
        if (op.type === 'timeline') dropRefs(table(Number(op.year), 'References'), r => r.timeline_id === op.id);
        return;
      }
      const row = i >= 0 ? t.rows[i] : { created_at: now() };
      const keepProposer = i >= 0 ? row.proposer_id : me.member_id;
      row[def.id] = op.id;
      def.fields.forEach(f => {
        if (op.data[f] !== undefined) row[f] = f === 'is_ready' ? (op.data[f] ? 'TRUE' : 'FALSE') : text(op.data[f]);
      });
      if (op.type === 'activity') row.proposer_id = keepProposer;   // 提案人由後端決定
      row.updated_at = now();
      row.version = String((Number(row.version) || 0) + 1);
      if (i < 0) t.rows.push(row);
      t.dirty = true;
      versions[op.type + ':' + op.id] = Number(row.version);
      if (op.data.refs) {
        const inTimeline = op.type === 'timeline';
        const rt = table(inTimeline ? Number(op.year) : 0, 'References');
        dropRefs(rt, r => inTimeline ? r.timeline_id === op.id : (r.activity_id === op.id && !r.timeline_id));
        rt.dirty = rt.dirty || op.data.refs.length > 0;
        op.data.refs.forEach((ref, n) => rt.rows.push({
          reference_id: Utilities.getUuid().slice(0, 18),
          activity_id: inTimeline ? row.activity_id : op.id,
          timeline_id: inTimeline ? op.id : '',
          section: text(ref.section), type: text(ref.type), title: text(ref.title), content: '',
          url: text(ref.url), drive_file_id: text(ref.drive_file_id), sort_order: String(n),
          created_at: now(), updated_at: now()
        }));
      }
    });
    Object.keys(tables).forEach(k => { if (tables[k].dirty) writeTable(tables[k]); });
    return { ok: true, versions };
  });
}
function dropRefs(t, match) {
  const before = t.rows.length;
  t.rows = t.rows.filter(r => !match(r));
  t.dirty = t.dirty || t.rows.length !== before;
}
/* 刪除活動：連同流程、材料、參考資料與想玩紀錄 */
function cascade(aid, table, dbs) {
  const drop = (t) => dropRefs(t, r => r.activity_id === aid);
  drop(table(0, 'Interests'));
  drop(table(0, 'References'));
  dbs.forEach(d => YEAR_TABS.forEach(name => drop(table(Number(d.year), name))));
}

/* ===== 圖片：存在私人 Drive 資料夾，只能透過登入後的後端讀取 ===== */
function folder() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('folder');
  if (id) return DriveApp.getFolderById(id);
  const f = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('folder', f.getId());
  return f;
}
function upload(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/);
  if (!m || m[1].length > 3000000) throw new Error('圖片格式或大小不符');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[1]), 'image/jpeg', Utilities.getUuid() + '.jpg');
  return { ok: true, id: folder().createFile(blob).getId() };
}
function image(id) {
  if (!/^[\w-]{10,100}$/.test(String(id))) throw new Error('圖片 ID 錯誤');
  const file = DriveApp.getFileById(id), parents = file.getParents(), root = folder().getId();
  let inside = false;
  while (parents.hasNext()) if (parents.next().getId() === root) inside = true;
  if (!inside) throw new Error('沒有權限讀取這個檔案');
  return { ok: true, dataUrl: 'data:image/jpeg;base64,' + Utilities.base64Encode(file.getBlob().getBytes()) };
}

/* ===== 年度資料庫（僅管理者） ===== */
function requireAdmin(me) { if (me.role !== 'admin') throw new Error('只有管理者可以設定資料庫'); }
function dbAdd(me, req) {
  requireAdmin(me);
  const year = Number(req.year), name = text(req.name).trim();
  const id = (String(req.url || '').match(/\/spreadsheets\/d\/([\w-]{20,})/) || [])[1];
  if (!(year >= 2000 && year <= 2100)) throw new Error('請輸入四位數年度');
  if (!name) throw new Error('請輸入資料庫名稱');
  if (!id) throw new Error('這不是有效的 Google Sheets 網址');
  return withLock(() => {
    const t = readTable(main(), 'Databases');
    if (t.rows.some(r => r.spreadsheet_id === id)) throw new Error('這份試算表已經連結過');
    if (t.rows.some(r => Number(r.year) === year)) throw new Error('這個年度已經有資料庫');
    let ss;
    try { ss = SpreadsheetApp.openById(id); }
    catch (e) { throw new Error('無法開啟：請確認網址，且你的帳號有編輯權限'); }
    const missing = YEAR_TABS.filter(n => !ss.getSheetByName(n));
    if (missing.length) {
      if (!req.init) throw new Error('缺少工作表：' + missing.join('、') + '。空白試算表可勾選「初始化」');
      if (ss.getSheets().some(s => s.getLastRow() > 0)) throw new Error('這份試算表已經有資料，為避免覆蓋，不做初始化');
      YEAR_TABS.forEach(n => ensureTab(ss, n));
    }
    YEAR_TABS.forEach(n => readTable(ss, n));   // 欄位檢查
    t.rows.push({ database_id: 'db-' + year, year: String(year), display_name: name, spreadsheet_id: id, is_active: 'TRUE', schema_version: '1', created_at: now(), updated_at: now() });
    writeTable(t);
    return { ok: true };
  });
}
function dbToggle(me, req) {
  requireAdmin(me);
  return withLock(() => {
    const t = readTable(main(), 'Databases');
    const row = t.rows.filter(r => Number(r.year) === Number(req.year))[0];
    if (!row) throw new Error('找不到資料庫');
    if (isTrue(row.is_active) && t.rows.filter(r => isTrue(r.is_active)).length === 1) throw new Error('至少需保留一個啟用的年度');
    row.is_active = isTrue(row.is_active) ? 'FALSE' : 'TRUE';
    row.updated_at = now();
    writeTable(t);
    return { ok: true };
  });
}
