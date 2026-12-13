// export.js — Esportazioni: file Excel (.xlsx, si apre anche con Numbers), CSV dei bilanci e file completo del titolo
// (JSON) da reimportare in futuro: l'importazione unisce i dati invece di sostituirli.

import { FIELDS, STATEMENTS, byStatement } from './schema.js';
import { RATIOS, metric, windowYears, avg, cagr } from './calc.js';
import { mergeAsReported, ONE_OFF } from './sec.js';
import { SECTIONS } from './report.js';
import { groupAsReported } from './groups.js';

const ok = (x) => x != null && Number.isFinite(x);
const today = () => new Date().toISOString().slice(0, 10);
const safe = (s) => String(s || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();

export function download(name, blob) {
  const u = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}

let xlsxLoading = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  xlsxLoading ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = new URL('./vendor/xlsx.mini.min.js', import.meta.url).href;
    s.onload = () => res(window.XLSX); s.onerror = () => rej(new Error('Non riesco a caricare il modulo Excel'));
    document.head.appendChild(s);
  });
  return xlsxLoading;
}

// ---------------- File completo del titolo (JSON) ----------------
export function companyExport(ticker, records) {
  return {
    app: 'the-analyst', kind: 'titolo', version: 2, exported: new Date().toISOString(), ticker,
    readme: 'File di The Analyst. Importalo da Impostazioni → Backup: i dati vengono uniti a quelli presenti (anni, prospetti, relazioni, valutazioni salvate), senza cancellare nulla. Importi in milioni della valuta di bilancio.',
    records,
  };
}

// ---------------- CSV dei bilanci riclassificati ----------------
// Punto e virgola e virgola decimale: si apre bene in Numbers ed Excel in italiano e si può reincollare nell'app.
export function statementsCSV(co, A) {
  const ys = A.years.slice().reverse();
  const num = (v) => (ok(v) ? String(Math.round(v * 10000) / 10000).replace('.', ',') : '');
  const lines = [];
  for (const [st, name] of Object.entries(STATEMENTS)) {
    lines.push([`${name} (${co.cur || ''} milioni)`, ...ys].join(';'));
    for (const f of byStatement(st)) {
      const vals = ys.map((y) => (A.vals[y] ? A.vals[y][f.id] : null));
      if (!vals.some(ok)) continue;
      lines.push([`"${f.it.replace(/"/g, '""')}"`, ...vals.map(num)].join(';'));
    }
    lines.push('');
  }
  return '﻿' + lines.join('\r\n');
}

// ---------------- Excel ----------------
const FMT = { m: '#,##0.0', ps: '#,##0.00', sh: '#,##0.0', pct: '0.0%', x: '0.00', n: '#,##0.0' };

function sheetFromRows(XLSX, rows, widths, fmts) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  if (widths) ws['!cols'] = widths.map((w) => ({ wch: w }));
  // fmts: funzione (riga, colonna) → formato numerico
  if (fmts) {
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let r = range.s.r; r <= range.e.r; r++) for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell && cell.t === 'n') { const z = fmts(r, c); if (z) cell.z = z; }
    }
  }
  return ws;
}

