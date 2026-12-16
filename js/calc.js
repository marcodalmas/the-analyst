// calc.js — Indici anno per anno, statistiche su un periodo a scelta, checklist e valore intrinseco.
// Tutti gli importi sono in milioni della valuta di bilancio; per azione nella stessa valuta.

import { yearValues, sortedYears } from './schema.js';

const ok = (x) => x != null && Number.isFinite(x);
const div = (a, b) => (ok(a) && ok(b) && b !== 0 ? a / b : null);
const sub = (a, b) => (ok(a) && ok(b) ? a - b : null);
const abs = (a) => (ok(a) ? Math.abs(a) : null);
// Somma: solo se ci sono tutte le voci (una voce mancante non vale zero).
const sum0 = (...xs) => (xs.every(ok) ? xs.reduce((s, x) => s + x, 0) : null);

export const DEFAULTS = {
  taxRate: 0.25,          // per il NOPAT del ROIC, come nel foglio
  sizeMin: 10000,         // 10 miliardi (in milioni)
  pbMax: 1.5,
  peAvg: [10, 25],
  peLast: [10, 20],
  grahamAvgMult: 25,
  grahamLastMult: 20,
};

/**
 * Indici per anno. grp: sezione; fmt: pct | x (multiplo) | m (milioni) | ps (per azione) | n (numero);
 * thr: soglia del foglio ({ op: '>=' | '<=' | '>', v }); f(y, p): y = valori dell'anno, p = anno precedente.
 */
