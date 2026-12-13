// market.js — Prezzi e tassi. Quotazione e capitalizzazione: Finnhub. Storico mensile dei prezzi
// e rendimento del Treasury a 30 anni: Alpha Vantage. Se le chiavi ci sono già in The Portfolio
// (stesso indirizzo web) si usano quelle; altrimenti si inseriscono in Impostazioni.

const DAY = 86400000;
const loadLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const saveLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export function keys() {
  const own = loadLS('ta.keys', {}); const pf = loadLS('tp.keys', {});
  return { finnhub: own.finnhub || pf.finnhub || '', alphavantage: own.alphavantage || pf.alphavantage || '', fromPortfolio: !own.finnhub && !!pf.finnhub };
}
export function setKeys(k) { saveLS('ta.keys', { ...loadLS('ta.keys', {}), ...k }); }

async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }
const fhSym = (s) => String(s).replace('-', '.');
const avSym = (s) => String(s).replace('.', '-');

// ---------- Quotazioni (Finnhub) ----------
let quotes = loadLS('ta.quotes', {});
export const getQuote = (t) => quotes[t] || null;
export async function updateQuote(ticker) {
  const k = keys().finnhub; if (!k) return null;
  const q = await getJSON(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(fhSym(ticker))}&token=${encodeURIComponent(k)}`).catch(() => null);
  const p = await getJSON(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(fhSym(ticker))}&token=${encodeURIComponent(k)}`).catch(() => null);
  if (!q || !q.c) return quotes[ticker] || null;
  quotes[ticker] = {
    price: q.c, prevClose: q.pc, pct: q.dp, t: q.t ? q.t * 1000 : Date.now(), fetched: Date.now(),
    shares: p && p.shareOutstanding ? p.shareOutstanding : (quotes[ticker] || {}).shares || null, // milioni
    mcap: p && p.marketCapitalization ? p.marketCapitalization : null, // milioni
    cur: p && p.currency, name: p && p.name, exchange: p && p.exchange, industry: p && p.finnhubIndustry,
  };
  saveLS('ta.quotes', quotes);
  return quotes[ticker];
}

// ---------- Alpha Vantage (25 richieste al giorno nella versione gratuita) ----------
async function av(params) {
  const k = keys().alphavantage; if (!k) throw new Error('Manca la chiave Alpha Vantage (Impostazioni).');
  const j = await getJSON(`https://www.alphavantage.co/query?${params}&apikey=${encodeURIComponent(k)}`);
  if (j.Note || j.Information) throw new Error('Alpha Vantage: limite giornaliero raggiunto o funzione non disponibile. Riprova domani.');
  if (j['Error Message']) throw new Error('Alpha Vantage: simbolo non trovato.');
  return j;
}

/** Storico mensile: [[data, chiusura, chiusura rettificata, dividendo]] dal più vecchio. Cache di un giorno. */
export async function monthly(store, ticker, force = false) {
  const key = 'px:' + ticker;
  const c = await store.getKV(key);
  if (c && !force && Date.now() - c.t < DAY) return c.s;
  let j, s;
  try {
    j = await av(`function=TIME_SERIES_MONTHLY_ADJUSTED&symbol=${encodeURIComponent(avSym(ticker))}`);
    const ser = j['Monthly Adjusted Time Series'] || {};
    s = Object.entries(ser).map(([d, x]) => [d, +x['4. close'], +x['5. adjusted close'], +x['7. dividend amount'] || 0]);
  } catch (e) {
    if (c) return c.s;
    j = await av(`function=TIME_SERIES_MONTHLY&symbol=${encodeURIComponent(avSym(ticker))}`);
    const ser = j['Monthly Time Series'] || {};
    s = Object.entries(ser).map(([d, x]) => [d, +x['4. close'], +x['4. close'], 0]);
  }
  s.sort((a, b) => a[0].localeCompare(b[0]));
  if (s.length) await store.setKV(key, { t: Date.now(), s });
  return s.length ? s : (c ? c.s : []);
}
export async function cachedMonthly(store, ticker) { const c = await store.getKV('px:' + ticker); return c ? c.s : null; }

/** Rendimento del Treasury a 30 anni (decimale, es. 0,055). Cache di un giorno. */
export async function treasury30(force = false) {
  const c = loadLS('ta.tbond', null);
  if (c && !force && Date.now() - c.t < DAY) return c;
  const j = await av('function=TREASURY_YIELD&interval=daily&maturity=30year');
  const d = (j.data || []).find((x) => x.value && x.value !== '.');
  if (!d) throw new Error('Rendimento non disponibile');
  const out = { t: Date.now(), v: +d.value / 100, date: d.date };
  saveLS('ta.tbond', out);
  return out;
}
export const cachedTreasury = () => loadLS('ta.tbond', null);

/** Prezzo di fine esercizio e prezzo medio dei 12 mesi, per ogni esercizio (fy → { priceEnd, priceAvg }). */
export function pricesByYear(series, years) {
  const out = {};
  if (!series || !series.length) return out;
  for (const [fy, end] of years) {
    if (!end) continue;
    const lim = new Date(Date.parse(end) + 6 * DAY).toISOString().slice(0, 10);
    const from = new Date(Date.parse(end) - 365 * DAY).toISOString().slice(0, 10);
    const upTo = series.filter((x) => x[0] <= lim);
    if (!upTo.length) continue;
    const last = upTo[upTo.length - 1];
    if (Date.parse(end) - Date.parse(last[0]) > 40 * DAY) continue;
    const win = upTo.filter((x) => x[0] > from);
    out[fy] = { priceEnd: last[1], priceAvg: win.length ? win.reduce((a, x) => a + x[1], 0) / win.length : null };
  }
  return out;
}
