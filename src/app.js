/* ===== Trading-Journal – Oberfläche ===== */
const DEF_SETTINGS = {
  cur: 'USD', queryId: '1689761', token: '', autoFetch: true, lastFetchAt: 0, lastFetch: null,
  maxTrades: 6, maxContracts: 3, maxDailyLoss: 300, tiltMin: 30,
  setups: ['Breakout', 'Pullback', 'Reversal', 'Trend-Fortsetzung', 'Range', 'News/Event', 'Opening Range', 'Liquidity Sweep'],
  mistakes: ['FOMO', 'Zu groß', 'Kein Stop', 'Stop verschoben', 'Zu früh raus', 'Zu spät raus', 'Revenge-Trade', 'Overtrading', 'Gegen Plan', 'Nachgekauft im Verlust'],
  emotions: ['Ruhig', 'Fokussiert', 'Gierig', 'Ängstlich', 'Ungeduldig', 'Frustriert', 'Euphorisch', 'Müde'],
};
const S = {
  execs: [], trades: [], journal: {}, reviews: {}, set: { ...DEF_SETTINGS },
  view: 'home', period: 'ytd', from: '', to: '', und: '', dim: 'und', calY: 0, calM: 0, barMode: 'day', insSeg: 'leaks', revWeek: '', tradeFilter: null,
};
const $ = (s) => document.querySelector(s);
const val = (t) => CUR === 'EUR' ? t.pnlB : t.pnl;
function toast(msg, ms = 2400) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }
async function saveSet() { const s = { ...S.set }; await DB.set('settings', s); }
async function saveJournal() { await DB.set('journal', S.journal); }

/* ---------- Ableiten: Journal anwenden, R, Plan-Treue ---------- */
function derive() {
  S.trades = buildTrades(S.execs);
  for (const t of S.trades) applyJournal(t);
}
function applyJournal(t) {
  const j = t.j = S.journal[t.id] || {};
  t.R = null; t.risk = null; t.checks = [];
  const fx = t.execs[0]?.fx || 1;
  const stop = num(j.stop), entry = num(j.entry), target = num(j.target), pq = num(j.pqty);
  if (j.stop !== undefined && j.stop !== '' && t.avgIn != null) {
    const rpc = Math.abs(t.avgIn - stop) * t.mult;
    if (rpc > 0) { t.risk = rpc * t.inQ; t.riskB = t.risk * fx; t.R = t.closed ? t.pnl / t.risk : null; }
  }
  if (entry && target && j.stop !== undefined && j.stop !== '' && Math.abs(entry - stop) > 0) t.plannedRR = Math.abs(target - entry) / Math.abs(entry - stop);
  const hasPlan = (j.entry || j.stop || j.target || j.pqty);
  if (hasPlan) {
    if (pq) t.checks.push({ k: 'Größe wie geplant', ok: t.inQ <= pq + 1e-9, d: `${fmtNum(t.inQ)} von ${fmtNum(pq)} Kontrakten` });
    if (entry && t.avgIn) t.checks.push({ k: 'Einstieg nahe Plan', ok: Math.abs(t.avgIn - entry) / entry <= 0.1, d: `Plan ${fmtNum(entry, 2)} · Ist ${fmtNum(t.avgIn, 2)}` });
    if (t.risk && t.closed && t.pnl < 0) t.checks.push({ k: 'Stop eingehalten', ok: -t.pnl <= t.risk * 1.15, d: `Verlust ${(-t.pnl / t.risk).toFixed(2).replace('.', ',')} R` });
    if (target && t.avgOut != null && t.closed) { const hit = t.dir === 'Long' ? t.avgOut >= target * 0.97 : t.avgOut <= target * 1.03; t.checks.push({ k: 'Ziel erreicht', ok: hit, d: `Ziel ${fmtNum(target, 2)} · Ausstieg ${fmtNum(t.avgOut, 2)}`, info: true }); }
  }
  if (j.plan) t.checks.push({ k: 'Plan befolgt (eigene Einschätzung)', ok: j.plan === 'ja', part: j.plan === 'teils', d: { ja: 'Ja', teils: 'Teilweise', nein: 'Nein' }[j.plan] });
  const scored = t.checks.filter(c => !c.info);
  t.adherence = scored.length ? scored.reduce((a, c) => a + (c.ok ? 1 : c.part ? .5 : 0), 0) / scored.length : null;
  t.oversize = t.qty > S.set.maxContracts;
}