export const RATIOS = [
  // Redditività
  { id: 'grossMargin', grp: 'Redditività', it: 'Margine lordo', fmt: 'pct', f: (y) => div(y.grossProfit, y.revenue) },
  { id: 'ros', grp: 'Redditività', it: 'ROS (EBIT / ricavi)', fmt: 'pct', thr: { op: '>', v: 0 }, f: (y) => div(y.operatingIncome, y.revenue) },
  { id: 'netMargin', grp: 'Redditività', it: 'Margine netto', fmt: 'pct', f: (y) => div(y.netIncome, y.revenue) },
  { id: 'ebitda', grp: 'Redditività', it: 'EBITDA', fmt: 'm', f: (y) => sum0(y.operatingIncome, y.depreciation) },
  { id: 'roa', grp: 'Redditività', it: 'ROA (utile / attività)', fmt: 'pct', thr: { op: '>=', v: 0.06 }, f: (y) => div(y.netIncome, y.totalAssets) },
  { id: 'roe', grp: 'Redditività', it: 'ROE (utile / patrimonio)', fmt: 'pct', thr: { op: '>=', v: 0.08 }, f: (y) => div(y.netIncome, y.totalEquity) },
  { id: 'roi', grp: 'Redditività', it: 'ROI (EBIT / patrimonio + debiti fin.)', fmt: 'pct', thr: { op: '>', v: 0 }, f: (y) => div(y.operatingIncome, sum0(y.totalEquity, y.totalDebt)) },
  { id: 'roic', grp: 'Redditività', it: 'ROIC (NOPAT / capitale investito)', fmt: 'pct', thr: { op: '>', v: 0 }, f: (y, p, o) => div(ok(y.operatingIncome) ? y.operatingIncome * (1 - o.taxRate) : null, sum0(y.totalEquity, y.totalDebt)) },
  { id: 'assetTurnover', grp: 'Redditività', it: 'Rotazione dell’attivo (ricavi / attività)', fmt: 'x', f: (y) => div(y.revenue, y.totalAssets) },
  // Crescita
  { id: 'revGrowth', grp: 'Crescita', it: 'Crescita dei ricavi', fmt: 'pct', thr: { op: '>=', v: 0 }, f: (y, p) => (p ? div(sub(y.revenue, p.revenue), p.revenue) : null) },
  { id: 'epsGrowth', grp: 'Crescita', it: 'Crescita dell’EPS', fmt: 'pct', f: (y, p) => (p ? growth(eps(y), eps(p)) : null) },
  { id: 'eps', grp: 'Crescita', it: 'EPS (normalizzato se presente)', fmt: 'ps', thr: { op: '>', v: 0 }, f: (y) => eps(y) },
  { id: 'bvps', grp: 'Crescita', it: 'Patrimonio per azione', fmt: 'ps', f: (y) => div(y.totalEquity, y.sharesOutstanding) },
  { id: 'tbvps', grp: 'Crescita', it: 'Patrimonio tangibile per azione', fmt: 'ps', f: (y) => div(tangible(y), y.sharesOutstanding) },
  { id: 'tangibleEquity', grp: 'Crescita', it: 'Patrimonio tangibile', fmt: 'm', f: (y) => tangible(y) },
  // Liquidità
  { id: 'currentRatio', grp: 'Liquidità', it: 'Current ratio (att. correnti / pass. correnti)', fmt: 'x', thr: { op: '>=', v: 1.5 }, f: (y) => div(y.totalCurrentAssets, y.totalCurrentLiabilities) },
  { id: 'quickRatio', grp: 'Liquidità', it: 'Quick ratio (liquidità + crediti / pass. correnti)', fmt: 'x', f: (y) => div(sum0(y.cashAndSTI, y.receivables), y.totalCurrentLiabilities) },
  { id: 'cashRatio', grp: 'Liquidità', it: 'Liquidità immediata (liquidità / pass. correnti)', fmt: 'x', thr: { op: '>=', v: 0.2 }, f: (y) => div(y.cashAndSTI, y.totalCurrentLiabilities) },
  { id: 'nwc', grp: 'Liquidità', it: 'Capitale circolante netto', fmt: 'm', thr: { op: '>=', v: 0 }, f: (y) => sub(y.totalCurrentAssets, y.totalCurrentLiabilities) },
  { id: 'nfpShort', grp: 'Liquidità', it: 'PFN a breve (liquidità − debiti fin. a breve)', fmt: 'm', thr: { op: '>=', v: 0 }, f: (y) => sub(y.cashAndSTI, sum0(y.shortTermDebt, y.currentLTDebt)) },
  { id: 'nfp', grp: 'Liquidità', it: 'PFN (liquidità − debiti finanziari)', fmt: 'm', thr: { op: '>=', v: 0 }, f: (y) => sub(y.cashAndSTI, y.totalDebt) },
  // Solidità
  { id: 'leverage', grp: 'Solidità', it: 'PFN / patrimonio', fmt: 'x', f: (y) => div(sub(y.cashAndSTI, y.totalDebt), y.totalEquity) },
  { id: 'liabToEquity', grp: 'Solidità', it: 'Passività totali / patrimonio', fmt: 'x', thr: { op: '<=', v: 0.5 }, f: (y) => div(y.totalLiabilities, y.totalEquity) },
  { id: 'grahamRatio', grp: 'Solidità', it: 'Graham ratio (debiti a lungo / (patrimonio + debiti a lungo))', fmt: 'x', thr: { op: '<=', v: 0.5 }, f: (y) => div(y.longTermDebt, sum0(y.longTermDebt, y.totalEquity)) },
  { id: 'debtToEquity', grp: 'Solidità', it: 'Debiti finanziari / patrimonio', fmt: 'x', f: (y) => div(y.totalDebt, y.totalEquity) },
  { id: 'debtToAssets', grp: 'Solidità', it: 'Debiti finanziari / attività', fmt: 'x', f: (y) => div(y.totalDebt, y.totalAssets) },
  { id: 'netDebtEbitda', grp: 'Solidità', it: 'Debito netto / EBITDA', fmt: 'x', f: (y) => div(sub(y.totalDebt, y.cashAndSTI), sum0(y.operatingIncome, y.depreciation)) },
  { id: 'equityToNca', grp: 'Solidità', it: 'Patrimonio / attività non correnti', fmt: 'x', thr: { op: '>=', v: 0.5 }, f: (y) => div(y.totalEquity, sub(y.totalAssets, y.totalCurrentAssets)) },
  { id: 'equityRatio', grp: 'Solidità', it: 'Patrimonio / attività', fmt: 'pct', f: (y) => div(y.totalEquity, y.totalAssets) },
  { id: 'clRatio', grp: 'Solidità', it: 'Passività correnti / attività', fmt: 'pct', f: (y) => div(y.totalCurrentLiabilities, y.totalAssets) },
  { id: 'nclRatio', grp: 'Solidità', it: 'Passività non correnti / attività', fmt: 'pct', f: (y) => div(sub(y.totalLiabilities, y.totalCurrentLiabilities), y.totalAssets) },
  // Flussi
  { id: 'capexAbs', grp: 'Flussi e owner earnings', it: 'Capex', fmt: 'm', f: (y) => abs(y.capex) },
  { id: 'maintCapex', grp: 'Flussi e owner earnings', it: 'Capex di mantenimento', fmt: 'm', f: (y) => y.maintCapex ?? null },
  { id: 'growthCapex', grp: 'Flussi e owner earnings', it: 'Capex di crescita (capex − mantenimento)', fmt: 'm', f: (y) => sub(abs(y.capex), y.maintCapex) },
  { id: 'growthCapexRatio', grp: 'Flussi e owner earnings', it: 'Capex di crescita / capex', fmt: 'pct', f: (y) => div(sub(abs(y.capex), y.maintCapex), abs(y.capex)) },
  { id: 'oePrud', grp: 'Flussi e owner earnings', it: 'Owner earnings prudenziali (flusso operativo − capex)', fmt: 'm', thr: { op: '>', v: 0 }, f: (y) => oePrud(y) },
  { id: 'oeEst', grp: 'Flussi e owner earnings', it: 'Owner earnings (flusso operativo − capex di mantenimento)', fmt: 'm', thr: { op: '>', v: 0 }, f: (y) => oeEst(y) },
  { id: 'oePs', grp: 'Flussi e owner earnings', it: 'Owner earnings per azione (azioni diluite)', fmt: 'ps', f: (y) => div(oeEst(y), y.dilutedShares) },
  { id: 'fcfMargin', grp: 'Flussi e owner earnings', it: 'Free cash flow / ricavi', fmt: 'pct', f: (y) => div(oePrud(y), y.revenue) },
  // Dividendi e utili trattenuti
  { id: 'dividends', grp: 'Dividendi e utili', it: 'Dividendi pagati', fmt: 'm', thr: { op: '>', v: 0 }, f: (y) => dividends(y) },
  { id: 'dps', grp: 'Dividendi e utili', it: 'Dividendo per azione', fmt: 'ps', f: (y) => y.dps ?? null },
  { id: 'payout', grp: 'Dividendi e utili', it: 'Payout (dividendi / utile)', fmt: 'pct', f: (y) => div(dividends(y), y.netIncome) },
  { id: 'dRetained', grp: 'Dividendi e utili', it: 'Variazione utili non distribuiti', fmt: 'm', f: (y, p) => (p ? sub(y.retainedEarnings, p.retainedEarnings) : null) },
  { id: 'retention', grp: 'Dividendi e utili', it: 'Retention ratio (Δ utili trattenuti / utile)', fmt: 'pct', f: (y, p) => (p ? div(sub(y.retainedEarnings, p.retainedEarnings), y.netIncome) : null) },
  { id: 'buybackYield', grp: 'Dividendi e utili', it: 'Riacquisti netti di azioni', fmt: 'm', f: (y) => (ok(y.stockNet) ? -y.stockNet : null) },
  // Mercato
  { id: 'marketCap', grp: 'Mercato', it: 'Capitalizzazione a fine esercizio', fmt: 'm', f: (y) => y.marketCap ?? null },
  { id: 'dMarketCap', grp: 'Mercato', it: 'Variazione della capitalizzazione', fmt: 'm', f: (y, p) => (p ? sub(y.marketCap, p.marketCap) : null) },
  { id: 'priceEnd', grp: 'Mercato', it: 'Prezzo a fine esercizio', fmt: 'ps', f: (y) => y.priceEnd ?? null },
  { id: 'peEnd', grp: 'Mercato', it: 'P/E a fine esercizio', fmt: 'x', f: (y) => (eps(y) > 0 ? div(y.priceEnd, eps(y)) : null) },
  { id: 'pbEnd', grp: 'Mercato', it: 'P/BV a fine esercizio', fmt: 'x', f: (y) => div(y.priceEnd, div(y.totalEquity, y.sharesOutstanding)) },
  { id: 'divYield', grp: 'Mercato', it: 'Rendimento del dividendo a fine esercizio', fmt: 'pct', f: (y) => div(y.dps, y.priceEnd) },
];
export const RATIO = Object.fromEntries(RATIOS.map((r) => [r.id, r]));