/** Cartella di lavoro completa di un titolo. ctx: risultato di ctx(co) dell'app; filings: prospetti come depositati; reps: relazioni. */
export async function companyWorkbook(c, filings, reps) {
  const XLSX = await loadXLSX();
  const { co, A, from, to, mkt, iv, ck, vp } = c;
  const wb = XLSX.utils.book_new();
  const ysDesc = A.years.slice().reverse();
  const cur = co.cur || '';

  // Riepilogo
  const sum = [
    ['The Analyst — ' + (co.name || co.ticker)], [],
    ['Ticker', co.ticker], ['CIK SEC', co.cik || ''], ['Valuta di bilancio', cur], ['Esercizi caricati', A.years.length ? `${A.years[0]}–${A.years[A.years.length - 1]}` : ''],
    ['Periodo di analisi', `${from}–${to}`], ['Esportato il', today()], [],
    ['Prezzo', mkt.price ?? ''], ['Azioni (milioni)', mkt.shares ?? ''], ['Capitalizzazione (milioni)', mkt.marketCap ?? ''],
    ['Valore intrinseco ponderato (milioni)', iv && ok(iv.weighted) ? iv.weighted : ''], ['Valore intrinseco per azione', iv && ok(iv.perShare) ? iv.perShare : ''],
    ['Margine di sicurezza', iv && ok(iv.mos) ? iv.mos : ''], ['Checklist', ck ? `${ck.score}/${ck.of}` : ''], [],
    ['Note'], [co.notes || ''],
  ];
  XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, sum, [38, 22], (r, cc) => (r === 14 && cc === 1 ? '0.0%' : cc === 1 ? '#,##0.00' : null)), 'Riepilogo');

  // Prospetti riclassificati
  for (const [st, name] of Object.entries(STATEMENTS)) {
    const rows = [[`${name} (${cur} milioni; per azione in unità)`, ...ysDesc]];
    const types = [null];
    for (const f of byStatement(st)) {
      const vals = ysDesc.map((y) => (A.vals[y] && ok(A.vals[y][f.id]) ? A.vals[y][f.id] : null));
      if (!vals.some(ok)) continue;
      rows.push([f.it, ...vals.map((v) => (ok(v) ? v : ''))]); types.push(f.t);
    }
    XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, rows, [44, ...ysDesc.map(() => 12)], (r) => FMT[types[r]] || null), name.slice(0, 31));
  }

  // Incidenze sui ricavi
  const inc = [['Incidenza sui ricavi', ...ysDesc]];
  for (const f of byStatement('is').filter((f) => f.t === 'm')) {
    const vals = ysDesc.map((y) => { const v = A.vals[y]; return v && ok(v[f.id]) && ok(v.revenue) && v.revenue ? v[f.id] / v.revenue : null; });
    if (vals.some(ok)) inc.push([f.it, ...vals.map((v) => (ok(v) ? v : ''))]);
  }
  XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, inc, [44, ...ysDesc.map(() => 10)], (r) => (r > 0 ? '0.0%' : null)), 'Incidenze sui ricavi');

  // Indici
  const ir = [['Indice', 'Media periodo', 'CAGR periodo', ...ysDesc]]; const it = [null];
  let grp = '';
  for (const R of RATIOS) {
    const vals = ysDesc.map((y) => A.ratios[y][R.id]);
    if (!vals.some(ok)) continue;
    if (R.grp !== grp) { ir.push([R.grp.toUpperCase()]); it.push(null); grp = R.grp; }
    const g = ['pct', 'x'].includes(R.fmt) ? null : cagr(A, R.id, from, to);
    ir.push([R.it, avg(A, R.id, from, to) ?? '', g ?? '', ...vals.map((v) => (ok(v) ? v : ''))]); it.push(R.fmt);
  }
  XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, ir, [52, 12, 12, ...ysDesc.map(() => 11)], (r, cc) => (cc === 2 ? '0.0%' : FMT[it[r]] || null)), 'Indici');

  // Checklist
  if (ck) {
    const rows = [[`Checklist ${from}–${to}`, 'Condizione', 'Valore', 'Esito']];
    const fm = [null];
    for (const x of ck.items) { rows.push([x.it, x.cond, x.fmt === 'yn' ? (x.ok === true ? 'Sì' : x.ok === false ? 'No' : '') : (ok(x.v) ? x.v : ''), x.ok === true ? 'superato' : x.ok === false ? 'non superato' : (x.band || '')]); fm.push(x.fmt); }
    rows.push([], ['Punteggio', `${ck.score}/${ck.of}`]);
    XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, rows, [52, 26, 14, 14], (r, cc) => (cc === 2 ? FMT[fm[r]] || null : null)), 'Checklist');
  }

  // Valutazione attuale
  if (iv && iv.scen) {
    const rows = [['Valore intrinseco — owner earnings attualizzati'], [], ['Owner earnings di partenza (milioni)', iv.oe], ['Tasso di attualizzazione', iv.rate], [],
      ['', ...iv.scen.map((s) => s.name)], ['Probabilità', ...iv.scen.map((s) => s.p)], ['Crescita anni 1–5', ...iv.scen.map((s) => s.g[0])],
      ...['Anno 6', 'Anno 7', 'Anno 8', 'Anno 9', 'Anno 10'].map((l, j) => [l, ...iv.scen.map((s) => s.g[j + 1])]),
      ['Crescita perpetua', ...iv.scen.map((s) => s.perp)], ['Valore intrinseco (milioni)', ...iv.scen.map((s) => s.value ?? '')], ['Peso del valore terminale', ...iv.scen.map((s) => s.tvShare ?? '')], [],
      ['Valore intrinseco ponderato (milioni)', iv.weighted ?? ''], ['Capitalizzazione (milioni)', mkt.marketCap ?? ''], ['Margine di sicurezza', iv.mos ?? ''], ['Valore per azione', iv.perShare ?? ''], ['Prezzo', mkt.price ?? '']];
    const pctRows = new Set([3, 6, 7, 8, 9, 10, 11, 12, 13, 15, 19]);
    XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, rows, [40, 16, 16, 16], (r) => (pctRows.has(r) ? '0.0%' : '#,##0.00')), 'Valutazione');
  }

  // Valutazioni salvate
  const snaps = co.snapshots || [];
  if (snaps.length) {
    const rows = [['Data', 'Prezzo', 'Capitalizzazione', 'Valore intrinseco', 'Valore per azione', 'Margine di sicurezza', 'Owner earnings', 'Tasso', 'Periodo', 'Checklist', 'Nota']];
    for (const s of snaps) rows.push([s.at, s.price ?? '', s.marketCap ?? '', s.iv ?? '', s.perShare ?? '', s.mos ?? '', s.oe ?? '', s.rate ?? '', s.window ? `${s.window.from}–${s.window.to}` : '', s.score != null ? `${s.score}/${s.of}` : '', s.note || '']);
    XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, rows, [12, 10, 14, 14, 12, 12, 14, 8, 11, 10, 40], (r, cc) => (cc === 5 || cc === 7 ? '0.0%' : '#,##0.00')), 'Valutazioni salvate');
  }

  // Voci straordinarie (XBRL)
  const xr = [['Voci straordinarie (milioni, come pubblicate)', ...ysDesc]];
  for (const o of ONE_OFF) {
    const vals = ysDesc.map((y) => (co.years[y] && co.years[y].x ? co.years[y].x[o.c] : null));
    if (vals.some(ok)) xr.push([o.it, ...vals.map((v) => (ok(v) ? v : ''))]);
  }
  if (xr.length > 1) XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, xr, [50, ...ysDesc.map(() => 11)], (r) => (r > 0 ? '#,##0.0' : null)), 'Voci straordinarie');

  // Come depositati
  for (const [st, name] of [['is', 'Dep. conto economico'], ['bs', 'Dep. stato patrimoniale'], ['cf', 'Dep. rendiconto']]) {
    const anchor = {}; for (const y of A.years) { const v = A.vals[y] || {}; anchor[y] = { revenue: v.revenue || null, netIncome: v.netIncome || null, totalAssets: v.totalAssets || null }; }
    const m = mergeAsReported(filings, st, 'orig', anchor);
    if (!m.years.length) continue;
    const ys = m.years.slice().reverse();
    // Voci di sintesi con le righe del bilancio raggruppate sotto (struttura apribile in Excel).
    const groups = groupAsReported(m, st) || [];
    const rows = [[`${name.replace('Dep. ', 'Come depositato: ')} (milioni)`, 'Concetto XBRL', ...ys]];
    const lv = [{}];
    for (const g of groups) {
      rows.push([g.it.toUpperCase(), g.sum ? 'somma delle righe' : '', ...ys.map((y) => (!g.noSum && ok(g.v[y]) ? g.v[y] : ''))]); lv.push({});
      for (const r of g.rows) { rows.push(['    ' + r.l, r.key, ...ys.map((y) => (ok(r.v[y]) ? r.v[y] : ''))]); lv.push({ level: 1 }); }
    }
    const ws = sheetFromRows(XLSX, rows, [56, 30, ...ys.map(() => 12)], () => '#,##0.0');
    ws['!rows'] = lv;
    XLSX.utils.book_append_sheet(wb, ws, name);
  }

  // Relazioni annuali
  // Una cella Excel contiene al massimo 32.767 caratteri: i testi lunghi continuano nelle righe successive.
  const cut = (t) => { const out = []; for (let i = 0; i < String(t || '').length; i += 32000) out.push(String(t).slice(i, i + 32000)); return out.length ? out : ['']; };
  const repRows = [['Esercizio', 'Sezione', 'Sintesi', 'Approfondimento', 'Fonte', 'Generato il']];
  const fullRows = [['Esercizio', 'Sezione', 'Parte', 'Traduzione integrale', 'Fonte', 'Tradotto il']];
  for (const r of reps.sort((a, b) => b.fy - a.fy)) for (const s of SECTIONS) {
    const x = r.sections && r.sections[s.id]; if (!x) continue;
    if (x.md) cut(x.more).forEach((m, i) => repRows.push([r.fy, s.it + (i ? ` (segue ${i + 1})` : ''), i ? '' : x.md, m, x.src || '', (x.at || '').slice(0, 10)]));
    if (x.full) cut(x.full.text).forEach((t, i) => fullRows.push([r.fy, s.it, i + 1, t, x.full.src, x.full.at.slice(0, 10)]));
  }
  if (repRows.length > 1) XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, repRows, [9, 20, 80, 120, 30, 12]), 'Relazioni annuali');
  if (fullRows.length > 1) XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, fullRows, [9, 20, 6, 140, 30, 12]), 'Traduzioni integrali');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Foglio del confronto tra titoli. rows: [[etichetta, f(c)]] con valori numerici. */
export async function compareWorkbook(C, defs) {
  const XLSX = await loadXLSX();
  const wb = XLSX.utils.book_new();
  const rows = [['Confronto', ...C.map((c) => c.co.ticker)], ...defs.map(([l, f, fmt]) => [l, ...C.map((c) => { const v = f(c); return ok(v) ? v : (v ?? ''); })])];
  XLSX.utils.book_append_sheet(wb, sheetFromRows(XLSX, rows, [36, ...C.map(() => 14)], (r) => (defs[r - 1] ? FMT[defs[r - 1][2]] || null : null)), 'Confronto');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export const fileName = (co, ext) => `The Analyst ${safe(co.ticker)} ${today()}.${ext}`;
