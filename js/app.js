// app.js — The Analyst: valutazione dei titoli con bilanci pluriennali (riclassificati e come depositati),
// indici, checklist, valore intrinseco, documenti consultabili e confronto tra aziende.

import { Store } from './store.js';
import { Sync } from './sync.js';
import { FIELDS, F, STATEMENTS, byStatement, sortedYears, yearValues, FORMULAS } from './schema.js';
import { analyze, RATIOS, RATIO, checklist, valuation, VAL_DEFAULTS, oeSuggestions, cagr, avg, metric, passes, windowYears, gapYears } from './calc.js';
import { parseTable, toYearValues, parseNum } from './paste.js';
import * as SEC from './sec.js';
import * as M from './market.js';
import { PROVIDERS, loadAIConfig, saveAIConfig, aiReady, ask, search, pdfToChunks, testAI } from './ai.js';
import { lineChart, barChart, wireCharts, PALETTE } from './charts.js';
import { SECTIONS, generateSection, sourceFor, estimateChars, translateFull, fullPieces, buildBridge, parseBridge, getLang, setLang, parseHeader, readAnswerFile, buildBridgeMulti, splitByHeader } from './report.js';
import * as L from './lock.js';
import * as X from './export.js';
import { groupAsReported } from './groups.js';
import { proposeFromAsReported } from './arfill.js';

const VERSION = '1.7.1';
const root = document.getElementById('root');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ok = (x) => x != null && Number.isFinite(x);
const NF = {}; const nf = (d) => (NF[d] ||= new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }));
const fNum = (v) => (ok(v) ? nf(Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2).format(v) : '—');
const fM = (v) => (!ok(v) ? '—' : Math.abs(v) >= 1000 ? nf(1).format(v / 1000) + ' mld' : nf(Math.abs(v) >= 100 ? 0 : 1).format(v) + ' mln');
const fPct = (v, d = 1) => (ok(v) ? nf(d).format(v * 100) + '%' : '—');
const fX = (v) => (ok(v) ? nf(2).format(v) + '×' : '—');
const fPs = (v) => (ok(v) ? nf(2).format(v) : '—');
const fmtBy = (fmt, v) => (fmt === 'pct' ? fPct(v) : fmt === 'x' ? fX(v) : fmt === 'm' ? fM(v) : fmt === 'ps' ? fPs(v) : fmt === 'sh' ? fNum(v) : fNum(v));
const cellBy = (fmt, v) => (fmt === 'pct' ? fPct(v) : fmt === 'x' ? (ok(v) ? nf(2).format(v) : '—') : fmt === 'ps' ? fPs(v) : fNum(v));
const sign = (v) => (ok(v) ? (v > 0 ? 'up' : v < 0 ? 'down' : '') : '');
const today = () => new Date().toISOString().slice(0, 10);
const dIt = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');

const loadUI = () => { try { return JSON.parse(localStorage.getItem('ta.ui')) || {}; } catch { return {}; } };
const app = { store: null, sync: new Sync(), st: { co: new Map(), ar: new Map(), cfg: {} }, ui: loadUI(), modal: null, busy: null, ask: {}, locked: true };
const saveUI = () => localStorage.setItem('ta.ui', JSON.stringify(app.ui));

// ---------------- Icone ----------------
const I = {
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  cmp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  sync: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M21 4v5h-5M3 20v-5h5"/></svg>',
};

// ---------------- Avvio ----------------
async function boot() {
  app.store = await new Store().open();
  await reload();
  window.addEventListener('hashchange', () => { app.modal = null; render(true); });
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  root.addEventListener('toggle', (e) => { const d = e.target; if (d && d.dataset && d.dataset.more) { app.openMore ||= {}; if (d.open) app.openMore[d.dataset.more] = true; else delete app.openMore[d.dataset.more]; } }, true);
  app.ledgerMeta = await L.readLedgerMeta();
  if (!app.ledgerMeta && app.sync.loggedIn) { try { app.ledgerMeta = await app.sync.ledgerMeta(); } catch {} }
  render(true);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Blocco automatico dopo 5 minuti in background.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) app.hiddenAt = Date.now();
    else if (!app.locked && app.hiddenAt && Date.now() - app.hiddenAt > 5 * 60000) { app.locked = true; app.modal = null; render(true); }
  });
}
function afterUnlock() { app.locked = false; app.gateErr = null; render(true); if (app.sync.loggedIn) runSync(true); }
async function reload() { app.st = await app.store.loadState(); }

let toastT = null;
function toast(msg, ms = 3200) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.style.display = '';
  clearTimeout(toastT); toastT = setTimeout(() => { el.style.display = 'none'; }, ms);
}
const busyHtml = () => esc(app.busy || '') + (app.batch ? ' <button class="stopbtn" data-act="stop">Interrompi</button>' : '');
function setBusy(msg) { app.busy = msg; const b = document.getElementById('busy'); if (b) { b.innerHTML = busyHtml(); b.style.display = msg ? '' : 'none'; } }

let syncTimer = null;
function scheduleSync() { if (!app.sync.loggedIn) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => runSync(true), 2500); }
async function runSync(quiet) {
  try {
    const r = await app.sync.run(app.store);
    if (r.pulled) { await reload(); render(); }
    if (!quiet) toast(`Sincronizzato: ${r.pulled} ricevuti, ${r.pushed} inviati`);
  } catch (e) { if (!quiet) toast(e.message, 6000); }
}

async function saveCo(co) {
  co.updated = Date.now();
  app.st.co.set(co.ticker, co);
  await app.store.put('co:' + co.ticker, co);
  scheduleSync();
}
async function saveAr(ticker, f) {
  app.st.ar.set(ticker + ':' + f.acc, { ticker, ...f });
  await app.store.put(`ar:${ticker}:${f.acc}`, { ticker, ...f });
}
const filingsOf = (ticker) => [...app.st.ar.values()].filter((f) => f.ticker === ticker);

// ---------------- Contesto di un'azienda ----------------
function windowOf(co, A) {
  const ys = A.years; if (!ys.length) return { from: null, to: null };
  const w = (app.ui.win || {})[co.ticker];
  let to = w && ys.includes(w.to) ? w.to : ys[ys.length - 1];
  let from = w && ys.includes(w.from) && w.from < to ? w.from : ys.filter((y) => y <= to).slice(-10)[0];
  if (from == null || from >= to) from = ys[0];
  return { from, to };
}
function marketOf(co, A) {
  const q = M.getQuote(co.ticker);
  const last = A.years.length ? A.vals[A.years[A.years.length - 1]] : {};
  const price = q && q.price ? q.price : (co.price && co.price.v) || null;
  const shares = (q && q.shares) || (last && last.sharesOutstanding) || null;
  const marketCap = q && q.mcap ? q.mcap : ok(price) && ok(shares) ? price * shares : null;
  return { price, shares, marketCap, q, manual: !(q && q.price) && !!(co.price && co.price.v) };
}
function valParams(co) {
  const v = { ...VAL_DEFAULTS, ...(co.val || {}) };
  if (!co.val || !co.val.scenarios) v.scenarios = JSON.parse(JSON.stringify(VAL_DEFAULTS.scenarios));
  const tb = M.cachedTreasury();
  v.tbond = ok(v.tbondManual) ? v.tbondManual : tb ? tb.v : null;
  return v;
}
function ctx(co) {
  const A = analyze(co);
  const { from, to } = windowOf(co, A);
  const mkt = marketOf(co, A);
  const vp = valParams(co);
  const sugg = from != null ? oeSuggestions(A, from, to) : {};
  const oe = vp.oeSource === 'manual' ? vp.oeBase : sugg[vp.oeSource];
  const iv = from != null ? valuation(vp, oe, mkt) : null;
  const ck = from != null ? checklist(co, A, from, to, mkt, iv && ok(iv.weighted) ? iv : null) : null;
  return { co, A, from, to, mkt, vp, sugg, oe, iv, ck };
}

// ---------------- Struttura ----------------
function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const p = h.split('/').map(decodeURIComponent);
  return { name: p[0] || 'home', ticker: p[1], tab: p[2] || 'sintesi' };
}

let lastRouteKey = '';
function render(resetScroll = false) {
  const r = route();
  const key = r.name + '/' + (r.ticker || '') + '/' + r.tab;
  const y = window.scrollY;
  if (app.locked) { root.innerHTML = gateView(); const f = root.querySelector('[autofocus]'); if (f) f.focus(); return; }
  let body;
  try {
    if (r.name === 'c' && app.st.co.get(r.ticker)) body = companyView(app.st.co.get(r.ticker), r.tab);
    else if (r.name === 'add') body = addView();
    else if (r.name === 'confronto') body = compareView();
    else if (r.name === 'impostazioni') body = settingsView();
    else body = homeView();
  } catch (e) { console.error(e); body = `<div class="pad"><div class="card"><p class="err">Errore: ${esc(e.message)}</p></div></div>`; }
  const nav = (id, href, label, icon) => `<a href="${href}" class="${(r.name === id || (id === 'home' && (r.name === 'c' || r.name === 'add'))) ? 'on' : ''}">${icon}<span>${label}</span></a>`;
  const links = nav('home', '#/', 'Titoli', I.list) + nav('confronto', '#/confronto', 'Confronto', I.cmp) + nav('impostazioni', '#/impostazioni', 'Impostazioni', I.cog);
  root.innerHTML = `<div class="shell">
    <aside class="side"><div class="brand">The Analyst</div><nav>${links}</nav>
      <div class="foot">Bilanci pluriennali, indici e valore intrinseco.<br>Versione ${VERSION}</div></aside>
    <main class="main">${body}</main>
    <nav class="tabbar three">${links}</nav></div>
    <div id="busy" class="busy" style="${app.busy ? '' : 'display:none'}">${busyHtml()}</div>
    ${app.modal ? `<div class="modal-bg" data-act="close-bg"><div class="modal" role="dialog" aria-modal="true">${app.modal}</div></div>` : ''}`;
  wireCharts(root);
  if (resetScroll || key !== lastRouteKey) window.scrollTo(0, 0); else window.scrollTo(0, y);
  lastRouteKey = key;
  const f = root.querySelector('[autofocus]'); if (f && app.modal) f.focus();
}
function openModal(html) { app.modal = html; render(); }
function closeModal() { app.modal = null; render(); }

const hero = (inner) => `<header class="hero"><div class="wrap">${inner}</div></header>`;

// ---------------- Accesso con password e Face ID ----------------
function gateView() {
  const v = L.getVault(); const pk = L.getPasskey();
  const err = app.gateErr ? `<p class="err">${esc(app.gateErr)}</p>` : '';
  if (v) return `<div class="gate"><h1>The Analyst</h1><p class="note">App bloccata.</p><div class="card stack">
    ${pk && L.passkeySupported() ? '<button class="btn block" data-act="g-face">Sblocca con Face ID / Touch ID</button>' : ''}
    <label class="field">Password${v.src === 'ledger' ? ' (la stessa di The Ledger)' : ''}<input type="password" id="g-pw" autocomplete="current-password" ${pk ? '' : 'autofocus'}></label>
    <button class="btn ${pk ? 'light ' : ''}block" data-act="g-unlock">Sblocca</button>${err}</div></div>`;
  const lm = app.ledgerMeta;
  return `<div class="gate"><h1>The Analyst</h1><p class="note">Scegli la password per entrare nell'app.</p>
    ${lm ? `<div class="card stack"><div class="lbl">Usa la password di The Ledger</div>
      <p class="note">Ho trovato The Ledger: userai la stessa password per entrambe le app.</p>
      <label class="field">Password di The Ledger<input type="password" id="g-pw" autocomplete="current-password" autofocus></label>
      <button class="btn block" data-act="g-ledger">Entra</button>${err}</div>`
    : `<div class="card stack"><div class="lbl">Usa la password di The Ledger</div>
      <p class="note">Collega il database di The Ledger (i dati sono nelle impostazioni del database di The Ledger): poi userai la sua password.</p>
      <label class="field">URL del progetto<input id="g-url" value="${esc(app.sync.cfg.url || '')}" placeholder="https://xxxx.supabase.co"></label>
      <label class="field">Chiave pubblica<input id="g-key" value="${esc(app.sync.cfg.key || '')}"></label>
      <label class="field">Email<input id="g-email" type="email" autocomplete="username" value="${esc(app.sync.cfg.email || '')}"></label>
      <label class="field">Password del database<input id="g-dbpw" type="password"></label>
      <button class="btn block" data-act="g-db">Collega e continua</button>${err}</div>`}
    <div class="sp"></div><div class="card stack"><div class="lbl">Oppure una password solo per The Analyst</div>
      <label class="field">Nuova password (almeno 8 caratteri)<input type="password" id="g-new" autocomplete="new-password"></label>
      <button class="btn light block" data-act="g-create">Crea password</button></div></div>`;
}

function securityCard() {
  const v = L.getVault(); const pk = L.getPasskey();
  return `<div class="card stack"><h2 class="sec">Sicurezza e aggiornamenti</h2>
    <p class="note">${v && v.src === 'ledger' ? 'Entri con la password di The Ledger.' : 'Entri con una password solo di The Analyst.'} L'app si blocca da sola dopo 5 minuti in background.</p>
    ${L.passkeySupported() ? (pk ? '<p class="note">Face ID / Touch ID attivo su questo dispositivo.</p><button class="btn light block" data-act="pk-off">Disattiva Face ID / Touch ID</button>' : '<button class="btn light block" data-act="pk-on">Attiva Face ID / Touch ID su questo dispositivo</button>') : '<p class="note">Face ID / Touch ID non disponibile in questo browser.</p>'}
    <button class="btn light block" data-act="lock-now">Blocca ora</button>
    <button class="btn light block" data-act="check-update">Cerca aggiornamenti</button>
    <p class="note">The Analyst ${VERSION}</p></div>`;
}

// ---------------- Elenco titoli ----------------
function homeView() {
  const cos = [...app.st.co.values()].sort((a, b) => a.ticker.localeCompare(b.ticker));
  const rows = cos.map((co) => {
    const c = ctx(co); const ys = c.A.years;
    const iv = c.iv && ok(c.iv.perShare) ? c.iv : null;
    return `<a class="co-row" href="#/c/${encodeURIComponent(co.ticker)}">
      <div class="l"><span class="t">${esc(co.ticker)}</span><span class="nm">${esc(co.name || '')}</span>
        <span class="meta">${ys.length ? `${ys.length} esercizi · ${ys[0]}–${ys[ys.length - 1]}` : 'Nessun bilancio'}${c.ck ? ` · checklist ${c.ck.score}/${c.ck.of}` : ''}</span></div>
      <div class="r"><span class="px">${ok(c.mkt.price) ? fPs(c.mkt.price) : '—'} <small>${esc(co.cur || '')}</small></span>
        ${iv ? `<span class="iv">Valore ${fPs(iv.perShare)}</span><span class="badge ${iv.mos >= 0 ? 'up' : 'down'}">${iv.mos >= 0 ? 'margine ' : 'sopra di '}${fPct(Math.abs(iv.mos), 0)}</span>` : '<span class="iv muted">valore da calcolare</span>'}</div></a>`;
  }).join('');
  return hero(`<div class="top"><span class="brand">The Analyst</span><a class="iconbtn" href="#/add" aria-label="Aggiungi titolo">${I.plus}</a></div>
      <div class="lbl">Titoli in analisi</div><div class="big">${cos.length}</div>`) +
    `<div class="pad wrap">${app.sync.loggedIn ? '' : connectCard('Collega il database di The Ledger: serve per sincronizzare Mac e iPhone e per scaricare i bilanci dalla SEC. Lo fai una volta sola su ogni dispositivo.')}${cos.length ? `<div class="tbl list-co">${rows}</div>` : `<div class="card"><h2 class="sec">Inizia da un titolo</h2>
      <p class="note">Aggiungi un'azienda: per le società americane l'app scarica dalla SEC i bilanci annuali dal 2009 circa. Per le altre puoi incollare le tabelle o caricare la relazione annuale in PDF. In Impostazioni → Backup puoi importare il file con Lennar e New York Times preparato dai tuoi fogli Numbers.</p>
      <div class="sp"></div><a class="btn" href="#/add">Aggiungi un titolo</a></div>`}
      ${cos.length ? `<div class="sp"></div><a class="btn light block" href="#/add">${I.plus} Aggiungi un titolo</a>` : ''}</div>`;
}

// ---------------- Aggiunta ----------------
function addView() {
  const can = app.sync.loggedIn;
  return hero(`<a class="back" href="#/">${I.back} Titoli</a><h1>Aggiungi un titolo</h1>`) + `<div class="pad wrap">
    ${can ? '' : connectCard('Per scaricare i bilanci dalla SEC collega prima il database. Senza collegamento puoi comunque creare il titolo qui sotto e incollare i dati a mano.')}
    <div class="card stack"><h2 class="sec">Dalla SEC (società americane)</h2>
    <label class="field">Ticker<input id="add-t" autocapitalize="characters" autocomplete="off" enterkeyhint="search" placeholder="es. LEN" ${can ? 'autofocus' : ''}></label>
    ${can ? '<button class="btn block" data-act="add-sec">Cerca alla SEC e scarica i bilanci</button>' : '<a class="btn block" href="#/impostazioni">Collega il database per usare la SEC</a>'}</div>
    <div class="card stack"><h2 class="sec">A mano (società non americane o senza dati SEC)</h2>
      <label class="field">Ticker<input id="add-t2" autocapitalize="characters" autocomplete="off" placeholder="es. RACE"></label>
      <label class="field">Nome<input id="add-n" placeholder="Nome dell'azienda"></label>
      <label class="field">Valuta di bilancio<input id="add-c" value="USD" maxlength="3" autocapitalize="characters"></label>
      <button class="btn light block" data-act="add-manual">Crea il titolo e inserisci i dati</button>
      <p class="note">Poi potrai incollare le tabelle dei bilanci o caricare la relazione annuale in PDF.</p></div>
  </div>`;
}

function connectCard(text) {
  return `<div class="card connect"><h2 class="sec">Collega il database</h2><p class="note">${esc(text)}</p><a class="btn" href="#/impostazioni">Vai a Impostazioni → Database</a></div>`;
}

async function addFromSec() {
  const t = (document.getElementById('add-t').value || '').trim().toUpperCase();
  if (!t) return toast('Scrivi il ticker');
  if (app.st.co.get(t)) { location.hash = '#/c/' + t; return; }
  try {
    setBusy('Cerco il ticker alla SEC…');
    const hit = await SEC.lookupTicker(app.sync, app.store, t);
    if (!hit) { setBusy(null); return toast('Ticker non trovato tra le società che depositano alla SEC.', 5000); }
    const co = { ticker: t, name: hit.name, cik: hit.cik, cur: 'USD', years: {}, created: Date.now() };
    await refreshSec(co);
    location.hash = '#/c/' + t;
  } catch (e) { toast(e.message, 7000); } finally { setBusy(null); render(); }
}

async function refreshSec(co) {
  setBusy(`Scarico i bilanci di ${co.ticker} dalla SEC…`);
  const facts = await SEC.fetchFacts(app.sync, co.cik);
  const m = SEC.mapFacts(facts);
  co.name = co.name || m.name; co.cur = m.cur || co.cur; co.ifrs = m.ifrs;
  co.years ||= {};
  let n = 0;
  for (const [fy, y] of Object.entries(m.years)) {
    const cur = co.years[fy] || { v: {}, man: {} };
    cur.man ||= {};
    for (const [k, v] of Object.entries(y.v)) if (!cur.man[k]) cur.v[k] = v;
    cur.end = y.end; cur.src = cur.src && cur.src !== 'SEC' ? cur.src + ' + SEC' : 'SEC'; cur.filed = y.filed; cur.form = y.form;
    if (y.x) cur.x = y.x;
    co.years[fy] = cur; n++;
  }
  try {
    setBusy('Scarico l’elenco dei 10-K depositati…');
    const fl = await SEC.annualFilings(app.sync, co.cik);
    co.filings = fl.filings.map(({ acc, form, filed, report, doc, xbrl, ixbrl, fy }) => ({ acc, form, filed, report, doc, xbrl, ixbrl, fy }));
    co.sic = fl.sic; co.fyEnd = fl.fyEnd;
  } catch {}
  co.secUpdated = Date.now();
  await saveCo(co);
  await refreshPrices(co, false);
  setBusy(null);
  toast(`${n} esercizi aggiornati dalla SEC`);
}