function eps(y) { return ok(y.epsNormalized) ? y.epsNormalized : ok(y.epsDiluted) ? y.epsDiluted : null; }
function tangible(y) { return ok(y.totalEquity) && ok(y.goodwill) && ok(y.intangibles) ? y.totalEquity - y.goodwill - y.intangibles : null; }
function dividends(y) { return ok(y.dividendsPaid) ? -y.dividendsPaid : null; }
function oePrud(y) { return ok(y.cfo) && ok(y.capex) ? y.cfo + y.capex : null; }
// Owner earnings = utile + ammortamenti + altre poste non monetarie + variazione del circolante − capex di mantenimento.
// I primi quattro termini sommati sono, per costruzione del rendiconto, il flusso di cassa operativo: si usa quello,
// che è un totale depositato, invece di ricostruirlo. Serve il capex di mantenimento (tuo o con la tua regola).
function oeEst(y) { return ok(y.cfo) && ok(y.maintCapex) ? y.cfo - y.maintCapex : null; }
function growth(a, b) { return ok(a) && ok(b) && b !== 0 ? (a - b) / Math.abs(b) : null; }

export function passes(thr, v) {
  if (!thr || !ok(v)) return null;
  if (thr.op === '>=') return v >= thr.v;
  if (thr.op === '<=') return v <= thr.v;
  if (thr.op === '>') return v > thr.v;
  return null;
}

