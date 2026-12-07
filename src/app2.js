/* ---------- Bottom-Sheets ---------- */
const sheetStack = [];
function openSheet(html, onBind, push = true) {
  const sh = $('#sheet'); sh.innerHTML = `<div class="grab"></div>` + html; sh.scrollTop = 0;
  $('#modal').classList.add('open'); document.body.classList.add('noscroll');
  if (push) sheetStack.push({ html, onBind }); if (onBind) onBind(sh);
}
function closeSheet(all = false) {
  sheetStack.pop();
  if (!all && sheetStack.length) { const p = sheetStack[sheetStack.length - 1]; openSheet(p.html, p.onBind, false); return; }
  sheetStack.length = 0; $('#modal').classList.remove('open'); document.body.classList.remove('noscroll');
}
const backBtn = () => sheetStack.length ? `<button class="tb" data-act="back" aria-label="Zurück">‹</button>` : '';
const closeBtn = `<button class="tb" data-act="close" aria-label="Schließen">✕</button>`;

function openDrill(key) {
  const D = DRILL[key]; if (!D) return;
  const ts = [...D.trades].filter(t => t && t.id).sort((a, b) => (a.tc ?? a.to) - (b.tc ?? b.to));
  if (ts.length === 1) return openTrade(ts[0].id);
  const s = stats(ts.filter(t => t.closed), val);
  const html = `<div class="sh">${backBtn()}<b>${esc(D.title)}</b>${closeBtn}</div>
   <div class="kpis">${kpi('Netto', money(s.net), cls(s.net))}${kpi('Trades', s.n)}${kpi('Treffer', pct(s.wr))}${kpi('Ø Trade', money(s.exp), cls(s.exp))}${kpi('Profit-Faktor', s.pf == null ? '–' : s.pf === Infinity ? '∞' : fmtNum(s.pf, 2))}${kpi('Max. DD', money(s.maxDD), 'neg')}</div>
   ${ts.length > 2 ? `<div class="card" style="padding:10px">${equityChart(ts.filter(t => t.closed), val, 130)}</div>` : ''}
   <div class="list">${[...ts].reverse().map(t => tradeRow(t).replace('<div class="l2">', `<div class="l2">${fmtDate(t.dayO)} · `)).join('')}</div>`;
  openSheet(html);
}