async function refreshPrices(co, loud = true) {
  const k = M.keys();
  app.pxCache = null;
  try {
    if (k.finnhub) await M.updateQuote(co.ticker);
    if (k.alphavantage) {
      setBusy('Scarico lo storico dei prezzi…');
      const s = await M.monthly(app.store, co.ticker, loud);
      const ys = sortedYears(co).map((fy) => [fy, co.years[fy].end || `${fy}-12-31`]);
      co.auto = M.pricesByYear(s, ys);
      if (!M.cachedTreasury() || loud) { try { await M.treasury30(loud); } catch {} }
      await saveCo(co);
    }
    if (loud) toast(k.finnhub || k.alphavantage ? 'Prezzi aggiornati' : 'Mancano le chiavi per i prezzi (Impostazioni)');
  } catch (e) { if (loud) toast(e.message, 6000); }
  finally { setBusy(null); }
}

// ---------------- Scheda dell'azienda ----------------
const TABS = [['sintesi', 'Sintesi'], ['relazione', 'Relazione annuale'], ['bilanci', 'Riclassificati'], ['depositati', 'Come depositati'], ['indici', 'Indici'], ['checklist', 'Checklist'], ['valore', 'Valore intrinseco'], ['documenti', 'Documenti'], ['prezzi', 'Prezzi']];

function companyView(co, tab) {
  const c = ctx(co);
  const q = c.mkt.q;
  const tabs = `<div class="subtabs" role="tablist">${TABS.map(([id, l]) => `<a role="tab" href="#/c/${encodeURIComponent(co.ticker)}/${id}" class="${tab === id ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  const win = c.from != null ? windowPicker(c) : '';
  const h = hero(`<div class="top"><a class="back" href="#/">${I.back} Titoli</a>
      <span><button class="iconbtn" data-act="refresh" aria-label="Aggiorna dati">${I.sync}</button></span></div>
    <h1>${esc(co.name || co.ticker)}</h1>
    <div class="meta-line">${esc(co.ticker)}${co.cik ? ` · CIK ${co.cik}` : ''}${co.sic ? ` · ${esc(co.sic)}` : ''} · bilanci in ${esc(co.cur || '—')}</div>
    <div class="stats four">
      <div><div class="lbl">Prezzo</div><div class="v">${ok(c.mkt.price) ? fPs(c.mkt.price) : '—'} ${q && ok(q.pct) ? `<span class="${sign(q.pct)}">${q.pct > 0 ? '+' : ''}${nf(2).format(q.pct)}%</span>` : ''}</div><div class="s">${c.mkt.manual ? 'inserito a mano' : q ? 'Finnhub' : 'nessuna quotazione'}</div></div>
      <div><div class="lbl">Capitalizzazione</div><div class="v">${fM(c.mkt.marketCap)}</div></div>
      <div><div class="lbl">Valore intrinseco</div><div class="v">${c.iv && ok(c.iv.perShare) ? fPs(c.iv.perShare) : '—'}</div><div class="s">per azione, ponderato</div></div>
      <div><div class="lbl">Margine di sicurezza</div><div class="v ${c.iv && ok(c.iv.mos) ? sign(c.iv.mos) : ''}">${c.iv && ok(c.iv.mos) ? fPct(c.iv.mos) : '—'}</div><div class="s">${c.ck ? `checklist ${c.ck.score}/${c.ck.of}` : ''}</div></div>
    </div>${tabs}`);
  let body = '';
  if (!c.A.years.length && !['documenti', 'depositati', 'relazione'].includes(tab)) body = emptyCo(co);
  else if (tab === 'bilanci') body = statementsView(c);
  else if (tab === 'depositati') body = asReportedView(c);
  else if (tab === 'relazione') body = reportView(c);
  else if (tab === 'indici') body = ratiosView(c);
  else if (tab === 'checklist') body = checklistView(c);
  else if (tab === 'valore') body = valueView(c);
  else if (tab === 'documenti') body = docsView(c);
  else if (tab === 'prezzi') body = pricesView(c);
  else body = summaryView(c);
  if (['bilanci', 'indici', 'valore'].includes(tab) && c.A.years.length) body = oeGapHint(c, tab) + body;
  return h + `<div class="pad wrap">${['documenti', 'depositati', 'relazione'].includes(tab) ? '' : win}${body}</div>`;
}

function emptyCo(co) {
  return `<div class="card stack"><h2 class="sec">Nessun bilancio caricato</h2>
    <p class="note">Scarica i dati dalla SEC oppure incolla le tabelle del conto economico, dello stato patrimoniale e del rendiconto (da Numbers, Excel, un 10-K o un PDF).</p>
    ${co.cik ? '<button class="btn block" data-act="sec">Scarica dalla SEC</button>' : ''}
    <button class="btn light block" data-act="paste">Incolla una tabella</button>
    <button class="btn light block" data-act="add-year">Aggiungi un esercizio a mano</button>
    <button class="btn light block danger" data-act="del-co">Elimina il titolo</button></div>`;
}

function windowPicker(c) {
  const ys = c.A.years; const last = ys[ys.length - 1];
  const chips = [5, 10, 15, 20].filter((n) => ys[0] < last - n).map((n) => { const f = Math.max(ys[0], last - n); return `<button class="chip ${c.from === f && c.to === last ? 'on' : ''}" data-act="win" data-from="${f}" data-to="${last}">${n} anni</button>`; }).join('');
  const opt = (sel) => ys.map((y) => `<option ${y === sel ? 'selected' : ''}>${y}</option>`).join('');
  return `<div class="winbar"><div class="chips">${chips}<button class="chip ${c.from === ys[0] && c.to === last ? 'on' : ''}" data-act="win" data-from="${ys[0]}" data-to="${last}">Tutti (${ys.length})</button></div>
    <div class="winsel"><label>Dal <select data-ch="win-from">${opt(c.from)}</select></label><label>al <select data-ch="win-to">${opt(c.to)}</select></label>
    <span class="note">${c.to - c.from} anni di crescita · ${windowYears(c.A, c.from, c.to).length} bilanci</span></div></div>`;
}

// ---------------- Sintesi ----------------
const KEY = [['revenue', 'Ricavi', 'm'], ['operatingIncome', 'Reddito operativo', 'm'], ['netIncome', 'Utile netto', 'm'], ['eps', 'EPS', 'ps'], ['dps', 'Dividendo per azione', 'ps'], ['oeEst', 'Owner earnings stimati', 'm'], ['oePrud', 'Owner earnings prudenziali', 'm'], ['tbvps', 'Patrimonio tangibile per azione', 'ps'], ['roe', 'ROE', 'pct'], ['roic', 'ROIC', 'pct'], ['ros', 'ROS', 'pct'], ['nfp', 'PFN (cassa netta +, debito netto −)', 'm']];

function summaryView(c) {
  const { A, from, to } = c;
  const rows = KEY.map(([id, l, fmt]) => {
    const last = metric(A, id, to), first = metric(A, id, from);
    const g = fmt === 'pct' ? null : cagr(A, id, from, to);
    const a = avg(A, id, from, to);
    return `<tr><td>${l}</td><td>${fmtBy(fmt, first)}</td><td>${fmtBy(fmt, last)}</td><td class="${sign(g)}">${fmt === 'pct' ? '' : fPct(g)}</td><td>${fmtBy(fmt, a)}</td></tr>`;
  }).join('');
  const ys = windowYears(A, from, to);
  const chart = barChart({ labels: ys.map(String), series: [{ name: 'Ricavi', values: ys.map((y) => metric(A, 'revenue', y)), color: PALETTE[0] }, { name: 'Utile netto', values: ys.map((y) => metric(A, 'netIncome', y)), color: PALETTE[2], neg: '#d0352b' }, { name: 'Owner earnings stimati', values: ys.map((y) => metric(A, 'oeEst', y)), color: PALETTE[1] }],
    yfmt: (v) => fM(v), capfmt: (i) => `<strong>${ys[i]}</strong> · ricavi ${fM(metric(A, 'revenue', ys[i]))} · utile ${fM(metric(A, 'netIncome', ys[i]))} · OE ${fM(metric(A, 'oeEst', ys[i]))}`, label: 'Ricavi, utile e owner earnings' });
  const roe = lineChart({ xs: ys.map((y) => `${y}-06-30`), series: [{ name: 'ROE', values: ys.map((y) => metric(A, 'roe', y)), color: PALETTE[0] }, { name: 'ROIC', values: ys.map((y) => metric(A, 'roic', y)), color: PALETTE[1] }, { name: 'ROS', values: ys.map((y) => metric(A, 'ros', y)), color: PALETTE[2] }],
    yfmt: (v) => fPct(v, 0), xfmt: (d) => d.slice(0, 4), capfmt: (i) => `<strong>${ys[i]}</strong> · ROE ${fPct(metric(A, 'roe', ys[i]))} · ROIC ${fPct(metric(A, 'roic', ys[i]))} · ROS ${fPct(metric(A, 'ros', ys[i]))}`, label: 'Redditività' });
  return `<div class="card"><div class="sechead"><h2 class="sec">In sintesi</h2></div>
    <div class="scroll"><table class="full"><thead><tr><th></th><th>${from}</th><th>${to}</th><th>CAGR</th><th>Media</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">CAGR calcolato su ${to - from} anni (dal ${from} al ${to}). Importi in ${esc(c.co.cur || '')}, milioni.</p></div>
    <div class="grid2"><div class="card"><div class="sechead"><h2 class="sec">Andamento ${from}–${to}</h2></div>${chart}</div>
    <div class="card"><div class="sechead"><h2 class="sec">Redditività</h2></div>${ys.length > 1 ? roe : '<p class="note">Serve più di un esercizio.</p>'}</div></div>
    ${notesCard(c.co)}${snapshotsCard(c)}${exportCard(c)}`;
}
function notesCard(co) {
  return `<div class="card"><div class="sechead"><h2 class="sec">Note</h2></div><textarea class="notes" data-ch="notes" placeholder="Appunti sulla tesi d'investimento, rischi, moat…">${esc(co.notes || '')}</textarea></div>`;
}

// ---------------- Bilanci riclassificati ----------------
// Owner earnings = flusso operativo − capex di mantenimento. Se manca qualcosa l'app lo dice e propone,
// con il riferimento esatto al 10-K, i numeri che trova nei prospetti depositati: li usa solo se li confermi.
const OE_NEEDS = [['cfo', 'flusso di cassa operativo'], ['maintCapex', 'capex di mantenimento']];
function oeGapHint(c, tab) {
  const { A, from, to, co } = c;
  const ys = windowYears(A, from, to);
  const rule = co.settings && co.settings.maintRule;
  const lacking = (id) => ys.filter((y) => !ok((A.vals[y] || {})[id]));
  const span = (m) => (m.length > 2 && m[m.length - 1] - m[0] === m.length - 1 ? `${m[0]}–${m[m.length - 1]}` : m.join(', '));
  const missCfo = lacking('cfo'), missMaint = lacking('maintCapex');
  const ruleChips = `<div class="chips"><button class="chip ${!rule ? 'on' : ''}" data-act="maint-rule" data-v="">Lo inserisco io, anno per anno</button><button class="chip ${rule === 'dep' ? 'on' : ''}" data-act="maint-rule" data-v="dep">Uguale agli ammortamenti (regola mia)</button></div>`;
  if (!missCfo.length && !missMaint.length) {
    if (tab !== 'valore') return '';
    return `<details class="card readmore"><summary>Capex di mantenimento: ${rule === 'dep' ? 'uguale agli ammortamenti (regola scelta da te)' : 'inserito da te'}</summary>${ruleChips}</details>`;
  }
  const need = [...(missCfo.length ? ['cfo'] : []), ...(missMaint.length && rule === 'dep' ? ['depreciation'] : [])];
  const missDep = rule === 'dep' ? lacking('depreciation') : [];
  const props = need.length ? proposeFromAsReported(co, filingsOf(co.ticker), need) : {};
  app.props = { ticker: co.ticker, props };
  const fs = filingsOf(co.ticker);
  const accTxt = (acc) => { const f = fs.find((x) => x.acc === acc); return f ? `${f.form} ${f.fy}, depositato il ${dIt(f.filed)}` : 'prospetto depositato'; };
  const propBlock = (field, label, years) => {
    const P = props[field] || {};
    const got = years.filter((y) => P[y]);
    if (!got.length) return '';
    return `<div class="props"><p><strong>${esc(label)}</strong>: nei prospetti depositati ho trovato queste righe. Controllale; se sono giuste, registrale come valori tuoi (con il riferimento al deposito).</p>
      <table class="full stmt"><tbody>${got.map((y) => `<tr><td><strong>${y}</strong> · ${esc(accTxt(P[y].acc))}<br><small>${P[y].parts.map((p) => `"${esc(p.l)}" ${fNum(p.v)}`).join(' + ')}</small></td><td>${fNum(P[y].v)}</td></tr>`).join('')}</tbody></table>
      <div class="actions"><button class="btn light" data-act="prop-accept" data-v="${field}">Registra questi ${got.length} valori</button></div></div>`;
  };
  const hasAr = fs.some((f) => f.statements && f.statements.cf);
  return `<div class="card warn"><p><strong>Owner earnings non calcolabili in alcuni anni.</strong> La formula è flusso di cassa operativo − capex di mantenimento.</p>
    ${missCfo.length ? `<p>Manca il <strong>flusso di cassa operativo</strong> in ${span(missCfo)}.</p>` : ''}
    ${missMaint.length ? `<p>Manca il <strong>capex di mantenimento</strong> in ${span(missMaint)}. Non è una voce di bilancio: è una tua stima. ${rule === 'dep' ? `Hai scelto la regola "uguale agli ammortamenti", ma gli ammortamenti mancano in ${span(missDep)}.` : 'Inseriscilo in Riclassificati → Dati di mercato, oppure scegli una regola:'}</p>${ruleChips}` : ''}
    ${propBlock('cfo', 'Flusso di cassa operativo', missCfo)}${propBlock('depreciation', 'Ammortamenti', missDep)}
    ${(missCfo.length || missDep.length) && !hasAr ? `<p>Questi numeri di solito mancano perché la società usa un codice XBRL suo. Scarica i prospetti in <a href="#/c/${esc(co.ticker)}/depositati">Come depositati</a>: qui vedrai le righe esatte del 10-K da confermare.</p>` : ''}</div>`;
}