/** Tabella completa: per ogni anno caricato, voci (con derivate) e indici. */
export function analyze(co, opts = {}) {
  const o = { ...DEFAULTS, ...(co.settings || {}), ...opts };
  const years = sortedYears(co);
  const vals = {}, ratios = {}, miss = {};
  years.forEach((fy, i) => {
    const y = yearValues(co, fy);
    const p = i > 0 && years[i - 1] === fy - 1 ? yearValues(co, years[i - 1]) : null;
    vals[fy] = y;
    const r = {};
    const m = {};
    for (const R of RATIOS) {
      // Si registra quali voci la formula ha cercato senza trovarle, per dire perché non si può calcolare.
      const lack = new Set();
      const spy = (obj, tag) => (obj ? new Proxy(obj, { get: (t, k) => { const x = t[k]; if (typeof k === 'string' && !k.startsWith('__') && (x == null || (typeof x === 'number' && !Number.isFinite(x)))) lack.add(tag + k); return x; } }) : obj);
      let v = null;
      try { v = R.f(spy(y, ''), p ? spy(p, 'prev:') : p, o); } catch { v = null; }
      r[R.id] = ok(v) ? v : null;
      if (!ok(v)) m[R.id] = p || !R.f.length || R.f.length < 2 ? [...lack] : [...lack, 'prev:anno precedente'];
    }
    ratios[fy] = r; miss[fy] = m;
  });
  return { years, vals, ratios, miss, o };
}

/** Anni compresi nella finestra [from, to] (estremi inclusi). */
export function windowYears(A, from, to) { return A.years.filter((y) => y >= from && y <= to); }

