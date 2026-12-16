// Proposte dai prospetti "come depositati" per le voci che mancano nei dati SEC standard.
// L'app NON le usa da sola: le mostra con le righe esatte del 10-K da cui vengono, e le registra
// come valori tuoi solo se le confermi (con il riferimento al deposito).

import { mergeAsReported } from './sec.js';
import { groupAsReported } from './groups.js';

const NOT_DA = /\b(debt|discounts?|premiums?|financing costs|issuance costs|deferred (commissions|costs|contract)|operating lease|right-of-use|lease assets|accretion)\b/i;

// campo → voce di sintesi del prospetto (g) e, se serve, solo alcune sue righe (l = nome, not = esclusioni).
export const PROPOSALS = {
  cfo: { st: 'cf', g: 'cfo' },
  capex: { st: 'cf', g: 'capex', l: /\b(purchases? of property|capital expenditures|additions to property|purchases? of (fixed|productive) assets|expenditures for property)\b/i },
  depreciation: { st: 'cf', g: 'noncash', l: /\b(depreciation|amortization)\b/i, not: NOT_DA },
  cfNetIncome: { st: 'cf', g: 'ni' },
};

const ok = (x) => x != null && Number.isFinite(x);

/**
 * Restituisce { campo: { fy: { v, parts: [{ l, v }], acc } } } solo per gli anni in cui il campo manca
 * nei dati del titolo. acc = deposito da cui vengono i numeri.
 */
export function proposeFromAsReported(co, filings, fields) {
  const out = {};
  if (!filings || !filings.length) return out;
  const anchor = {};
  for (const [fy, y] of Object.entries(co.years || {})) { const v = y.v || {}; anchor[fy] = { revenue: v.revenue ?? null, netIncome: v.netIncome ?? null, totalAssets: v.totalAssets ?? null }; }
  const cache = {};
  const groupsOf = (st) => {
    if (!(st in cache)) { try { cache[st] = groupAsReported(mergeAsReported(filings, st, 'orig', anchor), st) || []; } catch { cache[st] = []; } }
    return cache[st];
  };
  for (const field of fields) {
    const R = PROPOSALS[field]; if (!R) continue;
    const g = groupsOf(R.st).find((x) => x.id === R.g); if (!g) continue;
    for (const fy of Object.keys(co.years || {})) {
      if (ok(co.years[fy].v && co.years[fy].v[field])) continue;
      const rows = g.rows.filter((r) => ok(r.v[fy]) && (!R.l || (R.l.test(r.l) && !(R.not && R.not.test(r.l)))));
      if (!rows.length) continue;
      const v = rows.reduce((a, r) => a + r.v[fy], 0);
      const acc = rows[0].src && rows[0].src[fy] ? rows[0].src[fy].acc : null;
      (out[field] ||= {})[fy] = { v, parts: rows.map((r) => ({ l: r.l, v: r.v[fy] })), acc };
    }
  }
  return out;
}