function statementsView(c) {
  const { co, A, from, to } = c;
  const st = app.ui.st || 'is'; const mode = app.ui.stMode || 'v';
  const ys = windowYears(A, from, to).slice().reverse();
  const base = st === 'is' ? 'revenue' : st === 'bs' ? 'totalAssets' : null;
  const fields = byStatement(st);
  const showDelta = !!app.ui.delta;
  const empty = [];
  const rows = fields.map((f) => {
    const anyVal = ys.some((y) => A.vals[y] && ok(A.vals[y][f.id]));
    if (!anyVal && (f.calc || mode === 'p' || !app.ui.showEmpty)) { if (!anyVal && !f.calc) empty.push(f.it); return ''; }
    const cells = ys.map((y) => {
      const yv = A.vals[y] || {}; const v = yv[f.id];
      const raw = co.years[y] || {}; const man = raw.man && raw.man[f.id];
      const derived = (yv.__calc || []).includes(f.id);
      const lack = !ok(v) && yv.__miss && yv.__miss[f.id];
      const ref = raw.ref && raw.ref[f.id];
      const tip = derived ? `Calcolato: ${yv.__why[f.id]}` : lack ? `Non calcolabile: manca ${lack.map((k) => (F[k] ? F[k].it : k)).join(', ')}` : man ? `Inserito da te${ref ? ' · ' + ref : ''}` : ok(v) ? (raw.v && ok(raw.v[f.id]) ? `Dal bilancio · ${raw.src || ''}` : 'Prezzo dallo storico') : 'Non presente nei dati del bilancio';
      let shown;
      if (mode === 'p' && base && f.t === 'm') {
        const p = incOf(A, y, f.id, base), p0 = incOf(A, y - 1, f.id, base);
        shown = fPct(p) + (f.id !== base && ok(p) && ok(p0) ? ppTag((p - p0) * 100, st === 'is' ? (GOOD_UP.has(f.id) ? 1 : -1) : 0) : '');
      } else shown = lack ? '<span class="nc">n.c.</span>' : cellBy(f.t === 'm' ? 'n' : f.t, v);
      return `<td class="${derived ? 'der' : ''} ${man ? 'man' : ''}" title="${esc(tip)}" data-act="cell" data-fy="${y}" data-f="${f.id}">${shown}</td>`;
    }).join('');
    const a = metric(A, f.id, from), b = metric(A, f.id, to);
    const delta = showDelta ? `<td class="${sign(b - a)}">${ok(a) && ok(b) && a !== 0 ? fPct((b - a) / Math.abs(a), 0) : '—'}</td>` : '';
    return `<tr class="${f.sum ? 'sum' : ''}"><td>${esc(f.it)}</td>${delta}${cells}</tr>`;
  }).join('');
  const chips = Object.entries(STATEMENTS).map(([k, l]) => `<button class="chip ${st === k ? 'on' : ''}" data-act="st" data-v="${k}">${l}</button>`).join('');
  return `<div class="card">
    <div class="toolbar"><div class="chips">${chips}</div><div class="chips">
      ${base ? `<button class="chip ${mode === 'v' ? 'on' : ''}" data-act="stmode" data-v="v">Valori</button><button class="chip ${mode === 'p' ? 'on' : ''}" data-act="stmode" data-v="p">% ${st === 'is' ? 'dei ricavi' : 'dell’attivo'}</button>` : ''}
      <button class="chip ${showDelta ? 'on' : ''}" data-act="delta">Variazione ${from}→${to}</button></div></div>
    <div class="scroll sticky1"><table class="full stmt"><thead><tr><th>${esc(co.cur || '')} mln</th>${showDelta ? '<th>Δ</th>' : ''}${ys.map((y) => `<th><button class="linkbtn" data-act="year-menu" data-fy="${y}">${y}</button><small>${esc(dIt(co.years[y] && co.years[y].end))}</small></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    ${empty.length ? `<p class="note">Voci non presenti nei bilanci di ${esc(co.ticker)} per questi anni: ${empty.map(esc).join(', ')}.${st === 'is' && empty.includes(F.costOfRevenue.it) && !empty.includes(F.totalOpex.it) ? ' Succede con le società che espongono i costi per natura (personale, carburante, servizi…): li trovi sommati in "Altri costi operativi" e, voce per voce, in "Come depositati".' : ''} <button class="linkbtn" data-act="show-empty">Mostrale per inserire un valore</button></p>` : app.ui.showEmpty ? '<p class="note"><button class="linkbtn" data-act="show-empty">Nascondi le voci vuote</button></p>' : ''}
    <p class="note">Tocca un valore per vedere da dove viene (bilancio, inserito da te o formula esatta con tutte le voci) e per correggerlo. <span class="nc">n.c.</span> = non calcolabile, manca una voce (toccalo per sapere quale); — = voce non presente nel bilancio; <span class="man-s">punto</span> = inserito o incollato da te (gli aggiornamenti dalla SEC non lo sovrascrivono). Tocca l'anno per vederne la fonte o eliminarlo.</p>
    ${mode === 'p' && base ? `<p class="note">In percentuale ${st === 'is' ? 'dei ricavi' : 'del totale attivo'}; sotto, la variazione in punti percentuali rispetto all'anno prima${st === 'is' ? ' (verde = migliora il margine, rosso = lo peggiora)' : ''}.</p>` : ''}
    <div class="actions">${co.cik ? '<button class="btn light" data-act="sec">Aggiorna dalla SEC</button>' : ''}<button class="btn light" data-act="paste">Incolla una tabella</button><button class="btn light" data-act="add-year">Aggiungi esercizio</button></div></div>
    ${st === 'is' ? costRanking(c) : ''}`;
}

// ---------------- Incidenze sui ricavi ----------------
const GOOD_UP = new Set(['revenue', 'grossProfit', 'operatingIncome', 'pretaxIncome', 'netIncome', 'netIncomeTotal', 'interestNet']);
function incOf(A, y, id, base = 'revenue') { const v = A.vals[y]; return v && ok(v[id]) && ok(v[base]) && v[base] ? v[id] / v[base] : null; }
function ppTag(pp, dir) {
  if (!ok(pp)) return '';
  const cls = Math.abs(pp) < 0.05 || !dir ? '' : (pp > 0) === (dir > 0) ? 'up' : 'down';
  return `<small class="dpp ${cls}">${pp > 0 ? '+' : ''}${nf(1).format(pp)} pp</small>`;
}
const COSTS = [['costOfRevenue', 'Costo del venduto'], ['sga', 'Spese generali, amministrative e di vendita'], ['rnd', 'Ricerca e sviluppo'], ['daIs', 'Ammortamenti'], ['unusual', 'Oneri straordinari'], ['otherOpex', 'Costi operativi non attribuiti alle voci sopra (ricavi − reddito operativo − voci elencate)'], ['interestExpense', 'Interessi passivi'], ['incomeTax', 'Imposte sul reddito']];
function costInc(A, y, id) {
  if (id !== 'otherOpex') return incOf(A, y, id);
  const v = A.vals[y]; if (!v || !ok(v.revenue) || !ok(v.operatingIncome) || !v.revenue) return null;
  const known = ['costOfRevenue', 'sga', 'rnd', 'daIs', 'unusual'].reduce((a, k) => a + (ok(v[k]) ? v[k] : 0), 0);
  const other = v.revenue - v.operatingIncome - known;
  return Math.abs(other / v.revenue) > 0.002 ? other / v.revenue : null;
}
function rankingHtml(items, from, to, title, note) {
  if (!items.length) return '';
  const max = Math.max(...items.map((x) => Math.abs(x.avg)));
  return `<div class="card"><div class="sechead"><h2 class="sec">${title}</h2></div>
    <div class="rank head"><span></span><span>Media</span><span>${to}</span><span>Δ ${to}/${to - 1}</span><span>Δ ${from}→${to}</span></div>
    ${items.map((x) => `<div class="rank"><span class="rl">${esc(x.label)}<i style="width:${Math.max(2, (Math.abs(x.avg) / max) * 100)}%"></i></span><span>${fPct(x.avg)}</span><span>${fPct(x.last)}</span><span>${ppTag(x.yoy, -1) || '—'}</span><span>${ppTag(x.dper, -1) || '—'}</span></div>`).join('')}
    <p class="note">${note}</p></div>`;
}
function costRanking(c) {
  const { A, from, to } = c; const ys = windowYears(A, from, to);
  const items = COSTS.map(([id, label]) => {
    const vals = ys.map((y) => costInc(A, y, id)).filter(ok);
    if (!vals.length) return null;
    const last = costInc(A, to, id), first = costInc(A, from, id), prev = costInc(A, to - 1, id);
    return { label, avg: vals.reduce((a, b) => a + b, 0) / vals.length, last, yoy: ok(last) && ok(prev) ? (last - prev) * 100 : null, dper: ok(last) && ok(first) ? (last - first) * 100 : null };
  }).filter(Boolean).sort((a, b) => Math.abs(b.avg) - Math.abs(a.avg));
  return rankingHtml(items, from, to, 'Peso dei costi sui ricavi', `Voci ordinate per incidenza media ${from}–${to}. Variazioni in punti percentuali: rosso = il costo pesa di più sui ricavi. "Altri costi operativi" è la differenza tra ricavi, reddito operativo e i costi elencati. Per le voci di costo con i nomi usati dalla società, vedi "Come depositati" → % dei ricavi.`);
}

function cellEditor(co, fy, fid) {
  const f = F[fid]; const y = co.years[fy] || { v: {} };
  const v = y.v[fid];
  const unit = f.t === 'm' ? `${co.cur || ''} milioni` : f.t === 'ps' ? `${co.cur || ''} per azione` : f.t === 'sh' ? 'milioni di azioni' : '';
  return `<h2 class="sec">${esc(f.it)} · ${fy}</h2>
    <label class="field">Valore (${unit})<input id="cell-v" inputmode="decimal" value="${ok(v) ? String(v).replace('.', ',') : ''}" autofocus></label>
    <p class="note">${(() => {
      const yv = yearValues(co, fy) || {};
      const ref = y.ref && y.ref[fid];
      if (y.man && y.man[fid]) return `Valore inserito da te${ref ? ` (${esc(ref)})` : ''}.`;
      if (ok(v)) return `Fonte: ${esc(y.src || '—')}.`;
      if ((yv.__calc || []).includes(fid)) return `Calcolato dall'app: ${esc(yv.__why[fid])} = ${esc(fNum(yv[fid]))}. Se inserisci un valore, vale il tuo.`;
      const fm = FORMULAS.find((x) => x.id === fid);
      if (yv.__miss && yv.__miss[fid]) return `Non calcolabile. Formula: ${esc(fm ? fm.t : '')}. Manca: ${yv.__miss[fid].map((k) => esc(F[k] ? F[k].it : k)).join(', ')}.`;
      return 'La voce non c’è nei dati del bilancio. Se la società non la ha, puoi scrivere 0; altrimenti lascia vuoto e i calcoli che la usano risulteranno non calcolabili.';
    })()} Usa il segno meno per le uscite (capex, dividendi pagati).</p>
    <div class="actions"><button class="btn" data-act="cell-save" data-fy="${fy}" data-f="${fid}">Salva</button>
      ${y.man && y.man[fid] ? `<button class="btn light" data-act="cell-clear" data-fy="${fy}" data-f="${fid}">Togli il mio valore</button>` : ''}
      <button class="btn light" data-act="close">Annulla</button></div>`;
}

function pasteEditor(co) {
  const p = app.paste || { st: app.ui.st && app.ui.st !== 'mk' ? app.ui.st : 'is', scale: '1', sh: '1', text: '' };
  app.paste = p;
  let preview = '';
  if (p.text.trim()) {
    const parsed = parseTable(p.text, p.st, +p.scale, +p.sh);
    p.parsed = parsed;
    const opts = (sel) => `<option value="">— ignora —</option>` + FIELDS.filter((f) => f.st === p.st || f.st === 'mk').map((f) => `<option value="${f.id}" ${sel === f.id ? 'selected' : ''}>${esc(f.it)}</option>`).join('');
    preview = parsed.years.length ? `<p class="note">Esercizi trovati: <strong>${parsed.years.join(', ')}</strong>. Controlla le corrispondenze: le righe senza voce vengono ignorate.</p>
      <div class="scroll maxh"><table class="full map"><thead><tr><th>Riga incollata</th><th>Voce dell'app</th><th>${parsed.years[0]}</th></tr></thead><tbody>
      ${parsed.rows.map((r, i) => `<tr class="${r.id ? '' : 'un'}"><td>${esc(r.label)}</td><td><select data-ch="map" data-i="${i}">${opts(r.dup ? '' : r.id)}</select></td><td>${fNum(r.values[parsed.years[0]])}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="err">Non trovo gli anni nella prima riga della tabella. La prima riga deve contenere gli esercizi (es. 2025, 2024…).</p>';
  }
  return `<h2 class="sec">Incolla una tabella</h2>
    <div class="grid3"><label class="field">Prospetto<select data-ch="paste-st">${['is', 'bs', 'cf'].map((k) => `<option value="${k}" ${p.st === k ? 'selected' : ''}>${STATEMENTS[k]}</option>`).join('')}</select></label>
    <label class="field">Importi in<select data-ch="paste-scale"><option value="1" ${p.scale === '1' ? 'selected' : ''}>milioni</option><option value="0.001" ${p.scale === '0.001' ? 'selected' : ''}>migliaia</option><option value="0.000001" ${p.scale === '0.000001' ? 'selected' : ''}>unità</option><option value="1000" ${p.scale === '1000' ? 'selected' : ''}>miliardi</option></select></label>
    <label class="field">Azioni in<select data-ch="paste-sh"><option value="1" ${p.sh === '1' ? 'selected' : ''}>milioni</option><option value="0.001" ${p.sh === '0.001' ? 'selected' : ''}>migliaia</option><option value="0.000001" ${p.sh === '0.000001' ? 'selected' : ''}>unità</option></select></label></div>
    <label class="field">Tabella (prima riga: gli anni; prima colonna: le voci)<textarea id="paste-text" data-in="paste-text" rows="7" placeholder="Copia le righe da Numbers, Excel, dal 10-K o dal PDF e incollale qui">${esc(p.text)}</textarea></label>
    <div id="paste-prev">${preview}</div>
    <div class="actions"><button class="btn" data-act="paste-go">Importa</button><button class="btn light" data-act="close">Annulla</button></div>`;
}

async function applyPaste(co) {
  const p = app.paste; if (!p || !p.parsed || !p.parsed.years.length) return toast('Niente da importare');
  const yv = toYearValues(p.parsed, p.st);
  let n = 0;
  for (const [fy, vals] of Object.entries(yv)) {
    const y = co.years[fy] || { v: {}, man: {} }; y.man ||= {};
    for (const [k, v] of Object.entries(vals)) { y.v[k] = v; y.man[k] = true; n++; }
    const meta = p.parsed.meta[fy] || {};
    if (meta.end && !y.end) { const m = meta.end.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) y.end = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    if (!y.end) y.end = `${fy}-12-31`;
    y.src = y.src && !/incollato/.test(y.src) ? y.src + ' + incollato' : 'incollato';
    co.years[fy] = y;
  }
  if (p.parsed.meta && !co.cur) { const any = Object.values(p.parsed.meta).find((m) => m.cur); if (any) co.cur = any.cur; }
  await saveCo(co);
  app.paste = null; app.modal = null;
  toast(`${n} valori importati in ${Object.keys(yv).length} esercizi`);
  render();
}

// ---------------- Bilanci come depositati ----------------
function asReportedView(c) {
  const { co } = c;
  const fs = filingsOf(co.ticker);
  const st = app.ui.arSt || 'is'; const mode = app.ui.arMode || 'orig';
  const fl = co.filings || [];
  const xbrlFl = fl.filter((f) => f.xbrl || f.ixbrl);
  const missing = xbrlFl.filter((f) => !fs.some((x) => x.acc === f.acc));
  if (!co.cik) return `<div class="card"><p class="note">I prospetti come depositati arrivano dalla SEC. Per una società senza dati SEC carica la relazione annuale in PDF nella scheda Documenti: puoi leggerla e farle domande.</p></div>`;
  const head = `<div class="card"><div class="toolbar"><div class="chips">${[['is', 'Conto economico'], ['bs', 'Stato patrimoniale'], ['cf', 'Rendiconto'], ['ci', 'Conto ec. complessivo'], ['eq', 'Patrimonio netto']].map(([k, l]) => `<button class="chip ${st === k ? 'on' : ''}" data-act="arst" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="chips">${st === 'is' ? `<button class="chip ${app.ui.arPct ? 'on' : ''}" data-act="arpct">% dei ricavi</button>` : ''}<button class="chip ${!app.ui.arFlat ? 'on' : ''}" data-act="arflat" data-v="0">Voci di sintesi</button><button class="chip ${app.ui.arFlat ? 'on' : ''}" data-act="arflat" data-v="1">Riga per riga</button></div><div class="chips"><button class="chip ${mode === 'orig' ? 'on' : ''}" data-act="armode" data-v="orig">Come pubblicati</button><button class="chip ${mode === 'last' ? 'on' : ''}" data-act="armode" data-v="last">Ultimi riesposti</button></div></div>`;
  let extraCard = '';
  let table = '';
  if (st === 'eq' || st === 'ci') {
    // Il prospetto del patrimonio netto ha più colonne per anno: si mostra deposito per deposito.
    const sel = fs.filter((f) => f.statements && f.statements[st]).sort((a, b) => (b.fy || 0) - (a.fy || 0));
    table = sel.length ? sel.slice(0, 1).map((f) => reportTable(f.statements[st], `${f.form} ${f.fy} — depositato il ${dIt(f.filed)}`)).join('') + `<p class="note">Questo prospetto si legge deposito per deposito: scegli l'anno nell'elenco qui sotto.</p>` : '<p class="note">Nessun prospetto scaricato.</p>';
  } else {
    const m = SEC.mergeAsReported(fs, st, mode, anchorOf(c.A));
    if (m.years.length) {
      const ys = m.years.slice().reverse();
      const groups = !app.ui.arFlat ? groupAsReported(m, st) : null;
      const revG = groups && st === 'is' ? groups.find((g) => g.id === 'rev') : null;
      const rev = st === 'is' ? (revG ? { v: revG.v } : revenueRow(m.rows)) : null;
      const pct = st === 'is' && app.ui.arPct && rev;
      const cellV = (val, prev, y, { ps, sh, isRev, cost }) => {
        if (pct && !ps && !sh) {
          const p = ok(val) && rev.v[y] ? val / rev.v[y] : null, p0 = ok(prev) && rev.v[y - 1] ? prev / rev.v[y - 1] : null;
          return fPct(p) + (!isRev && ok(p) && ok(p0) ? ppTag((p - p0) * 100, cost ? -1 : 0) : '');
        }
        return ps ? fPs(val) : fNum(val);
      };
      const cell = (r, y) => cellV(r.v[y], r.v[y - 1], y, { ps: r.ps, sh: r.sh, isRev: r === rev, cost: isCostRow(r) });
      const fsAll = filingsOf(co.ticker);
      const derCls = (r, y) => { const s0 = r.src[y]; if (!s0) return ''; const f = fsAll.find((x) => x.acc === s0.acc); return `" title="${f ? `Dal ${esc(f.form)} ${f.fy} depositato il ${dIt(f.filed)}` : ''}`; };
      let body;
      if (groups) {
        const open = app.ui.arOpen || {};
        body = groups.map((g) => {
          const gk = `${st}:${g.id}`, isOpen = !!open[gk];
          const gcells = ys.map((y) => `<td>${g.noSum ? '' : cellV(g.v[y], g.v[y - 1], y, { isRev: g.id === 'rev', cost: g.cost })}</td>`).join('');
          const kids = g.rows.map((r) => `<tr class="sub ${isOpen ? 'show' : ''}" data-g="${gk}"><td title="${esc(r.key)}">${esc(r.l)}</td>${ys.map((y) => `<td class="${derCls(r, y)}">${cell(r, y)}</td>`).join('')}</tr>`).join('');
          if (g.key && g.rows.length === 1) return `<tr class="grp key solo" title="${esc(g.rows[0].l)}"><td><span class="caret"></span>${esc(g.it)}</td>${gcells}</tr>`;
          return `<tr class="grp ${g.key ? 'key' : ''} ${isOpen ? 'open' : ''}" data-act="argrp" data-v="${gk}"><td><span class="caret">›</span>${esc(g.it)}<span class="gn">${g.rows.length}</span>${g.sum ? '<span class="gs" title="Somma delle righe: il deposito non riporta un totale per questa voce">Σ</span>' : ''}</td>${gcells}</tr>${kids}`;
        }).join('');
      } else {
        body = m.rows.map((r) => `<tr class="${r.h ? 'h' : ''} ${r === rev ? 'sum' : ''}"><td title="${esc(r.key)}">${esc(r.l)}</td>${r.h ? `<td colspan="${ys.length}"></td>` : ys.map((y) => `<td class="${derCls(r, y)}">${cell(r, y)}</td>`).join('')}</tr>`).join('');
      }
      table = `${groups ? `<div class="toolbar"><span class="note">Tocca una voce per vedere le righe del bilancio.</span><div class="chips"><button class="chip" data-act="argrp-all" data-v="1">Apri tutte</button><button class="chip" data-act="argrp-all" data-v="0">Chiudi tutte</button></div></div>` : ''}
        <div class="scroll sticky1"><table class="full stmt ar ${groups ? 'grouped' : ''}"><thead><tr><th>${esc(co.cur || '')} ${pct ? '% ricavi' : 'mln'}</th>${ys.map((y) => `<th>${y}</th>`).join('')}</tr></thead><tbody>
        ${body}</tbody></table></div>
        ${st === 'is' && app.ui.arPct && !rev ? '<p class="err">Non trovo la riga dei ricavi in questo prospetto.</p>' : ''}
        <p class="note">${groups ? `Voci di sintesi uguali per tutti gli anni, assegnate dall'app in base al codice XBRL e al nome di ogni riga; dentro ogni voce le righe con i nomi usati dalla società in ciascun anno. Il valore della voce è il totale riportato nel bilancio o, se manca, la somma delle sue righe (Σ). ` : 'Voci e ordine come nei 10-K della società. '}"Come pubblicati": ogni anno con i numeri del suo deposito (se il deposito dell'anno non c'è, il numero viene da quello successivo: tieni il puntatore sulla cella per vedere quale). "Ultimi riesposti": i numeri più recenti, dopo eventuali correzioni o riclassifiche. Importi in milioni, per azione in unità.</p>`;
      if (st === 'is' && groups && rev) extraCard = arGroupRanking(groups, m.years, rev);
      else if (st === 'is' && rev) extraCard = arCostRanking(m, rev);
    } else table = '<p class="note">Nessun prospetto scaricato. Scaricali qui sotto.</p>';
  }
  const list = fl.length ? `<div class="card"><div class="sechead"><h2 class="sec">Depositi annuali</h2></div>
    ${missing.length ? `<button class="btn block" data-act="ar-all">Scarica i prospetti di ${missing.length} depositi</button><p class="note">Circa 5 richieste per deposito. I depositi prima del 2009–2011 non hanno i dati XBRL: per quelli apri il documento originale.</p>` : '<p class="note">Tutti i prospetti XBRL disponibili sono scaricati.</p>'}
    <div class="list">${fl.slice(0, 40).map((f) => { const have = fs.find((x) => x.acc === f.acc); return `<div class="row"><div class="w"><div class="t1">${esc(f.form)} · esercizio ${f.fy || '—'}</div><div class="t2">depositato il ${dIt(f.filed)}${have ? ` · ${Object.keys(have.statements || {}).length} prospetti` : f.xbrl || f.ixbrl ? '' : ' · senza XBRL'}</div></div>
      <div class="amt">${have ? `<button class="chip" data-act="ar-open" data-acc="${f.acc}">Prospetti e note</button>` : f.xbrl || f.ixbrl ? `<button class="chip" data-act="ar-one" data-acc="${f.acc}">Scarica</button>` : ''} <a class="chip" target="_blank" rel="noopener" href="${SEC.viewerUrl(co.cik, f)}">Originale ↗</a></div></div>`; }).join('')}</div></div>`
    : `<div class="card"><p class="note">Elenco dei depositi non ancora scaricato.</p><button class="btn" data-act="sec">Scarica dalla SEC</button></div>`;
  return head + table + '</div>' + extraCard + list;
}

function anchorOf(A) {
  const out = {};
  for (const y of A.years) { const v = A.vals[y] || {}; out[y] = { revenue: v.revenue || null, netIncome: v.netIncome || null, totalAssets: v.totalAssets || null }; }
  return out;
}

function revenueRow(rows) {
  const cand = rows.filter((r) => !r.h && r.c && /(^|:)(Revenues|RevenueFromContractWithCustomer\w*|SalesRevenueNet|SalesRevenueGoodsNet|Revenue|RevenuesNetOfInterestExpense)$/.test(r.c));
  return cand.find((r) => /total/i.test(r.l)) || cand[0] || rows.find((r) => !r.h && /^(total )?(net )?(revenues?|sales)/i.test(r.l)) || null;
}
const isCostRow = (r) => !r.h && !r.ps && !r.sh && (/(Cost|Expense|Charges?|Impairment|Depreciation|Amortization|Provision|Loss)/.test(r.c || '') || /\b(costs?|expenses?|charges?)\b/i.test(r.l)) && !/\btotal\b/i.test(r.l) && !/(IncomeLoss|ProfitLoss|ComprehensiveIncome|GrossProfit|EarningsPerShare|IncomeTax)/.test(r.c || '') && !/\b(net (earnings|income|loss)|comprehensive|income tax|before (income )?taxes)\b/i.test(r.l);
function arGroupRanking(groups, ys, rev) {
  if (!ys.length) return '';
  const to = ys[ys.length - 1], from = ys[0];
  const inc = (g, y) => (ok(g.v[y]) && rev.v[y] ? g.v[y] / rev.v[y] : null);
  const items = groups.filter((g) => g.cost).map((g) => {
    const vals = ys.map((y) => inc(g, y)).filter(ok); if (!vals.length) return null;
    const last = inc(g, to), prev = inc(g, to - 1), first = inc(g, from);
    return { label: g.it, avg: vals.reduce((a, b) => a + b, 0) / vals.length, last, yoy: ok(last) && ok(prev) ? (last - prev) * 100 : null, dper: ok(last) && ok(first) ? (last - first) * 100 : null };
  }).filter((x) => x && ok(x.last)).sort((a, b) => Math.abs(b.avg) - Math.abs(a.avg));
  return rankingHtml(items, from, to, 'Voci di costo più rilevanti (come depositate)', `Voci di sintesi ordinate per incidenza media sui ricavi ${from}–${to}. Per il dettaglio riga per riga scegli "Riga per riga".`);
}
function arCostRanking(m, rev) {
  const ys = m.years; if (ys.length < 1) return '';
  const to = ys[ys.length - 1], from = ys[0];
  const inc = (r, y) => (ok(r.v[y]) && rev.v[y] ? r.v[y] / rev.v[y] : null);
  const items = m.rows.filter(isCostRow).map((r) => {
    const vals = ys.map((y) => inc(r, y)).filter(ok); if (!vals.length) return null;
    const last = inc(r, to), prev = inc(r, to - 1), first = inc(r, from);
    return { label: r.l, avg: vals.reduce((a, b) => a + b, 0) / vals.length, last, yoy: ok(last) && ok(prev) ? (last - prev) * 100 : null, dper: ok(last) && ok(first) ? (last - first) * 100 : null };
  }).filter((x) => x && ok(x.last)).sort((a, b) => Math.abs(b.avg) - Math.abs(a.avg)).slice(0, 15);
  return rankingHtml(items, from, to, 'Voci di costo più rilevanti (come depositate)', `Costi con i nomi usati dalla società, ordinati per incidenza media sui ricavi ${from}–${to}. Sono escluse le righe di totale.`);
}

function reportTable(S, caption, k = 1) {
  const cols = S.cols.length ? S.cols : [{ label: '' }];
  const val = (r, i) => (r.ps ? fPs(r.v[i]) : fNum(r.v[i] != null && !r.sh ? r.v[i] * k : r.v[i]));
  return `<h3 class="cap3">${esc(S.title || '')}</h3><p class="note">${esc(caption || '')} · ${esc(S.scaleText || '')} (qui in milioni)</p>
    <div class="scroll sticky1"><table class="full stmt ar"><thead><tr><th></th>${cols.map((c) => `<th>${esc(c.group ? c.group + ' ' : '')}${esc(c.label)}</th>`).join('')}</tr></thead><tbody>
    ${S.rows.map((r) => `<tr class="${r.h ? 'h' : ''}"><td>${esc(r.l)}</td>${r.h ? `<td colspan="${cols.length}"></td>` : cols.map((_, i) => `<td>${val(r, i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${k !== 1 ? `<p class="note">Unità corretta dall'app: nel report i valori risultavano ${k < 1 ? 'in unità più piccole' : 'in unità più grandi'} di quanto dichiarato.</p>` : ''}`;
}

async function downloadAsReported(co, accs) {
  const fl = (co.filings || []).filter((f) => accs.includes(f.acc));
  let n = 0;
  for (const f of fl) {
    setBusy(`Prospetti depositati: ${f.form} ${f.fy} (${++n}/${fl.length})…`);
    try { const r = await SEC.fetchAsReported(app.sync, co.cik, f); await saveAr(co.ticker, r); }
    catch (e) { console.warn(e); }
  }
  setBusy(null); scheduleSync();
  toast(`Scaricati ${n} depositi`);
  render();
}

function filingModal(co, acc) {
  const f = filingsOf(co.ticker).find((x) => x.acc === acc); if (!f) return '';
  const tabs = Object.keys(f.statements || {});
  const sel = app.arSel && app.arSel.acc === acc ? app.arSel : { acc, key: tabs[0] || null, file: null };
  app.arSel = sel;
  let content = '';
  if (sel.file) content = app.arHtml && app.arHtml.file === sel.file ? reportTable(app.arHtml.p, `${f.form} ${f.fy}`) : '<p class="note">Carico…</p>';
  else if (sel.key && f.statements[sel.key]) { const k = SEC.scaleFactors(filingsOf(co.ticker), sel.key, anchorOf(analyze(co))).get(f.acc) || 1; content = reportTable(f.statements[sel.key], `${f.form} ${f.fy} — depositato il ${dIt(f.filed)}`, k); }
  const notes = (f.reports || []).filter((r) => !/^Cover|Document and Entity/i.test(r.short));
  return `<div class="mhead"><h2 class="sec">${esc(f.form)} · esercizio ${f.fy}</h2><button class="iconbtn" data-act="close" aria-label="Chiudi">✕</button></div>
    <div class="chips">${tabs.map((k) => `<button class="chip ${!sel.file && sel.key === k ? 'on' : ''}" data-act="arsel" data-acc="${acc}" data-k="${k}">${esc(f.statements[k].short || k)}</button>`).join('')}</div>
    <div class="sp"></div>${content}
    <details class="notes-list"><summary class="lbl">Note e dettagli del deposito (${notes.length})</summary><div class="list">${notes.map((r) => `<div class="row"><div class="w"><div class="t2">${esc(r.cat)}</div><div class="t1">${esc(r.short)}</div></div><button class="chip" data-act="arfile" data-acc="${acc}" data-file="${r.file}">Apri</button></div>`).join('')}</div></details>
    <div class="actions"><a class="btn light" target="_blank" rel="noopener" href="${SEC.viewerUrl(co.cik, f)}">Documento originale ↗</a><a class="btn light" target="_blank" rel="noopener" href="${SEC.indexUrl(co.cik, f)}">Tutti i file del deposito ↗</a></div>`;
}

// ---------------- Indici ----------------
function ratiosView(c) {
  const { A, from, to, co } = c;
  const ys = windowYears(A, from, to).slice().reverse();
  const open = app.ui.ratioOpen;
  const groups = [...new Set(RATIOS.map((r) => r.grp))];
  const never = [];
  const missTxt = (y, id) => { const m = (A.miss[y] || {})[id] || []; return m.length ? 'manca ' + [...new Set(m.map((k) => (k.startsWith('prev:') ? (F[k.slice(5)] ? F[k.slice(5)].it + ' dell\'anno prima' : 'l\'anno precedente') : F[k] ? F[k].it : k)))].join(', ') : 'dati insufficienti'; };
  const body = groups.map((g) => {
    const rows = RATIOS.filter((r) => r.grp === g).map((R) => {
      const vals = ys.map((y) => A.ratios[y][R.id]);
      if (!vals.some(ok)) { never.push(R.it); return ''; }
      const cells = vals.map((v, i) => { if (!ok(v)) return `<td title="Non calcolabile: ${esc(missTxt(ys[i], R.id))}"><span class="nc">n.c.</span></td>`; const p = passes(R.thr, v); return `<td class="${p === true ? 'pass' : p === false ? 'fail' : ''}">${cellBy(R.fmt, v)}</td>`; }).join('');
      const g2 = ['pct', 'x'].includes(R.fmt) ? null : cagr(A, R.id, from, to);
      const av = avg(A, R.id, from, to), gaps = gapYears(A, R.id, from, to);
      const extra = `<td ${!ok(av) && gaps.length ? `title="Media non calcolabile: manca il valore di ${gaps.join(', ')}"` : ''}>${!ok(av) && gaps.length ? '<span class="nc">n.c.</span>' : cellBy(R.fmt, av)}</td><td class="${sign(g2)}">${g2 == null ? '' : fPct(g2)}</td>`;
      const why = open === R.id ? ys.filter((y) => !ok(A.ratios[y][R.id])).map((y) => `<li><strong>${y}</strong>: ${esc(missTxt(y, R.id))}</li>`).join('') : '';
      const thr = R.thr ? `<small>${R.thr.op === '>=' ? '≥' : R.thr.op === '<=' ? '≤' : '>'} ${R.fmt === 'pct' ? fPct(R.thr.v, 0) : nf(R.thr.v % 1 ? 1 : 0).format(R.thr.v)}</small>` : '';
      const chart = open === R.id ? `<tr class="chartrow"><td colspan="${ys.length + 3}">${lineChart({ xs: ys.slice().reverse().map((y) => `${y}-06-30`), series: [{ name: R.it, values: ys.slice().reverse().map((y) => A.ratios[y][R.id]), color: PALETTE[0], area: true }], hlines: R.thr ? [{ y: R.thr.v, label: 'soglia', color: '#6b6b6b' }] : [], yfmt: (v) => fmtBy(R.fmt, v), xfmt: (d) => d.slice(0, 4), capfmt: (i) => { const yy = ys.slice().reverse()[i]; return `<strong>${yy}</strong> · ${fmtBy(R.fmt, A.ratios[yy][R.id])}`; }, label: R.it })}</td></tr>` : '';
      const whyRow = why ? `<tr class="chartrow"><td colspan="${ys.length + 3}"><p class="note">Anni non calcolabili:</p><ul class="nclist">${why}</ul></td></tr>` : '';
      return `<tr class="click" data-act="ratio" data-id="${R.id}"><td>${esc(R.it)}${thr}</td>${extra}${cells}</tr>${chart}${whyRow}`;
    }).join('');
    return rows ? `<tr class="grp"><td colspan="${ys.length + 3}">${g}</td></tr>${rows}` : '';
  }).join('');
  return `<div class="card"><div class="scroll sticky1"><table class="full stmt ratios"><thead><tr><th>${esc(co.cur || '')}</th><th>Media</th><th>CAGR</th>${ys.map((y) => `<th>${y}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>
    <p class="note">Verde e rosso: rispetto alle soglie del tuo foglio. Tocca un indice per vederne il grafico e, per gli anni <span class="nc">n.c.</span> (non calcolabili), quale voce manca. La media si calcola solo se ci sono tutti gli anni della finestra. Importi in milioni. Il ROIC usa un'aliquota del ${fPct(A.o.taxRate, 0)}, come nel foglio.</p>
    ${never.length ? `<p class="note">Non calcolabili in nessun anno della finestra (mancano voci nel bilancio): ${never.map(esc).join(', ')}.</p>` : ''}</div>`;
}

// ---------------- Checklist ----------------
function checklistView(c) {
  const { ck, mkt, co, from, to } = c;
  const yn = (it) => {
    if (it.fmt !== 'yn') return '';
    const m = it.manual || 'auto';
    const b = (v, l) => `<button class="chip sm ${m === v ? 'on' : ''}" data-act="judg" data-k="${it.id}" data-v="${v}">${l}</button>`;
    return `<div class="chips">${it.manualOnly ? '' : b('auto', `Auto${it.auto === true ? ': sì' : it.auto === false ? ': no' : ''}`)}${b('yes', 'Sì')}${b('no', 'No')}</div>`;
  };
  const rows = ck.items.map((it) => `<div class="ck ${it.ok === true ? 'pass' : it.ok === false ? 'fail' : ''}">
      <div class="ckl"><div class="t1">${esc(it.it)}</div><div class="t2">${esc(it.cond)}${it.note ? ' · ' + esc(it.note) : ''}</div>${yn(it)}</div>
      <div class="ckv">${it.fmt === 'yn' ? (it.ok === true ? 'Sì' : it.ok === false ? 'No' : '—') : fmtBy(it.fmt, it.v)}${it.band ? `<span class="band ${it.band.toLowerCase()}">${it.band}</span>` : ''}${ok(it.gap) ? `<small class="${it.gap > 0 ? 'down' : 'up'}">prezzo ${it.gap > 0 ? '+' : ''}${fPct(it.gap, 0)}</small>` : ''}</div>
      <div class="cks" aria-label="${it.ok === true ? 'superato' : it.ok === false ? 'non superato' : 'informativo'}">${it.ok === true ? '✓' : it.ok === false ? '✕' : '·'}</div></div>`).join('');
  return `<div class="card"><div class="sechead"><h2 class="sec">Checklist ${from}–${to}</h2><span class="score">${ck.score}/${ck.of}</span></div>
    ${!ok(mkt.price) ? '<p class="err">Manca il prezzo attuale: aggiornalo (↻) o inseriscilo nella scheda Valore intrinseco.</p>' : ''}${rows}
    <p class="note">Gli anni del periodo scelto valgono per medie, CAGR, dollar test e TSR. Crescita stabile automatica: CAGR positivo e al massimo un calo ogni 5 anni; puoi sempre decidere tu con Sì/No. Il TSR annualizzato si confronta con il tasso di attualizzazione scelto nel valore intrinseco.</p></div>`;
}

// ---------------- Valore intrinseco ----------------
function valueView(c) {
  const { vp, sugg, oe, iv, mkt, co, from, to } = c;
  const tb = M.cachedTreasury();
  const rate = (k, l, v, src) => `<label class="rate ${vp.rateKind === k ? 'on' : ''}"><input type="radio" name="rk" data-ch="rk" value="${k}" ${vp.rateKind === k ? 'checked' : ''}><span>${l}</span><input class="pin" data-ch="rate-${k}" inputmode="decimal" value="${ok(v) ? nf(2).format(v * 100) : ''}" placeholder="—"><span>%</span>${src ? `<small>${src}</small>` : ''}</label>`;
  const oeChip = (k, l) => `<button class="chip ${vp.oeSource === k ? 'on' : ''}" data-act="oe-src" data-v="${k}"><span>${l}</span><b>${fM(sugg[k])}</b></button>`;
  const sc = vp.scenarios;
  const pin = (i, k, j) => { const v = j == null ? sc[i][k] : sc[i][k][j]; return `<input class="pin" inputmode="decimal" data-ch="sc" data-i="${i}" data-k="${k}" ${j != null ? `data-j="${j}"` : ''} value="${ok(v) ? nf(1).format(v * 100) : ''}">`; };
  const scen = `<div class="scroll"><table class="full scen"><thead><tr><th></th>${sc.map((s) => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>
    <tr><td>Probabilità %</td>${sc.map((s, i) => `<td>${pin(i, 'p')}</td>`).join('')}</tr>
    ${['Crescita anni 1–5', 'Anno 6', 'Anno 7', 'Anno 8', 'Anno 9', 'Anno 10'].map((l, j) => `<tr><td>${l} %</td>${sc.map((s, i) => `<td>${pin(i, 'g', j)}</td>`).join('')}</tr>`).join('')}
    <tr><td>Crescita perpetua %</td>${sc.map((s, i) => `<td>${pin(i, 'perp')}</td>`).join('')}</tr>
    ${iv && iv.scen ? `<tr class="sum"><td>Valore intrinseco</td>${iv.scen.map((s) => `<td>${fM(s.value)}</td>`).join('')}</tr>
    <tr><td>Peso del valore terminale</td>${iv.scen.map((s) => `<td>${fPct(s.tvShare, 0)}</td>`).join('')}</tr>
    <tr><td>Per azione</td>${iv.scen.map((s) => `<td>${fPs(ok(s.value) && mkt.shares ? s.value / mkt.shares : null)}</td>`).join('')}</tr>` : ''}
    </tbody></table></div>${(() => { const pr = sc.reduce((a, x) => a + (ok(x.p) ? x.p : 0), 0); return Math.abs(pr - 1) > 0.001 ? `<p class="err">Le probabilità sommano a ${fPct(pr, 0)}: devono fare 100%.</p>` : ''; })()}`;
  const res = iv && ok(iv.weighted) ? `<div class="kv"><span>Valore intrinseco ponderato</span><strong>${fM(iv.weighted)}</strong></div>
    <div class="kv"><span>Capitalizzazione di mercato</span><span>${fM(mkt.marketCap)}</span></div>
    <div class="kv"><span>Valore / capitalizzazione (> 1,5 consigliato)</span><strong class="${!ok(iv.ratio) ? '' : iv.ratio >= 1.5 ? 'up' : iv.ratio < 1 ? 'down' : ''}">${fX(iv.ratio)}</strong></div>
    <div class="kv"><span>Margine di sicurezza</span><strong class="${sign(iv.mos)}">${fPct(iv.mos)}</strong></div>
    <div class="kv"><span>Rialzo potenziale</span><span class="${sign(iv.upside)}">${fPct(iv.upside)}</span></div>
    <div class="kv"><span>Prezzo massimo da pagare (valore per azione)</span><strong>${fPs(iv.perShare)}</strong></div>
    <div class="kv"><span>Prezzo attuale</span><span>${fPs(mkt.price)}</span></div>
    <h3 class="cap3">Capitalizzazione semplice degli owner earnings</h3>
    <table class="full"><thead><tr><th>Formula</th><th>Valore</th><th>Per azione</th><th>Margine</th></tr></thead><tbody>${iv.simple.map((s) => `<tr><td>OE / (tasso − ${fPct(s.g, 0)})</td><td>${fM(s.value)}</td><td>${fPs(s.perShare)}</td><td class="${sign(s.mos)}">${fPct(s.mos, 0)}</td></tr>`).join('')}</tbody></table>`
    : `<p class="note">${iv && iv.missing === 'rate' ? 'Manca il tasso di attualizzazione.' : 'Mancano gli owner earnings di partenza.'}</p>`;
  const det = iv && iv.scen ? (() => { const s = iv.scen[app.ui.scDet ?? 1] || iv.scen[1]; return `<div class="chips">${iv.scen.map((x, i) => `<button class="chip ${(app.ui.scDet ?? 1) === i ? 'on' : ''}" data-act="scdet" data-v="${i}">${esc(x.name)}</button>`).join('')}</div>
    <div class="scroll"><table class="full"><thead><tr><th>Anno</th><th>Crescita</th><th>Owner earnings</th><th>Valore attuale</th></tr></thead><tbody>${s.rows.map((r) => `<tr><td>${r.year}</td><td>${fPct(r.g)}</td><td>${fM(r.fv)}</td><td>${fM(r.pv)}</td></tr>`).join('')}
    <tr class="sum"><td>Terminale</td><td>${fPct(s.perp)}</td><td>${fM(s.tv)}</td><td>${fM(s.pvTv)}</td></tr><tr class="sum"><td colspan="3">Totale</td><td>${fM(s.value)}</td></tr></tbody></table></div>`; })() : '';
  return `<div class="cols"><section>
    <div class="card"><div class="sechead"><h2 class="sec">Owner earnings di partenza</h2></div>
      <div class="chips oechips">${oeChip('avgEst', `Media stimati ${from}–${to}`)}${oeChip('lastEst', `Stimati ${to}`)}${oeChip('avgPrud', `Media prudenziali`)}${oeChip('lastPrud', `Prudenziali ${to}`)}
      <button class="chip ${vp.oeSource === 'manual' ? 'on' : ''}" data-act="oe-src" data-v="manual">A mano</button></div>
      ${vp.oeSource === 'manual' ? `<label class="field">Owner earnings (${esc(co.cur || '')} milioni)<input data-ch="oe-man" inputmode="decimal" value="${ok(vp.oeBase) ? String(vp.oeBase).replace('.', ',') : ''}"></label>` : ''}
      <p class="note">Usati nel modello: <strong>${fM(oe)}</strong>. I valori di un solo anno possono essere distorti dal capitale circolante: la media del periodo è di solito più affidabile.</p></div>
    <div class="card"><div class="sechead"><h2 class="sec">Scenari</h2></div>${scen}</div>
    <div class="card"><div class="sechead"><h2 class="sec">Dettaglio dei 10 anni</h2></div>${det}</div>
    ${snapshotsCard(c)}
  </section><section class="side-col">
    <div class="card"><div class="sechead"><h2 class="sec">Tasso di attualizzazione</h2></div>
      ${rate('tbond', 'Treasury 30 anni', vp.tbond, tb && !ok(vp.tbondManual) ? `Alpha Vantage, ${dIt(tb.date)}` : ok(vp.tbondManual) ? 'inserito a mano' : 'aggiorna con ↻')}
      ${rate('ke', 'Costo del capitale (Ke)', vp.ke)}${rate('other', 'Altro', vp.other)}</div>
    <div class="card"><div class="sechead"><h2 class="sec">Risultato</h2></div>${res}
      ${!(mkt.q && mkt.q.price) ? `<label class="field">Prezzo attuale (a mano)<input data-ch="price-man" inputmode="decimal" value="${co.price && ok(co.price.v) ? String(co.price.v).replace('.', ',') : ''}"></label>` : ''}
      ${!ok(mkt.shares) ? '<p class="err">Manca il numero di azioni.</p>' : `<p class="note">Azioni: ${fNum(mkt.shares)} milioni${mkt.q && mkt.q.shares ? ' (Finnhub)' : ' (ultimo bilancio)'}.</p>`}
      ${mkt.q && mkt.q.cur && co.cur && mkt.q.cur !== co.cur ? `<p class="err">Attenzione: il titolo quota in ${esc(mkt.q.cur)} ma il bilancio è in ${esc(co.cur)}.</p>` : ''}</div>
  </section></div>`;
}

// ---------------- Documenti ----------------
function docsView(c) {
  const { co } = c;
  const fl = co.filings || [];
  const prepared = app.docsReady || {};
  const pdfs = co.docs || [];
  const aiCfg = loadAIConfig(); const aiOn = aiReady(aiCfg);
  const st = app.ask[co.ticker] || { sel: {}, q: '', res: null };
  app.ask[co.ticker] = st;
  const all = [
    ...fl.slice(0, 25).map((f) => ({ id: `sec:${f.acc}`, title: `${f.form} ${f.fy}`, sub: `depositato il ${dIt(f.filed)}`, f })),
    ...pdfs.map((d) => ({ id: d.id, title: d.title, sub: `PDF caricato${d.pages ? ` · ${d.pages} pagine` : ''}`, pdf: d })),
  ];
  const rows = all.map((d) => {
    const ready = prepared[d.id];
    return `<div class="row"><label class="w chk"><input type="checkbox" data-ch="doc-sel" data-id="${d.id}" ${st.sel[d.id] ? 'checked' : ''} ${ready ? '' : 'disabled'}><span><span class="t1">${esc(d.title)}</span><span class="t2">${esc(d.sub)}${ready ? ` · pronto (${ready} passaggi)` : ''}</span></span></label>
      <div class="amt">${d.f ? `${ready ? '' : `<button class="chip" data-act="doc-prep" data-id="${d.id}">Prepara</button>`} <a class="chip" target="_blank" rel="noopener" href="${SEC.viewerUrl(co.cik, d.f)}">Apri ↗</a>` : `${ready ? '' : '<span class="t2">da ricaricare su questo dispositivo</span>'} <button class="chip" data-act="doc-del" data-id="${d.id}">Elimina</button>`}${d.pdf && d.pdf.url ? ` <a class="chip" target="_blank" rel="noopener" href="${esc(d.pdf.url)}">Link ↗</a>` : ''}</div></div>`;
  }).join('');
  const presets = ['Quali sono i rischi principali?', 'Da cosa nasce il vantaggio competitivo (moat)?', 'Come sono composti i ricavi per segmento e area geografica?', 'Che scadenze ha il debito e a che tassi?', 'Quanto pesano i compensi in azioni e i riacquisti?', 'Cosa dice il management sulle prospettive?', 'Ci sono contenziosi o passività potenziali rilevanti?'];
  const res = st.res ? `<div class="answer">${st.res.html}</div>${st.res.hits && st.res.hits.length ? `<details><summary class="lbl">Passaggi usati (${st.res.hits.length})</summary>${st.res.hits.map((h, n) => `<div class="hit"><div class="t2">[${n + 1}] ${esc(h.doc)} — ${esc([h.s, h.p].filter(Boolean).join(' · ') || 'documento')}</div><p>${esc(h.t.slice(0, 1400))}${h.t.length > 1400 ? '…' : ''}</p></div>`).join('')}</details>` : ''}` : '';
  return `<div class="cols"><section>
    <div class="card"><div class="sechead"><h2 class="sec">Chiedi ai documenti</h2></div>
      ${aiOn ? '' : '<p class="note">Senza AI puoi comunque cercare parole nei documenti preparati. Per le risposte in italiano scegli un fornitore in Impostazioni → AI (se l’hai già configurato in The Ledger lo uso da lì).</p>'}
      <textarea class="q" data-in="ask-q" rows="3" placeholder="${aiOn ? 'Es. come è cambiato il margine lordo e perché?' : 'Parole da cercare, es. backlog, impairment'}">${esc(st.q)}</textarea>
      ${aiOn ? `<div class="chips presets">${presets.map((p) => `<button class="chip sm" data-act="preset" data-q="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
      <div class="actions"><button class="btn" data-act="ask">${aiOn ? 'Chiedi' : 'Cerca'}</button><span class="note">${Object.values(st.sel).filter(Boolean).length} documenti scelti${aiOn ? ` · ${esc(PROVIDERS[aiCfg.provider].label)}${aiCfg.from === 'ledger' ? ' (da The Ledger)' : ''}` : ''}</span></div>
      ${res}</div>
  </section><section class="side-col">
    <div class="card"><div class="sechead"><h2 class="sec">Documenti</h2></div>
      <p class="note">"Prepara" scarica il testo del 10-K su questo dispositivo, per leggerlo e fargli domande. "Apri" mostra l'originale sul sito della SEC.</p>
      <div class="list">${rows || '<p class="note">Nessun documento.</p>'}</div>
      <div class="sp"></div><label class="btn light block">Carica una relazione in PDF<input type="file" accept="application/pdf" data-ch="pdf" hidden></label>
      <p class="note">Per società non americane o anni prima del 2009: scarica la relazione annuale dal sito dell'azienda e caricala qui. Il testo resta su questo dispositivo.</p></div>
  </section></div>`;
}

async function loadDocsReady(co) {
  const keys = await app.store.kvKeys();
  const out = {};
  for (const k of keys) if (typeof k === 'string' && k.startsWith(`doc:${co.ticker}:`)) { const d = await app.store.getKV(k); out[k.slice(`doc:${co.ticker}:`.length)] = d && d.chunks ? d.chunks.length : 0; }
  app.docsReady = out; app.docsReadyFor = co.ticker;
}

// Testo di un documento su questo dispositivo (scarica il 10-K se serve). Restituisce { title, form, fy, chunks, sections }.
async function ensureDoc(co, id) {
  const key = `doc:${co.ticker}:${id}`;
  let d = await app.store.getKV(key);
  if (id.startsWith('sec:') && (!d || !d.sections)) {
    const acc = id.slice(4); const f = (co.filings || []).find((x) => x.acc === acc); if (!f) throw new Error('Deposito non trovato');
    setBusy(`Scarico il testo del ${f.form} ${f.fy}…`);
    const html = await app.sync.secFetch(`${SEC.accPath(co.cik, f.acc)}/${f.doc}`, 'text');
    setBusy(`Preparo il testo del ${f.form} ${f.fy}…`);
    await new Promise((r) => setTimeout(r, 30));
    const text = SEC.htmlToText(html);
    d = { title: `${f.form} ${f.fy}`, form: f.form, fy: f.fy, chunks: SEC.textToChunks(text.split('\n')), sections: SEC.splitItems(text), t: Date.now() };
    await app.store.setKV(key, d);
    if (app.docsReadyFor === co.ticker) app.docsReady[id] = d.chunks.length;
  }
  if (!d) throw new Error('Il testo di questo documento non è su questo dispositivo: ricarica il PDF nella scheda Documenti.');
  return d;
}

async function prepDoc(co, id) {
  try {
    const d = await ensureDoc(co, id);
    await loadDocsReady(co);
    app.ask[co.ticker].sel[id] = true;
    toast(`${d.title} pronto: ${d.chunks.length} passaggi`);
  } catch (e) { toast(e.message, 6000); } finally { setBusy(null); render(); }
}

async function doAsk(co) {
  const st = app.ask[co.ticker]; const q = (st.q || '').trim();
  if (!q) return toast('Scrivi una domanda');
  const ids = Object.keys(st.sel).filter((k) => st.sel[k]);
  if (!ids.length) return toast('Scegli almeno un documento preparato');
  const docs = [];
  for (const id of ids) { const d = await app.store.getKV(`doc:${co.ticker}:${id}`); if (d) docs.push(d); }
  const cfg = loadAIConfig();
  try {
    if (aiReady(cfg)) {
      setBusy('Cerco nei documenti e chiedo all’AI…');
      const r = await ask(cfg, docs, q, co.name || co.ticker);
      st.res = { html: mdLite(r.answer), hits: r.hits };
    } else {
      const pool = docs.flatMap((d) => d.chunks.map((c) => ({ ...c, doc: d.title })));
      const hits = search(pool, [q], 10);
      st.res = { html: hits.length ? `<p>${hits.length} passaggi trovati: li trovi qui sotto.</p>` : '<p>Nessun passaggio trovato.</p>', hits };
    }
  } catch (e) { st.res = { html: `<p class="err">${esc(e.message)}</p>`, hits: [] }; }
  finally { setBusy(null); render(); }
}
function mdLite(src) {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[NUOVO\]/g, '<span class="newtag">nuovo</span>');
  const out = []; let list = null, para = [];
  const flushP = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } };
  const flushL = () => { if (list) { out.push(`<ul>${list.map((x) => `<li class="${x.sub ? 'sub' : ''}">${inline(x.t)}</li>`).join('')}</ul>`); list = null; } };
  for (const raw of String(src || '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) { flushP(); flushL(); continue; }
    const h = line.match(/^\s*#{1,4}\s+(.*)$/);
    if (h) { flushP(); flushL(); out.push(`<h4>${inline(h[1])}</h4>`); continue; }
    const li = line.match(/^(\s*)[-•*]\s+(.*)$/) || line.match(/^(\s*)\d+[.)]\s+(.*)$/);
    if (li) { flushP(); (list ||= []).push({ t: li[2], sub: li[1].length >= 2 }); continue; }
    flushL(); para.push(line.trim());
  }
  flushP(); flushL();
  return out.join('');
}

// ---------------- Relazione annuale (per esercizio, in italiano) ----------------
function reportYears(co) {
  const fys = new Map();
  for (const f of co.filings || []) if (f.fy && /^(10-K|20-F|40-F|10-KT)$/.test(f.form) && !fys.has(f.fy)) fys.set(f.fy, { fy: f.fy, id: `sec:${f.acc}`, label: `${f.form} depositato il ${dIt(f.filed)}`, f });
  for (const d of co.docs || []) if (d.fy && !fys.has(d.fy)) fys.set(d.fy, { fy: d.fy, id: d.id, label: `PDF: ${d.title}`, pdf: d });
  return [...fys.values()].sort((a, b) => b.fy - a.fy);
}
const repOf = (co, fy) => app.st.rep.get(`${co.ticker}:${fy}`) || { ticker: co.ticker, fy, sections: {} };

function reportView(c) {
  const { co } = c;
  const yrs = reportYears(co);
  if (!yrs.length) return `<div class="card"><p class="note">Non ci sono ancora 10-K per questo titolo. Tocca ↻ in alto (o il pulsante qui sotto) per scaricare dalla SEC l'elenco dei bilanci depositati. Per la relazione annuale serve un 10-K oppure una relazione annuale in PDF caricata nella scheda Documenti, indicando l'esercizio.</p>${co.cik ? '<button class="btn" data-act="sec">Scarica dalla SEC</button>' : ''}</div>`;
  const sel = (app.ui.repFy || {})[co.ticker] && yrs.find((y) => y.fy === app.ui.repFy[co.ticker]) ? yrs.find((y) => y.fy === app.ui.repFy[co.ticker]) : yrs[0];
  const rep = repOf(co, sel.fy);
  const cfg = loadAIConfig(); const aiOn = aiReady(cfg);
  const done = SECTIONS.filter((s) => rep.sections[s.id]).length;
  const totalDone = yrs.reduce((a, y) => a + SECTIONS.filter((s) => repOf(co, y.fy).sections[s.id]).length, 0);
  const chips = `<div class="chips yearchips">${yrs.map((y) => { const n = SECTIONS.filter((s) => repOf(co, y.fy).sections[s.id]).length; return `<button class="chip ${y.fy === sel.fy ? 'on' : ''}" data-act="rep-fy" data-v="${y.fy}">${y.fy}${n ? `<small>${n}/${SECTIONS.length}</small>` : ''}</button>`; }).join('')}</div>`;
  const head = (app.repError ? `<div class="card connect"><h2 class="sec">Generazione non riuscita</h2><p class="err">${esc(app.repError)}</p><p class="note">Controlla in Impostazioni → AI con "Prova l'AI". Se l'errore riguarda il testo del 10-K, verifica la funzione SEC.</p></div>` : '') + `<div class="card"><div class="sechead"><h2 class="sec">Esercizio ${sel.fy}</h2><span class="note">${done}/${SECTIONS.length} sezioni</span></div>${chips}
    <p class="note">Fonte: ${esc(sel.label)}. ${sel.f ? `<a target="_blank" rel="noopener" href="${SEC.viewerUrl(co.cik, sel.f)}">Apri l'originale ↗</a>` : ''}</p>
    <div class="bridge"><h3 class="cap3">Con il tuo abbonamento Claude o ChatGPT</h3>
      <div class="actions"><button class="btn" data-act="br-prep" data-s="all">Prepara il file del ${sel.fy}</button><label class="btn light">Importa i file di risposta<input type="file" multiple accept=".md,.markdown,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-ch="br-import" hidden></label><button class="btn light" data-act="br-paste" data-s="all">Incolla il testo</button></div>
      <div class="actions"><label class="field inline">Più anni per file<select id="br-n">${[2, 3, 4, 5].map((k) => `<option ${k === (app.packs ? app.packs.n : 3) ? 'selected' : ''}>${k}</option>`).join('')}</select></label><button class="btn light" data-act="br-multi">Prepara i file per tutti gli anni</button></div>
      <p class="note">1) Scarica il file e allegalo in una nuova chat di Claude o ChatGPT. 2) Ti restituiscono un file "…-relazione.md". 3) Importalo qui: puoi importare più anni (e più titoli) insieme, l'app riconosce da sola titolo ed esercizio. Lingua delle sintesi: <strong>${getLang() === 'en' ? 'inglese' : 'italiano'}</strong> (si cambia in Impostazioni → AI).</p></div>
    ${aiOn ? `<div class="bridge"><h3 class="cap3">In automatico (API ${esc(PROVIDERS[cfg.provider].label)})</h3><div class="actions">${done < SECTIONS.length ? `<button class="btn light" data-act="rep-year">Genera le sezioni mancanti del ${sel.fy}</button>` : ''}${yrs.length * SECTIONS.length - totalDone > 0 ? `<button class="btn light" data-act="rep-all">Genera per tutti gli anni (${yrs.length * SECTIONS.length - totalDone} sezioni)</button>` : ''}</div></div>` : ''}
    <p class="note">Ogni sezione si basa solo sul bilancio di quell'anno. Sotto ogni sezione puoi leggere il testo originale.</p></div>`;
  const cards = SECTIONS.map((s) => {
    const x = rep.sections[s.id];
    const extra = s.id === 'extra' ? oneOffTable(c, sel.fy) : '';
    return `<div class="card report"><div class="sechead"><h2 class="sec">${s.it}</h2><span class="chips"><button class="chip sm" data-act="br-prep" data-s="${s.id}">${x ? 'Rifai' : 'Prepara'} con abbonamento</button>${aiOn ? `<button class="chip sm" data-act="rep-gen" data-s="${s.id}">${x ? 'Rigenera' : 'Genera'} (API)</button>` : ''}</span></div>
      ${extra}
      ${x ? `<div class="md">${mdLite(x.md)}</div>
        ${x.more ? `<details class="readmore" ${app.openMore && app.openMore[`${sel.fy}:${s.id}`] ? 'open' : ''} data-more="${sel.fy}:${s.id}"><summary>Leggi di più</summary><div class="md">${mdLite(x.more)}</div><button class="linkbtn small" data-act="more-close" data-k="${sel.fy}:${s.id}">Chiudi l'approfondimento</button></details>` : `<p class="note">Questa sezione è stata generata con la versione precedente, senza approfondimento: tocca Rigenera per averlo.</p>`}
        <div class="repfoot"><span class="note">Scritto il ${dIt(x.at.slice(0, 10))} con ${esc(x.model)} · fonte: ${esc(x.src)}</span>
          <span>${x.full || aiOn ? `<button class="chip sm" data-act="rep-full" data-s="${s.id}">${x.full ? 'Leggi la traduzione integrale' : 'Traduzione integrale'}</button> ` : ''}<button class="chip sm" data-act="rep-src" data-s="${s.id}">Leggi l'originale</button></span></div>`
        : `<p class="note">${s.id === 'extra' ? 'Qui sotto il commento del bilancio sulle voci straordinarie: ' : ''}Non ancora scritta. <button class="linkbtn small" data-act="rep-src" data-s="${s.id}">Leggi l'originale</button></p>`}</div>`;
  }).join('');
  return head + cards;
}

function oneOffTable(c, fy) {
  const { co, A } = c;
  const ys = A.years.filter((y) => y <= fy).slice(-6).reverse();
  if (!ys.length) return '';
  const rows = SEC.ONE_OFF.filter((o) => ys.some((y) => co.years[y] && co.years[y].x && ok(co.years[y].x[o.c])));
  const unusual = ys.some((y) => A.vals[y] && ok(A.vals[y].unusual));
  if (!rows.length && !unusual) return `<p class="note">Nei dati XBRL di questi anni non risultano voci straordinarie riconoscibili (svalutazioni, ristrutturazioni, plusvalenze, contenziosi, attività cessate).</p>`;
  const t = c.A.o.taxRate;
  const eff = (y) => {
    let pre = 0, net = 0, any = false;
    for (const o of rows) { const v = co.years[y] && co.years[y].x ? co.years[y].x[o.c] : null; if (!ok(v)) continue; any = true; if (o.net) net += v * o.eff; else pre += v * o.eff; }
    if (!rows.length && unusual && ok(A.vals[y] && A.vals[y].unusual)) { pre -= A.vals[y].unusual; any = true; }
    return any ? { pre, net, after: pre * (1 - t) + net } : null;
  };
  return `<div class="scroll sticky1"><table class="full stmt"><thead><tr><th>${esc(co.cur || '')} mln</th>${ys.map((y) => `<th class="${y === fy ? 'selcol' : ''}">${y}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((o) => `<tr><td>${esc(o.it)}</td>${ys.map((y) => { const v = co.years[y] && co.years[y].x ? co.years[y].x[o.c] : null; return `<td class="${y === fy ? 'selcol' : ''}">${ok(v) ? fNum(v) : ''}</td>`; }).join('')}</tr>`).join('')}
    ${!rows.length && unusual ? `<tr><td>Oneri (proventi) straordinari</td>${ys.map((y) => `<td>${fNum(A.vals[y] && A.vals[y].unusual)}</td>`).join('')}</tr>` : ''}
    <tr class="sum"><td>Effetto sull'utile netto (stima)</td>${ys.map((y) => { const e = eff(y); return `<td class="${e ? sign(e.after) : ''}">${e ? fNum(e.after) : ''}</td>`; }).join('')}</tr>
    <tr><td>Utile netto riportato</td>${ys.map((y) => `<td>${fNum(metric(A, 'netIncome', y))}</td>`).join('')}</tr>
    <tr><td>Peso sull'utile netto</td>${ys.map((y) => { const e = eff(y), ni = metric(A, 'netIncome', y); return `<td>${e && ni ? fPct(e.after / ni) : ''}</td>`; }).join('')}</tr>
    <tr class="sum"><td>Utile netto senza voci straordinarie (stima)</td>${ys.map((y) => { const e = eff(y), ni = metric(A, 'netIncome', y); return `<td>${e && ok(ni) ? fNum(ni - e.after) : ''}</td>`; }).join('')}</tr>
    </tbody></table></div>
    <p class="note">Dai dati XBRL depositati: oneri e proventi come pubblicati. L'effetto sull'utile è una stima: imposte al ${fPct(t, 0)} sulle voci lorde, attività cessate già al netto. Alcune voci possono essere comprese in altre (es. svalutazioni dentro le ristrutturazioni): controlla con il commento qui sotto.</p>`;
}

async function genSections(co, list) {
  const cfg = loadAIConfig();
  if (!aiReady(cfg)) return toast('Scegli prima un fornitore di AI (Impostazioni → AI)', 5000);
  app.batch = { stop: false }; app.repError = null;
  let n = 0, errors = 0;
  try {
    for (const [fy, secId] of list) {
      if (app.batch.stop) break;
      const y = reportYears(co).find((x) => x.fy === fy); if (!y) continue;
      const sec = SECTIONS.find((s) => s.id === secId);
      n++;
      try {
        const doc = await ensureDoc(co, y.id);
        doc.fy = fy; doc.form = doc.form || (y.pdf ? 'relazione annuale' : '');
        const prev = repOf(co, fy - 1).sections.risks;
        const res = await generateSection(cfg, secId, doc, co.name || co.ticker, prev && prev.md, (i, k) => setBusy(`${co.ticker} ${fy} · ${sec.it}${k > 1 ? ` (parte ${i}/${k})` : ''} — ${n}/${list.length}`));
        const rep = repOf(co, fy);
        rep.sections = { ...rep.sections, [secId]: res }; rep.src = y.label; rep.docId = y.id;
        app.st.rep.set(`${co.ticker}:${fy}`, rep);
        await app.store.put(`rep:${co.ticker}:${fy}`, rep);
        render();
      } catch (e) {
        errors++; console.error(e);
        app.repError = `${fy} · ${sec.it}: ${e.message}`;
        toast(`${fy} · ${sec.it}: ${e.message}`, 7000);
        if (/401|403|invalid.*key|api key|quota|credit|billing/i.test(e.message)) break;
      }
    }
  } finally {
    const stopped = app.batch && app.batch.stop; app.batch = null; setBusy(null); scheduleSync(); render();
    if (!errors) toast(stopped ? 'Interrotto' : `Sezioni generate: ${n}`);
  }
}

function sourceModal(co, fy, secId, doc) {
  const s = SECTIONS.find((x) => x.id === secId);
  const parts = doc ? sourceFor(doc, secId) : [];
  const para = (t) => t.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => (/^item\s+\d+[a-c]?\b/i.test(l) && l.length < 140 ? `<h4>${esc(l)}</h4>` : l.length < 90 && !/[.:;,]$/.test(l) && /^[A-Z0-9]/.test(l) ? `<p class="subh">${esc(l)}</p>` : `<p>${esc(l)}</p>`)).join('');
  return `<div class="mhead"><h2 class="sec">${esc(s.it)} ${fy} · testo originale</h2><button class="iconbtn" data-act="close" aria-label="Chiudi">✕</button></div>
    ${parts.length ? `<p class="note">Testo del bilancio così come depositato. Per cercare una parola usa Cerca nella pagina del browser (⌘F su Mac; Condividi → Trova nella pagina su iPhone).</p>` + parts.map((p) => `<h3 class="cap3">${esc(p.name)}${p.retrieval ? '' : ''}</h3><div class="reader">${para(p.text)}</div>`).join('') : '<p class="note">Il testo non è ancora su questo dispositivo. Tocca "Prepara con abbonamento" (o Genera) una volta: l\'app lo scarica dalla SEC.</p>'}`;
}

function packsModal(co) {
  const P = app.packs;
  return `<div class="mhead"><h2 class="sec">${esc(co.ticker)} · file con più esercizi</h2><button class="iconbtn" data-act="close" aria-label="Chiudi">✕</button></div>
    <ol class="steps"><li><strong>Scarica un file</strong> (${P.n} esercizi ciascuno; la prima volta l'app scarica i 10-K dalla SEC, ci vuole qualche secondo).</li>
      <li><strong>Allegalo in una nuova chat</strong> di <a href="https://claude.ai/new" target="_blank" rel="noopener">Claude ↗</a> o <a href="https://chatgpt.com/" target="_blank" rel="noopener">ChatGPT ↗</a> e invia. Lavorerà un esercizio alla volta: a ogni CONTINUA rispondi "continua".</li>
      <li><strong>Scarica i file "${esc(co.ticker)}-ANNO-relazione.md"</strong> che ti restituisce e importali tutti insieme <label class="chip">qui<input type="file" multiple accept=".md,.markdown,.txt,.docx" data-ch="br-import" hidden></label>. Se invece hai copiato il testo delle risposte, incollalo con "Incolla il testo": l'app riconosce gli esercizi.</li></ol>
    <div class="list">${P.items.map((p, i) => `<div class="row"><div class="w"><div class="t1">Esercizi ${p.years.map((y) => y.fy).join(', ')}</div><div class="t2">${p.done ? `scaricato · ${Math.round((p.chars || 0) / 1000).toLocaleString('it-IT')} mila caratteri` : 'da scaricare'}</div></div><button class="chip" data-act="pack-dl" data-i="${i}">${p.done ? 'Scarica di nuovo' : 'Scarica'}</button></div>`).join('')}</div>
    <p class="note">Con molti esercizi per file la chat potrebbe non leggerli tutti per intero: 3 è un buon compromesso. Ogni esercizio porta Business, Risk Factors, MD&A e le note sulle voci straordinarie, accorciati se molto lunghi.</p>`;
}

// Importa una risposta (file o testo) che può contenere uno o più esercizi, anche di titoli diversi.
async function importAnswer(txt, name, co) {
  const done = [], skipped = [];
  let parts = splitByHeader(txt);
  if (!parts.length) {
    if (co && app.bridge) parts = [{ ticker: co.ticker, fy: app.bridge.fy, text: txt, ids: app.bridge.ids }];
    else { skipped.push(`${name} (manca la riga "=== THE ANALYST · TITOLO · ANNO ===")`); return { done, skipped }; }
  }
  for (const pt of parts) {
    const target = app.st.co.get(pt.ticker);
    if (!target) { skipped.push(`${name}: ${pt.ticker} ${pt.fy} (titolo non presente nell'app)`); continue; }
    const got = parseBridge(pt.text, pt.ids || SECTIONS.map((x) => x.id));
    const ids = Object.keys(got);
    if (!ids.length) { skipped.push(`${name}: ${pt.ticker} ${pt.fy} (nessuna sezione trovata)`); continue; }
    const rep = repOf(target, pt.fy);
    const y = reportYears(target).find((x) => x.fy === pt.fy);
    for (const k of ids) {
      const prevSec = rep.sections[k];
      // Se un esercizio arriva in due pezzi, l'approfondimento si unisce invece di sostituirsi.
      const merged = prevSec && prevSec.model === 'Abbonamento (file importato)' && prevSec.at && Date.now() - Date.parse(prevSec.at) < 3600000 && !got[k].md ? { ...prevSec, more: [prevSec.more, got[k].more].filter(Boolean).join('\n\n') } : null;
      rep.sections = { ...rep.sections, [k]: merged || { md: got[k].md, more: got[k].more, at: new Date().toISOString(), model: 'Abbonamento (file importato)', src: y ? y.label : name, lang: getLang() } };
    }
    app.st.rep.set(`${target.ticker}:${pt.fy}`, rep); await app.store.put(`rep:${target.ticker}:${pt.fy}`, rep);
    done.push(`${target.ticker} ${pt.fy}: ${ids.length} sezioni`);
  }
  return { done, skipped };
}

function bridgeModal(co) {
  const b = app.bridge;
  const one = b.ids.length === 1 ? SECTIONS.find((x) => x.id === b.ids[0]).it : `${b.ids.length} sezioni`;
  const kb = Math.round(b.chars / 1000);
  return `<div class="mhead"><h2 class="sec">${esc(co.ticker)} ${b.fy} · ${esc(one)} con il tuo abbonamento</h2><button class="iconbtn" data-act="close" aria-label="Chiudi">✕</button></div>
    ${b.text ? `<ol class="steps">
      <li><strong>Prendi il testo</strong> (circa ${kb.toLocaleString('it-IT')} mila caratteri, ~${Math.max(1, Math.round(b.chars / 3500))} pagine): <span class="chips"><button class="chip" data-act="br-file">Scarica il file</button><button class="chip" data-act="br-copy">Copia</button></span></li>
      <li><strong>Apri una nuova chat</strong> e allega il file (o incolla il testo), poi invia: <span class="chips"><a class="chip" href="https://claude.ai/new" target="_blank" rel="noopener">Claude ↗</a><a class="chip" href="https://chatgpt.com/" target="_blank" rel="noopener">ChatGPT ↗</a></span></li>
      <li><strong>Riporta il risultato nell'app</strong>: scarica il file "${esc(co.ticker)}-${b.fy}-relazione.md" che ti restituiscono e importalo <label class="chip">qui<input type="file" multiple accept=".md,.markdown,.txt,.docx" data-ch="br-import" hidden></label>, oppure copia la risposta e incollala sotto. Se si ferma con CONTINUA, scrivi "continua" e prendi anche il seguito.</li></ol>
      <p class="note">Consiglio: con testi così lunghi è meglio allegare il file che incollare. Claude li legge per intero; con ChatGPT usa un modello con contesto ampio.</p>` : '<p class="note">Incolla qui la risposta di Claude o ChatGPT per l\'esercizio scelto.</p>'}
    <label class="field">Risposta di Claude o ChatGPT<textarea id="br-answer" rows="8" placeholder="Incolla qui tutta la risposta, compresi i separatori === SEZIONE: … ==="></textarea></label>
    <label class="field">Con quale servizio?<select id="br-who"><option>Claude (abbonamento)</option><option>ChatGPT (abbonamento)</option><option>Altro</option></select></label>
    <div class="actions"><button class="btn" data-act="br-save">Salva nelle sezioni</button><button class="btn light" data-act="close">Chiudi</button></div>`;
}

function fullModal(co, fy, secId, full) {
  const s = SECTIONS.find((x) => x.id === secId);
  return `<div class="mhead"><h2 class="sec">${esc(s.it)} ${fy} · traduzione integrale</h2><button class="iconbtn" data-act="close" aria-label="Chiudi">✕</button></div>
    <p class="note">Tradotto il ${dIt(full.at.slice(0, 10))} con ${esc(full.model)} · fonte: ${esc(full.src)}. <button class="linkbtn small" data-act="rep-full-redo" data-s="${secId}">Rifai la traduzione</button></p>
    <div class="md full">${mdLite(full.text)}</div>`;
}

// ---------------- Archivio delle valutazioni ----------------
function snapshotOf(c) {
  const { co, iv, mkt, vp, from, to, ck } = c;
  return {
    id: Date.now().toString(36), at: today(), price: mkt.price ?? null, cur: co.cur, shares: mkt.shares ?? null, marketCap: mkt.marketCap ?? null,
    iv: iv && ok(iv.weighted) ? iv.weighted : null, perShare: iv && ok(iv.perShare) ? iv.perShare : null, mos: iv && ok(iv.mos) ? iv.mos : null,
    oe: iv ? iv.oe : null, oeSource: vp.oeSource, rate: iv ? iv.rate : null, rateKind: vp.rateKind, scenarios: JSON.parse(JSON.stringify(vp.scenarios)),
    window: { from, to }, score: ck ? ck.score : null, of: ck ? ck.of : null, years: c.A.years.length ? [c.A.years[0], c.A.years[c.A.years.length - 1]] : null, note: '',
  };
}
function snapshotsCard(c) {
  const sn = (c.co.snapshots || []).slice().reverse();
  return `<div class="card"><div class="sechead"><h2 class="sec">Valutazioni salvate</h2><button class="chip sm" data-act="snap">Salva questa valutazione</button></div>
    ${sn.length ? `<div class="scroll"><table class="full"><thead><tr><th>Data</th><th>Prezzo</th><th>Valore/azione</th><th>Margine</th><th>OE</th><th>Tasso</th><th>Periodo</th><th>Checklist</th><th></th></tr></thead><tbody>
    ${sn.map((s) => `<tr><td>${dIt(s.at)}</td><td>${fPs(s.price)}</td><td>${fPs(s.perShare)}</td><td class="${sign(s.mos)}">${fPct(s.mos)}</td><td>${fM(s.oe)}</td><td>${fPct(s.rate, 2)}</td><td>${s.window ? `${s.window.from}–${s.window.to}` : ''}</td><td>${s.score != null ? `${s.score}/${s.of}` : ''}</td><td><button class="linkbtn small" data-act="snap-note" data-id="${s.id}">${s.note ? 'nota' : '+ nota'}</button> <button class="linkbtn small" data-act="snap-del" data-id="${s.id}">elimina</button></td></tr>${s.note ? `<tr class="noterow"><td colspan="9">${esc(s.note)}</td></tr>` : ''}`).join('')}</tbody></table></div>`
    : '<p class="note">Salva la valutazione quando la ritieni definitiva: resta con data, prezzo, parametri e scenari, anche se poi cambi i dati.</p>'}</div>`;
}
function exportCard(c) {
  return `<div class="card"><div class="sechead"><h2 class="sec">Esporta e conserva</h2></div>
    <div class="actions"><button class="btn light" data-act="x-xlsx">Excel / Numbers (.xlsx)</button><button class="btn light" data-act="x-csv">Bilanci in CSV</button><button class="btn light" data-act="x-json">File completo del titolo</button></div>
    <p class="note">Il file Excel ha un foglio per ogni prospetto, incidenze, indici, checklist, valutazione, valutazioni salvate, voci straordinarie, prospetti come depositati e relazioni annuali. Il file completo (JSON) contiene tutto e si reimporta anche fra anni da Impostazioni → Backup: i dati vengono <strong>uniti</strong> a quelli presenti (gli anni nuovi si aggiungono, nulla viene cancellato).</p></div>`;
}

// ---------------- Prezzi ----------------
function pricesView(c) {
  const { co, A, from, to } = c;
  const s = app.pxCache && app.pxCache.t === co.ticker ? app.pxCache.s : null;
  if (!s) { M.cachedMonthly(app.store, co.ticker).then((x) => { app.pxCache = { t: co.ticker, s: x || [] }; render(); }); return '<div class="card"><p class="note">Carico…</p></div>'; }
  if (!s.length) return `<div class="card"><p class="note">Nessuno storico dei prezzi. Serve la chiave gratuita di Alpha Vantage (Impostazioni → Prezzi), poi tocca ↻.</p></div>`;
  const fyStart = co.years[from] && co.years[from].end ? co.years[from].end : `${from}-12-31`;
  const pts = s.filter((x) => x[0] >= fyStart.slice(0, 7));
  const p0 = pts[0], p1 = pts[pts.length - 1];
  const yrs = p0 && p1 ? (Date.parse(p1[0]) - Date.parse(p0[0])) / (365.25 * 86400000) : 0;
  const cg = yrs > 0 ? Math.pow(p1[1] / p0[1], 1 / yrs) - 1 : null;
  const tr = yrs > 0 ? Math.pow(p1[2] / p0[2], 1 / yrs) - 1 : null;
  const chart = pts.length > 1 ? lineChart({ xs: pts.map((x) => x[0]), series: [{ name: 'Prezzo', values: pts.map((x) => x[1]), color: PALETTE[0], area: true }], yfmt: (v) => fPs(v), xfmt: (d) => d.slice(0, 4), capfmt: (i) => `<strong>${dIt(pts[i][0])}</strong> · ${fPs(pts[i][1])} ${esc(co.cur || '')}`, label: 'Prezzo mensile' }) : '';
  const ys = windowYears(A, from, to).slice().reverse();
  return `<div class="card"><div class="sechead"><h2 class="sec">Prezzo dal ${dIt(p0[0])}</h2></div>${chart}
    <div class="kv"><span>Crescita annua del prezzo</span><strong class="${sign(cg)}">${fPct(cg)}</strong></div>
    <div class="kv"><span>Rendimento totale annuo (con dividendi reinvestiti)</span><strong class="${sign(tr)}">${fPct(tr)}</strong></div>
    <p class="note">Fonte Alpha Vantage, chiusure mensili. Il rendimento totale usa i prezzi rettificati per dividendi e frazionamenti.</p></div>
    <div class="card"><div class="scroll"><table class="full"><thead><tr><th>Esercizio</th><th>Chiusura</th><th>Prezzo a fine esercizio</th><th>Prezzo medio</th><th>P/E</th><th>Capitalizzazione</th></tr></thead><tbody>
    ${ys.map((y) => `<tr><td>${y}</td><td>${dIt(co.years[y] && co.years[y].end)}</td><td>${fPs(metric(A, 'priceEnd', y))}</td><td>${fPs(metric(A, 'priceAvg', y))}</td><td>${cellBy('x', metric(A, 'peEnd', y))}</td><td>${fM(metric(A, 'marketCap', y))}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">Prezzi non rettificati, come nei bilanci di quegli anni. Se c'è stato un frazionamento, controlla che EPS e prezzo siano sulla stessa base; puoi correggerli nella scheda Riclassificati → Dati di mercato.</p></div>`;
}

// ---------------- Confronto ----------------
const CMP_METRICS = [['revenue', 'Ricavi', 'm'], ['netIncome', 'Utile netto', 'm'], ['eps', 'EPS', 'ps'], ['oeEst', 'Owner earnings stimati', 'm'], ['roe', 'ROE', 'pct'], ['roic', 'ROIC', 'pct'], ['ros', 'ROS', 'pct'], ['grossMargin', 'Margine lordo', 'pct'], ['currentRatio', 'Current ratio', 'x'], ['grahamRatio', 'Graham ratio', 'x'], ['liabToEquity', 'Passività / patrimonio', 'x'], ['payout', 'Payout', 'pct'], ['tbvps', 'Patrimonio tangibile per azione', 'ps'], ['peEnd', 'P/E a fine esercizio', 'x'], ['revGrowth', 'Crescita dei ricavi', 'pct']];

function compareView() {
  const cos = [...app.st.co.values()].filter((co) => sortedYears(co).length).sort((a, b) => a.ticker.localeCompare(b.ticker));
  const sel = (app.ui.cmp || cos.slice(0, 3).map((c) => c.ticker)).filter((t) => app.st.co.get(t));
  const metricId = app.ui.cmpM || 'roe';
  const mm = CMP_METRICS.find((m) => m[0] === metricId) || CMP_METRICS[4];
  const norm = !!app.ui.cmpNorm;
  const C = sel.map((t) => ctx(app.st.co.get(t)));
  const allY = [...new Set(C.flatMap((c) => c.A.years))].sort((a, b) => a - b);
  const nY = app.ui.cmpN || 10;
  const last = allY[allY.length - 1];
  const ys = allY.filter((y) => y > last - nY);
  const chips = cos.map((co) => `<button class="chip ${sel.includes(co.ticker) ? 'on' : ''}" data-act="cmp-t" data-v="${co.ticker}">${esc(co.ticker)}</button>`).join('');
  let chart = '<p class="note">Scegli almeno un titolo.</p>';
  if (C.length && ys.length > 1) {
    const series = C.map((c, i) => {
      let vals = ys.map((y) => metric(c.A, mm[0], y));
      if (norm && mm[2] !== 'pct' && mm[2] !== 'x') { const b = vals.find(ok); vals = vals.map((v) => (ok(v) && b ? (v / b) * 100 : null)); }
      return { name: c.co.ticker, values: vals, color: PALETTE[i % PALETTE.length] };
    });
    const fmt = norm && mm[2] !== 'pct' && mm[2] !== 'x' ? (v) => nf(0).format(v) : (v) => fmtBy(mm[2], v);
    chart = lineChart({ xs: ys.map((y) => `${y}-06-30`), series, yfmt: fmt, xfmt: (d) => d.slice(0, 4), capfmt: (i) => `<strong>${ys[i]}</strong> · ${series.map((s) => `${esc(s.name)} ${ok(s.values[i]) ? fmt(s.values[i]) : '—'}`).join(' · ')}`, label: mm[1] });
  }
  const rowsDef = [
    ['Esercizi disponibili', (c) => `${c.A.years.length} (${c.A.years[0]}–${c.A.years[c.A.years.length - 1]})`],
    ['Periodo usato', (c) => `${c.from}–${c.to}`],
    ['Ricavi ultimo esercizio', (c) => fM(metric(c.A, 'revenue', c.to))],
    ['CAGR ricavi', (c) => fPct(cagr(c.A, 'revenue', c.from, c.to))],
    ['CAGR EPS', (c) => fPct(cagr(c.A, 'eps', c.from, c.to))],
    ['CAGR owner earnings stimati', (c) => fPct(cagr(c.A, 'oeEst', c.from, c.to))],
    ['CAGR dividendo per azione', (c) => fPct(cagr(c.A, 'dps', c.from, c.to))],
    ['ROE medio', (c) => fPct(avg(c.A, 'roe', c.from, c.to))],
    ['ROIC medio', (c) => fPct(avg(c.A, 'roic', c.from, c.to))],
    ['ROS medio', (c) => fPct(avg(c.A, 'ros', c.from, c.to))],
    ['Margine lordo medio', (c) => fPct(avg(c.A, 'grossMargin', c.from, c.to))],
    ['PFN ultimo esercizio', (c) => fM(metric(c.A, 'nfp', c.to))],
    ['Graham ratio', (c) => cellBy('x', metric(c.A, 'grahamRatio', c.to))],
    ['Passività / patrimonio', (c) => cellBy('x', metric(c.A, 'liabToEquity', c.to))],
    ['P/E attuale (EPS ultimo)', (c) => { const e = metric(c.A, 'eps', c.to); return e > 0 && ok(c.mkt.price) ? fX(c.mkt.price / e) : '—'; }],
    ['P/BV attuale', (c) => { const b = metric(c.A, 'bvps', c.to); return ok(b) && ok(c.mkt.price) ? fX(c.mkt.price / b) : '—'; }],
    ['Valore intrinseco per azione', (c) => (c.iv && ok(c.iv.perShare) ? fPs(c.iv.perShare) : '—')],
    ['Prezzo', (c) => fPs(c.mkt.price)],
    ['Margine di sicurezza', (c) => (c.iv && ok(c.iv.mos) ? `<span class="${sign(c.iv.mos)}">${fPct(c.iv.mos)}</span>` : '—')],
    ['Checklist', (c) => (c.ck ? `${c.ck.score}/${c.ck.of}` : '—')],
  ];
  const table = C.length ? `<div class="scroll sticky1"><table class="full cmp"><thead><tr><th></th>${C.map((c) => `<th><a href="#/c/${encodeURIComponent(c.co.ticker)}">${esc(c.co.ticker)}</a></th>`).join('')}</tr></thead><tbody>${rowsDef.map(([l, f]) => `<tr><td>${l}</td>${C.map((c) => `<td>${f(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="note">Ogni titolo usa il periodo scelto nella sua scheda. Valute di bilancio: ${C.map((c) => `${esc(c.co.ticker)} ${esc(c.co.cur || '—')}`).join(', ')}.</p>` : '';
  return hero(`<div class="top"><span class="brand">Confronto</span></div><div class="chips">${chips || '<span class="note">Nessun titolo con bilanci.</span>'}</div>`) +
    `<div class="pad wrap"><div class="card"><div class="toolbar"><label class="field inline">Indicatore<select data-ch="cmp-m">${CMP_METRICS.map(([id, l]) => `<option value="${id}" ${id === mm[0] ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="chips">${[5, 10, 15, 20].map((n) => `<button class="chip ${nY === n ? 'on' : ''}" data-act="cmp-n" data-v="${n}">${n} anni</button>`).join('')}${mm[2] !== 'pct' && mm[2] !== 'x' ? `<button class="chip ${norm ? 'on' : ''}" data-act="cmp-norm">Base 100</button>` : ''}</div></div>${chart}</div>
    <div class="card">${table}${C.length ? '<div class="actions"><button class="btn light" data-act="x-cmp">Esporta in Excel / Numbers</button></div>' : ''}</div></div>`;
}

// ---------------- Impostazioni ----------------
function settingsView() {
  const s = app.sync; const k = M.keys(); const ai = loadAIConfig(); const own = (() => { try { return JSON.parse(localStorage.getItem('ta.ai')) || {}; } catch { return {}; } })();
  return hero(`<div class="top"><span class="brand">Impostazioni</span></div>`) + `<div class="pad wrap"><div class="grid2">${securityCard()}
    <div class="card stack"><h2 class="sec">Database (Supabase)</h2>
      <p class="note">Lo stesso progetto di The Ledger: serve per sincronizzare iPhone e Mac e per scaricare i dati dalla SEC.</p>
      ${!s.cfg.url || !s.cfg.key ? `<p class="note"><strong>Dove trovare indirizzo e chiave:</strong> il modo più semplice è aprire The Ledger → impostazioni del database e copiare "URL del progetto" e "Chiave pubblica". In alternativa, nel sito di Supabase: progetto di The Ledger → Project Settings (l'ingranaggio) → API Keys / Data API, con "Project URL" e la chiave "publishable" (o "anon public"). Email e password sono quelle con cui accedi a The Ledger.</p>` : ''}
      <label class="field">Indirizzo del progetto<input id="s-url" value="${esc(s.cfg.url || '')}" placeholder="https://xxxx.supabase.co"></label>
      <label class="field">Chiave pubblica (anon / publishable)<input id="s-key" value="${esc(s.cfg.key || '')}"></label>
      ${s.loggedIn ? `<p class="note">Accesso come <strong>${esc(s.cfg.session.email || '')}</strong>${s.cfg.lastSync ? ` · ultima sincronizzazione ${new Date(s.cfg.lastSync).toLocaleString('it-IT')}` : ''}</p>
        <div class="actions"><button class="btn" data-act="sync">Sincronizza ora</button><button class="btn light" data-act="sec-check">Verifica funzione SEC</button><button class="btn light" data-act="logout">Esci</button></div>
        ${app.secCheck ? `<p class="${app.secCheck.ok ? 'note' : 'err'}">${esc(app.secCheck.msg)}</p>` : ''}`
      : `<label class="field">Email<input id="s-email" type="email" autocomplete="username" value="${esc(s.cfg.email || '')}"></label><label class="field">Password del database<input id="s-pw" type="password" autocomplete="current-password"></label>
        <button class="btn block" data-act="login">Accedi</button>`}</div>
    <div class="card stack"><h2 class="sec">Prezzi</h2>
      ${k.fromPortfolio ? '<p class="note">Uso le chiavi già inserite in The Portfolio.</p>' : ''}
      <label class="field">Chiave Finnhub (quotazione e capitalizzazione)<input id="k-fh" value="${esc((JSON.parse(localStorage.getItem('ta.keys') || '{}').finnhub) || '')}" placeholder="${k.finnhub ? 'da The Portfolio' : 'finnhub.io → Get free API key'}"></label>
      <label class="field">Chiave Alpha Vantage (storico prezzi, Treasury 30 anni)<input id="k-av" value="${esc((JSON.parse(localStorage.getItem('ta.keys') || '{}').alphavantage) || '')}" placeholder="${k.alphavantage ? 'da The Portfolio' : 'alphavantage.co → free API key'}"></label>
      <button class="btn light block" data-act="save-keys">Salva le chiavi</button></div>
    <div class="card stack"><h2 class="sec">AI per le domande ai documenti</h2>
      ${ai.from === 'ledger' && !own.provider ? `<p class="note">Uso le impostazioni di The Ledger (${esc(PROVIDERS[ai.provider].label)}). Puoi sceglierne altre solo per quest'app.</p>` : ''}
      <label class="field">Fornitore<select id="ai-p">${Object.entries(PROVIDERS).map(([id, p]) => `<option value="${id}" ${(own.provider || ai.provider) === id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>
      <label class="field">Chiave API<input id="ai-k" type="password" value="${esc(own.key || '')}" placeholder="${ai.from === 'ledger' ? 'da The Ledger' : ''}"></label>
      <label class="field">Modello (facoltativo)<input id="ai-m" value="${esc(own.model || '')}" placeholder="${esc((PROVIDERS[own.provider || ai.provider] || {}).model || '')}"></label>
      <label class="field">Indirizzo (solo "compatibile OpenAI")<input id="ai-b" value="${esc(own.base || '')}"></label>
      <label class="field">Lingua delle sintesi della relazione annuale<select data-ch="lang"><option value="it" ${getLang() === 'it' ? 'selected' : ''}>Italiano (tradotte dal bilancio)</option><option value="en" ${getLang() === 'en' ? 'selected' : ''}>Inglese (come il bilancio)</option></select></label>
      <p class="note">La chiave API serve solo per generare in automatico. Senza chiave puoi usare il tuo abbonamento Claude o ChatGPT dalla scheda Relazione annuale.</p>
      <div class="actions"><button class="btn light" data-act="save-ai">Salva</button><button class="btn light" data-act="ai-test">Prova l'AI</button>${own.provider ? '<button class="btn light" data-act="reset-ai">Torna a The Ledger</button>' : ''}</div>
      ${!aiReady(ai) && ai.provider !== 'none' ? '<p class="err">Manca la chiave API del fornitore scelto: senza chiave l\'app non può generare nulla.</p>' : ''}
      ${app.aiTest ? `<p class="${app.aiTest.ok ? 'note' : 'err'}">${esc(app.aiTest.msg)}</p>` : ''}
      <p class="note">Le domande mandano al fornitore solo i passaggi dei documenti pertinenti (pochi kB), non l'intero 10-K.</p></div>
    <div class="card stack"><h2 class="sec">Backup e importazione</h2>
      <button class="btn light block" data-act="export">Scarica il backup (JSON)</button>
      <label class="btn light block">Importa un backup o un file di titoli<input type="file" accept="application/json,.json" data-ch="import" hidden></label>
      <p class="note">Puoi importare un backup completo, il file di un singolo titolo o il file con Lennar e New York Times dei tuoi fogli Numbers. L'importazione unisce i dati: gli anni nuovi si aggiungono, quelli già presenti restano (vincono i valori inseriti a mano).</p>
      <button class="btn light block danger" data-act="wipe">Cancella tutto da questo dispositivo</button>
      <p class="note">Versione ${VERSION}.</p></div>
  </div></div>`;
}

// ---------------- Eventi ----------------
const curCo = () => { const r = route(); return r.name === 'c' ? app.st.co.get(r.ticker) : null; };
const pnum = (s) => { const v = parseNum(s); return v; };

async function onClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act; const co = curCo();
  if (a === 'close-bg') { if (e.target === el) closeModal(); return; }
  if (el.tagName === 'BUTTON' || el.dataset.act) e.preventDefault();
  try {
    switch (a) {
      case 'close': app.paste = null; closeModal(); break;
      case 'add-sec': await addFromSec(); break;
      case 'add-manual': {
        const t = ((document.getElementById('add-t2') || {}).value || (document.getElementById('add-t') || {}).value || '').trim().toUpperCase();
        if (!t) return toast('Scrivi il ticker');
        if (!app.st.co.get(t)) await saveCo({ ticker: t, name: document.getElementById('add-n').value.trim() || t, cur: (document.getElementById('add-c').value || 'USD').toUpperCase(), years: {}, created: Date.now() });
        location.hash = '#/c/' + t; break;
      }
      case 'refresh': if (co) { if (co.cik && app.sync.loggedIn) { try { await refreshSec(co); } catch (err) { toast(err.message, 6000); } } await refreshPrices(co, true); render(); } break;
      case 'sec': if (co) { try { await refreshSec(co); } catch (err) { toast(err.message, 6000); } finally { setBusy(null); render(); } } break;
      case 'win': { app.ui.win ||= {}; app.ui.win[co.ticker] = { from: +el.dataset.from, to: +el.dataset.to }; saveUI(); render(); break; }
      case 'st': app.ui.st = el.dataset.v; saveUI(); render(); break;
      case 'stmode': app.ui.stMode = el.dataset.v; saveUI(); render(); break;
      case 'delta': app.ui.delta = !app.ui.delta; saveUI(); render(); break;
      case 'cell': openModal(cellEditor(co, el.dataset.fy, el.dataset.f)); break;
      case 'cell-save': case 'cell-clear': {
        const fy = el.dataset.fy, fid = el.dataset.f; const y = co.years[fy] || { v: {}, man: {} }; y.man ||= {};
        if (y.ref) delete y.ref[fid];
        if (a === 'cell-clear') { delete y.man[fid]; delete y.v[fid]; toast('Valore tolto: al prossimo aggiornamento dalla SEC torna quello depositato'); }
        else { const raw = document.getElementById('cell-v').value.trim(); if (raw === '') { delete y.v[fid]; delete y.man[fid]; } else { const v = pnum(raw); if (v == null) return toast('Numero non valido'); y.v[fid] = v; y.man[fid] = true; } }
        co.years[fy] = y; await saveCo(co); closeModal(); break;
      }
      case 'year-menu': {
        const fy = el.dataset.fy; const y = co.years[fy];
        openModal(`<h2 class="sec">Esercizio ${fy}</h2><div class="kv"><span>Chiusura</span><span>${dIt(y.end)}</span></div><div class="kv"><span>Fonte</span><span>${esc(y.src || '—')}</span></div>${y.form ? `<div class="kv"><span>Deposito</span><span>${esc(y.form)} del ${dIt(y.filed)}</span></div>` : ''}
          <label class="field">Data di chiusura<input id="y-end" type="date" value="${esc(y.end || '')}"></label>
          <div class="actions"><button class="btn" data-act="year-save" data-fy="${fy}">Salva</button><button class="btn light danger" data-act="year-del" data-fy="${fy}">Elimina l'esercizio</button><button class="btn light" data-act="close">Chiudi</button></div>`);
        break;
      }
      case 'year-save': { const y = co.years[el.dataset.fy]; y.end = document.getElementById('y-end').value || y.end; await saveCo(co); closeModal(); break; }
      case 'year-del': if (confirm(`Eliminare l'esercizio ${el.dataset.fy}? Se arriva dalla SEC, tornerà al prossimo aggiornamento.`)) { delete co.years[el.dataset.fy]; await saveCo(co); closeModal(); } break;
      case 'add-year': {
        const fy = prompt('Esercizio da aggiungere (anno):', String(new Date().getFullYear() - 1)); if (!fy || !/^\d{4}$/.test(fy)) return;
        co.years[fy] ||= { v: {}, man: {}, end: `${fy}-12-31`, src: 'a mano' }; await saveCo(co); render(); break;
      }
      case 'paste': app.paste = null; openModal(pasteEditor(co)); break;
      case 'paste-go': await applyPaste(co); break;
      case 'del-co': if (confirm(`Eliminare ${co.ticker} e tutti i suoi dati?`)) { await app.store.remove('co:' + co.ticker); for (const f of filingsOf(co.ticker)) await app.store.remove(`ar:${co.ticker}:${f.acc}`); for (const k of [...app.st.rep.keys()].filter((k) => k.startsWith(co.ticker + ':'))) await app.store.remove('rep:' + k); await reload(); scheduleSync(); location.hash = '#/'; } break;
      case 'arst': app.ui.arSt = el.dataset.v; saveUI(); render(); break;
      case 'armode': app.ui.arMode = el.dataset.v; saveUI(); render(); break;
      case 'maint-rule': co.settings = { ...(co.settings || {}) }; if (el.dataset.v) co.settings.maintRule = el.dataset.v; else delete co.settings.maintRule; await saveCo(co); toast(el.dataset.v ? 'Capex di mantenimento = ammortamenti, per questo titolo' : 'Capex di mantenimento: lo inserisci tu'); render(); break;
      case 'prop-accept': {
        const field = el.dataset.v; const P = app.props && app.props.ticker === co.ticker ? app.props.props[field] : null; if (!P) break;
        const fs = filingsOf(co.ticker); let n = 0;
        for (const [fy, p] of Object.entries(P)) {
          const y = co.years[fy]; if (!y || ok(y.v[field])) continue;
          const f = fs.find((x) => x.acc === p.acc);
          y.v[field] = p.v; (y.man ||= {})[field] = true;
          (y.ref ||= {})[field] = `${f ? `${f.form} ${f.fy} depositato il ${dIt(f.filed)}` : 'prospetto depositato'}: ${p.parts.map((x) => `"${x.l}"`).join(' + ')}`;
          n++;
        }
        await saveCo(co); toast(`${n} valori registrati con il riferimento al 10-K`); render(); break;
      }
      case 'show-empty': app.ui.showEmpty = !app.ui.showEmpty; saveUI(); render(); break;
      case 'arflat': app.ui.arFlat = el.dataset.v === '1'; saveUI(); render(); break;
      case 'argrp': {
        const k = el.dataset.v; const open = (app.ui.arOpen ||= {});
        if (open[k]) delete open[k]; else open[k] = 1;
        el.classList.toggle('open', !!open[k]);
        document.querySelectorAll(`tr.sub[data-g="${k}"]`).forEach((tr) => tr.classList.toggle('show', !!open[k]));
        saveUI(); break;
      }
      case 'argrp-all': {
        const on = el.dataset.v === '1'; const open = (app.ui.arOpen ||= {});
        document.querySelectorAll('tr.grp[data-v]').forEach((tr) => { const k = tr.dataset.v; if (on) open[k] = 1; else delete open[k]; tr.classList.toggle('open', on); });
        document.querySelectorAll('tr.sub[data-g]').forEach((tr) => tr.classList.toggle('show', on));
        saveUI(); break;
      }
      case 'ar-all': { const have = new Set(filingsOf(co.ticker).map((f) => f.acc)); await downloadAsReported(co, (co.filings || []).filter((f) => (f.xbrl || f.ixbrl) && !have.has(f.acc)).map((f) => f.acc)); break; }
      case 'ar-one': await downloadAsReported(co, [el.dataset.acc]); break;
      case 'ar-open': app.arSel = null; app.arHtml = null; openModal(filingModal(co, el.dataset.acc)); break;
      case 'arsel': app.arSel = { acc: el.dataset.acc, key: el.dataset.k, file: null }; openModal(filingModal(co, el.dataset.acc)); break;
      case 'arfile': {
        const acc = el.dataset.acc, file = el.dataset.file; app.arSel = { acc, key: null, file }; openModal(filingModal(co, acc));
        const ck = `rpt:${acc}:${file}`; let p = await app.store.getKV(ck);
        if (!p) { const html = await app.sync.secFetch(`${SEC.accPath(co.cik, acc)}/${file}`, 'text'); p = SEC.parseReport(html); if (p) await app.store.setKV(ck, p); }
        app.arHtml = { file, p: p || { title: 'Report non leggibile', cols: [], rows: [] } }; if (app.modal) openModal(filingModal(co, acc));
        break;
      }
      case 'g-unlock': {
        const pw = document.getElementById('g-pw').value; const v = L.getVault();
        if (await L.checkPassword(v, pw)) return afterUnlock();
        if (v.src === 'ledger') {
          // Password di The Ledger cambiata: si allinea ai parametri nuovi.
          let lm = await L.readLedgerMeta();
          if ((!lm || lm.salt === v.salt) && app.sync.loggedIn) { try { lm = await app.sync.ledgerMeta(); } catch {} }
          if (lm && lm.salt !== v.salt && (await L.checkPassword(lm, pw))) { L.setVault({ ...lm, src: 'ledger' }); return afterUnlock(); }
        }
        app.gateErr = 'Password non corretta.'; render(); break;
      }
      case 'g-face': {
        try { if (await L.unlockWithPasskey()) return afterUnlock(); } catch (err) { app.gateErr = 'Face ID / Touch ID non riuscito: usa la password.'; render(); }
        break;
      }
      case 'g-ledger': {
        const pw = document.getElementById('g-pw').value;
        if (!(await L.checkPassword(app.ledgerMeta, pw))) { app.gateErr = 'Non è la password di The Ledger.'; render(); break; }
        L.setVault({ salt: app.ledgerMeta.salt, viv: app.ledgerMeta.viv, vct: app.ledgerMeta.vct, iter: app.ledgerMeta.iter, src: 'ledger' }); afterUnlock(); break;
      }
      case 'g-db': {
        try {
          app.sync.setServer(document.getElementById('g-url').value, document.getElementById('g-key').value);
          await app.sync.signIn(document.getElementById('g-email').value.trim(), document.getElementById('g-dbpw').value);
          app.ledgerMeta = await app.sync.ledgerMeta();
          app.gateErr = app.ledgerMeta ? null : 'Collegato, ma non trovo l’archivio di The Ledger in questo database: crea una password solo per The Analyst.';
        } catch (err) { app.gateErr = err.message; }
        render(); break;
      }
      case 'g-create': {
        const pw = document.getElementById('g-new').value;
        if (pw.length < 8) { app.gateErr = 'La password deve avere almeno 8 caratteri.'; render(); break; }
        L.setVault(await L.makeVault(pw)); afterUnlock(); break;
      }
      case 'pk-on': try { await L.registerPasskey(); toast('Face ID / Touch ID attivato su questo dispositivo'); } catch (err) { toast(err.name === 'NotAllowedError' ? 'Attivazione annullata' : err.message, 6000); } render(); break;
      case 'pk-off': L.removePasskey(); toast('Face ID / Touch ID disattivato'); render(); break;
      case 'lock-now': app.locked = true; app.modal = null; render(true); break;
      case 'check-update': {
        setBusy('Cerco aggiornamenti…');
        try { const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration()); if (reg) await reg.update(); if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch {}
        location.reload(); break;
      }
      case 'br-multi': {
        const n = +document.getElementById('br-n').value || 3;
        const all = reportYears(co).slice().sort((x, y) => y.fy - x.fy);
        const todo = all.filter((y) => SECTIONS.some((s2) => !repOf(co, y.fy).sections[s2.id]));
        const list = (todo.length ? todo : all);
        const packs = [];
        for (let i = 0; i < list.length; i += n) packs.push(list.slice(i, i + n).sort((x, y) => x.fy - y.fy));
        app.packs = { items: packs.map((p) => ({ years: p, text: null })), n };
        openModal(packsModal(co)); break;
      }
      case 'pack-dl': {
        const pk = app.packs.items[+el.dataset.i];
        try {
          if (!pk.text) {
            const items = [];
            for (const y of pk.years) { const d = await ensureDoc(co, y.id); d.fy = y.fy; items.push({ doc: d, fy: y.fy }); }
            setBusy(null);
            const prev = repOf(co, pk.years[0].fy - 1).sections.risks;
            const b = buildBridgeMulti(items, co.name || co.ticker, co.ticker, prev && prev.md);
            pk.text = b.text; pk.chars = b.chars;
          }
          const fys = pk.years.map((y) => y.fy);
          X.download(`The Analyst ${co.ticker} ${fys[0]}-${fys[fys.length - 1]}.md`, new Blob([pk.text], { type: 'text/markdown;charset=utf-8' }));
          pk.done = true; openModal(packsModal(co));
        } catch (err) { setBusy(null); toast(err.message, 6000); }
        break;
      }
      case 'stop': if (app.batch) { app.batch.stop = true; setBusy('Mi fermo dopo la sezione in corso…'); } break;
      case 'arpct': app.ui.arPct = !app.ui.arPct; saveUI(); render(); break;
      case 'rep-fy': app.ui.repFy ||= {}; app.ui.repFy[co.ticker] = +el.dataset.v; saveUI(); render(); break;
      case 'rep-gen': { const fy = (reportYears(co).find((y) => y.fy === (app.ui.repFy || {})[co.ticker]) || reportYears(co)[0]).fy; await genSections(co, [[fy, el.dataset.s]]); break; }
      case 'rep-year': { const fy = (reportYears(co).find((y) => y.fy === (app.ui.repFy || {})[co.ticker]) || reportYears(co)[0]).fy; await genSections(co, SECTIONS.filter((s) => !repOf(co, fy).sections[s.id]).map((s) => [fy, s.id])); break; }
      case 'rep-all': {
        const list = []; for (const y of reportYears(co).slice().reverse()) for (const s of SECTIONS) if (!repOf(co, y.fy).sections[s.id]) list.push([y.fy, s.id]);
        if (!list.length) return toast('Tutte le sezioni sono già generate');
        if (!confirm(`Genero ${list.length} sezioni (${reportYears(co).length} esercizi). Richiede tempo (qualche minuto per esercizio) e qualche chiamata all'AI per sezione: tieni l'app aperta. Procedo?`)) return;
        await genSections(co, list); break;
      }
      case 'more-close': { app.openMore ||= {}; delete app.openMore[el.dataset.k]; const d = el.closest('details'); if (d) { d.open = false; d.scrollIntoView({ block: 'nearest' }); } break; }
      case 'rep-full': {
        const y = reportYears(co).find((x) => x.fy === (app.ui.repFy || {})[co.ticker]) || reportYears(co)[0];
        const rep = repOf(co, y.fy); const x = rep.sections[el.dataset.s];
        if (x && x.full) { openModal(fullModal(co, y.fy, el.dataset.s, x.full)); break; }
        const cfg = loadAIConfig(); if (!aiReady(cfg)) return toast('Scegli prima un fornitore di AI (Impostazioni → AI)');
        const doc = await ensureDoc(co, y.id); doc.fy = y.fy; setBusy(null);
        const n = fullPieces(doc, el.dataset.s);
        if (!confirm(`La traduzione integrale di questa parte del bilancio richiede ${n} chiamate all'AI (alcuni minuti). Procedo?`)) return;
        app.batch = { stop: false };
        try {
          const sec = SECTIONS.find((q) => q.id === el.dataset.s);
          const res = await translateFull(cfg, el.dataset.s, doc, co.name || co.ticker, (i, k) => { if (app.batch && app.batch.stop) throw new Error('Interrotto'); setBusy(`Traduzione integrale ${sec.it} ${y.fy}: parte ${i} di ${k}`); });
          const r2 = repOf(co, y.fy); r2.sections[el.dataset.s] = { ...(r2.sections[el.dataset.s] || {}), full: res };
          app.st.rep.set(`${co.ticker}:${y.fy}`, r2); await app.store.put(`rep:${co.ticker}:${y.fy}`, r2); scheduleSync();
          app.batch = null; setBusy(null); openModal(fullModal(co, y.fy, el.dataset.s, res));
        } catch (err) { app.batch = null; setBusy(null); toast(err.message, 6000); render(); }
        break;
      }
      case 'rep-full-redo': { const y = reportYears(co).find((x) => x.fy === (app.ui.repFy || {})[co.ticker]) || reportYears(co)[0]; const r2 = repOf(co, y.fy); if (r2.sections[el.dataset.s]) delete r2.sections[el.dataset.s].full; app.st.rep.set(`${co.ticker}:${y.fy}`, r2); closeModal(); el.dataset.act = 'rep-full'; await onClick({ target: el, preventDefault() {} }); break; }
      case 'br-prep': case 'br-paste': {
        const y = reportYears(co).find((x) => x.fy === (app.ui.repFy || {})[co.ticker]) || reportYears(co)[0];
        const ids = el.dataset.s === 'all' ? SECTIONS.map((x) => x.id) : [el.dataset.s];
        if (a === 'br-paste') { app.bridge = { fy: y.fy, ids, text: '', chars: 0, src: '' }; openModal(bridgeModal(co)); break; }
        try {
          const doc = await ensureDoc(co, y.id); doc.fy = y.fy; setBusy(null);
          const prev = repOf(co, y.fy - 1).sections.risks;
          const br = buildBridge(doc, co.name || co.ticker, ids, prev && prev.md, co.ticker);
          app.bridge = { fy: y.fy, ids, ...br };
          openModal(bridgeModal(co));
        } catch (err) { setBusy(null); toast(err.message, 6000); }
        break;
      }
      case 'br-copy': {
        try { await navigator.clipboard.writeText(app.bridge.text); toast('Testo copiato: incollalo in una nuova chat'); }
        catch { toast('Il browser non permette di copiare un testo così lungo: usa "Scarica il file"', 6000); }
        break;
      }
      case 'br-file': X.download(`The Analyst ${co.ticker} ${app.bridge.fy} ${app.bridge.ids.length > 1 ? 'relazione' : app.bridge.ids[0]}.md`, new Blob([app.bridge.text], { type: 'text/markdown;charset=utf-8' })); break;
      case 'br-save': {
        const txt = document.getElementById('br-answer').value;
        if (splitByHeader(txt).length) {
          const r = await importAnswer(txt, 'testo incollato', co); scheduleSync(); app.bridge = null; closeModal();
          toast([r.done.length ? 'Importato — ' + r.done.join(' · ') : '', r.skipped.length ? 'Non importati: ' + r.skipped.join(' · ') : ''].filter(Boolean).join('\n'), 9000);
          break;
        }
        const got = parseBridge(txt, app.bridge.ids);
        const ids = Object.keys(got).filter((k) => app.bridge.ids.includes(k) || app.bridge.ids.length > 1);
        if (!ids.length) return toast('Non trovo le sezioni nella risposta: controlla che contenga le righe "=== SEZIONE: … ===" e "=== SINTESI ==="', 7000);
        const rep = repOf(co, app.bridge.fy); const who = document.getElementById('br-who').value;
        const y = reportYears(co).find((x) => x.fy === app.bridge.fy);
        for (const k of ids) rep.sections = { ...rep.sections, [k]: { md: got[k].md, more: got[k].more, at: new Date().toISOString(), model: who, src: app.bridge.src || (y ? y.label : ''), lang: getLang() } };
        rep.src = y ? y.label : rep.src;
        app.st.rep.set(`${co.ticker}:${app.bridge.fy}`, rep); await app.store.put(`rep:${co.ticker}:${app.bridge.fy}`, rep); scheduleSync();
        const missing = app.bridge.ids.filter((k) => !got[k]).map((k) => SECTIONS.find((x) => x.id === k).it);
        app.bridge = null; closeModal();
        toast(`Salvate ${ids.length} sezioni${missing.length ? ` · mancano: ${missing.join(', ')}` : ''}`, 6000);
        break;
      }
      case 'rep-src': { const fy = (reportYears(co).find((y) => y.fy === (app.ui.repFy || {})[co.ticker]) || reportYears(co)[0]); const d = await app.store.getKV(`doc:${co.ticker}:${fy.id}`); openModal(sourceModal(co, fy.fy, el.dataset.s, d)); break; }
      case 'snap': { const c = ctx(co); if (!c.iv || !ok(c.iv.weighted)) return toast('Completa prima la valutazione (owner earnings e tasso)'); co.snapshots = [...(co.snapshots || []), snapshotOf(c)]; await saveCo(co); toast('Valutazione salvata'); render(); break; }
      case 'snap-del': if (confirm('Eliminare questa valutazione salvata?')) { co.snapshots = (co.snapshots || []).filter((s) => s.id !== el.dataset.id); await saveCo(co); render(); } break;
      case 'snap-note': { const s = (co.snapshots || []).find((x) => x.id === el.dataset.id); const t = prompt('Nota su questa valutazione:', s.note || ''); if (t == null) return; s.note = t.trim(); await saveCo(co); render(); break; }
      case 'x-xlsx': { setBusy('Preparo il file Excel…'); const reps = [...app.st.rep.entries()].filter(([k]) => k.startsWith(co.ticker + ':')).map(([, v]) => v); const blob = await X.companyWorkbook(ctx(co), filingsOf(co.ticker), reps); X.download(X.fileName(co, 'xlsx'), blob); setBusy(null); break; }
      case 'x-csv': X.download(X.fileName(co, 'csv'), new Blob([X.statementsCSV(co, analyze(co))], { type: 'text/csv;charset=utf-8' })); break;
      case 'x-json': {
        const recs = (await app.store.rawAll()).filter((r) => !r.deleted && (r.id === 'co:' + co.ticker || r.id.startsWith(`ar:${co.ticker}:`) || r.id.startsWith(`rep:${co.ticker}:`))).map(({ dirty, ...r }) => r);
        X.download(X.fileName(co, 'json'), new Blob([JSON.stringify(X.companyExport(co.ticker, recs))], { type: 'application/json' })); break;
      }
      case 'x-cmp': {
        const C = (app.ui.cmp || [...app.st.co.values()].filter((x) => sortedYears(x).length).sort((x, y) => x.ticker.localeCompare(y.ticker)).slice(0, 3).map((x) => x.ticker)).filter((t) => app.st.co.get(t)).map((t) => ctx(app.st.co.get(t)));
        if (!C.length) return toast('Scegli almeno un titolo');
        const defs = [['Periodo', (c) => `${c.from}–${c.to}`], ['Ricavi ultimo esercizio', (c) => metric(c.A, 'revenue', c.to), 'm'], ['CAGR ricavi', (c) => cagr(c.A, 'revenue', c.from, c.to), 'pct'], ['CAGR EPS', (c) => cagr(c.A, 'eps', c.from, c.to), 'pct'], ['CAGR owner earnings stimati', (c) => cagr(c.A, 'oeEst', c.from, c.to), 'pct'], ['ROE medio', (c) => avg(c.A, 'roe', c.from, c.to), 'pct'], ['ROIC medio', (c) => avg(c.A, 'roic', c.from, c.to), 'pct'], ['Margine lordo medio', (c) => avg(c.A, 'grossMargin', c.from, c.to), 'pct'], ['PFN ultimo esercizio', (c) => metric(c.A, 'nfp', c.to), 'm'], ['Graham ratio', (c) => metric(c.A, 'grahamRatio', c.to), 'x'], ['Valore per azione', (c) => c.iv && c.iv.perShare, 'ps'], ['Prezzo', (c) => c.mkt.price, 'ps'], ['Margine di sicurezza', (c) => c.iv && c.iv.mos, 'pct'], ['Checklist', (c) => (c.ck ? `${c.ck.score}/${c.ck.of}` : '')]];
        X.download(`The Analyst confronto ${today()}.xlsx`, await X.compareWorkbook(C, defs)); break;
      }
      case 'ratio': app.ui.ratioOpen = app.ui.ratioOpen === el.dataset.id ? null : el.dataset.id; saveUI(); render(); break;
      case 'judg': co.judgments ||= {}; if (el.dataset.v === 'auto') delete co.judgments[el.dataset.k]; else co.judgments[el.dataset.k] = el.dataset.v; await saveCo(co); render(); break;
      case 'oe-src': co.val = { ...(co.val || {}), oeSource: el.dataset.v }; if (el.dataset.v === 'manual' && !ok(co.val.oeBase)) { const c = ctx(co); co.val.oeBase = ok(c.sugg.avgEst) ? Math.round(c.sugg.avgEst) : null; } await saveCo(co); render(); break;
      case 'scdet': app.ui.scDet = +el.dataset.v; saveUI(); render(); break;
      case 'preset': app.ask[co.ticker].q = el.dataset.q; render(); break;
      case 'ask': await doAsk(co); break;
      case 'doc-prep': await prepDoc(co, el.dataset.id); break;
      case 'doc-del': if (confirm('Eliminare il documento?')) { co.docs = (co.docs || []).filter((d) => d.id !== el.dataset.id); await app.store.delKV(`doc:${co.ticker}:${el.dataset.id}`); await saveCo(co); await loadDocsReady(co); render(); } break;
      case 'cmp-t': { const cur = app.ui.cmp || [...app.st.co.values()].filter((c) => sortedYears(c).length).slice(0, 3).map((c) => c.ticker); const t = el.dataset.v; app.ui.cmp = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]; saveUI(); render(); break; }
      case 'cmp-n': app.ui.cmpN = +el.dataset.v; saveUI(); render(); break;
      case 'cmp-norm': app.ui.cmpNorm = !app.ui.cmpNorm; saveUI(); render(); break;
      case 'login': {
        if (!document.getElementById('s-url').value.trim() || !document.getElementById('s-key').value.trim()) return toast('Inserisci prima indirizzo del progetto e chiave pubblica (vedi la nota qui sopra)', 6000);
        app.sync.setServer(document.getElementById('s-url').value, document.getElementById('s-key').value);
        await app.sync.signIn(document.getElementById('s-email').value.trim(), document.getElementById('s-pw').value);
        toast('Accesso effettuato'); render(); await runSync(false); break;
      }
      case 'logout': app.sync.signOut(); render(); break;
      case 'sec-check': setBusy('Verifico la funzione sec…'); app.secCheck = await app.sync.secCheck(); setBusy(null); render(); break;
      case 'sync': await runSync(false); break;
      case 'save-keys': M.setKeys({ finnhub: document.getElementById('k-fh').value.trim(), alphavantage: document.getElementById('k-av').value.trim() }); toast('Chiavi salvate'); render(); break;
      case 'save-ai': saveAIConfig({ provider: document.getElementById('ai-p').value, key: document.getElementById('ai-k').value.trim(), model: document.getElementById('ai-m').value.trim(), base: document.getElementById('ai-b').value.trim() }); app.aiTest = null; toast('Impostazioni AI salvate'); render(); break;
      case 'ai-test': {
        saveAIConfig({ provider: document.getElementById('ai-p').value, key: document.getElementById('ai-k').value.trim(), model: document.getElementById('ai-m').value.trim(), base: document.getElementById('ai-b').value.trim() });
        setBusy('Provo l’AI…');
        try { app.aiTest = { ok: true, msg: await testAI(loadAIConfig()) }; } catch (err) { app.aiTest = { ok: false, msg: err.message }; }
        setBusy(null); render(); break;
      }
      case 'reset-ai': localStorage.removeItem('ta.ai'); render(); break;
      case 'export': {
        const data = await app.store.exportBackup();
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = `the-analyst-${today()}.json`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
        break;
      }
      case 'wipe': if (confirm('Cancellare tutti i dati da questo dispositivo? Quelli sincronizzati restano nel database.')) { await app.store.wipe(); app.sync.resetCursor && app.sync.resetCursor(); delete app.sync.cfg.lastTs; delete app.sync.cfg.lastId; app.sync.save(); await reload(); render(); } break;
      default: break;
    }
  } catch (err) { console.error(err); setBusy(null); toast(err.message || String(err), 6000); }
}

async function onChange(e) {
  const el = e.target.closest('[data-ch]'); if (!el) return;
  const k = el.dataset.ch; const co = curCo();
  try {
    switch (k) {
      case 'win-from': case 'win-to': {
        const c = ctx(co); let from = c.from, to = c.to;
        if (k === 'win-from') from = +el.value; else to = +el.value;
        if (from >= to) { if (k === 'win-from') to = c.A.years.find((y) => y > from) ?? from; else from = [...c.A.years].reverse().find((y) => y < to) ?? to; }
        app.ui.win ||= {}; app.ui.win[co.ticker] = { from, to }; saveUI(); render(); break;
      }
      case 'notes': co.notes = el.value; await saveCo(co); break;
      case 'paste-st': app.paste.st = el.value; openModal(pasteEditor(co)); break;
      case 'paste-scale': app.paste.scale = el.value; openModal(pasteEditor(co)); break;
      case 'paste-sh': app.paste.sh = el.value; openModal(pasteEditor(co)); break;
      case 'map': { const r = app.paste.parsed.rows[+el.dataset.i]; r.id = el.value || null; r.dup = false; break; }
      case 'rk': co.val = { ...(co.val || {}), rateKind: el.value }; await saveCo(co); render(); break;
      case 'rate-ke': case 'rate-other': case 'rate-tbond': {
        const v = pnum(el.value); const key = k.slice(5); co.val = { ...(co.val || {}) };
        if (key === 'tbond') co.val.tbondManual = v == null ? null : v / 100; else co.val[key] = v == null ? null : v / 100;
        await saveCo(co); render(); break;
      }
      case 'sc': {
        const vp = valParams(co); const sc = vp.scenarios; const i = +el.dataset.i, kk = el.dataset.k; const v = pnum(el.value); const val = v == null ? 0 : v / 100;
        if (el.dataset.j != null) sc[i][kk][+el.dataset.j] = val; else sc[i][kk] = val;
        if (kk === 'p' && i < 2) sc[2].p = Math.max(0, +(1 - sc[0].p - sc[1].p).toFixed(4));
        co.val = { ...(co.val || {}), scenarios: sc }; await saveCo(co); render(); break;
      }
      case 'oe-man': co.val = { ...(co.val || {}), oeBase: pnum(el.value) }; await saveCo(co); render(); break;
      case 'price-man': { const v = pnum(el.value); co.price = v == null ? null : { v, date: today() }; await saveCo(co); render(); break; }
      case 'doc-sel': app.ask[co.ticker].sel[el.dataset.id] = el.checked; break;
      case 'pdf': {
        const file = el.files[0]; if (!file) return;
        const id = 'pdf:' + Date.now().toString(36);
        const fyIn = prompt('A quale esercizio si riferisce questa relazione? (anno, es. 2024 — lascia vuoto se non è una relazione annuale)', '');
        const fyNum = /^\d{4}$/.test((fyIn || '').trim()) ? +fyIn.trim() : null;
        setBusy('Leggo il PDF…');
        const r = await pdfToChunks(file, (p, n) => setBusy(`Leggo il PDF… pagina ${p} di ${n}`));
        const title = file.name.replace(/\.pdf$/i, '');
        await app.store.setKV(`doc:${co.ticker}:${id}`, { title, chunks: r.chunks, t: Date.now(), fy: fyNum, form: 'relazione annuale' });
        co.docs = [...(co.docs || []), { id, title, pages: r.pages, added: today(), fy: fyNum }];
        await saveCo(co); await loadDocsReady(co); app.ask[co.ticker].sel[id] = true;
        setBusy(null); toast(`${title}: ${r.pages} pagine pronte`); render(); break;
      }
      case 'import': {
        const file = el.files[0]; if (!file) return;
        const data = JSON.parse(await file.text());
        const r = await app.store.importBackup(data); await reload(); scheduleSync(); toast(`Importazione completata: ${r.added} elementi nuovi, ${r.merged} uniti a quelli esistenti`, 5000); render(); break;
      }
      case 'cmp-m': app.ui.cmpM = el.value; saveUI(); render(); break;
      case 'br-import': {
        const files = [...el.files]; if (!files.length) return;
        const done = [], skipped = [];
        for (const f of files) {
          try { const r = await importAnswer(await readAnswerFile(f), f.name, co); done.push(...r.done); skipped.push(...r.skipped); }
          catch (err) { skipped.push(`${f.name} (${err.message})`); }
        }
        scheduleSync(); app.bridge = null; app.modal = null; render();
        toast([done.length ? 'Importato — ' + done.join(' · ') : '', skipped.length ? 'Non importati: ' + skipped.join(' · ') : ''].filter(Boolean).join('\n'), 9000);
        break;
      }
      case 'lang': setLang(el.value); toast(el.value === 'en' ? 'Le nuove sintesi saranno in inglese' : 'Le nuove sintesi saranno in italiano'); render(); break;
      default: break;
    }
  } catch (err) { console.error(err); setBusy(null); toast(err.message || String(err), 6000); }
}

root.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'add-t' && app.sync.loggedIn) { e.preventDefault(); addFromSec(); }
  if (e.target.id === 'add-t2' || e.target.id === 'add-n') { e.preventDefault(); const b = root.querySelector('[data-act=add-manual]'); if (b) b.click(); }
  if (['g-pw', 'g-new', 'g-dbpw'].includes(e.target.id)) { e.preventDefault(); const b = root.querySelector(e.target.id === 'g-new' ? '[data-act=g-create]' : e.target.id === 'g-dbpw' ? '[data-act=g-db]' : '[data-act=g-unlock],[data-act=g-ledger]'); if (b) b.click(); }
  if (e.target.id === 's-pw') { e.preventDefault(); const b = root.querySelector('[data-act=login]'); if (b) b.click(); }
});

let pasteT = null;
function onInput(e) {
  const el = e.target.closest('[data-in]'); if (!el) return;
  const co = curCo();
  if (el.dataset.in === 'paste-text') {
    app.paste.text = el.value;
    clearTimeout(pasteT);
    pasteT = setTimeout(() => {
      // Aggiorna solo l'anteprima, senza ridisegnare l'area di testo.
      const tmp = document.createElement('div'); tmp.innerHTML = pasteEditor(co);
      const prev = document.getElementById('paste-prev'); const np = tmp.querySelector('#paste-prev');
      if (prev && np) prev.innerHTML = np.innerHTML;
    }, 250);
  }
  if (el.dataset.in === 'ask-q') app.ask[co.ticker].q = el.value;
}

// La scheda Documenti ha bisogno di sapere quali testi sono già su questo dispositivo.
window.addEventListener('hashchange', async () => {
  const r = route(); const co = r.name === 'c' ? app.st.co.get(r.ticker) : null;
  if (co && r.tab === 'documenti' && app.docsReadyFor !== co.ticker) { await loadDocsReady(co); render(); }
  if (co && r.tab === 'prezzi' && app.pxCache && app.pxCache.t !== co.ticker) app.pxCache = null;
});

boot().then(async () => {
  const r = route(); const co = r.name === 'c' ? app.st.co.get(r.ticker) : null;
  if (co && r.tab === 'documenti') { await loadDocsReady(co); render(); }
}).catch((e) => { root.innerHTML = `<p class="boot">Errore di avvio: ${esc(e.message)}</p>`; });