// Valore di una voce o di un indice per un anno.
export function metric(A, id, fy) {
  if (A.ratios[fy] && id in A.ratios[fy]) return A.ratios[fy][id];
  const v = A.vals[fy]; return v && ok(v[id]) ? v[id] : null;
}

/** CAGR tra il primo e l'ultimo anno della finestra: gli intervalli sono (ultimo − primo), non il numero di bilanci. */
export function cagr(A, id, from, to) {
  const a = metric(A, id, from), b = metric(A, id, to), n = to - from;
  if (!ok(a) || !ok(b) || a <= 0 || b <= 0 || n <= 0) return null;
  return Math.pow(b / a, 1 / n) - 1;
}
// Media e somma: solo se TUTTI gli anni della finestra hanno il valore. Altrimenti null (vedi gapYears).
const span = (from, to) => { const r = []; for (let y = from; y <= to; y++) r.push(y); return r; };
export function gapYears(A, id, from, to, skipFirst = false) {
  return span(from, to).filter((y) => !(skipFirst && y === from) && !ok(metric(A, id, y)));
}
export function avg(A, id, from, to) {
  if (from == null || to == null || gapYears(A, id, from, to).length) return null;
  const xs = span(from, to).map((y) => metric(A, id, y));
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}
export function sumW(A, id, from, to, skipFirst = false) {
  if (from == null || to == null || gapYears(A, id, from, to, skipFirst).length) return null;
  const xs = span(from, to).filter((y) => !(skipFirst && y === from)).map((y) => metric(A, id, y));
  return xs.length ? xs.reduce((s, x) => s + x, 0) : null;
}
// Cali da un anno all'altro nella finestra.
export function declines(A, id, from, to) {
  const ys = windowYears(A, from, to); let n = 0, k = 0;
  for (let i = 1; i < ys.length; i++) { const a = metric(A, id, ys[i - 1]), b = metric(A, id, ys[i]); if (ok(a) && ok(b)) { k++; if (b < a) n++; } }
  return { n, of: k };
}
/** Crescita stabile (automatica): CAGR positivo e al massimo un calo ogni 5 anni (almeno uno ammesso). */
export function stableGrowth(A, id, from, to) {
  const g = cagr(A, id, from, to), d = declines(A, id, from, to);
  if (g == null || d.of < 2) return { auto: null, g, d };
  return { auto: g > 0 && d.n <= Math.max(1, Math.floor((to - from) / 5)), g, d };
}

/**
 * Checklist del foglio "Analisi tecnica" sul periodo scelto.
 * mkt: { price, shares (milioni), marketCap (milioni) } — dati attuali. iv: risultato di valuation().
 * Ogni voce: { id, it, cond, v, fmt, ok: true|false|null, band, note }.
 */