function openTrade(id) {
  const t = S.trades.find(x => x.id === id); if (!t) return;
  const v = val(t), j = t.j, fx = t.execs[0]?.fx || 1, cm = CUR === 'EUR' ? fx : 1;
  const emo = (n, l) => j[n] ? `<div><small>${l}</small><b>${j[n]}/5</b></div>` : '';
  const execRows = t.execs.map(e => `<tr><td>${fmtDT(e.t)}</td><td>${e.side === 'BUY' ? 'Kauf' : 'Verk.'}${e.oc ? ' (' + (e.oc.includes('O') ? 'Eröffn.' : 'Schl.') + ')' : ''}</td><td>${fmtNum(Math.abs(e.qty))}</td><td>${fmtNum(e.price, 2)}</td><td class="${cls(e.pnl)}">${e.pnl ? money(e.pnl * cm) : ''}</td></tr>`).join('');
  const html = `<div class="sh">${backBtn()}<b>${esc(t.label)} <span class="fnt" style="font-size:14px;font-weight:500">${t.expLabel}</span></b>${closeBtn}</div>
  <div class="row" style="margin-bottom:6px"><span class="big ${t.closed ? cls(v) : 'mut'}" style="font-size:34px">${t.closed ? money(v, { sign: true }) : 'offen'}</span><span class="grow"></span>${t.R != null ? `<span class="tag ${t.R >= 0 ? 'ok' : 'bad'}" style="font-size:15px;padding:4px 10px">${fmtNum(t.R, 2)} R</span>` : ''}</div>
  <div class="facts">
    <div><small>Richtung</small><b>${t.dir} ${t.pc === 'C' ? 'Call' : t.pc === 'P' ? 'Put' : ''}</b></div>
    <div><small>Kontrakte (max.)</small><b class="${t.oversize ? 'warn' : ''}">${fmtNum(t.qty)}${t.oversize ? ' ⚠︎' : ''}</b></div>
    <div><small>Einstieg Ø (IBKR)</small><b>${fmtNum(t.avgIn, 2)}</b></div>
    <div><small>Ausstieg Ø (IBKR)</small><b>${fmtNum(t.avgOut, 2)}</b></div>
    <div><small>Eröffnet</small><b>${fmtDT(t.to)}</b></div>
    <div><small>Geschlossen</small><b>${t.closed ? fmtDT(t.tc) : '–'}</b></div>
    <div><small>Haltedauer</small><b>${fmtDur(t.hold)}</b></div>
    <div><small>DTE bei Einstieg</small><b>${t.dte ?? '–'}</b></div>
    <div><small>Prämie je Kontrakt</small><b>${money(t.prem != null ? t.prem * cm : null)}</b></div>
    <div><small>Gebühren</small><b>${money(CUR === 'EUR' ? t.commB : t.comm)}</b></div>
    ${t.risk ? `<div><small>Risiko (aus Stop)</small><b>${money(CUR === 'EUR' ? t.riskB : t.risk)}</b></div>` : ''}
    ${t.plannedRR ? `<div><small>Geplantes CRV</small><b>1 : ${fmtNum(t.plannedRR, 1)}</b></div>` : ''}
    ${emo('emoB', 'Emotion vorher')}${emo('emoD', 'Emotion während')}${emo('emoA', 'Emotion nachher')}
  </div>
  ${t.pre ? '<p class="hint">⚠︎ Eröffnung liegt vor dem Datenzeitraum – Einstieg unbekannt, P&L laut IBKR (FIFO).</p>' : ''}
  ${t.checks.length ? `<div class="sec">Plan vs. Ist ${t.adherence != null ? '· ' + pct(t.adherence) : ''}</div>${t.checks.map(c => `<div class="chk"><span>${c.ok ? '✅' : c.part ? '🟡' : c.info ? '➖' : '❌'}</span><span class="grow">${esc(c.k)}<br><span class="fnt">${esc(c.d)}</span></span></div>`).join('')}` : ''}
  ${j.setup || (j.mistakes || []).length || (j.emoTags || []).length ? `<div class="sec">Tags</div><div>${j.setup ? `<span class="tag">${esc(j.setup)}</span>` : ''}${(j.emoTags || []).map(x => `<span class="tag ok">${esc(x)}</span>`).join('')}${(j.mistakes || []).map(x => `<span class="tag bad">${esc(x)}</span>`).join('')}</div>` : ''}
  ${j.reason ? `<div class="sec">Grund vor Einstieg</div><div style="white-space:pre-wrap">${esc(j.reason)}</div>` : ''}
  ${j.lesson ? `<div class="sec">Lesson learned</div><div style="white-space:pre-wrap">${esc(j.lesson)}</div>` : ''}
  ${j.note ? `<div class="sec">Notiz</div><div style="white-space:pre-wrap">${esc(j.note)}</div>` : ''}
  ${(j.imgs || []).length ? `<div class="sec">Charts</div><div class="thumbs" id="tThumbs"></div>` : ''}
  <div style="height:12px"></div><button class="btn primary block" data-act="editJ" data-id="${esc(t.id)}">✎ Journal ${Object.keys(j).length ? 'bearbeiten' : 'ausfüllen'}</button>
  <div class="sec">Ausführungen (${t.execs.length})</div>
  <table class="bk"><tr><th>Zeit</th><th>Art</th><th>Anz.</th><th>Preis</th><th>P&L</th></tr>${execRows}</table>`;
  openSheet(html, (sh) => loadThumbs(sh.querySelector('#tThumbs'), j.imgs || [], false));
}

