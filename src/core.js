'use strict';
/* ===== Trading-Journal – Kern: Speicher, Zeit, Import, Modell, Statistik =====
   Alle Daten bleiben auf dem Gerät (IndexedDB). Kein Backend, keine Analyse-Dienste. */
const APP_VER = '1.0.0';
const FLEX_HOST = 'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService';
const NATIVE = typeof window.TJNative !== 'undefined';

/* ---------- IndexedDB ---------- */
const DB = (() => {
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('trading-journal', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('kv');
        d.createObjectStore('execs', { keyPath: 'id' });
        d.createObjectStore('imgs', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode); const s = t.objectStore(store);
      let out; const r = fn(s); if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  return {
    get: (k) => tx('kv', 'readonly', s => s.get(k)),
    set: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)),
    all: (st) => tx(st, 'readonly', s => s.getAll()),
    putMany: (st, arr) => tx(st, 'readwrite', s => { arr.forEach(x => s.put(x)); }),
    put: (st, v) => tx(st, 'readwrite', s => s.put(v)),
    getOne: (st, k) => tx(st, 'readonly', s => s.get(k)),
    del: (st, k) => tx(st, 'readwrite', s => s.delete(k)),
    clear: (st) => tx(st, 'readwrite', s => s.clear()),
  };
})();

/* ---------- Zeit (IBKR liefert US-Eastern, Anzeige in Berlin) ---------- */
const fmtCache = {};
function tzParts(ms, tz) {
  const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' }));
  const o = {}; for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, H: +o.hour % 24, M: +o.minute, S: +o.second, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
}
function zonedToUtc(y, m, d, H, M, S, tz) {
  let guess = Date.UTC(y, m - 1, d, H, M, S);
  for (let i = 0; i < 2; i++) {
    const p = tzParts(guess, tz);
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.H, p.M, p.S);
    guess += Date.UTC(y, m - 1, d, H, M, S) - asUtc;
  }
  return guess;
}
function parseIbDT(s, tz = 'America/New_York') {
  const d = String(s || '').replace(/[^0-9]/g, '');
  if (d.length < 8) return NaN;
  const n = (a, b) => +(d.slice(a, b) || 0);
  return zonedToUtc(n(0, 4), n(4, 6), n(6, 8), n(8, 10), n(10, 12), n(12, 14), tz);
}
const pad = (n) => String(n).padStart(2, '0');
const bp = (ms) => tzParts(ms, 'Europe/Berlin');
const dayKey = (ms) => { const p = bp(ms); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
const keyToUtcNoon = (k) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), 12);
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
function isoWeek(k) { // k = YYYY-MM-DD -> 'YYYY-Www'
  const d = new Date(keyToUtcNoon(k)); const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const fy = d.getUTCFullYear(); const f = new Date(Date.UTC(fy, 0, 4));
  const w = 1 + Math.round(((d - f) / 864e5 - 3 + ((f.getUTCDay() + 6) % 7)) / 7);
  return `${fy}-W${pad(w)}`;
}
function weekStart(k) { const d = new Date(keyToUtcNoon(k)); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); }
function addDays(k, n) { const d = new Date(keyToUtcNoon(k)); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const todayKey = () => dayKey(Date.now());
const fmtDate = (k) => `${+k.slice(8, 10)}.${+k.slice(5, 7)}.${k.slice(2, 4)}`;
const fmtTime = (ms) => { const p = bp(ms); return `${pad(p.H)}:${pad(p.M)}`; };
const fmtDT = (ms) => { const p = bp(ms); return `${p.d}.${p.m}.${String(p.y).slice(2)} ${pad(p.H)}:${pad(p.M)}`; };
function fmtDur(min) {
  if (!isFinite(min)) return '–';
  if (min < 1) return '<1 Min';
  if (min < 60) return Math.round(min) + ' Min';
  if (min < 60 * 24) return (min / 60).toFixed(min < 600 ? 1 : 0).replace('.', ',') + ' Std';
  return (min / 1440).toFixed(1).replace('.', ',') + ' Tage';
}

/* ---------- Import: IBKR Flex XML / CSV / Backup ---------- */
const num = (x) => { const v = parseFloat(String(x ?? '').replace(',', '.')); return isFinite(v) ? v : 0; };
function mkExec(a, tRaw, tz) {
  // accountId wird bewusst NICHT übernommen
  const id = String(a.tradeID || a.transactionID || a.ibExecID || '').trim();
  if (!id) return null;
  let t = parseIbDT(tRaw, tz);
  if (!isFinite(t) && a.tradeDate) t = parseIbDT(a.tradeDate + ';120000', tz);
  if (!isFinite(t)) return null;
  return {
    id, t, conid: String(a.conid || a.symbol || ''), sym: (a.symbol || '').replace(/\s+/g, ' ').trim(),
    und: a.underlyingSymbol || a.symbol || '', cat: a.assetCategory || '', pc: a.putCall || '',
    strike: num(a.strike), expiry: String(a.expiry || '').replace(/[^0-9]/g, ''), mult: num(a.multiplier) || 1,
    side: a.buySell || '', oc: a.openCloseIndicator || '', qty: num(a.quantity), price: num(a.tradePrice),
    proceeds: num(a.proceeds), comm: num(a.ibCommission), pnl: num(a.fifoPnlRealized), fx: num(a.fxRateToBase) || 1,
    cur: a.currency || 'USD', order: a.ibOrderID || '', otype: a.orderType || '',
  };
}
function parseFlexXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Die XML-Datei konnte nicht gelesen werden.');
  const err = doc.querySelector('FlexStatementResponse ErrorCode');
  if (err) throw new Error('IBKR-Fehler ' + err.textContent + ': ' + (doc.querySelector('ErrorMessage')?.textContent || ''));
  const out = []; let stmts = 0;
  doc.querySelectorAll('FlexStatement').forEach(st => {
    stmts++;
    st.querySelectorAll('Trades > Trade').forEach(el => {
      const a = {}; for (const at of el.attributes) a[at.name] = at.value;
      const lod = (a.levelOfDetail || '').toUpperCase();
      if (lod && lod !== 'EXECUTION') return;
      const e = mkExec(a, a.dateTime || (a.tradeDate + ';' + (a.tradeTime || '120000')));
      if (e) out.push(e);
    });
    // Verfall/Ausübung/Zuteilung (optionaler Abschnitt „Option Exercises, Assignments and Expirations“)
    st.querySelectorAll('OptionEAE').forEach(el => {
      const a = {}; for (const at of el.attributes) a[at.name] = at.value;
      const ty = (a.transactionType || '').toLowerCase();
      if (!/expir|assign|exerc/.test(ty)) return;
      a.tradeID = 'EAE-' + (a.conid || a.symbol) + '-' + (a.date || '').replace(/[^0-9]/g, '');
      a.tradePrice = a.tradePrice || '0'; a.fifoPnlRealized = a.fifoPnlRealized || a.realizedPnl || '0';
      a.buySell = num(a.quantity) > 0 ? 'BUY' : 'SELL'; a.openCloseIndicator = 'C';
      const e = mkExec(a, (a.date || '') + ';160000');
      if (e) { e.eae = ty; out.push(e); }
    });
  });
  if (!stmts) throw new Error('Keine Flex-Statements in der Datei gefunden.');
  return out;
}
function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.trim().replace(/^\uFEFF/, ''));
  if (!head.includes('tradeID') && !head.includes('key')) throw new Error('CSV ohne Spalte „tradeID“ – erwartet wird das Format von trades.csv bzw. ein Flex-CSV.');
  const out = [];
  for (const r of rows) {
    if (r.length < 3) continue;
    const a = {}; head.forEach((h, i) => a[h] = r[i]);
    if (!a.tradeID) a.tradeID = a.key;
    let e;
    if (a.datetime_raw || a.dateTime || a['Date/Time']) e = mkExec(a, a.datetime_raw || a.dateTime || a['Date/Time']);
    else if (a.datetime_berlin) e = mkExec(a, a.datetime_berlin, 'Europe/Berlin');
    if (e) out.push(e);
  }
  return out;
}