export function checklist(co, A, from, to, mkt, iv) {
  const o = A.o; const last = to; const L = A.vals[last] || {};
  const P = mkt.price, N = mkt.shares, C = mkt.marketCap;
  const epsAvg = avg(A, 'eps', from, to), epsLast = metric(A, 'eps', last);
  const ps = (x) => div(x, N);
  const judg = co.judgments || {};
  const band = (v, lo, hi) => (v == null ? null : v < lo ? 'BASSO' : v <= hi ? 'MEDIO' : 'ALTO');
  const n = to - from;
  const items = [];
  const add = (it) => items.push(it);
  const gt = (v, t) => (ok(v) ? v > t : null);
  add({ id: 'rev', it: 'Ricavi ultimo esercizio', cond: '> 10 miliardi', v: L.revenue, fmt: 'm', ok: gt(L.revenue, o.sizeMin) });
  add({ id: 'ta', it: 'Totale attività ultimo esercizio', cond: '> 10 miliardi', v: L.totalAssets, fmt: 'm', ok: gt(L.totalAssets, o.sizeMin) });
  add({ id: 'cap', it: 'Capitalizzazione attuale', cond: '> 10 miliardi', v: C, fmt: 'm', ok: gt(C, o.sizeMin) });
  add({ id: 'epsAvg', it: `EPS medio ${from}–${to}`, cond: '> 0', v: epsAvg, fmt: 'ps', ok: gt(epsAvg, 0) });
  add({ id: 'epsLast', it: `EPS ${last}`, cond: '> 0', v: epsLast, fmt: 'ps', ok: gt(epsLast, 0) });
  add({ id: 'cRev', it: `CAGR ricavi (${n} anni)`, cond: '—', v: cagr(A, 'revenue', from, to), fmt: 'pct', ok: null });
  add({ id: 'cEps', it: `CAGR EPS (${n} anni)`, cond: '> 0', v: cagr(A, 'eps', from, to), fmt: 'pct', ok: gt(cagr(A, 'eps', from, to), 0) });
  add({ id: 'cDps', it: `CAGR dividendo per azione (${n} anni)`, cond: '> 0', v: cagr(A, 'dps', from, to), fmt: 'pct', ok: gt(cagr(A, 'dps', from, to), 0) });
  add({ id: 'cOeP', it: `CAGR owner earnings prudenziali (${n} anni)`, cond: '> 0', v: cagr(A, 'oePrud', from, to), fmt: 'pct', ok: gt(cagr(A, 'oePrud', from, to), 0) });
  add({ id: 'cOeE', it: `CAGR owner earnings stimati (${n} anni)`, cond: '> 0', v: cagr(A, 'oeEst', from, to), fmt: 'pct', ok: gt(cagr(A, 'oeEst', from, to), 0) });
  const bvps = ps(L.totalEquity);
  const pb = div(P, bvps);
  add({ id: 'pb', it: 'Prezzo / patrimonio per azione (P/BV)', cond: `< ${String(o.pbMax).replace('.', ',')}`, v: pb, fmt: 'x', ok: ok(pb) ? pb < o.pbMax : null });
  add({ id: 'ptb', it: 'Prezzo / patrimonio tangibile per azione', cond: '—', v: div(P, ps(tangible(L))), fmt: 'x', ok: null });
  add({ id: 'pcash', it: 'Prezzo / liquidità per azione', cond: '—', v: div(P, ps(L.cashAndSTI)), fmt: 'x', ok: null });
  add({ id: 'pca', it: 'Prezzo / attività correnti per azione', cond: '—', v: div(P, ps(L.totalCurrentAssets)), fmt: 'x', ok: null });
  const peA = epsAvg > 0 ? div(P, epsAvg) : null, peL = epsLast > 0 ? div(P, epsLast) : null;
  add({ id: 'peAvg', it: `P/E sull’EPS medio ${from}–${to}`, cond: `${o.peAvg[0]} – ${o.peAvg[1]}`, v: peA, fmt: 'x', ok: null, band: band(peA, ...o.peAvg) });
  add({ id: 'peLast', it: `P/E sull’EPS ${last}`, cond: `${o.peLast[0]} – ${o.peLast[1]}`, v: peL, fmt: 'x', ok: null, band: band(peL, ...o.peLast) });
  // Dollar test: quanto valore di mercato ha creato ogni dollaro di utili trattenuti (anni dopo il primo della finestra).
  const dMcap = sub(metric(A, 'marketCap', to), metric(A, 'marketCap', from));
  const retained = sub(sumW(A, 'netIncome', from, to, true), sumW(A, 'dividends', from, to, true));
  const dPrice = sub(metric(A, 'priceEnd', to), metric(A, 'priceEnd', from));
  const sumEps = sumW(A, 'eps', from, to, true), sumDps = sumW(A, 'dps', from, to, true);
  const retPs = sub(sumEps, sumDps);
  add({ id: 'dollar', it: `Dollar test ${from}–${to}`, cond: '> 1', v: div(dMcap, retained), fmt: 'x', ok: gt(div(dMcap, retained), 1), note: 'Δ capitalizzazione / utili trattenuti' });
  add({ id: 'dollarPs', it: `Dollar test per azione ${from}–${to}`, cond: '> 1', v: div(dPrice, retPs), fmt: 'x', ok: gt(div(dPrice, retPs), 1), note: 'Δ prezzo / (Σ EPS − Σ dividendi)' });
  const dpsD = ok(dPrice) ? div(dPrice + sumDps, retPs) : null;
  add({ id: 'dollarPsD', it: `Dollar test per azione con dividendi`, cond: '> 1', v: dpsD, fmt: 'x', ok: gt(dpsD, 1), note: '(Δ prezzo + Σ dividendi) / (Σ EPS − Σ dividendi)' });
  const p0 = metric(A, 'priceEnd', from);
  const tsr = div(sum0(dPrice, sumDps), p0);
  const tsrA = ok(tsr) && n > 0 && 1 + tsr > 0 ? Math.pow(1 + tsr, 1 / n) - 1 : null;
  add({ id: 'tsr', it: `TSR cumulato ${from}–${to}`, cond: '—', v: tsr, fmt: 'pct', ok: null, note: '(Δ prezzo + dividendi) / prezzo iniziale' });
  add({ id: 'tsrA', it: 'TSR annualizzato', cond: `≥ tasso di attualizzazione`, v: tsrA, fmt: 'pct', ok: ok(tsrA) && iv ? tsrA >= iv.rate : null });
  if (iv && ok(iv.perShare)) add({ id: 'ivPs', it: 'Prezzo massimo sul valore intrinseco ponderato', cond: '≥ prezzo attuale', v: iv.perShare, fmt: 'ps', ok: ok(P) ? iv.perShare >= P : null, gap: ok(P) ? (P - iv.perShare) / iv.perShare : null });
  const gA = ok(epsAvg) ? epsAvg * o.grahamAvgMult : null, gL = ok(epsLast) ? epsLast * o.grahamLastMult : null;
  add({ id: 'g25', it: `Prezzo massimo: ${o.grahamAvgMult}× EPS medio`, cond: '≥ prezzo attuale', v: gA, fmt: 'ps', ok: ok(gA) && ok(P) ? gA >= P : null, gap: ok(gA) && ok(P) ? (P - gA) / gA : null });
  add({ id: 'g20', it: `Prezzo massimo: ${o.grahamLastMult}× EPS ${last}`, cond: '≥ prezzo attuale', v: gL, fmt: 'ps', ok: ok(gL) && ok(P) ? gL >= P : null, gap: ok(gL) && ok(P) ? (P - gL) / gL : null });
  const sg = (id, key, label) => {
    const s = stableGrowth(A, id, from, to); const m = judg[key];
    const val = m === 'yes' ? true : m === 'no' ? false : s.auto;
    add({ id: key, it: label, cond: 'crescita stabile', v: null, fmt: 'yn', ok: val, manual: m || null, auto: s.auto, note: s.d.of ? `${s.d.n} cali su ${s.d.of} anni, CAGR ${s.g == null ? '—' : (s.g * 100).toFixed(1).replace('.', ',') + '%'}` : 'dati insufficienti' });
  };
  sg('tbvps', 'sgTbv', 'Patrimonio tangibile per azione in crescita stabile');
  sg('eps', 'sgEps', 'EPS in crescita stabile');
  const ys = windowYears(A, from, to); const dpsAll = ys.map((y) => metric(A, 'dps', y));
  const paysAuto = dpsAll.length && dpsAll.every((x) => ok(x) && x > 0);
  const mp = judg.pays; add({ id: 'pays', it: 'Paga un dividendo ogni anno', cond: 'sì', v: null, fmt: 'yn', ok: mp === 'yes' ? true : mp === 'no' ? false : (dpsAll.some(ok) ? paysAuto : null), manual: mp || null, auto: dpsAll.some(ok) ? paysAuto : null });
  sg('dps', 'sgDps', 'Dividendo in crescita stabile');
  const moat = judg.moat; add({ id: 'moat', it: 'Moat (vantaggio competitivo durevole)', cond: 'forte', v: null, fmt: 'yn', ok: moat === 'yes' ? true : moat === 'no' ? false : null, manual: moat || null, auto: null, manualOnly: true });
  const scored = items.filter((x) => x.ok === true || x.ok === false);
  return { items, score: scored.filter((x) => x.ok).length, of: scored.length };
}

