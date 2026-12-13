// paste.js — Legge una tabella incollata (da Numbers, Excel, DEGIRO/Refinitiv, un 10-K in HTML o un PDF)
// e la trasforma in voci dello schema, anno per anno.

import { matchLabel, F } from './schema.js';

// Numero scritto in stile americano o italiano: "1,234.5", "1.234,5", "(1,234)", "$ 12", "-", "—".
export function parseNum(s) {
  if (s == null) return null;
  let t = String(s).trim();
  if (!t || /^[-–—]+$/.test(t) || /^(n\/?a|nm|no data)$/i.test(t)) return null;
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  t = t.replace(/[$€£¥%\s ]/g, '').replace(/^[A-Z]{3}/, '');
  if (t.startsWith('-') || t.startsWith('−') || t.startsWith('–')) { neg = !neg; t = t.slice(1); }
  if (!/^[\d.,]+$/.test(t)) return null;
  const lc = t.lastIndexOf(','), ld = t.lastIndexOf('.');
  if (lc > -1 && ld > -1) t = lc > ld ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (lc > -1) t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (ld > -1 && /^\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, '');
  const v = parseFloat(t);
  return Number.isFinite(v) ? (neg ? -v : v) : null;
}

const yearOf = (cell) => {
  const s = String(cell || '').trim();
  let m = s.match(/^(?:FY\s*)?((?:19|20)\d{2})(?:\.0)?$/i);
  if (m) return +m[1];
  m = s.match(/((?:19|20)\d{2})\s*$/); // "Dec. 31, 2025", "31/12/2025"
  return m ? +m[1] : null;
};

function splitRows(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').filter((l) => l.trim());
  const tab = lines.some((l) => l.includes('\t'));
  return lines.map((l) => {
    if (tab) return l.split('\t');
    if (l.includes(';')) return l.split(';');
    // Testo da PDF: etichetta seguita da numeri separati da spazi.
    const m = l.match(/^(.*?)((?:\s+\(?[-–—$€]?\s?[\d.,]+\)?%?|\s+[-–—]){1,25})\s*$/);
    if (m) return [m[1], ...m[2].trim().split(/\s+(?=[(\-–—$€\d])/)];
    return [l];
  }).map((r) => r.map((c) => c.trim()));
}

/**
 * text: tabella incollata. st: prospetto (is, bs, cf). scale: moltiplicatore per arrivare ai milioni
 * (1 = già in milioni, 0.001 = migliaia, 1e-6 = unità). shScale: idem per il numero di azioni.
 * Restituisce { years: [fy], rows: [{ label, id, meta, values: { fy: n } }], meta: { fy: { end, cur, src } } }.
 */
export function parseTable(text, st, scale = 1, shScale = 1) {
  const rows = splitRows(text);
  if (!rows.length) return { years: [], rows: [], meta: {} };
  // Riga d'intestazione: la prima che contiene almeno un anno nelle colonne dopo la prima.
  let hi = rows.findIndex((r) => r.slice(1).filter((c) => yearOf(c)).length >= 1);
  let cols = [];
  if (hi >= 0) cols = rows[hi].map((c, i) => (i === 0 ? null : yearOf(c)));
  else { hi = -1; }
  const years = [...new Set(cols.filter(Boolean))].sort((a, b) => b - a);
  const out = [], meta = {};
  for (let r = hi + 1; r < rows.length; r++) {
    const row = rows[r]; const label = row[0];
    if (!label) continue;
    const m = matchLabel(label, st);
    if (m && m.meta) {
      cols.forEach((fy, i) => { if (fy && row[i]) (meta[fy] ||= {})[m.meta] = row[i]; });
      continue;
    }
    const values = {};
    cols.forEach((fy, i) => {
      if (!fy || values[fy] != null) return; // colonne duplicate (es. % accanto ai valori): vale la prima
      const v = parseNum(row[i]);
      if (v != null) values[fy] = v;
    });
    if (!Object.keys(values).length) continue;
    out.push({ label, id: m ? m.id : null, values });
  }
  // Righe con la stessa voce: tiene la prima (es. "Revenue" e "Total Revenue").
  const seen = new Set();
  for (const r of out) { if (r.id && seen.has(r.id)) r.dup = true; else if (r.id) seen.add(r.id); }
  return { years, rows: out, meta, scale, shScale };
}

/** Converte le righe riconosciute in valori dello schema (milioni / per azione / milioni di azioni). */
export function toYearValues(parsed, st) {
  const res = {};
  for (const r of parsed.rows) {
    if (!r.id || r.dup) continue;
    const f = F[r.id];
    for (const [fy, v0] of Object.entries(r.values)) {
      let v = v0;
      if (f.t === 'm') v = v0 * parsed.scale;
      else if (f.t === 'sh') v = v0 * parsed.shScale;
      (res[fy] ||= {})[r.id] = v;
    }
  }
  // Uscite scritte in positivo nei 10-K (capex, dividendi, riacquisti): nello schema sono negative.
  for (const v of Object.values(res)) for (const k of ['capex', 'dividendsPaid', 'buybacks']) if (v[k] > 0 && st === 'cf') v[k] = -v[k];
  return res;
}
