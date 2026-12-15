// Completa i bilanci riclassificati con i prospetti "come depositati".
// Quando la SEC non fornisce una voce con un codice standard (es. Alphabet 2013–2020 espone gli ammortamenti
// con un codice proprio), la si ricava dalle righe del prospetto depositato. Si riempiono solo i buchi:
// i valori già presenti (SEC, incollati o inseriti a mano) non vengono mai toccati.

import { mergeAsReported } from './sec.js';
import { groupAsReported } from './groups.js';

const NOT_DA = /\b(debt|discounts?|premiums?|financing costs|issuance costs|deferred (commissions|costs|contract)|operating lease|right-of-use|lease assets|accretion)\b/i;

// campo → come ricavarlo: voce di sintesi (g) e, se serve, solo alcune sue righe (l = nome, not = esclusioni).
const RULES = {
  cf: {
    cfNetIncome: { g: 'ni' },
    depreciation: { g: 'noncash', l: /\b(depreciation|amortization)\b/i, not: NOT_DA },
    sbc: { g: 'noncash', l: /\b(stock|share)-based\b/i },
    deferredTaxes: { g: 'noncash', l: /\bdeferred (income )?tax/i },
    cfo: { g: 'cfo' },
    capex: { g: 'capex', l: /\b(purchases? of property|capital expenditures|additions to property|purchases? of (fixed|productive) assets|expenditures for property)\b/i, sign: -1 },
    cfi: { g: 'cfi' },
    dividendsPaid: { g: 'div', sign: -1 },
    buybacks: { g: 'equity', l: /\b(repurchases?|buy-?backs?|treasury)\b/i, sign: -1 },
    cff: { g: 'cff' },
    netChangeCash: { g: 'chg' },
  },
  is: {
    revenue: { g: 'rev' },
    operatingIncome: { g: 'ebit' },
    pretaxIncome: { g: 'ebt' },
    incomeTax: { g: 'tax' },
    netIncome: { g: 'ni' },
    daIs: { g: 'da' },
  },
  bs: {
    totalCurrentAssets: { g: 'totca' },
    totalAssets: { g: 'ta' },
    accountsPayable: { g: 'ap' },
    totalCurrentLiabilities: { g: 'totcl' },
    totalEquity: { g: 'eq' },
  },
};

const ok = (x) => x != null && Number.isFinite(x);

function anchorFromCo(co) {
  const out = {};
  for (const [fy, y] of Object.entries(co.years || {})) { const v = y.v || {}; out[fy] = { revenue: v.revenue ?? null, netIncome: v.netIncome ?? null, totalAssets: v.totalAssets ?? null }; }
  return out;
}

/** Restituisce { fy: { campo: valore } } con i soli valori mancanti ricavabili dai prospetti depositati. */
export function fillFromAsReported(co, filings) {
  const out = {};
  if (!filings || !filings.length) return out;
  const anchor = anchorFromCo(co);
  for (const [st, rules] of Object.entries(RULES)) {
    let groups;
    try {
      const m = mergeAsReported(filings, st, 'orig', anchor);
      if (!m.rows.length) continue;
      groups = groupAsReported(m, st) || [];
    } catch { continue; }
    const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
    for (const [field, R] of Object.entries(rules)) {
      const g = byId[R.g]; if (!g) continue;
      for (const fy of Object.keys(co.years || {})) {
        const have = co.years[fy].v && co.years[fy].v[field];
        if (ok(have)) continue;
        let val = null;
        if (R.l) {
          const rows = g.rows.filter((r) => R.l.test(r.l) && !(R.not && R.not.test(r.l)) && ok(r.v[fy]));
          if (rows.length) val = rows.reduce((a, r) => a + r.v[fy], 0);
        } else if (ok(g.v[fy])) val = g.v[fy];
        if (!ok(val)) continue;
        if (R.sign === -1 && val > 0) val = -val;
        (out[fy] ||= {})[field] = val;
      }
    }
  }
  return out;
}