// ---------------- Valore intrinseco (owner earnings attualizzati, 3 scenari) ----------------
export const VAL_DEFAULTS = {
  rateKind: 'tbond',     // ke | tbond | other
  ke: 0.12, other: 0.08, tbond: null,
  oeBase: null,          // in milioni; null = da scegliere
  oeSource: 'avgEst',    // avgEst | lastEst | avgPrud | lastPrud | manual
  scenarios: [
    { name: 'Pessimistico', p: 0.1, g: [0, 0, 0, 0, 0, 0], perp: 0 },
    { name: 'Base', p: 0.6, g: [0.05, 0.05, 0.05, 0.04, 0.03, 0.02], perp: 0.005 },
    { name: 'Ottimistico', p: 0.3, g: [0.1, 0.08, 0.06, 0.04, 0.03, 0.02], perp: 0.01 },
  ],
};
// g: [anni 1-5, anno 6, 7, 8, 9, 10]
export const growthPath = (g) => [g[0], g[0], g[0], g[0], g[0], g[1], g[2], g[3], g[4], g[5]];

export function oeSuggestions(A, from, to) {
  return {
    avgEst: avg(A, 'oeEst', from, to), lastEst: metric(A, 'oeEst', to),
    avgPrud: avg(A, 'oePrud', from, to), lastPrud: metric(A, 'oePrud', to),
  };
}

