/**
 * Store walk-in tracker: Google Sheets backend (free, runs on your Google account).
 *
 * Setup: open a new Google Sheet > Extensions > Apps Script. Paste this file into Code.gs,
 * add an HTML file named "Index" holding index.html, Save, then Deploy > New deployment >
 * Web app, "Execute as: Me". "Who has access" can be your organization only: the web app
 * URL then opens the tracker behind your Google sign-in. See README.md.
 *
 * Tabs it creates: Walkins, Bills, Config, Logins (hidden; holds the PINs).
 */
var W_COLS = ['id','store','date','time_ms','time','staff_id','staff_name','outcome','bill_no','amount','reason','added_later','deleted','sample','updated','outcome_ms','outcome_time','minutes_taken'];
var B_COLS = ['key','store','date','bill_no','amount','pos_staff','bill_time','deleted','sample','updated'];

function doGet(e) {
  if (e && e.parameter && e.parameter.ping) return out_({ ok: true, app: 'walk-in tracker', version: 2 });
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Store walk-in tracker')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Called from the page with google.script.run when the page is served by this script. */
function api(body) {
  var req;
  try { req = JSON.parse(body); } catch (x) { return JSON.stringify({ ok: false, error: 'bad_request' }); }
  try { return JSON.stringify(handle_(req)); }
  catch (x) { return JSON.stringify({ ok: false, error: String(x && x.message || x) }); }
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'bad_request' }); }
  try { return out_(handle_(req)); }
  catch (x) { return out_({ ok: false, error: String(x && x.message || x) }); }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
var BOOK_ = null;
/** The data spreadsheet: the sheet this script is attached to, or (for a standalone script)
 *  one it creates on first run and remembers in Script Properties as SHEET_ID. */
function book_() {
  if (BOOK_) return BOOK_;
  var b = null, props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID') || (typeof DEFAULT_SHEET_ID !== 'undefined' ? DEFAULT_SHEET_ID : '');   // DEFAULT_SHEET_ID comes from Settings.gs, written by scripts/deploy.js
  if (id) { try { b = SpreadsheetApp.openById(id); } catch (x) { b = null; } }
  if (!b) { try { b = SpreadsheetApp.getActiveSpreadsheet(); } catch (x) { b = null; } }
  if (!b) { b = SpreadsheetApp.create('Walk-in tracker data'); props.setProperty('SHEET_ID', b.getId()); }
  return (BOOK_ = b);
}
function tz_() { return Session.getScriptTimeZone() || 'Asia/Kolkata'; }

function sheet_(name, cols, textCols) {
  var b = book_(), s = b.getSheetByName(name);
  if (!s) {
    s = b.insertSheet(name);
    if (cols) {
      s.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
      s.setFrozenRows(1);
      (textCols || []).forEach(function (c) { s.getRange(1, cols.indexOf(c) + 1, s.getMaxRows(), 1).setNumberFormat('@'); });
    }
    if (name === 'Logins') s.hideSheet();
  }
  return s;
}
function wSheet_() { return sheet_('Walkins', W_COLS, ['id','store','date','time','staff_id','bill_no','outcome_time']); }
function bSheet_() { return sheet_('Bills', B_COLS, ['key','store','date','bill_no','pos_staff','bill_time']); }