/* ---------- Modell: Ausführungen -> Round-Trip-Trades (FIFO je Kontrakt) ---------- */
function buildTrades(execs) {
  const groups = new Map();
  for (const e of execs) {
    if (e.cat === 'CASH') continue;
    const k = e.conid || e.sym; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e);
  }
  const trades = [];
  const mk = (e) => ({ execs: [], to: e.t, tc: null, pos: 0, maxPos: 0, dir: 0, inQ: 0, inV: 0, outQ: 0, outV: 0, pnl: 0, pnlB: 0, comm: 0, commB: 0, e0: e });
  for (const [k, list] of groups) {
    list.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    let cur = null;
    for (const e of list) {
      if (!cur) {
        cur = mk(e);
        if (e.oc === 'C' && !e.oc.includes('O')) { cur.pre = true; cur.dir = -Math.sign(e.qty) || 1; }
        else cur.dir = Math.sign(e.qty) || 1;
      }
      cur.execs.push(e);
      const q = Math.abs(e.qty);
      if (Math.sign(e.qty) === cur.dir && !cur.pre) { cur.inQ += q; cur.inV += q * e.price; }
      else { cur.outQ += q; cur.outV += q * e.price; }
      cur.pnl += e.pnl; cur.pnlB += e.pnl * e.fx; cur.comm += e.comm; cur.commB += e.comm * e.fx;
      if (!cur.pre) { cur.pos += e.qty; cur.maxPos = Math.max(cur.maxPos, Math.abs(cur.pos)); }
      else cur.maxPos = Math.max(cur.maxPos, q);
      if (cur.pre || Math.abs(cur.pos) < 1e-9) { cur.tc = e.t; trades.push(finish(cur, k)); cur = null; }
    }
    if (cur) trades.push(finish(cur, k));
  }
  trades.sort((a, b) => (a.tc ?? a.to) - (b.tc ?? b.to));
  return trades;
}
function finish(c, k) {
  const e = c.e0, closed = c.tc != null;
  const t = {
    id: k + '-' + e.id, conid: k, und: e.und || e.sym, sym: e.sym, cat: e.cat, pc: e.pc, strike: e.strike, expiry: e.expiry, mult: e.mult,
    dir: c.dir > 0 ? 'Long' : 'Short', to: c.to, tc: c.tc, closed, pre: !!c.pre, execs: c.execs,
    qty: c.maxPos || c.inQ, inQ: c.inQ, avgIn: c.inQ ? c.inV / c.inQ : null, avgOut: c.outQ ? c.outV / c.outQ : null,
    pnl: c.pnl, pnlB: c.pnlB, comm: c.comm, commB: c.commB, cur: e.cur,
  };
  t.prem = t.avgIn != null ? t.avgIn * t.mult : null; // Prämie je Kontrakt
  t.dayO = dayKey(t.to); t.dayC = closed ? dayKey(t.tc) : null;
  const pO = bp(t.to); t.hour = pO.H; t.wd = pO.wd; t.minOfDay = pO.H * 60 + pO.M;
  t.hold = closed ? (t.tc - t.to) / 60000 : null;
  if (t.expiry.length === 8) { const ex = `${t.expiry.slice(0, 4)}-${t.expiry.slice(4, 6)}-${t.expiry.slice(6, 8)}`; t.dte = Math.round((keyToUtcNoon(ex) - keyToUtcNoon(dayKey(t.to))) / 864e5); } else t.dte = null;
  t.label = t.cat === 'OPT' ? `${t.und} ${fmtNum(t.strike)}${t.pc}` : t.sym;
  t.expLabel = t.expiry.length === 8 ? `${+t.expiry.slice(6, 8)}.${+t.expiry.slice(4, 6)}.` : '';
  return t;
}

