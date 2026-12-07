/* ===== Diagramme (reines SVG, antippbar über data-drill / data-trade) ===== */
let DRILL = {}; let drillSeq = 0;
function reg(title, trades) { const k = 'd' + (++drillSeq); DRILL[k] = { title, trades }; return k; }
const C_OK = '#34d399', C_BAD = '#f87171', C_ACC = '#5b9cff', C_LINE = '#262a30', C_FAINT = '#6b727c';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function niceMoney(v) { const a = Math.abs(v); const s = CUR === 'EUR' ? '€' : '$'; const t = a >= 10000 ? (a / 1000).toFixed(0) + 'k' : a >= 1000 ? (a / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(a); return (v < 0 ? '−' : '') + (CUR === 'EUR' ? t + s : s + t); }

/* Equity-Kurve mit Drawdown-Schattierung; jede Spalte antippbar -> Trade */
function equityChart(trades, val, h = 190) {
  if (!trades.length) return '<div class="empty fnt">Keine Trades im Zeitraum</div>';
  const W = 340, H = h, padL = 4, padR = 4, top = 10, ddH = 38, mainH = H - ddH - 18;
  let eq = 0, peak = 0; const pts = [{ x: 0, eq: 0, dd: 0 }];
  trades.forEach((t, i) => { eq += val(t); peak = Math.max(peak, eq); pts.push({ x: i + 1, eq, dd: eq - peak, t }); });
  const mn = Math.min(0, ...pts.map(p => p.eq)), mx = Math.max(0, ...pts.map(p => p.eq)), rng = (mx - mn) || 1;
  const mdd = Math.min(...pts.map(p => p.dd)) || -1;
  const X = (i) => padL + i * (W - padL - padR) / (pts.length - 1 || 1);
  const Y = (v) => top + (mx - v) / rng * (mainH - top);
  const Yd = (v) => mainH + 14 + (v / mdd) * (ddH - 4);
  let line = '', area = '', peakL = '', dd = `M${X(0)},${Yd(0)}`;
  let pk = 0;
  pts.forEach((p, i) => { line += (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(p.eq).toFixed(1); pk = Math.max(pk, p.eq); peakL += (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(pk).toFixed(1); dd += 'L' + X(i).toFixed(1) + ',' + Yd(p.dd).toFixed(1); });
  // Fläche zwischen Hoch und Kurve = Drawdown (rot)
  let shade = peakL; for (let i = pts.length - 1; i >= 0; i--) shade += 'L' + X(i).toFixed(1) + ',' + Y(pts[i].eq).toFixed(1); shade += 'Z';
  area = line + `L${X(pts.length - 1)},${Y(Math.max(mn, Math.min(0, mx)))}L${X(0)},${Y(0)}Z`;
  dd += `L${X(pts.length - 1)},${Yd(0)}Z`;
  const last = pts[pts.length - 1].eq, col = last >= 0 ? C_OK : C_BAD;
  const cw = (W - padL - padR) / (pts.length - 1 || 1);
  let hits = '';
  pts.forEach((p, i) => { if (p.t) hits += `<rect x="${(X(i) - cw / 2).toFixed(1)}" y="0" width="${Math.max(cw, 2).toFixed(1)}" height="${H}" fill="transparent" data-trade="${esc(p.t.id)}"/>`; });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">
  <defs><linearGradient id="eqg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
  <line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C_LINE}" stroke-dasharray="3 3"/>
  <path d="${area}" fill="url(#eqg)"/>
  <path d="${shade}" fill="${C_BAD}" fill-opacity=".18"/>
  <path d="${peakL}" fill="none" stroke="${C_FAINT}" stroke-width="1" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>
  <path d="${line}" fill="none" stroke="${col}" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
  <text x="${W - 4}" y="${mainH + 10}" font-size="9" fill="${C_FAINT}" text-anchor="end">Drawdown ${niceMoney(mdd < 0 ? mdd : 0)}</text>
  <path d="${dd}" fill="${C_BAD}" fill-opacity=".35" stroke="${C_BAD}" stroke-width="1" vector-effect="non-scaling-stroke"/>
  ${hits}</svg>
  <div class="legend"><span>Start ${niceMoney(0)}</span><span>Hoch ${niceMoney(mx)} · Tief ${niceMoney(mn)}</span><span>${trades.length} Trades</span></div>`;
}

/* Vertikale Balken: items [{label, v, trades, sub}] */
function barChart(items, opts = {}) {
  if (!items.length) return '<div class="empty fnt">Keine Daten</div>';
  const W = 340, H = opts.h || 170, bot = 22, top = 16;
  const vals = items.map(i => i.v); const mx = Math.max(0, ...vals), mn = Math.min(0, ...vals), rng = (mx - mn) || 1;
  const Y = (v) => top + (mx - v) / rng * (H - bot - top);
  const bw = (W) / items.length; const gap = Math.min(6, bw * .22);
  let s = `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C_LINE}"/>`;
  const every = Math.ceil(items.length / (opts.maxLabels || 12));
  items.forEach((it, i) => {
    const x = i * bw + gap / 2, y0 = Y(0), y1 = Y(it.v); const hgt = Math.max(Math.abs(y1 - y0), it.v ? 1.5 : 0);
    const col = it.color || (it.v >= 0 ? C_OK : C_BAD);
    const k = it.trades && it.trades.length ? reg(opts.title ? opts.title + ': ' + it.label : it.label, it.trades) : '';
    s += `<g ${k ? `data-drill="${k}"` : ''}><rect x="${x}" y="0" width="${bw - gap}" height="${H}" fill="transparent"/>
      <rect x="${x}" y="${Math.min(y0, y1)}" width="${Math.max(bw - gap, 1)}" height="${hgt}" rx="${Math.min(4, (bw - gap) / 3)}" fill="${col}" fill-opacity="${it.dim ? .35 : .9}"/>`;
    if (opts.values && items.length <= 14 && it.v) { let ty = it.v >= 0 ? y1 - 3 : y1 + 10; let fill = '#9ba2ac'; if (ty > H - bot - 3) { ty = H - bot - 4; fill = '#0b0c0e'; } if (ty < 9) { ty = 9; fill = '#0b0c0e'; } s += `<text x="${x + (bw - gap) / 2}" y="${ty}" font-size="${items.length > 10 ? 8 : 9}" font-weight="600" fill="${fill}" text-anchor="middle">${niceMoney(it.v)}</text>`; }
    if (i % every === 0) s += `<text x="${x + (bw - gap) / 2}" y="${H - 6}" font-size="${items.length > 9 ? 8 : 9.5}" fill="${C_FAINT}" text-anchor="middle">${esc(it.label)}</text>`;
    s += '</g>';
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" style="height:${H}px">${s}</svg>`;
}

/* Histogramm (Häufigkeit), Balken farbig nach Vorzeichen der Klasse */
function histChart(trades, getV, opts = {}) {
  const vs = trades.map(t => ({ t, v: getV(t) })).filter(o => o.v != null && isFinite(o.v));
  if (vs.length < 2) return '<div class="empty fnt">Zu wenige Daten</div>';
  let edges = opts.edges;
  if (!edges) {
    const a = vs.map(o => o.v).sort((x, y) => x - y);
    const lo = a[Math.floor(a.length * .03)], hi = a[Math.ceil(a.length * .97) - 1];
    const span = Math.max(Math.abs(lo), Math.abs(hi)) || 1; const raw = span / 6;
    const mag = Math.pow(10, Math.floor(Math.log10(raw))); const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
    edges = []; for (let x = -Math.ceil(span / step) * step; x <= Math.ceil(span / step) * step + 1e-9; x += step) edges.push(+x.toFixed(6));
  }
  const bins = []; for (let i = 0; i < edges.length - 1; i++) bins.push({ lo: edges[i], hi: edges[i + 1], trades: [] });
  const under = { trades: [] }, over = { trades: [] };
  for (const o of vs) {
    if (o.v < edges[0]) { under.trades.push(o.t); continue; }
    if (o.v >= edges[edges.length - 1]) { over.trades.push(o.t); continue; }
    const b = bins.find(b => o.v >= b.lo && o.v < b.hi); (b || over).trades.push(o.t);
  }
  const fmtE = opts.fmt || niceMoney;
  const items = [];
  if (under.trades.length) items.push({ label: '<' + fmtE(edges[0]), v: under.trades.length, trades: under.trades, color: C_BAD });
  bins.forEach(b => items.push({ label: fmtE(b.lo), v: b.trades.length, trades: b.trades, color: (b.lo + b.hi) / 2 >= 0 ? C_OK : C_BAD, dim: !b.trades.length }));
  if (over.trades.length) items.push({ label: '>' + fmtE(edges[edges.length - 1]), v: over.trades.length, trades: over.trades, color: C_OK });
  return barChart(items, { title: opts.title, h: opts.h || 150, maxLabels: 7 }) + `<div class="legend"><span>Anzahl Trades je Klasse</span><span>${vs.length} Werte</span></div>`;
}

/* Streudiagramm Haltedauer (log) vs. P&L */
function scatterHold(trades, val) {
  const ts = trades.filter(t => t.hold != null);
  if (ts.length < 2) return '<div class="empty fnt">Zu wenige Daten</div>';
  const W = 340, H = 200, l = 6, b = 20, top = 8;
  const lx = (m) => Math.log10(Math.max(m, 0.5));
  const xs = ts.map(t => lx(t.hold)); const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1);
  const vs = ts.map(val); const mx = Math.max(0, ...vs), mn = Math.min(0, ...vs), rng = (mx - mn) || 1;
  const X = (m) => l + (lx(m) - x0) / (x1 - x0) * (W - l - 8); const Y = (v) => top + (mx - v) / rng * (H - b - top);
  let s = `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C_LINE}"/>`;
  [[1, '1m'], [5, '5m'], [15, '15m'], [60, '1h'], [240, '4h'], [1440, '1T'], [7200, '5T']].forEach(([m, lb]) => { if (lx(m) >= x0 - .05 && lx(m) <= x1 + .05) s += `<line x1="${X(m)}" x2="${X(m)}" y1="${top}" y2="${H - b}" stroke="${C_LINE}" stroke-dasharray="2 4"/><text x="${X(m)}" y="${H - 6}" font-size="9.5" fill="${C_FAINT}" text-anchor="middle">${lb}</text>`; });
  ts.forEach((t, i) => { const v = vs[i]; s += `<circle cx="${X(t.hold).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${Math.min(9, 3.5 + Math.sqrt(t.qty))}" fill="${v >= 0 ? C_OK : C_BAD}" fill-opacity=".55" stroke="${v >= 0 ? C_OK : C_BAD}" data-trade="${esc(t.id)}"/>`; });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" style="height:${H}px">${s}</svg><div class="legend"><span>Haltedauer (log.) →</span><span>Punktgröße = Kontrakte</span></div>`;
}

/* Horizontale Balken-Tabelle (Aufschlüsselung) */
function bucketTable(rows, title) {
  if (!rows.length) return '<div class="empty fnt">Keine Daten</div>';
  const mxA = Math.max(...rows.map(r => Math.abs(r.s.net))) || 1;
  let h = `<table class="bk"><tr><th></th><th>Trades</th><th>Treffer</th><th>Ø</th><th>Summe</th><th class="bar"></th></tr>`;
  for (const r of rows) {
    const w = Math.abs(r.s.net) / mxA * 50; const k = reg(title + ': ' + r.label, r.trades);
    h += `<tr data-drill="${k}"><td><b>${esc(r.label)}</b></td><td>${r.s.n}</td><td>${pct(r.s.wr)}</td><td class="${cls(r.s.exp)}">${money(r.s.exp)}</td><td class="${cls(r.s.net)}"><b>${money(r.s.net)}</b></td>
      <td class="bar"><div class="hb"><i style="${r.s.net >= 0 ? `left:50%;width:${w}%;background:${C_OK}` : `right:50%;width:${w}%;background:${C_BAD}`}"></i></div></td></tr>`;
  }
  return h + '</table>';
}

/* Gewinn/Verlust-Ring */
function winRing(s) {
  const r = 30, c = 2 * Math.PI * r, w = s.n ? s.wins / s.n : 0;
  return `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="${r}" fill="none" stroke="${C_BAD}" stroke-opacity=".8" stroke-width="10"/>
  <circle cx="40" cy="40" r="${r}" fill="none" stroke="${C_OK}" stroke-width="10" stroke-dasharray="${(c * w).toFixed(1)} ${c}" transform="rotate(-90 40 40)"/>
  <text x="40" y="44" font-size="15" font-weight="700" fill="#e9ebee" text-anchor="middle">${s.n ? Math.round(w * 100) : 0}%</text></svg>`;
}

/* Kalender-Heatmap eines Monats */
function calendarMonth(y, m, dayMap) {
  const first = `${y}-${pad(m)}-01`; const startWd = (new Date(keyToUtcNoon(first)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const vals = Object.entries(dayMap).filter(([k]) => k.startsWith(`${y}-${pad(m)}`)).map(([, d]) => Math.abs(d.v));
  const mx = Math.max(1, ...vals); const tk = todayKey();
  let h = '<div class="cal">' + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => `<div class="h">${d}</div>`).join('');
  for (let i = 0; i < startWd; i++) h += '<div class="d x"></div>';
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m)}-${pad(d)}`; const e = dayMap[k];
    let st = '', inner = `${d}`;
    if (e) {
      const a = .18 + .72 * Math.min(1, Math.abs(e.v) / mx);
      st = `background:${e.v >= 0 ? `rgba(52,211,153,${a})` : `rgba(248,113,113,${a})`};color:#0b0c0e`;
      inner = `<span style="opacity:.75">${d}</span><b style="color:#0b0c0e">${niceMoney(e.v)}</b>`;
    }
    const kk = e ? reg('Tag ' + fmtDate(k), e.trades) : '';
    h += `<div class="d${k === tk ? ' today' : ''}" style="${st}" ${kk ? `data-drill="${kk}"` : ''}>${inner}</div>`;
  }
  return h + '</div>';
}