function rows_(s) {
  var n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, s.getLastColumn()).getValues();
}
function norm_(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function num_(v) { var n = parseFloat(String(v === undefined ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function pad2_(v) { v = String(v); return v.length < 2 ? '0' + v : v; }
/** Store name, store id or store code (as typed in the Sales data tab) to the store id. */
function storeIndex_() {
  var m = {};
  (config_().stores || []).forEach(function (s) { m[norm_(s.name)] = s.id; m[norm_(s.id)] = s.id; if (s.code) m[norm_(s.code)] = s.id; });
  return m;
}
/** Store id for an outlet name: exact match first, then a unique match within the same city prefix,
 *  so "BLR - ROYAL MEENAKSHI MALL" in the billing report finds "BLR - MEENAKSHI MALL". */
function storeResolver_() {
  var stores = config_().stores || [], exact = storeIndex_(), memo = {};
  function split(n) { var s = String(n || '').toUpperCase(), i = s.indexOf('-'); return i > 0 ? [norm_(s.slice(0, i)), norm_(s.slice(i + 1))] : ['', norm_(s)]; }
  return function (name) {
    var k = norm_(name); if (!k) return '';
    if (exact[k]) return exact[k];
    if (k in memo) return memo[k];
    var p = split(name), hits = stores.filter(function (s) { var q = split(s.name); return q[0] === p[0] && q[1] && p[1] && (p[1].indexOf(q[1]) >= 0 || q[1].indexOf(p[1]) >= 0); });
    return (memo[k] = hits.length === 1 ? hits[0].id : '');
  };
}
/** A date cell, or text as yyyy-mm-dd or dd-mm-yyyy (also with / or .), to yyyy-mm-dd. */
function date_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  var s = String(v || '').trim(), m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad2_(m[2]) + '-' + pad2_(m[3]);
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad2_(m[2]) + '-' + pad2_(m[1]);
  return '';
}
/** Sales data tab columns, as in the bill-wise sales summary report (0-based). */
var SALES_COL = { store: 0, date: 1, bill: 2, batch: 3, barcode: 4, totalQty: 10, itemAmt: 13, netBill: 16, staff: 17, time: 18 };
var SALES_TTL = 300;   // seconds the indexed sales are reused before the tab is read again

/** "09:32:10 PM", "21:32" or a time cell to "21:32". */
function time24_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  var m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?/);
  if (!m) return '';
  var h = Number(m[1]);
  if (m[3]) { var pm = /p/i.test(m[3]); if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
  return pad2_(h) + ':' + m[2];
}
function datesBetween_(from, to) {
  var out = [], d = new Date(from + 'T12:00:00'), end = new Date(to + 'T12:00:00');
  if (isNaN(d) || isNaN(end)) return out;
  for (var n = 0; d <= end && n < 400; n++) { out.push(Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd')); d = new Date(d.getTime() + 86400000); }
  return out;
}
/** Reads the Sales data tab once, groups item rows into bills, and caches them per store and day. */
function buildSales_(cache, mark) {
  var sh = book_().getSheetByName('Sales data'), groups = {}, seen = {};
  if (sh) {
    var storeOf = storeResolver_(), C = SALES_COL;
    rows_(sh).forEach(function (r) {
      var billNo = String(r[C.bill] === undefined ? '' : r[C.bill]).trim();
      if (!billNo || /^bill\s*number$/i.test(billNo)) return;          // header rows pasted again
      var st = storeOf(r[C.store]), dt = date_(r[C.date]);
      if (!st || !dt) return;                                           // the TOTAL row, unknown stores
      var who = String(r[C.staff] === undefined ? '' : r[C.staff]).trim();
      if (!who) return;                                                 // no salesperson: an online sale, not counted
      var g = groups[st + '|' + dt] || (groups[st + '|' + dt] = {});
      var key = 'b_' + billNo.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
      var b = g[key] || (g[key] = { n: billNo, a: num_(r[C.netBill]), s: String(r[C.staff] === undefined ? '' : r[C.staff]).trim(), tm: time24_(r[C.time]), q: 0, pos: true });
      var item = st + key + '|' + r[C.batch] + '|' + r[C.barcode] + '|' + r[C.totalQty] + '|' + r[C.itemAmt];
      if (!seen[item]) { seen[item] = 1; b.q += num_(r[C.totalQty]); }   // the same report pasted twice counts once
    });
  }
  var put = {};
  Object.keys(groups).forEach(function (p) {
    var g = groups[p];
    Object.keys(g).forEach(function (k) { if (!(g[k].a > 0)) delete g[k]; });   // a pure return is not a sale
    put['S|' + p] = JSON.stringify(g);
  });
  var keys = Object.keys(put);
  for (var i = 0; i < keys.length; i += 200) {
    var part = {}; keys.slice(i, i + 200).forEach(function (k) { part[k] = put[k]; });
    cache.putAll(part, SALES_TTL + 60);
  }
  cache.put('S|built', mark, SALES_TTL);
  return put;
}
/** Bills from the Sales data tab for "store|yyyy-mm-dd" pairs: { pair: { billKey: bill } }. */
function salesFor_(pairs) {
  var cache = CacheService.getScriptCache(), out = {}, got;
  var sh = book_().getSheetByName('Sales data'), mark = 'v3:' + (sh ? sh.getLastRow() : 0);
  if (cache.get('S|built') !== mark) got = buildSales_(cache, mark);   // new rows pasted: read the tab again now
  else {
    got = {};
    for (var i = 0; i < pairs.length; i += 500) {
      var part = cache.getAll(pairs.slice(i, i + 500).map(function (p) { return 'S|' + p; }));
      Object.keys(part).forEach(function (k) { got[k] = part[k]; });
    }
  }
  pairs.forEach(function (p) { var v = got['S|' + p]; if (v) out[p] = JSON.parse(v); });
  return out;
}
function d_(v) { return v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : String(v); }
function t_(v) { return v instanceof Date ? Utilities.formatDate(v, tz_(), 'HH:mm') : String(v); }

/* ---------- config and logins ---------- */
function config_() {
  var s = sheet_('Config', null), v = s.getRange(1, 1).getValue();
  try { return v ? JSON.parse(v) : { stores: [], staff: [], reasons: [] }; } catch (x) { return { stores: [], staff: [], reasons: [] }; }
}
function pins_() {
  var m = {};
  rows_(sheet_('Logins', ['who', 'pin'], ['who', 'pin'])).forEach(function (r) { if (r[0] !== '' && r[1] !== '') m[String(r[0])] = String(r[1]); });
  return m;
}
function publicConfig_() {
  var c = config_(), p = pins_();
  return {
    stores: (c.stores || []).map(function (s) { return { id: s.id, name: s.name, city: s.city || '', zone: s.zone || '', cm: s.cm || '', hasPin: !!p[s.id] }; }),
    staff: c.staff || [], reasons: c.reasons || [], secured: !!p.admin
  };
}
function who_(req) {
  var p = pins_();
  if (!p.admin) return { role: 'admin', open: true };   // first run: no admin PIN yet
  var a = req.auth || {}, k = 'fail_' + a.who, cache = CacheService.getScriptCache();
  if (Number(cache.get(k) || 0) >= 10) throw new Error('locked');   // 10 wrong PINs: 15 minute lock
  var ok = a.pin && p[a.who] && p[a.who] === String(a.pin);
  if (!ok) { if (a.pin) cache.put(k, String(Number(cache.get(k) || 0) + 1), 900); return null; }
  return a.who === 'admin' ? { role: 'admin' } : { role: 'store', store: a.who };
}

/* ---------- requests ---------- */
function handle_(req) {
  if (req.action === 'config') return { ok: true, config: publicConfig_() };
  var w = who_(req);
  if (!w) return { ok: false, error: 'auth' };
  if (req.action === 'login') return { ok: true, role: w.role, store: w.store || null, config: publicConfig_() };
  if (req.action === 'days') return { ok: true, days: days_(req, w) };
  if (req.action === 'patch') { allowed_(w, req.store); return locked_(function () { patch_(req.store, req.date, req.obj || {}, false, w.role); return { ok: true }; }); }
  if (req.action === 'saveStaff') {
    var st = w.role === 'store' ? w.store : String(req.store || '');
    if (!st) return { ok: false, error: 'bad_store' };
    return locked_(function () { saveStaff_(st, req.staff || []); return { ok: true, config: publicConfig_() }; });
  }
  if (w.role !== 'admin') return { ok: false, error: 'admin_only' };
  if (req.action === 'bulk') return locked_(function () { (req.items || []).forEach(function (i) { patch_(i.store, i.date, i.obj || {}, !!i.sample); }); return { ok: true }; });
  if (req.action === 'saveConfig') return locked_(function () { saveConfig_(req); return { ok: true, config: publicConfig_() }; });
  if (req.action === 'info') return { ok: true, sheetUrl: book_().getUrl() };
  if (req.action === 'refreshSales') { CacheService.getScriptCache().remove('S|built'); return { ok: true }; }
  if (req.action === 'setSheet') {
    var m = String(req.url || '').match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/) || String(req.url || '').match(/^([A-Za-z0-9_-]{20,})$/);
    if (!m) return { ok: false, error: 'bad_sheet_link' };
    var nb; try { nb = SpreadsheetApp.openById(m[1]); } catch (x) { return { ok: false, error: 'sheet_not_found' }; }
    var oldPins = pins_();
    PropertiesService.getScriptProperties().setProperty('SHEET_ID', m[1]); BOOK_ = nb;
    var np = pins_(), rows = Object.keys(oldPins).map(function (k) { return [k, oldPins[k]]; });
    if (!Object.keys(np).length && rows.length) sheet_('Logins', ['who', 'pin'], ['who', 'pin']).getRange(2, 1, rows.length, 2).setValues(rows);   // keep the same PINs
    return { ok: true, sheetUrl: nb.getUrl(), config: publicConfig_() };
  }
  if (req.action === 'unsample') return locked_(function () { unsample_(); return { ok: true }; });
  return { ok: false, error: 'unknown_action' };
}
function allowed_(w, store) { if (w.role === 'store' && w.store !== store) throw new Error('wrong_store'); }
function locked_(fn) {
  var l = LockService.getScriptLock();
  l.waitLock(20000);
  try { return fn(); } finally { l.releaseLock(); }
}

function days_(req, w) {
  var from = String(req.from || ''), to = String(req.to || '9999'), store = w.role === 'store' ? w.store : (req.store || 'all');
  var m = {};
  function doc(st, dt) { var k = st + '_' + dt; return m[k] || (m[k] = { store: st, date: dt, w: {}, b: {} }); }
  function keep(st, dt) { return dt >= from && dt <= to && (store === 'all' || st === store); }
  rows_(wSheet_()).forEach(function (r) {
    var st = String(r[1]), dt = d_(r[2]);
    if (!keep(st, dt) || r[12] === true) return;
    var d = doc(st, dt);
    d.w[String(r[0])] = { t: Number(r[3]), s: String(r[5] || '-'), o: String(r[7] || 'open'), b: String(r[8] || ''), a: Number(r[9]) || 0, r: String(r[10] || ''), late: r[11] === true, ct: Number(r[15]) || 0 };
    if (r[13] === true) d.sample = true;
  });
  rows_(bSheet_()).forEach(function (r) {
    var st = String(r[1]), dt = d_(r[2]);
    if (!keep(st, dt) || r[7] === true) return;
    var d = doc(st, dt);
    d.b[String(r[0])] = { n: String(r[3]), a: Number(r[4]) || 0, s: String(r[5] || ''), tm: t_(r[6]) };
    if (r[8] === true) d.sample = true;
  });
  // Bills from the "Sales data" tab (the billing system's bill-wise sales report, pasted as is).
  // They take the place of bills entered in the app. Read through a cache; see salesFor_().
  var pairs = [], stIds = store === 'all' ? (config_().stores || []).map(function (s) { return s.id; }) : [store];
  datesBetween_(from, to).forEach(function (dt) { stIds.forEach(function (st) { pairs.push(st + '|' + dt); }); });
  var sb = salesFor_(pairs);
  Object.keys(sb).forEach(function (p) {
    var i = p.indexOf('|'), st = p.slice(0, i), dt = p.slice(i + 1), bills = sb[p], d = doc(st, dt);
    Object.keys(bills).forEach(function (k) { d.b[k] = bills[k]; });
  });
  return m;
}

function staffNames_() { var m = {}; (config_().staff || []).forEach(function (s) { m[s.id] = s.name; }); return m; }
function index_(s, keyFn) { var m = {}; rows_(s).forEach(function (r, i) { m[keyFn(r)] = i + 2; }); return m; }

/** Adds empty rows when a tab is nearly full, so appending never runs past the end of the sheet. */
function roomFor_(sh, n) {
  var free = sh.getMaxRows() - sh.getLastRow();
  if (free < n + 50) sh.insertRowsAfter(sh.getMaxRows(), Math.max(1000, n + 50));
}
function patch_(store, date, obj, sample, role) {
  if (!store || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('bad_day');
  var now = new Date(), names = staffNames_();
  if (obj.w) {
    var ws = wSheet_(), wi = index_(ws, function (r) { return String(r[0]); }), add = [];
    Object.keys(obj.w).forEach(function (id) {
      var f = obj.w[id], row = wi[id], cur;
      if (role === 'store' && f.del === true) throw new Error('admin_only_delete');   // only the admin removes walk-ins
      if (row) cur = ws.getRange(row, 1, 1, W_COLS.length).getValues()[0];
      else cur = [id, store, date, '', '', '-', '', 'open', '', 0, '', false, false, !!sample, '', '', '', ''];
      while (cur.length < W_COLS.length) cur.push('');
      if (row && String(cur[1]) !== store) return;            // a walk-in never moves store
      if ('t' in f) { cur[3] = Number(f.t); cur[4] = Utilities.formatDate(new Date(Number(f.t)), tz_(), 'HH:mm:ss'); }
      if ('ct' in f) {   // when the outcome was marked, and minutes from tap to outcome
        var ct = Number(f.ct) || 0;
        cur[15] = ct || ''; cur[16] = ct ? Utilities.formatDate(new Date(ct), tz_(), 'HH:mm:ss') : '';
        cur[17] = ct && Number(cur[3]) ? Math.max(0, Math.round((ct - Number(cur[3])) / 60000)) : '';
      }
      if ('s' in f) { cur[5] = String(f.s || '-'); cur[6] = f.s === '-' ? 'Unassigned' : (names[f.s] || ''); }
      if ('o' in f) cur[7] = String(f.o);
      if ('b' in f) cur[8] = String(f.b || '');
      if ('a' in f) cur[9] = Number(f.a) || 0;
      if ('r' in f) cur[10] = String(f.r || '');
      if ('late' in f) cur[11] = !!f.late;
      if ('del' in f) cur[12] = !!f.del;
      cur[14] = now;
      if (row) ws.getRange(row, 1, 1, W_COLS.length).setValues([cur]); else add.push(cur);
    });
    if (add.length) { roomFor_(ws, add.length); ws.getRange(ws.getLastRow() + 1, 1, add.length, W_COLS.length).setValues(add); }
  }
  if (obj.b) {
    var bs = bSheet_(), bi = index_(bs, function (r) { return r[1] + '|' + d_(r[2]) + '|' + r[0]; }), addb = [];
    Object.keys(obj.b).forEach(function (k) {
      var f = obj.b[k], row = bi[store + '|' + date + '|' + k], cur;
      if (row) cur = bs.getRange(row, 1, 1, B_COLS.length).getValues()[0];
      else cur = [k, store, date, '', 0, '', '', false, !!sample, ''];
      if ('n' in f) cur[3] = String(f.n);
      if ('a' in f) cur[4] = Number(f.a) || 0;
      if ('s' in f) cur[5] = String(f.s || '');
      if ('tm' in f) cur[6] = String(f.tm || '');
      if ('del' in f) cur[7] = !!f.del;
      cur[9] = now;
      if (row) bs.getRange(row, 1, 1, B_COLS.length).setValues([cur]); else addb.push(cur);
    });
    if (addb.length) { roomFor_(bs, addb.length); bs.getRange(bs.getLastRow() + 1, 1, addb.length, B_COLS.length).setValues(addb); }
  }
}

function saveConfig_(req) {
  var c = req.config || {};
  var clean = {
    stores: (c.stores || []).map(function (s) { return { id: String(s.id), name: String(s.name), city: String(s.city || ''), zone: String(s.zone || ''), cm: String(s.cm || '') }; }),
    staff: (c.staff || []).map(function (s) { return { id: String(s.id), name: String(s.name), code: String(s.code || ''), designation: String(s.designation || ''), store: String(s.store), active: s.active !== false, removed: s.removed === true }; }),
    reasons: (c.reasons || []).map(String)
  };
  sheet_('Config', null).getRange(1, 1).setValue(JSON.stringify(clean));
  var p = pins_(), ls = sheet_('Logins', ['who', 'pin'], ['who', 'pin']);
  if (req.clearPins) p = {};
  Object.keys(req.pins || {}).forEach(function (k) { if (req.pins[k]) p[k] = String(req.pins[k]); });
  if (req.adminPin) p.admin = String(req.adminPin);
  var ids = {}; clean.stores.forEach(function (s) { ids[s.id] = 1; });
  var rows = Object.keys(p).filter(function (k) { return k === 'admin' || ids[k]; }).map(function (k) { return [k, p[k]]; });
  if (ls.getLastRow() > 1) ls.getRange(2, 1, ls.getLastRow() - 1, 2).clearContent();
  if (rows.length) ls.getRange(2, 1, rows.length, 2).setValues(rows);
}

/** A store login edits only its own store's staff. Staff are never deleted here, only made inactive. */
function saveStaff_(store, list) {
  var c = config_(), keep = (c.staff || []).filter(function (s) { return s.store !== store; });
  var mine = (c.staff || []).filter(function (s) { return s.store === store; }), byId = {};
  mine.forEach(function (s) { byId[s.id] = s; });
  list.forEach(function (s) {
    var name = String(s.name || '').trim(); if (!name) return;
    var id = String(s.id || '');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) {   // a new person: reuse an existing entry with the same name (a double tap on Save)
      var same = Object.keys(byId).filter(function (k) { return !byId[k].removed && String(byId[k].name).toLowerCase() === name.toLowerCase(); })[0];
      id = same || 'p' + Utilities.getUuid().slice(0, 8);
    }
    byId[id] = { id: id, name: name, code: String(s.code || '').trim(), designation: String(s.designation || '').trim(), store: store, active: s.active !== false, removed: s.removed === true };
  });
  c.staff = keep.concat(Object.keys(byId).map(function (k) { return byId[k]; }));
  sheet_('Config', null).getRange(1, 1).setValue(JSON.stringify(c));
}

function unsample_() {
  [[wSheet_(), 13], [bSheet_(), 8]].forEach(function (x) {
    var s = x[0], col = x[1], all = rows_(s), keep = all.filter(function (r) { return r[col] !== true; });
    if (keep.length === all.length) return;
    s.getRange(2, 1, all.length, s.getLastColumn()).clearContent();
    if (keep.length) s.getRange(2, 1, keep.length, keep[0].length).setValues(keep);
  });
}