/* ---------- Zahlenformat ---------- */
function fmtNum(v, d = 0) { if (v == null || !isFinite(v)) return '–'; return v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }); }
let CUR = 'USD';
function money(v, opts = {}) {
  if (v == null || !isFinite(v)) return '–';
  const s = CUR === 'EUR' ? '€' : '$'; const a = Math.abs(v);
  const d = opts.d ?? (a >= 1000 ? 0 : a >= 100 ? 0 : 2);
  const str = a.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  return (v < 0 ? '−' : opts.sign && v > 0 ? '+' : '') + (CUR === 'EUR' ? str + ' ' + s : s + str);
}
const cls = (v) => v > 0 ? 'pos' : v < 0 ? 'neg' : 'mut';
const pct = (v, d = 0) => v == null || !isFinite(v) ? '–' : (v * 100).toFixed(d).replace('.', ',') + ' %';

/* ---------- Statistik ---------- */
function stats(trades, val) {
  const s = { n: trades.length, wins: 0, losses: 0, be: 0, net: 0, gw: 0, gl: 0, comm: 0, best: null, worst: null, maxDD: 0, ddPeak: 0, curStreak: 0, maxW: 0, maxL: 0, holdW: 0, holdL: 0, rs: [] };
  let eq = 0, peak = 0, w = 0, l = 0, hw = 0, hl = 0;
  for (const t of trades) {
    const v = val(t); s.net += v; s.comm += CUR === 'EUR' ? t.commB : t.comm;
    if (v > 0) { s.wins++; s.gw += v; w++; l = 0; if (t.hold != null) { s.holdW += t.hold; hw++; } }
    else if (v < 0) { s.losses++; s.gl += v; l++; w = 0; if (t.hold != null) { s.holdL += t.hold; hl++; } }
    else { s.be++; }
    s.maxW = Math.max(s.maxW, w); s.maxL = Math.max(s.maxL, l);
    if (!s.best || v > val(s.best)) s.best = t; if (!s.worst || v < val(s.worst)) s.worst = t;
    eq += v; peak = Math.max(peak, eq); s.maxDD = Math.min(s.maxDD, eq - peak);
    if (t.R != null) s.rs.push(t.R);
  }
  s.curStreak = w ? w : -l;
  s.wr = s.n ? s.wins / s.n : null;
  s.avgW = s.wins ? s.gw / s.wins : null; s.avgL = s.losses ? s.gl / s.losses : null;
  s.pf = s.gl ? s.gw / -s.gl : (s.gw ? Infinity : null);
  s.exp = s.n ? s.net / s.n : null;
  s.payoff = s.avgW != null && s.avgL ? s.avgW / -s.avgL : null;
  s.holdW = hw ? s.holdW / hw : null; s.holdL = hl ? s.holdL / hl : null;
  s.avgR = s.rs.length ? s.rs.reduce((a, b) => a + b, 0) / s.rs.length : null;
  return s;
}