/* ---------- Journal-Schnellbearbeitung ---------- */
function openEdit(id) {
  const t = S.trades.find(x => x.id === id); if (!t) return;
  const j = JSON.parse(JSON.stringify(S.journal[id] || {}));
  j.mistakes = j.mistakes || []; j.emoTags = j.emoTags || []; j.imgs = j.imgs || [];
  const chips = (list, sel, key, bad) => `<div class="chips" data-chips="${key}">${list.map(x => `<button data-v="${esc(x)}" class="${(Array.isArray(sel) ? sel.includes(x) : sel === x) ? (bad ? 'onbad' : 'on') : ''}">${esc(x)}</button>`).join('')}<button data-add="${key}">＋</button></div>`;
  const scale = (key, label) => `<div style="margin-bottom:8px"><div class="hint" style="margin-bottom:4px">${label} <span class="fnt">(1 = schlecht, 5 = top)</span></div><div class="scale" data-scale="${key}">${[1, 2, 3, 4, 5].map(n => `<button data-v="${n}" class="${j[key] === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
  const inp = (key, label, ph) => `<label class="f">${label}<input inputmode="decimal" data-j="${key}" value="${esc(j[key] ?? '')}" placeholder="${ph}"></label>`;
  const html = `<div class="sh">${backBtn()}<b>Journal · ${esc(t.label)}</b>${closeBtn}</div>
  <p class="hint">Alles optional. Ist-Werte kommen automatisch von IBKR (Einstieg Ø ${fmtNum(t.avgIn, 2)} · Ausstieg Ø ${fmtNum(t.avgOut, 2)} · ${fmtNum(t.inQ)} Kt.).</p>
  <div class="sec">Setup / Strategie</div>${chips(S.set.setups, j.setup, 'setups')}
  <div class="sec">Plan vor dem Einstieg (Optionspreis)</div>
  <div class="fgrid4">${inp('entry', 'Einstieg', fmtNum(t.avgIn, 2))}${inp('stop', 'Stop', '–')}${inp('target', 'Ziel', '–')}${inp('pqty', 'Kontr.', fmtNum(t.inQ))}</div>
  <p class="hint" id="rPrev"></p>
  <label class="f">Grund für den Einstieg<textarea data-j="reason" placeholder="Warum dieser Trade? Was ist die These?">${esc(j.reason || '')}</textarea></label>
  <div class="sec">Plan befolgt?</div><div class="seg" data-seg="plan">${[['ja', 'Ja'], ['teils', 'Teilweise'], ['nein', 'Nein']].map(([k, l]) => `<button data-v="${k}" class="${j.plan === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div class="sec">Emotionen</div>${scale('emoB', 'Vorher')}${scale('emoD', 'Während')}${scale('emoA', 'Nachher')}
  ${chips(S.set.emotions, j.emoTags, 'emotions')}
  <div class="sec">Fehler / Regelbrüche</div>${chips(S.set.mistakes, j.mistakes, 'mistakes', true)}
  <div class="sec">Lesson learned</div><textarea class="f" data-j="lesson" placeholder="Was nehme ich mit?">${esc(j.lesson || '')}</textarea>
  <div class="sec">Notiz</div><textarea class="f" data-j="note">${esc(j.note || '')}</textarea>
  <div class="sec">Chart-Screenshots</div><div class="thumbs" id="eThumbs"></div>
  <p class="hint">Bilder bleiben nur auf diesem Gerät (im Backup enthalten).</p>
  <div style="position:sticky;bottom:-18px;background:var(--surface);padding:12px 0 6px;margin-top:10px"><button class="btn primary block" id="jSave">Speichern</button></div>`;
  openSheet(html, (sh) => {
    const upd = () => {
      const st = num(j.stop), avgIn = t.avgIn;
      const el = sh.querySelector('#rPrev');
      if (j.stop !== undefined && j.stop !== '' && avgIn) { const risk = Math.abs(avgIn - st) * t.mult * t.inQ; el.innerHTML = `Risiko automatisch: <b>${money(risk * (CUR === 'EUR' ? t.execs[0].fx : 1))}</b> (${fmtNum(t.inQ)} Kt. × |${fmtNum(avgIn, 2)} − ${fmtNum(st, 2)}| × ${t.mult})${t.closed && risk ? ` → <b>${fmtNum(t.pnl / risk, 2)} R</b>` : ''}`; }
      else el.textContent = 'Trag einen Stop ein – Risiko und R-Multiple rechnet die App selbst aus.';
    };
    upd();
    sh.querySelectorAll('[data-j]').forEach(i => i.oninput = () => { j[i.dataset.j] = i.tagName === 'INPUT' ? i.value.trim().replace(',', '.') : i.value; upd(); });
    sh.querySelectorAll('[data-chips]').forEach(box => box.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return; const key = box.dataset.chips;
      const field = key === 'setups' ? 'setup' : key === 'emotions' ? 'emoTags' : 'mistakes';
      if (b.dataset.add) { const nv = prompt('Neuer Eintrag:'); if (nv && nv.trim()) { S.set[key].push(nv.trim()); await saveSet(); const btn = document.createElement('button'); btn.dataset.v = nv.trim(); btn.textContent = nv.trim(); box.insertBefore(btn, b); btn.click(); } return; }
      const v = b.dataset.v, on = key === 'mistakes' ? 'onbad' : 'on';
      if (field === 'setup') { j.setup = j.setup === v ? '' : v; box.querySelectorAll('button[data-v]').forEach(x => x.className = x.dataset.v === j.setup ? on : ''); }
      else { const a = j[field]; const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); b.className = a.includes(v) ? on : ''; }
    });
    sh.querySelectorAll('[data-scale]').forEach(box => box.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const k = box.dataset.scale, v = +b.dataset.v; j[k] = j[k] === v ? undefined : v; box.querySelectorAll('button').forEach(x => x.className = +x.dataset.v === j[k] ? 'on' : ''); });
    sh.querySelector('[data-seg="plan"]').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; j.plan = j.plan === b.dataset.v ? '' : b.dataset.v; e.currentTarget.querySelectorAll('button').forEach(x => x.className = x.dataset.v === j.plan ? 'on' : ''); };
    const th = sh.querySelector('#eThumbs');
    const drawThumbs = () => loadThumbs(th, j.imgs, true, (rmId) => { j.imgs = j.imgs.filter(x => x !== rmId); j._rm = (j._rm || []).concat(rmId); drawThumbs(); }, () => pickImages(async (ids) => { j.imgs.push(...ids); drawThumbs(); }));
    drawThumbs();
    sh.querySelector('#jSave').onclick = async () => {
      const rm = j._rm || []; delete j._rm;
      for (const k of Object.keys(j)) { if (j[k] === undefined || j[k] === '' || (Array.isArray(j[k]) && !j[k].length)) delete j[k]; }
      if (Object.keys(j).length) S.journal[id] = j; else delete S.journal[id];
      await saveJournal(); for (const r of rm) await DB.del('imgs', r);
      applyJournal(t); toast('Gespeichert'); closeSheet(); if (sheetStack.length) { closeSheet(); openTrade(id); } render();
    };
  });
}
async function loadThumbs(box, ids, editable, onRemove, onAdd) {
  if (!box) return; box.innerHTML = '';
  for (const id of ids) {
    const rec = await DB.getOne('imgs', id); if (!rec) continue;
    const d = document.createElement('div'); d.className = 'th'; d.style.backgroundImage = `url(${rec.data})`;
    d.onclick = (e) => { if (e.target.classList.contains('x')) return; $('#viewerImg').src = rec.data; $('#viewer').classList.add('open'); };
    if (editable) { const x = document.createElement('span'); x.className = 'x'; x.textContent = '×'; x.onclick = () => onRemove(id); d.appendChild(x); }
    box.appendChild(d);
  }
  if (editable) { const a = document.createElement('button'); a.className = 'th add'; a.textContent = '＋'; a.setAttribute('aria-label', 'Bild hinzufügen'); a.onclick = onAdd; box.appendChild(a); }
}
function pickImages(cb) {
  const inp = $('#imgIn'); inp.value = '';
  inp.onchange = async () => {
    const ids = [];
    for (const f of inp.files) { try { const data = await resizeImage(f, 1600); const id = 'img-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); await DB.put('imgs', { id, data }); ids.push(id); } catch (e) { toast('Bild konnte nicht gelesen werden'); } }
    cb(ids);
  };
  inp.click();
}
function resizeImage(file, max) {
  return new Promise((res, rej) => {
    const r = new FileReader(); r.onerror = rej;
    r.onload = () => { const img = new Image(); img.onerror = rej; img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .82)); }; img.src = r.result; };
    r.readAsDataURL(file);
  });
}

/* ---------- Import / Export ---------- */
async function mergeExecs(list, source) {
  const have = new Map(S.execs.map(e => [e.id, e])); let added = 0;
  for (const e of list) { if (!have.has(e.id)) added++; have.set(e.id, e); }
  S.execs = [...have.values()];
  await DB.putMany('execs', list);
  derive(); return added;
}
async function importText(text, name) {
  const t = text.trim();
  if (t.startsWith('{')) return importBackup(JSON.parse(t));
  const list = t.startsWith('<') ? parseFlexXml(t) : parseCsv(t);
  if (!list.length) throw new Error('Keine Ausführungen in der Datei gefunden.');
  const added = await mergeExecs(list, name);
  return `${list.length} Ausführungen gelesen, ${added} neu.`;
}
async function importBackup(b) {
  if (b.app !== 'trading-journal') throw new Error('Unbekanntes Backup-Format.');
  const added = await mergeExecs((b.execs || []).map(e => { const { accountId, ...rest } = e; return rest; }), 'backup');
  Object.assign(S.journal, b.journal || {}); await saveJournal();
  Object.assign(S.reviews, b.reviews || {}); await DB.set('reviews', S.reviews);
  if (b.imgs && b.imgs.length) await DB.putMany('imgs', b.imgs);
  if (b.settings) { const { token, lastFetch, lastFetchAt, ...rest } = b.settings; Object.assign(S.set, rest); await saveSet(); }
  derive();
  return `Backup geladen: ${added} neue Ausführungen, ${Object.keys(b.journal || {}).length} Journal-Einträge, ${(b.imgs || []).length} Bilder.`;
}
function pickImport() {
  const inp = $('#fileIn'); inp.value = '';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try { const msg = await importText(await f.text(), f.name); toast(msg, 3500); closeSheet(true); render(); }
    catch (e) { toast('Import fehlgeschlagen: ' + e.message, 4500); }
  };
  inp.click();
}
async function exportBackup() {
  const imgs = await DB.all('imgs');
  const { token, ...settings } = S.set; // Token wird NIE exportiert
  const b = { app: 'trading-journal', v: 1, exported: new Date().toISOString(), execs: S.execs, journal: S.journal, reviews: S.reviews, settings, imgs };
  saveFile(`trading-journal-backup-${todayKey()}.json`, 'application/json', JSON.stringify(b));
}
function exportCsv() {
  const head = ['Eröffnet', 'Geschlossen', 'Basiswert', 'Symbol', 'Call/Put', 'Strike', 'Verfall', 'Richtung', 'Kontrakte', 'Einstieg', 'Ausstieg', 'PnL_USD', 'PnL_EUR', 'Gebühren_USD', 'Haltedauer_Min', 'DTE', 'R', 'Setup', 'Fehler', 'Emotion_vorher', 'Notiz'];
  const q = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = S.trades.map(t => [fmtDT(t.to), t.closed ? fmtDT(t.tc) : '', t.und, t.sym, t.pc, t.strike, t.expiry, t.dir, t.qty, t.avgIn?.toFixed(4), t.avgOut?.toFixed(4), t.pnl.toFixed(2), t.pnlB.toFixed(2), t.comm.toFixed(2), t.hold?.toFixed(1), t.dte, t.R?.toFixed(2), t.j.setup, (t.j.mistakes || []).join('|'), t.j.emoB, t.j.note].map(q).join(','));
  saveFile(`trades-${todayKey()}.csv`, 'text/csv', [head.join(','), ...rows].join('\n'));
}
function saveFile(name, mime, text) {
  if (NATIVE && window.TJNative.saveFile) { window.TJNative.saveFile(name, mime, text); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
window.__tjSaved = (ok, msg) => toast(ok ? 'Datei gespeichert' : 'Speichern abgebrochen' + (msg ? ': ' + msg : ''));

/* ---------- IBKR Flex Web Service (nur Lesezugriff) ---------- */
const FLEX_ERR = {
  '1003': 'Statement ist nicht verfügbar.', '1004': 'Statement ist unvollständig.', '1005': 'Abrechnungsdaten noch nicht bereit.', '1006': 'FIFO-P/L-Daten noch nicht bereit.',
  '1007': 'MTM-P/L-Daten noch nicht bereit.', '1008': 'MTM- und FIFO-Daten noch nicht bereit.', '1009': 'IBKR-Server überlastet – später erneut versuchen.', '1010': 'Legacy-Flex-Queries werden nicht unterstützt.',
  '1011': 'Service-Konto inaktiv.', '1012': 'Dein Flex-Token ist abgelaufen. Erzeuge im IBKR-Kundenportal (Einstellungen → Flex Web Service) ein neues und trag es hier ein.',
  '1013': 'IP-Beschränkung: Diese IP ist für das Token nicht freigegeben. Entferne die IP-Beschränkung im Kundenportal oder füge die IP hinzu.',
  '1014': 'Query ist ungültig – prüfe die Query-ID.', '1015': 'Token ist ungültig – bitte genau so kopieren, wie im Kundenportal angezeigt.', '1016': 'Konto ist ungültig.', '1017': 'Referenzcode ist ungültig.',
  '1018': 'Zu viele Anfragen mit diesem Token (Rate-Limit). Bitte ein paar Minuten warten.', '1019': 'Statement wird noch erstellt …', '1020': 'Anfrage konnte nicht validiert werden.', '1021': 'Statement konnte nicht abgerufen werden.',
};
const RETRY = new Set(['1019', '1009', '1004', '1005', '1006', '1007', '1008']);
let httpSeq = 0; const httpWait = {};
window.__tjHttp = (id, status, body) => { const w = httpWait[id]; if (w) { delete httpWait[id]; status > 0 ? w.res({ status, body }) : w.rej(new Error(body || 'Netzwerkfehler')); } };
function httpGet(url) {
  if (NATIVE && window.TJNative.http) return new Promise((res, rej) => { const id = ++httpSeq; httpWait[id] = { res, rej }; window.TJNative.http(id, url); setTimeout(() => { if (httpWait[id]) { delete httpWait[id]; rej(new Error('Zeitüberschreitung')); } }, 130000); });
  return fetch(url, { cache: 'no-store' }).then(async r => ({ status: r.status, body: await r.text() }), () => { throw new Error('CORS'); });
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const xmlTag = (x, tag) => { const m = x.match(new RegExp(`<${tag}>([^<]*)</${tag}>`)); return m ? m[1].trim() : ''; };
let fetching = false;
async function flexFetch(manual) {
  if (fetching) return; const token = (S.set.token || '').trim(), q = (S.set.queryId || '').trim();
  if (!token || !q) { if (manual) toast('Bitte zuerst Flex-Token und Query-ID eintragen.'); return; }
  fetching = true; setFetchStatus('Verbinde mit IBKR …', '');
  let result;
  try {
    const base = FLEX_HOST;
    const r1 = await httpGet(`${base}/SendRequest?t=${encodeURIComponent(token)}&q=${encodeURIComponent(q)}&v=3`);
    if (r1.status === 403) throw new Error('IBKR hat die Anfrage abgelehnt (HTTP 403).');
    const st = xmlTag(r1.body, 'Status'), code = xmlTag(r1.body, 'ErrorCode');
    if (st !== 'Success') throw new Error(FLEX_ERR[code] ? `Fehler ${code}: ${FLEX_ERR[code]}` : `IBKR meldet: ${xmlTag(r1.body, 'ErrorMessage') || 'unbekannter Fehler'} ${code}`);
    const ref = xmlTag(r1.body, 'ReferenceCode');
    let xml = null;
    for (let i = 0; i < 12; i++) {
      await sleep(i === 0 ? 3000 : 10000);
      setFetchStatus(`Statement wird erstellt … (Versuch ${i + 1}/12)`, '');
      const r2 = await httpGet(`${base}/GetStatement?t=${encodeURIComponent(token)}&q=${encodeURIComponent(ref)}&v=3`);
      if (r2.body.includes('<FlexQueryResponse')) { xml = r2.body; break; }
      const c2 = xmlTag(r2.body, 'ErrorCode');
      if (!RETRY.has(c2)) throw new Error(FLEX_ERR[c2] ? `Fehler ${c2}: ${FLEX_ERR[c2]}` : 'Unerwartete Antwort von IBKR.');
    }
    if (!xml) throw new Error('IBKR hat das Statement nicht rechtzeitig erstellt. Später erneut versuchen.');
    const list = parseFlexXml(xml); const added = await mergeExecs(list, 'flex');
    result = { at: Date.now(), ok: true, msg: `${list.length} Ausführungen empfangen, ${added} neu.` };
  } catch (e) {
    const msg = e.message === 'CORS' ? 'Im Browser blockiert IBKR direkte Abrufe (CORS). Automatischer Abruf funktioniert nur in der Android-App (APK). Alternativ: Flex-XML im Kundenportal herunterladen und hier importieren.' : e.message;
    result = { at: Date.now(), ok: false, msg };
  }
  fetching = false; S.set.lastFetch = result; S.set.lastFetchAt = Date.now(); await saveSet();
  setFetchStatus(result.msg, result.ok ? 'ok' : 'bad');
  if (manual || result.ok) toast(result.ok ? 'IBKR: ' + result.msg : 'IBKR-Abruf fehlgeschlagen', 3500);
  render();
}
function setFetchStatus(msg, c) { const el = document.getElementById('fetchStatus'); if (el) { el.className = 'status ' + c; el.textContent = msg; } }

/* ---------- Einstellungen ---------- */
function openSettings() {
  const st = S.set; const lf = st.lastFetch;
  const html = `<div class="sh"><b>Einstellungen</b>${closeBtn}</div>
  <div class="sec">IBKR automatisch abrufen</div>
  ${NATIVE ? '' : '<div class="status bad">Du nutzt die Web-Version. IBKR erlaubt hier keinen direkten Abruf (CORS) – automatisches Loggen geht nur in der Android-App. In der Web-Version: Datei-Import nutzen.</div><div style="height:8px"></div>'}
  <label class="f">Flex-Token (bleibt nur auf diesem Gerät)<input type="password" id="sToken" autocomplete="off" value="${esc(st.token)}" placeholder="Token aus dem IBKR-Kundenportal"></label><div style="height:8px"></div>
  <label class="f">Query-ID<input id="sQuery" inputmode="numeric" value="${esc(st.queryId)}"></label>
  <label class="switch"><span>Beim Öffnen abrufen (höchstens alle 4 Std.)</span><input type="checkbox" id="sAuto" ${st.autoFetch ? 'checked' : ''}></label>
  <button class="btn primary block" data-act="fetchNow">Jetzt abrufen</button>
  <div class="status ${lf ? (lf.ok ? 'ok' : 'bad') : ''}" id="fetchStatus">${lf ? esc(fmtDT(lf.at) + ' · ' + lf.msg) : 'Noch kein Abruf.'}</div>
  <p class="hint"><b>Trades seit Jahresanfang holen:</b> Im IBKR-Kundenportal unter Performance & Berichte → Flex-Abfragen deine Abfrage (ID ${esc(st.queryId)}) bearbeiten, Zeitraum auf <b>„Year to Date“</b> stellen (max. 365 Tage), Abschnitt „Trades“ mit Detailebene „Execution“. Optional „Option Exercises, Assignments and Expirations“ ergänzen, damit verfallene Optionen geschlossen werden. Doppelte Trades werden automatisch erkannt.</p>
  <div class="sec">Daten</div>
  <div class="fgrid"><button class="btn" data-act="import">Datei importieren</button><button class="btn" data-act="backup">Backup exportieren</button><button class="btn" data-act="csv">Trades als CSV</button><button class="btn danger" data-act="wipe">Alles löschen</button></div>
  <p class="hint">Import: Flex-XML, CSV (Format trades.csv) oder Backup-JSON. Das Backup enthält Trades, Journal, Bilder und Einstellungen – aber nie das Token.</p>
  <div class="sec">Disziplin-Grenzen</div>
  <div class="fgrid"><label class="f">Max. Trades pro Tag<input inputmode="numeric" id="sMaxT" value="${st.maxTrades}"></label><label class="f">Max. Kontrakte je Trade<input inputmode="numeric" id="sMaxC" value="${st.maxContracts}"></label>
  <label class="f">Tagesverlust-Limit (${CUR})<input inputmode="numeric" id="sMaxL" value="${st.maxDailyLoss}"></label><label class="f">Tilt-Fenster (Min.)<input inputmode="numeric" id="sTilt" value="${st.tiltMin}"></label></div>
  <div class="sec">Tag-Listen (kommagetrennt)</div>
  <label class="f">Setups<textarea id="sSetups">${esc(st.setups.join(', '))}</textarea></label><div style="height:6px"></div>
  <label class="f">Fehler / Regelbrüche<textarea id="sMist">${esc(st.mistakes.join(', '))}</textarea></label><div style="height:6px"></div>
  <label class="f">Gefühle<textarea id="sEmo">${esc(st.emotions.join(', '))}</textarea></label>
  <div style="height:12px"></div><button class="btn primary block" id="sSave">Speichern</button>
  <p class="hint" style="text-align:center;margin-top:14px">Trading-Journal ${APP_VER} · ${NATIVE ? 'Android-App' : 'Web-App'} · keine Server, keine Analyse-Dienste. Deine Trades verlassen das Gerät nur Richtung IBKR (Abruf).</p>`;
  openSheet(html, (sh) => {
    const collect = async () => {
      const g = (id) => sh.querySelector(id).value.trim();
      st.token = g('#sToken'); st.queryId = g('#sQuery') || '1689761'; st.autoFetch = sh.querySelector('#sAuto').checked;
      st.maxTrades = num(g('#sMaxT')) || 6; st.maxContracts = num(g('#sMaxC')) || 3; st.maxDailyLoss = num(g('#sMaxL')) || 300; st.tiltMin = num(g('#sTilt')) || 30;
      const lst = (id) => g(id).split(',').map(x => x.trim()).filter(Boolean);
      st.setups = lst('#sSetups'); st.mistakes = lst('#sMist'); st.emotions = lst('#sEmo');
      await saveSet(); S.trades.forEach(applyJournal);
    };
    sh.querySelector('#sSave').onclick = async () => { await collect(); toast('Gespeichert'); closeSheet(true); render(); };
    sh.querySelector('[data-act="fetchNow"]').onclick = async (e) => { e.stopPropagation(); await collect(); if (Date.now() - (S.set.lastFetchAt || 0) < 60000 && S.set.lastFetch?.ok) { toast('Bitte eine Minute warten (IBKR-Limit).'); return; } flexFetch(true); };
  });
}
async function wipeAll() {
  if (!confirm('Wirklich ALLE Trades, Journal-Einträge, Bilder und Einstellungen auf diesem Gerät löschen?')) return;
  await DB.clear('execs'); await DB.clear('imgs'); await DB.set('journal', {}); await DB.set('reviews', {}); await DB.set('settings', { ...DEF_SETTINGS });
  S.execs = []; S.journal = {}; S.reviews = {}; S.set = { ...DEF_SETTINGS }; derive(); closeSheet(true); render(); toast('Alles gelöscht');
}

/* ---------- Ereignisse ---------- */
function bindView() {
  const m = $('#main');
  m.querySelectorAll('[data-rev]').forEach(el => el.oninput = () => { const wk = isoWeek(S.revWeek); S.reviews[wk] = { ...(S.reviews[wk] || {}), [el.dataset.rev]: el.value }; clearTimeout(el._t); el._t = setTimeout(() => DB.set('reviews', S.reviews), 400); });
  const chips = m.querySelector('#dimChips .on'); if (chips) chips.scrollIntoView({ inline: 'center', block: 'nearest' });
}
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act],[data-view],[data-period],[data-dim],[data-bar],[data-ins],[data-tsort],[data-drill],[data-trade]');
  if (!el) { if (e.target.id === 'modal') closeSheet(true); return; }
  const d = el.dataset;
  if (d.view) { S.view = d.view; window.scrollTo(0, 0); render(); return; }
  if (d.period) {
    if (d.period === 'custom') return openCustom();
    S.period = d.period; render(); return;
  }
  if (d.dim) { S.dim = d.dim; render(); return; }
  if (d.bar) { S.barMode = d.bar; render(); return; }
  if (d.ins) { S.insSeg = d.ins; render(); return; }
  if (d.tsort) { S.tsort = d.tsort; render(); return; }
  if (d.drill) { openDrill(d.drill); return; }
  if (d.trade) { openTrade(d.trade); return; }
  switch (d.act) {
    case 'close': closeSheet(true); break;
    case 'back': closeSheet(); break;
    case 'settings': openSettings(); break;
    case 'import': pickImport(); break;
    case 'backup': exportBackup(); break;
    case 'csv': exportCsv(); break;
    case 'wipe': wipeAll(); break;
    case 'editJ': openEdit(d.id); break;
    case 'calPrev': S.calM--; if (S.calM < 1) { S.calM = 12; S.calY--; } render(); break;
    case 'calNext': S.calM++; if (S.calM > 12) { S.calM = 1; S.calY++; } render(); break;
    case 'revPrev': S.revWeek = addDays(S.revWeek, -7); render(); break;
    case 'revNext': S.revWeek = addDays(S.revWeek, 7); render(); break;
  }
});
function openCustom() {
  openSheet(`<div class="sh"><b>Eigener Zeitraum</b>${closeBtn}</div><div class="fgrid"><label class="f">Von<input type="date" id="cFrom" value="${S.from}"></label><label class="f">Bis<input type="date" id="cTo" value="${S.to}"></label></div><div style="height:12px"></div><button class="btn primary block" id="cOk">Anwenden</button>`,
    (sh) => sh.querySelector('#cOk').onclick = () => { S.from = sh.querySelector('#cFrom').value; S.to = sh.querySelector('#cTo').value; S.period = 'custom'; closeSheet(true); render(); });
}
$('#setBtn').onclick = openSettings;
$('#curBtn').onclick = async () => { S.set.cur = S.set.cur === 'USD' ? 'EUR' : 'USD'; await saveSet(); render(); };
$('#viewer').onclick = () => $('#viewer').classList.remove('open');
// Wischen in der Analyse wechselt die Auswertung
(() => {
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', (e) => { if (S.view !== 'stats' || $('#modal').classList.contains('open') || e.target.closest('.hchips')) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * .6) return;
    const i = DIMS.findIndex(d => d[0] === S.dim); const n = DIMS[(i + (dx < 0 ? 1 : -1) + DIMS.length) % DIMS.length]; S.dim = n[0]; render();
  }, { passive: true });
})();
// Android-Zurück-Taste
window.handleBack = () => { if ($('#viewer').classList.contains('open')) { $('#viewer').classList.remove('open'); return 'handled'; } if ($('#modal').classList.contains('open')) { closeSheet(); return 'handled'; } if (S.view !== 'home') { S.view = 'home'; render(); return 'handled'; } return 'idle'; };

/* ---------- Start ---------- */
(async function init() {
  try {
    const [set, journal, reviews, execs] = await Promise.all([DB.get('settings'), DB.get('journal'), DB.get('reviews'), DB.all('execs')]);
    S.set = { ...DEF_SETTINGS, ...(set || {}) }; S.journal = journal || {}; S.reviews = reviews || {}; S.execs = execs || [];
  } catch (e) { toast('Speicher nicht verfügbar: ' + e.message, 5000); }
  derive(); render();
  if (NATIVE && S.set.autoFetch && S.set.token && Date.now() - (S.set.lastFetchAt || 0) > 4 * 3600e3) flexFetch(false);
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