/** params: come VAL_DEFAULTS; oe in milioni; mkt: { marketCap, shares, price } */
export function valuation(params, oe, mkt) {
  const p = { ...VAL_DEFAULTS, ...params };
  const rate = p.rateKind === 'ke' ? p.ke : p.rateKind === 'other' ? p.other : p.tbond;
  if (!ok(rate) || !ok(oe)) return { rate, missing: !ok(rate) ? 'rate' : 'oe' };
  const scen = p.scenarios.map((s) => {
    const path = growthPath(s.g);
    let f = oe; const rows = [];
    let pvSum = 0;
    path.forEach((g, i) => { f = f * (1 + g); const pv = f / Math.pow(1 + rate, i + 1); pvSum += pv; rows.push({ year: i + 1, g, fv: f, pv }); });
    const tv = rate > s.perp ? (f * (1 + s.perp)) / (rate - s.perp) : null;
    const pvTv = ok(tv) ? tv / Math.pow(1 + rate, 10) : null;
    const value = ok(pvTv) ? pvSum + pvTv : null;
    return { ...s, rows, tv, pvTv, pvSum, value, tvShare: div(pvTv, value) };
  });
  const probs = p.scenarios.reduce((a, s) => a + (s.p || 0), 0);
  const weighted = scen.every((s) => ok(s.value)) ? scen.reduce((a, s) => a + s.value * (s.p || 0), 0) : null;
  const C = mkt.marketCap;
  // Capitalizzazione semplice degli owner earnings (come nel foglio Lennar): OE / r, OE / (r − 2%), OE / (r − 4%).
  const simple = [0, 0.02, 0.04].map((g) => ({ g, value: rate > g ? oe / (rate - g) : null }));
  return {
    rate, oe, scen, probs, weighted,
    perShare: div(weighted, mkt.shares),
    ratio: div(weighted, C),
    mos: ok(weighted) && ok(C) ? (weighted - C) / weighted : null,
    upside: ok(weighted) && ok(C) ? (weighted - C) / C : null,
    simple: simple.map((x) => ({ ...x, perShare: div(x.value, mkt.shares), mos: ok(x.value) && ok(C) ? (x.value - C) / x.value : null })),
  };
}