/* ---------- Filter ---------- */
function periodRange() {
  const tk = todayKey(); const y = +tk.slice(0, 4), m = +tk.slice(5, 7);
  switch (S.period) {
    case 'week': return [weekStart(tk), addDays(weekStart(tk), 6)];
    case 'lweek': return [addDays(weekStart(tk), -7), addDays(weekStart(tk), -1)];
    case 'month': return [`${y}-${pad(m)}-01`, tk];
    case 'quarter': return [`${y}-${pad(Math.floor((m - 1) / 3) * 3 + 1)}-01`, tk];
    case 'ytd': return [`${y}-01-01`, tk];
    case 'custom': return [S.from || '0000', S.to || '9999'];
    default: return ['0000', '9999'];
  }
}
function filtered() {
  const [a, b] = periodRange();
  return S.trades.filter(t => t.closed && t.dayC >= a && t.dayC <= b && (!S.und || t.und === S.und));
}
const PERIODS = [['week', 'Woche'], ['month', 'Monat'], ['quarter', 'Quartal'], ['ytd', 'YTD'], ['all', 'Alles'], ['custom', 'Eigene…']];
function renderFilters() {
  const unds = [...new Set(S.trades.map(t => t.und))].sort();
  let h = PERIODS.map(([k, l]) => `<button data-period="${k}" class="${S.period === k ? 'on' : ''}">${k === 'custom' && S.period === 'custom' ? esc(customLabel()) : l}</button>`).join('');
  h += `<select id="undSel" class="${S.und ? 'on' : ''}" aria-label="Basiswert"><option value="">Alle Werte</option>${unds.map(u => `<option ${u === S.und ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>`;
  $('#filters').innerHTML = h;
  $('#undSel').onchange = (e) => { S.und = e.target.value; render(); };
}
function customLabel() { return (S.from ? fmtDate(S.from) : '…') + '–' + (S.to ? fmtDate(S.to) : '…'); }

/* ---------- Navigation ---------- */
const ICONS = {
  home: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  cal: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  trades: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  ins: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/>',
};
const VIEWS = [['home', 'Übersicht'], ['cal', 'Kalender'], ['stats', 'Analyse'], ['trades', 'Trades'], ['ins', 'Erkenntnisse']];
function renderNav() {
  $('#nav').innerHTML = VIEWS.map(([k, l]) => `<button data-view="${k}" class="${S.view === k ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>${l}</button>`).join('');
}
function render() {
  DRILL = {}; CUR = S.set.cur; $('#curBtn').textContent = CUR;
  renderFilters(); renderNav();
  const ts = filtered();
  const titles = { home: 'Übersicht', cal: 'Kalender', stats: 'Analyse', trades: 'Trades', ins: 'Erkenntnisse' };
  $('#title').textContent = titles[S.view];
  const [a, b] = periodRange();
  $('#sub').textContent = (S.period === 'all' ? 'Gesamter Zeitraum' : `${a === '0000' ? '…' : fmtDate(a)} – ${b === '9999' ? '…' : fmtDate(b)}`) + (S.und ? ' · ' + S.und : '') + ` · ${ts.length} Trades`;
  const m = $('#main');
  if (!S.execs.length) { m.innerHTML = emptyState(); return; }
  m.innerHTML = { home: viewHome, cal: viewCal, stats: viewStats, trades: viewTrades, ins: viewIns }[S.view](ts);
  bindView();
}
function emptyState() {
  return `<div class="card empty"><b>Noch keine Trades</b>
  <p>Hol deine Trades automatisch von IBKR (Flex-Token in den Einstellungen) oder importiere eine Datei (Flex-XML, trades.csv oder Backup).</p>
  <div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="import">Datei importieren</button><button class="btn" data-act="settings">Einstellungen</button></div>
  <p class="hint" style="margin-top:14px">Alle Daten bleiben ausschließlich auf diesem Gerät.</p></div>`;
}

/* ---------- Übersicht ---------- */
function kpi(label, value, c = '', sub = '', drill = '') {
  return `<div class="kpi" ${drill ? `data-drill="${drill}"` : ''}><small>${label}</small><b class="${c}">${value}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
}
function viewHome(ts) {
  const s = stats(ts, val);
  const wins = ts.filter(t => val(t) > 0), losses = ts.filter(t => val(t) < 0);
  const prevFocus = lastFocus();
  const open = S.trades.filter(t => !t.closed);
  const ins = computeInsights(ts).filter(i => i.kind === 'bad')[0];
  let h = '';
  if (prevFocus) h += `<div class="card" style="border-color:rgba(91,156,255,.45)"><div class="ctitle">🎯 Fokus diese Woche</div><div>${esc(prevFocus)}</div></div>`;
  h += `<div class="card"><div class="row"><div class="grow"><div class="ctitle" style="margin:0">Netto-P&L (realisiert, nach Gebühren)</div>
    <span class="big ${cls(s.net)}">${money(s.net, { sign: true })}</span>
    <div class="meta"><span>${s.n} Trades</span><span class="pos">${s.wins} Gewinner</span><span class="neg">${s.losses} Verlierer</span></div></div>
    <div data-drill="${reg('Gewinner', wins)}">${winRing(s)}</div></div></div>`;
  h += `<div class="kpis">
    ${kpi('Trefferquote', pct(s.wr), '', `${s.wins} / ${s.n}`)}
    ${kpi('Profit-Faktor', s.pf == null ? '–' : s.pf === Infinity ? '∞' : fmtNum(s.pf, 2), s.pf >= 1 ? 'pos' : 'neg', 'Gewinne ÷ Verluste')}
    ${kpi('Erwartung/Trade', money(s.exp), cls(s.exp), 'Ø Netto je Trade')}
    ${kpi('Ø Gewinn', money(s.avgW), 'pos', '', reg('Gewinner', wins))}
    ${kpi('Ø Verlust', money(s.avgL), 'neg', s.payoff ? 'Payoff ' + fmtNum(s.payoff, 2) : '', reg('Verlierer', losses))}
    ${kpi('Max. Drawdown', money(s.maxDD), 'neg', 'vom Hoch')}
    ${kpi('Bester Trade', money(s.best && val(s.best)), 'pos', s.best ? esc(s.best.label) : '', s.best ? reg('Bester Trade', [s.best]) : '')}
    ${kpi('Schlechtester', money(s.worst && val(s.worst)), 'neg', s.worst ? esc(s.worst.label) : '', s.worst ? reg('Schlechtester Trade', [s.worst]) : '')}
    ${kpi('Gebühren', money(s.comm), 'mut', 'gesamt')}
    ${kpi('Serie aktuell', s.curStreak > 0 ? s.curStreak + ' G' : s.curStreak < 0 ? -s.curStreak + ' V' : '–', cls(s.curStreak))}
    ${kpi('Längste Serie', `<span class="pos">${s.maxW}G</span> · <span class="neg">${s.maxL}V</span>`)}
    ${kpi('Ø Haltedauer', fmtDur(s.holdW), 'pos', 'Verlierer ' + fmtDur(s.holdL))}
  </div>`;
  if (s.avgR != null) h += `<div class="kpis" style="grid-template-columns:1fr 1fr">${kpi('Ø R-Multiple', fmtNum(s.avgR, 2) + ' R', cls(s.avgR), s.rs.length + ' Trades mit Stop')}${kpi('Plan-Treue', pct(avg(ts.map(t => t.adherence))), '', ts.filter(t => t.adherence != null).length + ' Trades mit Plan')}</div>`;
  h += `<div class="card"><div class="ctitle">Equity-Kurve <span class="grow"></span><span class="fnt" style="font-weight:500">Rot = Drawdown · antippen = Trade</span></div>${equityChart(ts, val)}</div>`;
  h += `<div class="card"><div class="ctitle">Verteilung Gewinne/Verluste je Trade</div>${histChart(ts, val, { title: 'P&L' })}</div>`;
  if (ins) h += `<div class="card ins" data-view="ins"><div class="row"><div class="grow"><h4>Größtes Leck: ${esc(ins.title)}</h4><p>${ins.text}</p></div><span class="imp neg">${money(ins.impact)}</span></div></div>`;
  if (open.length) h += `<div class="card"><div class="ctitle">Offene Positionen (${open.length})</div><div class="list">${open.map(tradeRow).join('')}</div></div>`;
  h += fetchStatusCard();
  return h;
}
const avg = (a) => { const b = a.filter(x => x != null && isFinite(x)); return b.length ? b.reduce((x, y) => x + y, 0) / b.length : null; };
function fetchStatusCard() {
  const lf = S.set.lastFetch; if (!lf) return '';
  return `<p class="hint" style="text-align:center">Letzter IBKR-Abruf: ${fmtDT(lf.at)} · ${esc(lf.ok ? 'OK' : 'Fehler')}</p>`;
}

/* ---------- Kalender ---------- */
function dayMapOf(ts) { const m = {}; for (const t of ts) { const d = m[t.dayC] || (m[t.dayC] = { v: 0, trades: [] }); d.v += val(t); d.trades.push(t); } return m; }
function viewCal(ts) {
  if (!S.calY) { const last = ts.length ? ts[ts.length - 1].dayC : todayKey(); S.calY = +last.slice(0, 4); S.calM = +last.slice(5, 7); }
  const dm = dayMapOf(ts);
  const mk = `${S.calY}-${pad(S.calM)}`; const mt = ts.filter(t => t.dayC.startsWith(mk)); const ms = stats(mt, val);
  const greenDays = Object.entries(dm).filter(([k, d]) => k.startsWith(mk) && d.v > 0).length, redDays = Object.entries(dm).filter(([k, d]) => k.startsWith(mk) && d.v < 0).length;
  let h = `<div class="card"><div class="row" style="margin-bottom:10px"><button class="tb" data-act="calPrev">‹</button><div class="grow" style="text-align:center"><b>${MON[S.calM - 1]} ${S.calY}</b><div class="${cls(ms.net)}" style="font-weight:700">${money(ms.net, { sign: true })}</div></div><button class="tb" data-act="calNext">›</button></div>
  ${calendarMonth(S.calY, S.calM, dm)}
  <div class="meta" style="margin-top:10px;justify-content:center"><span>${ms.n} Trades</span><span class="pos">${greenDays} grüne Tage</span><span class="neg">${redDays} rote Tage</span><span>Treffer ${pct(ms.wr)}</span></div></div>`;
  const modes = [['day', 'Tag'], ['week', 'Woche'], ['month', 'Monat']];
  h += `<div class="card"><div class="ctitle">P&L je Zeitraum</div><div class="seg">${modes.map(([k, l]) => `<button data-bar="${k}" class="${S.barMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>${periodBars(ts)}</div>`;
  // Tagesstatistik
  const days = Object.values(dm); const dv = days.map(d => d.v);
  const bestD = Object.entries(dm).sort((a, b) => b[1].v - a[1].v)[0], worstD = Object.entries(dm).sort((a, b) => a[1].v - b[1].v)[0];
  if (days.length) h += `<div class="kpis">${kpi('Grüne Tage', pct(dv.filter(v => v > 0).length / dv.length), '', `${dv.filter(v => v > 0).length} von ${dv.length}`)}${kpi('Ø Tag', money(avg(dv)), cls(avg(dv)))}${kpi('Ø Trades/Tag', fmtNum(ts.length / days.length, 1))}
    ${kpi('Bester Tag', money(bestD[1].v), 'pos', fmtDate(bestD[0]), reg('Bester Tag ' + fmtDate(bestD[0]), bestD[1].trades))}${kpi('Schlechtester Tag', money(worstD[1].v), 'neg', fmtDate(worstD[0]), reg('Schlechtester Tag ' + fmtDate(worstD[0]), worstD[1].trades))}${kpi('Tage-Verteilung', `<span class="pos">${dv.filter(v => v > 0).length}</span>/<span class="neg">${dv.filter(v => v < 0).length}</span>`)}</div>
    <div class="card"><div class="ctitle">Verteilung Tagesergebnisse</div>${histChart(Object.entries(dm).map(([k, d]) => ({ id: k, v: d.v, trades: d.trades })), o => o.v, { title: 'Tage' }).replace(/data-drill="(d\d+)"/g, (mm, k) => { const D = DRILL[k]; DRILL[k] = { title: D.title, trades: D.trades.flatMap(o => o.trades) }; return mm; })}</div>`;
  return h;
}
function periodBars(ts) {
  const g = new Map();
  for (const t of ts) {
    const k = S.barMode === 'day' ? t.dayC : S.barMode === 'week' ? weekStart(t.dayC) : t.dayC.slice(0, 7);
    const e = g.get(k) || { v: 0, trades: [] }; e.v += val(t); e.trades.push(t); g.set(k, e);
  }
  let items = [...g.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, e]) => ({ key: k, label: S.barMode === 'month' ? MON[+k.slice(5, 7) - 1] : S.barMode === 'week' ? 'KW' + isoWeek(k).slice(6) : `${+k.slice(8, 10)}.${+k.slice(5, 7)}`, v: e.v, trades: e.trades }));
  if (S.barMode === 'day' && items.length > 40) items = items.slice(-40);
  const t = { day: 'Tag', week: 'Woche', month: 'Monat' }[S.barMode];
  return barChart(items, { title: t, values: true, maxLabels: 8 }) + (S.barMode === 'day' && g.size > 40 ? '<div class="legend"><span>letzte 40 Handelstage</span></div>' : '');
}

/* ---------- Analyse ---------- */
const BUCKETS = [0, 5, 15, 60, 240, 1440, 1e12];
const DIMS = [
  ['und', 'Basiswert', t => t.und],
  ['cp', 'Call/Put', t => t.pc === 'C' ? 'Call' : t.pc === 'P' ? 'Put' : (t.cat || 'Sonst.')],
  ['dir', 'Long/Short', t => t.dir],
  ['wd', 'Wochentag', t => WD[t.wd], ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']],
  ['hour', 'Uhrzeit', t => `${pad(t.hour)}–${pad((t.hour + 1) % 24)} Uhr`, null, true],
  ['hold', 'Haltedauer', t => t.hold < 5 ? '< 5 Min' : t.hold < 15 ? '5–15 Min' : t.hold < 60 ? '15–60 Min' : t.hold < 240 ? '1–4 Std' : t.hold < 1440 ? '4–24 Std' : '> 1 Tag', ['< 5 Min', '5–15 Min', '15–60 Min', '1–4 Std', '4–24 Std', '> 1 Tag']],
  ['dte', 'DTE', t => t.dte == null ? 'k. A.' : t.dte <= 0 ? '0 DTE' : t.dte === 1 ? '1 DTE' : t.dte <= 7 ? '2–7 DTE' : t.dte <= 30 ? '8–30 DTE' : '> 30 DTE', ['0 DTE', '1 DTE', '2–7 DTE', '8–30 DTE', '> 30 DTE', 'k. A.']],
  ['qty', 'Kontrakte', t => t.qty <= 1 ? '1' : t.qty <= 2 ? '2' : t.qty <= 4 ? '3–4' : t.qty <= 9 ? '5–9' : '10+', ['1', '2', '3–4', '5–9', '10+']],
  ['prem', 'Prämie', t => t.prem == null ? 'k. A.' : t.prem < 50 ? '< $50' : t.prem < 100 ? '$50–100' : t.prem < 250 ? '$100–250' : t.prem < 500 ? '$250–500' : '≥ $500', ['< $50', '$50–100', '$100–250', '$250–500', '≥ $500', 'k. A.']],
  ['setup', 'Setup', t => t.j.setup || 'ohne Setup'],
  ['mistake', 'Fehler', t => (t.j.mistakes && t.j.mistakes.length) ? t.j.mistakes : ['keine Fehler markiert']],
  ['emo', 'Emotion', t => t.j.emoB ? `vorher ${t.j.emoB}/5` : 'k. A.', ['vorher 1/5', 'vorher 2/5', 'vorher 3/5', 'vorher 4/5', 'vorher 5/5', 'k. A.']],
  ['emotag', 'Gefühl', t => (t.j.emoTags && t.j.emoTags.length) ? t.j.emoTags : ['k. A.']],
  ['plan', 'Plan', t => ({ ja: 'Plan befolgt', teils: 'Teilweise', nein: 'Nicht befolgt' }[t.j.plan] || 'k. A.'), ['Plan befolgt', 'Teilweise', 'Nicht befolgt', 'k. A.']],
  ['dist', 'Verteilung'],
];
function groupBy(ts, fn, order, sortByKey) {
  const g = new Map();
  for (const t of ts) { let k = fn(t); for (const kk of (Array.isArray(k) ? k : [k])) { if (!g.has(kk)) g.set(kk, []); g.get(kk).push(t); } }
  let rows = [...g.entries()].map(([label, trades]) => ({ label, trades, s: stats(trades, val) }));
  if (order) rows.sort((a, b) => (order.indexOf(a.label) + 1 || 99) - (order.indexOf(b.label) + 1 || 99));
  else if (sortByKey) rows.sort((a, b) => a.label < b.label ? -1 : 1);
  else rows.sort((a, b) => b.s.n - a.s.n || b.s.net - a.s.net);
  return rows;
}
function viewStats(ts) {
  let h = `<div class="hchips" id="dimChips">${DIMS.map(([k, l]) => `<button data-dim="${k}" class="${S.dim === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="dimBody">`;
  const d = DIMS.find(x => x[0] === S.dim);
  if (S.dim === 'dist') {
    const rts = ts.filter(t => t.R != null);
    h += `<div class="card"><div class="ctitle">P&L-Verteilung je Trade</div>${histChart(ts, val, { title: 'P&L' })}</div>`;
    h += `<div class="card"><div class="ctitle">R-Multiple-Verteilung</div>${rts.length >= 2 ? histChart(rts, t => t.R, { title: 'R', edges: [-3, -2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2, 3, 5], fmt: v => fmtNum(v, v % 1 ? 1 : 0) + 'R' }) : '<p class="hint">Trage bei Trades einen Stop ein (Trade antippen → Journal), dann berechnet die App das R-Multiple automatisch.</p>'}</div>`;
    h += `<div class="card"><div class="ctitle">Haltedauer vs. P&L <span class="grow"></span><span class="fnt" style="font-weight:500">Punkt antippen</span></div>${scatterHold(ts, val)}</div>`;
    const s = stats(ts, val);
    h += `<div class="kpis">${kpi('Ø Halten Gewinner', fmtDur(s.holdW), 'pos')}${kpi('Ø Halten Verlierer', fmtDur(s.holdL), 'neg')}${kpi('Verhältnis', s.holdW && s.holdL ? fmtNum(s.holdL / s.holdW, 1) + '×' : '–', '', 'Verlierer/Gewinner')}</div>`;
  } else {
    const rows = groupBy(ts, d[2], d[3], d[4]);
    h += `<div class="card"><div class="ctitle">Netto-P&L nach ${d[1]} <span class="grow"></span><span class="fnt" style="font-weight:500">Balken antippen</span></div>${barChart(rows.map(r => ({ label: shortLbl(r.label), v: r.s.net, trades: r.trades })), { title: d[1], values: true, maxLabels: 14 })}</div>`;
    if (rows.length > 1) h += `<div class="card"><div class="ctitle">Trefferquote nach ${d[1]}</div>${barChart(rows.map(r => ({ label: shortLbl(r.label), v: r.s.wr * 100, trades: r.trades, color: r.s.wr >= .5 ? C_OK : C_BAD })), { title: d[1], h: 120, maxLabels: 14 })}<div class="legend"><span>0 %</span><span>Anteil Gewinner</span></div></div>`;
    h += `<div class="card">${bucketTable(rows, d[1])}</div>`;
    if (['setup', 'mistake', 'emo', 'emotag', 'plan'].includes(S.dim) && !ts.some(t => Object.keys(t.j).length)) h += `<p class="hint" style="text-align:center">Diese Auswertung füllt sich, sobald du Trades im Journal markierst (Trade antippen → „Journal“).</p>`;
  }
  return h + '</div><p class="hint" style="text-align:center">← wischen zum Wechseln →</p>';
}
const shortLbl = (s) => String(s).replace(' Uhr', '').replace(/^vorher /, '').replace('ohne Setup', 'ohne').replace('keine Fehler markiert', 'keine').replace('Nicht befolgt', 'Nein').replace('Plan befolgt', 'Ja').slice(0, 9);

/* ---------- Trades ---------- */
function tradeRow(t) {
  const v = t.closed ? val(t) : null; const j = t.j;
  const tags = [];
  if (j.setup) tags.push(`<span class="tag">${esc(j.setup)}</span>`);
  (j.mistakes || []).slice(0, 2).forEach(m => tags.push(`<span class="tag bad">${esc(m)}</span>`));
  if (t.oversize) tags.push(`<span class="tag warn">${fmtNum(t.qty)}×</span>`);
  if (t.R != null) tags.push(`<span class="tag ${t.R >= 0 ? 'ok' : 'bad'}">${fmtNum(t.R, 1)}R</span>`);
  if (j.imgs && j.imgs.length) tags.push('<span class="tag">📷</span>');
  return `<button class="it" data-trade="${esc(t.id)}"><span class="dot" style="background:${v == null ? C_ACC : v >= 0 ? C_OK : C_BAD}"></span>
    <div class="grow"><div class="l1">${esc(t.label)} <span class="fnt" style="font-weight:500;font-size:12.5px">${t.expLabel} · ${t.dir === 'Short' ? 'Short · ' : ''}${fmtNum(t.qty)} Kt.</span></div>
    <div class="l2">${fmtTime(t.to)}${t.closed ? '–' + fmtTime(t.tc) + ' · ' + fmtDur(t.hold) : ' · offen'} ${tags.join('')}</div></div>
    <div class="v ${v == null ? 'mut' : cls(v)}">${v == null ? 'offen' : money(v, { sign: true })}${t.prem != null ? `<small>${money(t.prem * (CUR === 'EUR' ? (t.execs[0].fx || 1) : 1))}/Kt.</small>` : ''}</div></button>`;
}
function tradeList(ts, groupDays = true) {
  if (!ts.length) return '<div class="empty fnt">Keine Trades</div>';
  if (!groupDays) return `<div class="list">${ts.map(tradeRow).join('')}</div>`;
  const g = new Map(); for (const t of [...ts].reverse()) { const k = t.dayC || t.dayO; if (!g.has(k)) g.set(k, []); g.get(k).push(t); }
  let h = '';
  for (const [k, list] of g) { const v = list.reduce((a, t) => a + (t.closed ? val(t) : 0), 0); h += `<div class="dayh"><span>${WD[new Date(keyToUtcNoon(k)).getUTCDay()]}, ${fmtDate(k)} · ${list.length} Trades</span><span class="${cls(v)}">${money(v, { sign: true })}</span></div><div class="card" style="padding:0 12px"><div class="list">${list.map(tradeRow).join('')}</div></div>`; }
  return h;
}
function viewTrades(ts) {
  const open = S.trades.filter(t => !t.closed && (!S.und || t.und === S.und));
  const sorts = [['time', 'Neueste'], ['best', 'Beste'], ['worst', 'Schlechteste'], ['untagged', 'Ohne Journal']];
  S.tsort = S.tsort || 'time';
  let list = ts;
  if (S.tsort === 'best') list = [...ts].sort((a, b) => val(a) - val(b));
  if (S.tsort === 'worst') list = [...ts].sort((a, b) => val(b) - val(a));
  if (S.tsort === 'untagged') list = ts.filter(t => !Object.keys(t.j).length);
  let h = `<div class="hchips">${sorts.map(([k, l]) => `<button data-tsort="${k}" class="${S.tsort === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (open.length && S.tsort === 'time') h += `<div class="dayh"><span>Offen</span></div><div class="card" style="padding:0 12px"><div class="list">${open.map(tradeRow).join('')}</div></div>`;
  h += tradeList(list, S.tsort === 'time' || S.tsort === 'untagged');
  return h;
}

/* ---------- Erkenntnisse ---------- */
function viewIns(ts) {
  const segs = [['leaks', 'Erkenntnisse'], ['review', 'Wochenreview'], ['disc', 'Disziplin']];
  let h = `<div class="seg">${segs.map(([k, l]) => `<button data-ins="${k}" class="${S.insSeg === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (S.insSeg === 'leaks') h += viewLeaks(ts);
  else if (S.insSeg === 'review') h += viewReview();
  else h += viewDisc(ts);
  return h;
}
function computeInsights(ts) {
  const out = []; if (ts.length < 5) return out;
  const all = stats(ts, val); const avgT = all.exp;
  const worstOf = (dimKey, label, minN = 3) => {
    const d = DIMS.find(x => x[0] === dimKey); const rows = groupBy(ts, d[2]).filter(r => r.s.n >= minN && !/k\. A\.|ohne|keine/.test(r.label));
    if (rows.length < 2) return;
    const w = rows.sort((a, b) => a.s.net - b.s.net)[0], b = rows[rows.length - 1];
    if (w.s.net < 0) out.push({ kind: 'bad', title: `${label}: ${w.label}`, text: `${w.s.n} Trades, Trefferquote ${pct(w.s.wr)}, Ø ${money(w.s.exp)} je Trade.`, impact: w.s.net, trades: w.trades });
    if (b.s.net > 0 && b !== w) out.push({ kind: 'good', title: `${label}: ${b.label}`, text: `${b.s.n} Trades, Trefferquote ${pct(b.s.wr)}, Ø ${money(b.s.exp)} je Trade.`, impact: b.s.net, trades: b.trades });
  };
  worstOf('hour', 'Uhrzeit'); worstOf('und', 'Basiswert'); worstOf('wd', 'Wochentag'); worstOf('dte', 'Laufzeit'); worstOf('setup', 'Setup', 2);
  // Übergröße
  const ov = ts.filter(t => t.oversize), nm = ts.filter(t => !t.oversize);
  if (ov.length) { const so = stats(ov, val), sn = stats(nm, val); out.push({ kind: so.net < 0 ? 'bad' : 'neutral', title: `Zu große Positionen (> ${S.set.maxContracts} Kontrakte)`, text: `${ov.length} Trades, zusammen ${money(so.net)} · Ø ${money(so.exp)} je Trade vs. ${money(sn.exp)} bei normaler Größe.`, impact: so.net, trades: ov }); }
  // Tilt: Einstieg kurz nach einem Verlust (gleicher Tag)
  const closedByTime = [...ts].sort((a, b) => a.tc - b.tc);
  const tilt = ts.filter(t => closedByTime.some(p => p !== t && p.tc <= t.to && t.to - p.tc <= S.set.tiltMin * 60000 && val(p) < 0 && p.dayC === t.dayO));
  if (tilt.length >= 3) { const st = stats(tilt, val), rest = stats(ts.filter(t => !tilt.includes(t)), val); out.push({ kind: st.exp < rest.exp ? 'bad' : 'neutral', title: `Tilt: Trades ≤ ${S.set.tiltMin} Min nach einem Verlust`, text: `${tilt.length} Trades, Trefferquote ${pct(st.wr)} (sonst ${pct(rest.wr)}), Ø ${money(st.exp)} (sonst ${money(rest.exp)}).`, impact: st.net, trades: tilt }); }
  // Nach Tagesverlust-Limit weiter gehandelt
  const after = [];
  const byDay = new Map(); ts.forEach(t => { if (!byDay.has(t.dayO)) byDay.set(t.dayO, []); byDay.get(t.dayO).push(t); });
  for (const [, list] of byDay) { for (const t of list) { const realized = list.filter(p => p.tc <= t.to).reduce((a, p) => a + val(p), 0); if (realized <= -S.set.maxDailyLoss) after.push(t); } }
  if (after.length) { const sa = stats(after, val); out.push({ kind: sa.net < 0 ? 'bad' : 'neutral', title: `Weitergehandelt nach Tagesverlust ≥ ${money(S.set.maxDailyLoss)}`, text: `${after.length} Trades nach Erreichen des Tageslimits, zusammen ${money(sa.net)}.`, impact: sa.net, trades: after }); }
  // Overtrading-Tage
  const otDays = [...byDay.entries()].filter(([, l]) => l.length > S.set.maxTrades);
  if (otDays.length) { const ot = otDays.flatMap(([, l]) => l); const so = stats(ot, val); out.push({ kind: so.net < 0 ? 'bad' : 'neutral', title: `Overtrading: ${otDays.length} ${otDays.length === 1 ? 'Tag' : 'Tage'} mit > ${S.set.maxTrades} Trades`, text: `An diesen Tagen zusammen ${money(so.net)} (${ot.length} Trades, Treffer ${pct(so.wr)}).`, impact: so.net, trades: ot }); }
  // Verlierer zu lange halten
  if (all.holdW && all.holdL && all.holdL > all.holdW * 1.5) { const ls = ts.filter(t => val(t) < 0); out.push({ kind: 'bad', title: 'Verlierer länger gehalten als Gewinner', text: `Verlierer Ø ${fmtDur(all.holdL)}, Gewinner Ø ${fmtDur(all.holdW)} (${fmtNum(all.holdL / all.holdW, 1)}×). Klassisch: Gewinne zu früh, Verluste zu spät.`, impact: stats(ls, val).net, trades: ls }); }
  // Payoff
  if (all.payoff != null && all.payoff < 1 && all.wr < .6) out.push({ kind: 'neutral', title: 'Ø Verlust größer als Ø Gewinn', text: `Payoff ${fmtNum(all.payoff, 2)} bei ${pct(all.wr)} Treffern. Nötig für Break-even: ${pct(1 / (1 + all.payoff))} Treffer.`, impact: all.net, trades: ts });
  // Fehler-Tags
  const mk = groupBy(ts.filter(t => t.j.mistakes && t.j.mistakes.length), t => t.j.mistakes);
  mk.filter(r => r.s.net < 0).sort((a, b) => a.s.net - b.s.net).slice(0, 3).forEach(r => out.push({ kind: 'bad', title: `Fehler „${r.label}“`, text: `${r.s.n}× markiert, kostete zusammen ${money(r.s.net)}.`, impact: r.s.net, trades: r.trades }));
  // Emotion
  const lo = ts.filter(t => t.j.emoB && t.j.emoB <= 2), hi = ts.filter(t => t.j.emoB && t.j.emoB >= 4);
  if (lo.length >= 2 && hi.length >= 2) { const sl = stats(lo, val), sh = stats(hi, val); out.push({ kind: sl.exp < sh.exp ? 'bad' : 'neutral', title: 'Schlechte Verfassung vor dem Trade (1–2/5)', text: `Ø ${money(sl.exp)} je Trade vs. ${money(sh.exp)} bei guter Verfassung (4–5/5).`, impact: sl.net, trades: lo }); }
  return out.sort((a, b) => (a.kind === 'good') - (b.kind === 'good') || a.impact - b.impact);
}
function viewLeaks(ts) {
  const ins = computeInsights(ts);
  if (!ins.length) return '<div class="card empty fnt">Mindestens 5 Trades im Zeitraum nötig.</div>';
  const bad = ins.filter(i => i.kind !== 'good'), good = ins.filter(i => i.kind === 'good').sort((a, b) => b.impact - a.impact);
  const card = (i) => `<div class="card ins ${i.kind}" data-drill="${reg(i.title, i.trades)}"><div class="row" style="align-items:flex-start"><div class="grow"><h4>${esc(i.title)}</h4><p>${i.text}</p></div><span class="imp ${cls(i.impact)}">${money(i.impact)}</span></div></div>`;
  return `<p class="hint">Automatisch aus deinen Trades im gewählten Zeitraum. Karte antippen = zugehörige Trades.</p>
  <div class="sec">Lecks & Warnsignale</div>${bad.map(card).join('') || '<p class="hint">Keine auffälligen Lecks gefunden 👍</p>'}
  <div class="sec">Stärken</div>${good.slice(0, 4).map(card).join('') || '<p class="hint">Noch keine klaren Stärken erkennbar.</p>'}`;
}
function lastFocus() { const wk = isoWeek(addDays(todayKey(), -7)); const r = S.reviews[wk] || S.reviews[isoWeek(todayKey())]; return r && r.focus ? r.focus : ''; }
function viewReview() {
  if (!S.revWeek) { const lastDay = S.trades.filter(t => t.closed).map(t => t.dayC).sort().pop() || todayKey(); S.revWeek = weekStart(lastDay); }
  const a = S.revWeek, b = addDays(a, 6), wk = isoWeek(a);
  const ts = S.trades.filter(t => t.closed && t.dayC >= a && t.dayC <= b);
  const s = stats(ts, val); const r = S.reviews[wk] || {};
  const top = [...ts].sort((x, y) => val(y) - val(x));
  const ins = computeInsights(ts).filter(i => i.kind === 'bad').slice(0, 3);
  const mk = groupBy(ts.filter(t => t.j.mistakes && t.j.mistakes.length), t => t.j.mistakes).sort((x, y) => y.s.n - x.s.n);
  const goodSetup = groupBy(ts.filter(t => t.j.setup), t => t.j.setup).sort((x, y) => y.s.net - x.s.net)[0];
  let h = `<div class="card"><div class="row"><button class="tb" data-act="revPrev">‹</button><div class="grow" style="text-align:center"><b>KW ${wk.slice(6)} · ${fmtDate(a)}–${fmtDate(b)}</b><div class="${cls(s.net)}" style="font-weight:700">${money(s.net, { sign: true })} · ${s.n} Trades · ${pct(s.wr)}</div></div><button class="tb" data-act="revNext">›</button></div>
  ${ts.length ? barChart(Array.from({ length: 5 }, (_, i) => { const d = addDays(a, i); const dt = ts.filter(t => t.dayC === d); return { label: WD[(i + 1) % 7], v: dt.reduce((x, t) => x + val(t), 0), trades: dt }; }), { title: 'KW ' + wk.slice(6), values: true, h: 130 }) : '<p class="hint" style="text-align:center">Keine Trades in dieser Woche.</p>'}</div>`;
  if (ts.length) {
    h += `<div class="card"><div class="ctitle">✅ Was lief gut</div><div class="list">${top.filter(t => val(t) > 0).slice(0, 3).map(tradeRow).join('') || '<p class="hint">Kein Gewinner-Trade.</p>'}</div>${goodSetup && goodSetup.s.net > 0 ? `<p class="hint">Bestes Setup: <b>${esc(goodSetup.label)}</b> (${money(goodSetup.s.net)})</p>` : ''}</div>`;
    h += `<div class="card"><div class="ctitle">⚠️ Top-Fehler & Lecks</div>${mk.slice(0, 3).map(m => `<div class="row" style="padding:4px 0" data-drill="${reg('Fehler ' + m.label, m.trades)}"><span class="tag bad">${esc(m.label)}</span><span class="grow fnt">${m.s.n}×</span><b class="${cls(m.s.net)}">${money(m.s.net)}</b></div>`).join('')}
      ${ins.map(i => `<div class="row" style="padding:4px 0" data-drill="${reg(i.title, i.trades)}"><span class="grow" style="font-size:13.5px">${esc(i.title)}</span><b class="${cls(i.impact)}">${money(i.impact)}</b></div>`).join('') || (mk.length ? '' : '<p class="hint">Keine automatischen Warnsignale.</p>')}
      <div class="list">${top.filter(t => val(t) < 0).slice(-2).reverse().map(tradeRow).join('')}</div></div>`;
  }
  h += `<div class="card"><div class="ctitle">Deine Notizen zur Woche</div>
    <label class="f">Was lief gut?<textarea data-rev="good" placeholder="z. B. Geduld beim Einstieg, Stop respektiert">${esc(r.good || '')}</textarea></label><div style="height:8px"></div>
    <label class="f">Was verbessere ich?<textarea data-rev="bad" placeholder="z. B. nach 2 Verlusten Pause machen">${esc(r.bad || '')}</textarea></label><div style="height:8px"></div>
    <label class="f">🎯 Fokus für nächste Woche (erscheint in der Übersicht)<textarea data-rev="focus" placeholder="Ein konkretes Ziel, z. B. max. 2 Kontrakte je Trade">${esc(r.focus || '')}</textarea></label></div>`;
  return h;
}
function viewDisc(ts) {
  const byDay = new Map(); ts.forEach(t => { if (!byDay.has(t.dayO)) byDay.set(t.dayO, []); byDay.get(t.dayO).push(t); });
  const ot = [...byDay.entries()].filter(([, l]) => l.length > S.set.maxTrades).sort((a, b) => b[0] < a[0] ? -1 : 1);
  const ov = ts.filter(t => t.oversize);
  const lossDays = [...byDay.entries()].filter(([, l]) => l.reduce((a, t) => a + val(t), 0) <= -S.set.maxDailyLoss);
  const noPlan = ts.filter(t => !t.j.stop && !t.j.entry);
  const ruleDays = byDay.size ? [...byDay.values()].filter(l => l.length <= S.set.maxTrades && !l.some(t => t.oversize) && l.reduce((a, t) => a + val(t), 0) > -S.set.maxDailyLoss).length / byDay.size : null;
  let h = `<div class="kpis">${kpi('Regel-Tage', pct(ruleDays), ruleDays >= .8 ? 'pos' : 'neg', 'alle Limits eingehalten')}${kpi('Overtrading-Tage', ot.length, ot.length ? 'neg' : 'pos', `> ${S.set.maxTrades} Trades`)}${kpi('Zu große Trades', ov.length, ov.length ? 'neg' : 'pos', `> ${S.set.maxContracts} Kontrakte`, ov.length ? reg('Zu große Trades', ov) : '')}
   ${kpi('Limit-Tage', lossDays.length, lossDays.length ? 'neg' : 'pos', `Verlust ≥ ${money(S.set.maxDailyLoss)}`)}${kpi('Ohne Plan/Stop', noPlan.length, '', 'im Journal', noPlan.length ? reg('Trades ohne Plan', noPlan) : '')}${kpi('Ø Trades/Tag', byDay.size ? fmtNum(ts.length / byDay.size, 1) : '–')}</div>`;
  const tpd = [...byDay.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-40).map(([k, l]) => ({ label: `${+k.slice(8, 10)}.${+k.slice(5, 7)}`, v: l.length, trades: l, color: l.length > S.set.maxTrades ? C_BAD : C_ACC }));
  h += `<div class="card"><div class="ctitle">Trades pro Tag <span class="grow"></span><span class="fnt" style="font-weight:500">rot = über Limit ${S.set.maxTrades}</span></div>${barChart(tpd, { title: 'Tag', h: 140, maxLabels: 8 })}</div>`;
  const qd = groupBy(ts, DIMS.find(d => d[0] === 'qty')[2], DIMS.find(d => d[0] === 'qty')[3]);
  h += `<div class="card"><div class="ctitle">Ergebnis nach Positionsgröße</div>${barChart(qd.map(r => ({ label: r.label + ' Kt.', v: r.s.net, trades: r.trades })), { title: 'Kontrakte', values: true, h: 140 })}</div>`;
  if (ot.length) h += `<div class="card"><div class="ctitle">Tage mit zu vielen Trades</div>${ot.map(([k, l]) => { const v = l.reduce((a, t) => a + val(t), 0); return `<div class="row" style="padding:7px 0;border-top:1px solid var(--line)" data-drill="${reg('Tag ' + fmtDate(k), l)}"><span class="grow">${WD[new Date(keyToUtcNoon(k)).getUTCDay()]}, ${fmtDate(k)}</span><span class="tag bad">${l.length} Trades</span><b class="${cls(v)}" style="min-width:80px;text-align:right">${money(v)}</b></div>`; }).join('')}</div>`;
  if (ov.length) h += `<div class="card"><div class="ctitle">Zu große Trades</div><div class="list">${[...ov].reverse().map(tradeRow).join('')}</div></div>`;
  h += `<p class="hint" style="text-align:center">Grenzwerte änderst du in den Einstellungen (Zahnrad).</p>`;
  return h;
}
