// sec.js — Dati della SEC (EDGAR): ricerca del ticker, bilanci XBRL per lo schema riclassificato,
// elenco dei 10-K depositati, prospetti "come depositati" (report R del deposito) e testo dei documenti.

import { FIELDS } from './schema.js';
import { parseNum } from './paste.js';

const DAY = 86400000;
const pad10 = (cik) => String(cik).padStart(10, '0');
const annualForm = (f) => /^(10-K|10-K405|10-KT|20-F|40-F)(\/A)?$/.test(f || '');
const fyOf = (end) => { const d = new Date(end + 'T12:00:00Z'); const m = d.getUTCMonth() + 1, day = d.getUTCDate(); return m === 1 && day <= 10 ? d.getUTCFullYear() - 1 : d.getUTCFullYear(); };
const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

// Concetti IFRS (società estere che depositano il 20-F con i principi IFRS).
const IFRS = {
  revenue: ['Revenue', 'RevenueFromContractsWithCustomers'], costOfRevenue: ['CostOfSales'], grossProfit: ['GrossProfit'],
  operatingIncome: ['ProfitLossFromOperatingActivities'], pretaxIncome: ['ProfitLossBeforeTax'], incomeTax: ['IncomeTaxExpenseContinuingOperations'],
  netIncomeTotal: ['ProfitLoss'], netIncome: ['ProfitLossAttributableToOwnersOfParent'], minorityIs: ['ProfitLossAttributableToNoncontrollingInterests'],
  epsDiluted: ['DilutedEarningsLossPerShare'], dilutedShares: ['AdjustedWeightedAverageShares'],
  cash: ['CashAndCashEquivalents'], receivables: ['TradeAndOtherCurrentReceivables', 'CurrentTradeReceivables'], inventory: ['Inventories'],
  totalCurrentAssets: ['CurrentAssets'], ppeNet: ['PropertyPlantAndEquipment'], goodwill: ['Goodwill'], intangibles: ['IntangibleAssetsOtherThanGoodwill'],
  totalAssets: ['Assets'], accountsPayable: ['TradeAndOtherCurrentPayables'], totalCurrentLiabilities: ['CurrentLiabilities'],
  longTermDebt: ['NoncurrentBorrowings', 'LongtermBorrowings'], shortTermDebt: ['CurrentBorrowings', 'ShorttermBorrowings'],
  totalLiabilities: ['Liabilities'], retainedEarnings: ['RetainedEarnings'], treasuryStock: ['TreasuryShares'], totalEquity: ['EquityAttributableToOwnersOfParent'],
  minorityBs: ['NoncontrollingInterests'], sharesOutstanding: ['NumberOfSharesOutstanding'],
  cfNetIncome: ['ProfitLoss'], depreciation: ['DepreciationAndAmortisationExpense', 'AdjustmentsForDepreciationAndAmortisationExpense'],
  cfo: ['CashFlowsFromUsedInOperatingActivities'], cfi: ['CashFlowsFromUsedInInvestingActivities'], cff: ['CashFlowsFromUsedInFinancingActivities'],
  capex: ['PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities', 'PurchaseOfPropertyPlantAndEquipment'],
  dividendsPaid: ['DividendsPaidClassifiedAsFinancingActivities', 'DividendsPaid'], cashTaxesPaid: ['IncomeTaxesPaidRefundClassifiedAsOperatingActivities'],
  cashInterestPaid: ['InterestPaidClassifiedAsOperatingActivities'], buybacks: ['PaymentsToAcquireOrRedeemEntitysShares'],
};

// Voci straordinarie riconoscibili nei dati XBRL. eff: effetto sull'utile di un valore positivo (−1 = onere, +1 = provento).
// net: già al netto delle imposte. Alcune voci possono essere comprese in altre (es. svalutazioni dentro le ristrutturazioni).
export const ONE_OFF = [
  { c: 'RestructuringCharges', it: 'Costi di ristrutturazione', eff: -1 },
  { c: 'RestructuringSettlementAndImpairmentProvisions', it: 'Ristrutturazioni e svalutazioni', eff: -1 },
  { c: 'GoodwillImpairmentLoss', it: 'Svalutazione dell’avviamento', eff: -1 },
  { c: 'ImpairmentOfIntangibleAssetsExcludingGoodwill', it: 'Svalutazione di immobilizzazioni immateriali', eff: -1 },
  { c: 'AssetImpairmentCharges', it: 'Svalutazioni di attività', eff: -1 },
  { c: 'ImpairmentOfLongLivedAssetsHeldForUse', it: 'Svalutazione di immobilizzazioni in uso', eff: -1 },
  { c: 'ImpairmentOfRealEstate', it: 'Svalutazione di immobili e terreni', eff: -1 },
  { c: 'InventoryWriteDown', it: 'Svalutazione delle rimanenze', eff: -1 },
  { c: 'OtherThanTemporaryImpairmentLossesInvestmentsPortionRecognizedInEarningsNet', it: 'Svalutazione di investimenti', eff: -1 },
  { c: 'GainLossOnSaleOfPropertyPlantEquipment', it: 'Plus (minus)valenze da cessione di immobilizzazioni', eff: 1 },
  { c: 'GainLossOnDispositionOfAssets', it: 'Plus (minus)valenze da cessione di attività', eff: 1 },
  { c: 'DisposalGroupNotDiscontinuedOperationGainLossOnDisposal', it: 'Plus (minus)valenze da cessione di rami d’azienda', eff: 1 },
  { c: 'GainLossOnSaleOfBusiness', it: 'Plus (minus)valenze da cessione di attività aziendali', eff: 1 },
  { c: 'GainLossOnInvestments', it: 'Utili (perdite) su investimenti', eff: 1 },
  { c: 'EquitySecuritiesFvNiGainLoss', it: 'Utili (perdite) su azioni valutate al fair value', eff: 1 },
  { c: 'GainsLossesOnExtinguishmentOfDebt', it: 'Utili (perdite) da estinzione del debito', eff: 1 },
  { c: 'LitigationSettlementExpense', it: 'Costi per contenziosi e transazioni', eff: -1 },
  { c: 'LossContingencyLossInPeriod', it: 'Accantonamenti per passività potenziali', eff: -1 },
  { c: 'BusinessCombinationAcquisitionRelatedCosts', it: 'Costi di acquisizione', eff: -1 },
  { c: 'IncomeLossFromDiscontinuedOperationsNetOfTax', it: 'Risultato delle attività cessate (netto imposte)', eff: 1, net: 1 },
  { c: 'IncomeLossFromDiscontinuedOperationsNetOfTaxAttributableToReportingEntity', it: 'Risultato delle attività cessate (netto imposte)', eff: 1, net: 1 },
  { c: 'TaxCutsAndJobsActOf2017IncompleteAccountingChangeInTaxRateDeferredTaxLiabilityProvisionalIncomeTaxExpense', it: 'Effetto della riforma fiscale USA 2017', eff: -1, net: 1 },
];

// ---------------- Ticker → CIK ----------------
export async function lookupTicker(sync, store, ticker) {
  const t = ticker.trim().toUpperCase().replace('.', '-');
  let cache = await store.getKV('sec:tickers');
  if (!cache || Date.now() - cache.t > 7 * DAY) {
    const j = await sync.secFetch('/files/company_tickers.json');
    const map = {};
    for (const x of Object.values(j)) map[String(x.ticker).toUpperCase()] = [x.cik_str, x.title];
    cache = { t: Date.now(), map };
    await store.setKV('sec:tickers', cache);
  }
  const hit = cache.map[t] || cache.map[t.replace('-', '.')];
  return hit ? { cik: hit[0], name: hit[1] } : null;
}

// ---------------- Bilanci XBRL → schema riclassificato ----------------
export async function fetchFacts(sync, cik) { return sync.secFetch(`/api/xbrl/companyfacts/CIK${pad10(cik)}.json`); }

function unitsOf(node, kind) {
  if (!node || !node.units) return null;
  const keys = Object.keys(node.units);
  let k;
  if (kind === 'sh') k = keys.find((u) => u === 'shares');
  else if (kind === 'ps') k = keys.find((u) => /\/shares$/.test(u) && u.startsWith('USD')) || keys.find((u) => /\/shares$/.test(u));
  else k = keys.find((u) => u === 'USD') || keys.find((u) => /^[A-Z]{3}$/.test(u));
  return k ? { unit: k, facts: node.units[k] } : null;
}

/**
 * Converte i "company facts" della SEC in anni dello schema.
 * Restituisce { name, cur, years: { fy: { end, src, filed, v } } }.
 */
export function mapFacts(json) {
  const facts = json.facts || {};
  const gaap = facts['us-gaap'] || {}, ifrs = facts['ifrs-full'] || {}, dei = facts.dei || {};
  const useIfrs = Object.keys(ifrs).length > Object.keys(gaap).length;
  const node = (concept) => {
    if (concept.startsWith('dei:')) return dei[concept.slice(4)];
    return useIfrs ? ifrs[concept] : gaap[concept];
  };
  const conceptsFor = (f) => (useIfrs ? (IFRS[f.id] || []) : (f.sec || []));
  let cur = null;

  // 1) Date di chiusura degli esercizi: dai flussi annuali (340–380 giorni) dei depositi annuali.
  const ends = [];
  const keyConcepts = useIfrs ? ['Revenue', 'ProfitLoss', 'CashFlowsFromUsedInOperatingActivities'] : ['NetIncomeLoss', 'ProfitLoss', 'Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'NetCashProvidedByUsedInOperatingActivities'];
  for (const c of keyConcepts) {
    const u = unitsOf(node(c), 'm'); if (!u) continue;
    cur = cur || u.unit;
    for (const x of u.facts) if (x.start && annualForm(x.form)) { const d = days(x.start, x.end); if (d > 340 && d < 380) ends.push(x.end); }
  }
  ends.sort();
  const fyEnds = [];
  for (const e of ends) { const last = fyEnds[fyEnds.length - 1]; if (!last || days(last, e) > 20) fyEnds.push(e); else fyEnds[fyEnds.length - 1] = e; }
  const years = {};
  for (const e of fyEnds) years[fyOf(e)] = { end: e, src: 'SEC', v: {} };

  // 2) Per ogni voce e ogni esercizio: il primo concetto disponibile, il valore depositato più di recente.
  const pick = (f, concept, fyEnd) => {
    const kind = f.t === 'sh' ? 'sh' : f.t === 'ps' ? 'ps' : 'm';
    const u = unitsOf(node(concept), kind); if (!u) return null;
    const flow = f.st === 'is' || f.st === 'cf';
    const isDei = concept.startsWith('dei:');
    let best = null;
    for (const x of u.facts) {
      if (!annualForm(x.form)) continue;
      if (flow) { if (!x.start) continue; const d = days(x.start, x.end); if (d < 340 || d > 380) continue; if (days(x.end, fyEnd) > 10) continue; }
      else if (isDei) { const dd = (Date.parse(x.end) - Date.parse(fyEnd)) / DAY; if (dd < -10 || dd > 150) continue; }
      else { if (x.start) continue; if (days(x.end, fyEnd) > 10) continue; }
      if (!best || x.filed > best.filed) best = x;
    }
    if (!best) return null;
    let v = best.val;
    if (kind === 'm' || kind === 'sh') v = v / 1e6;
    return { v, filed: best.filed, form: best.form };
  };
  for (const f of FIELDS) {
    if (f.st === 'mk') continue;
    const cs = conceptsFor(f); if (!cs.length) continue;
    for (const fy of Object.keys(years)) {
      const y = years[fy];
      for (const c of cs) {
        const r = pick(f, c, y.end);
        if (r) { y.v[f.id] = f.neg && r.v > 0 ? -r.v : r.v; if (!y.filed || r.filed > y.filed) { y.filed = r.filed; y.form = r.form; } break; }
      }
    }
  }
  // Debiti a lungo: se c'è solo il totale (con la quota corrente), si toglie la quota corrente.
  if (!useIfrs) for (const fy of Object.keys(years)) {
    const y = years[fy];
    if (y.v.longTermDebt == null) { const r = pick({ st: 'bs', t: 'm' }, 'LongTermDebt', y.end); if (r) y.v.longTermDebt = r.v - (y.v.currentLTDebt || 0); }
  }
  // Interessi passivi esposti solo al netto ("Interest expense, net"): se il netto è negativo, è un onere.
  if (!useIfrs) for (const fy of Object.keys(years)) {
    const y = years[fy];
    if (y.v.interestExpense != null) continue;
    for (const c of ['InterestIncomeExpenseNonoperatingNet', 'InterestIncomeExpenseNet', 'InterestRevenueExpenseNet']) {
      const r = pick({ st: 'is', t: 'm' }, c, y.end);
      if (r) { if (r.v < 0) y.v.interestExpense = -r.v; break; }
    }
  }
  // Voci straordinarie o non ricorrenti (importi in milioni, come pubblicati: oneri positivi, proventi positivi).
  if (!useIfrs) for (const fy of Object.keys(years)) {
    const y = years[fy]; const x = {};
    for (const o of ONE_OFF) {
      const r = pick({ st: 'is', t: 'm' }, o.c, y.end);
      if (r && r.v) x[o.c] = r.v;
    }
    if (Object.keys(x).length) y.x = x;
  }
  for (const fy of Object.keys(years)) if (Object.keys(years[fy].v).length < 3) delete years[fy];
  return { name: json.entityName, cur: cur || 'USD', years, ifrs: useIfrs };
}

// ---------------- Elenco dei depositi annuali ----------------
export async function annualFilings(sync, cik) {
  const j = await sync.secFetch(`/submissions/CIK${pad10(cik)}.json`);
  const cols = [j.filings.recent];
  for (const f of (j.filings.files || [])) { try { cols.push(await sync.secFetch(`/submissions/${f.name}`)); } catch {} }
  const out = [];
  for (const c of cols) {
    for (let i = 0; i < (c.form || []).length; i++) {
      if (!annualForm(c.form[i])) continue;
      out.push({ acc: c.accessionNumber[i], form: c.form[i], filed: c.filingDate[i], report: c.reportDate[i], doc: c.primaryDocument[i], xbrl: !!(c.isXBRL && c.isXBRL[i]), ixbrl: !!(c.isInlineXBRL && c.isInlineXBRL[i]) });
    }
  }
  out.sort((a, b) => b.filed.localeCompare(a.filed));
  for (const f of out) f.fy = f.report ? fyOf(f.report) : null;
  return { name: j.name, tickers: j.tickers, fyEnd: j.fiscalYearEnd, sic: j.sicDescription, filings: out };
}

export const accPath = (cik, acc) => `/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, '')}`;
export const docUrl = (cik, f) => `https://www.sec.gov${accPath(cik, f.acc)}/${f.doc}`;
export const viewerUrl = (cik, f) => (f.ixbrl ? `https://www.sec.gov/ix?doc=${accPath(cik, f.acc)}/${f.doc}` : docUrl(cik, f));
export const indexUrl = (cik, f) => `https://www.sec.gov${accPath(cik, f.acc)}/${f.acc}-index.htm`;

// ---------------- Prospetti come depositati (report R del deposito XBRL) ----------------
export async function filingReports(sync, cik, acc) {
  const xml = await sync.secFetch(`${accPath(cik, acc)}/FilingSummary.xml`, 'text');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const reps = [...doc.querySelectorAll('Report')].map((r) => ({
    file: (r.querySelector('HtmlFileName') || {}).textContent || null,
    short: ((r.querySelector('ShortName') || {}).textContent || '').trim(),
    long: ((r.querySelector('LongName') || {}).textContent || '').trim(),
    cat: ((r.querySelector('MenuCategory') || {}).textContent || '').trim(),
    pos: +((r.querySelector('Position') || {}).textContent || 0),
  })).filter((r) => r.file && /^R\d+\.htm$/i.test(r.file));
  return reps;
}

// Quale report è quale prospetto.
export function classifyReports(reps) {
  const st = reps.filter((r) => /statement/i.test(r.cat) || /statement/i.test(r.long)).filter((r) => !/parenthetical/i.test(r.short));
  const find = (re, not) => st.find((r) => re.test(r.short) && !(not && not.test(r.short)));
  return {
    bs: find(/balance sheet|financial position|financial condition/i),
    is: find(/operations|earnings|statements? of income|income statements?|profit or loss|statements? of (net )?income/i, /^(consolidated )?statements? of comprehensive (income|loss)$/i),
    ci: find(/comprehensive/i, /operations and comprehensive|earnings and comprehensive/i),
    cf: find(/cash flow/i),
    eq: find(/equity|stockholders|shareholders|changes in deficit/i, /balance sheet/i),
  };
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function isoFromHeader(s) {
  const m = String(s).match(/([A-Za-z]{3,5})\.?\s+(\d{1,2}),\s+(\d{4})/);
  if (!m) return null;
  const mo = MONTHS[m[1].toLowerCase().slice(0, m[1].toLowerCase() === 'sept' ? 4 : 3)];
  return mo ? `${m[3]}-${String(mo).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}` : null;
}
function scaleOf(text, what) {
  const t = text.toLowerCase();
  const m = what === 'sh' ? t.match(/shares in (thousands|millions|billions)/) : t.match(/\$ in (thousands|millions|billions)/) || t.match(/in (thousands|millions|billions)/);
  const f = (w) => ({ thousands: 1e3, millions: 1e6, billions: 1e9 }[w] || 1);
  if (m) return f(m[1]);
  if (what === 'sh') {
    if (/except (per )?share|except shares/.test(t) && !/except per share/.test(t)) return 1;
    const mm = t.match(/in (thousands|millions|billions)/); return mm ? f(mm[1]) : 1;
  }
  return 1;
}

/** Legge una pagina R*.htm: { title, cols: [{ label, end, fy, months }], rows: [{ c, l, v: [milioni|per azione], h, ps, sh }] }. */
export function parseReport(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const table = doc.querySelector('table.report') || doc.querySelector('table');
  if (!table) return null;
  const trs = [...table.querySelectorAll('tr')];
  const head = trs.filter((tr) => tr.querySelector('th'));
  const titleCell = head[0] && head[0].querySelector('th');
  const titleText = titleCell ? titleCell.textContent.replace(/\s+/g, ' ').trim() : '';
  const headText = head.map((tr) => tr.textContent).join(' ').replace(/\s+/g, ' ');
  const title = titleText.split(' - ')[0].trim();
  const mScale = scaleOf(/in (thousands|millions|billions)/i.test(titleText) ? titleText : headText, 'm'), sScale = scaleOf(/in (thousands|millions|billions)/i.test(titleText) ? titleText : headText, 'sh');
  // Colonne: gruppi ("12 Months Ended") nella prima riga, date nella seconda.
  let cols = [];
  if (head.length >= 2) {
    const groups = [];
    [...head[0].querySelectorAll('th')].slice(1).forEach((th) => { const n = +(th.getAttribute('colspan') || 1); for (let i = 0; i < n; i++) groups.push(th.textContent.replace(/\s+/g, ' ').trim()); });
    const dates = [...head[1].querySelectorAll('th')].map((th) => th.textContent.replace(/\s+/g, ' ').trim());
    cols = dates.map((d, i) => ({ label: d, group: groups[i] || '' }));
  } else if (head.length === 1) {
    cols = [...head[0].querySelectorAll('th')].slice(1).map((th) => ({ label: th.textContent.replace(/\s+/g, ' ').trim(), group: '' }));
  }
  cols = cols.map((c) => { const end = isoFromHeader(c.label); const mm = (c.group.match(/(\d+)\s+months/i) || [])[1]; return { ...c, end, fy: end ? fyOf(end) : null, months: mm ? +mm : null }; });
  const rows = [];
  for (const tr of trs) {
    const pl = tr.querySelector('td.pl'); if (!pl) continue;
    const a = pl.querySelector('a[onclick]');
    const m = a && (a.getAttribute('onclick') || '').match(/defref_([^']+)'/);
    const c = m ? m[1].replace(/^([a-z0-9-]+)_/i, '$1:') : null;
    const l = pl.textContent.replace(/\s+/g, ' ').trim();
    const cells = [...tr.querySelectorAll('td')].slice(1).filter((td) => !td.classList.contains('fn'));
    const ps = /PerShare|per share|EarningsPerShare|DividendsDeclared.*PerShare/i.test((c || '') + ' ' + l);
    const sh = !ps && /(SharesOutstanding|NumberOfShares|SharesIssued|WeightedAverage.*Shares|StockSharesOutstanding)/i.test(c || '') || (!ps && /\bshares\b/i.test(l) && /weighted|outstanding|issued/i.test(l));
    const v = cells.slice(0, cols.length || cells.length).map((td) => {
      const txt = td.textContent.replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
      const n = parseNum(txt);
      if (n == null) return null;
      if (ps) return n;
      return sh ? (n * sScale) / 1e6 : (n * mScale) / 1e6;
    });
    // Titolo di gruppo: concetto "Abstract" (o nessun concetto) e nessun valore. Una voce vera senza valori resta una voce.
    const h = v.every((x) => x == null) && (!c || /Abstract$/.test(c));
    rows.push({ c, l, v, h, ps, sh });
  }
  return { title, scaleText: titleText.slice(title.length).replace(/^\s*-\s*/, ''), cols, rows };
}

/** Scarica e legge i prospetti principali di un deposito. */
export async function fetchAsReported(sync, cik, filing) {
  const reps = await filingReports(sync, cik, filing.acc);
  const k = classifyReports(reps);
  const statements = {};
  for (const key of ['is', 'bs', 'cf', 'ci', 'eq']) {
    const r = k[key]; if (!r) continue;
    try {
      const html = await sync.secFetch(`${accPath(cik, filing.acc)}/${r.file}`, 'text');
      const p = parseReport(html);
      if (p && p.rows.length) statements[key] = { ...p, file: r.file, short: r.short };
    } catch {}
  }
  return {
    acc: filing.acc, form: filing.form, filed: filing.filed, report: filing.report, fy: filing.fy, doc: filing.doc, ixbrl: filing.ixbrl,
    statements, reports: reps.map((r) => ({ file: r.file, short: r.short, cat: r.cat })),
  };
}

/**
 * Correzione dell'unità di misura di ogni deposito (alcuni report non dichiarano bene migliaia/milioni).
 * Confronta i valori di un deposito con quelli dei depositi più recenti per gli stessi anni e con lo schema
 * riclassificato (anchor: fy → { revenue, netIncome, totalAssets } in milioni). Restituisce Map(acc → fattore).
 */
const ANCHOR_KEYS = { revenue: /(^|[_:])(Revenues|RevenueFromContractWithCustomerExcludingAssessedTax|SalesRevenueNet)$/, netIncome: /(^|[_:])NetIncomeLoss$/, totalAssets: /(^|[_:])Assets$/ };
function factorOf(ratios) {
  if (ratios.length < 1) return 1;
  const r = ratios.map(Math.abs).sort((a, b) => a - b)[Math.floor(ratios.length / 2)];
  if (r > 700 && r < 1400) return 1e-3;
  if (r > 7e5 && r < 1.4e6) return 1e-6;
  if (r > 1 / 1400 && r < 1 / 700) return 1e3;
  return 1;
}
export function scaleFactors(filings, st, anchor) {
  const fs = filings.filter((f) => f.statements && f.statements[st]).sort((a, b) => (b.fy || 0) - (a.fy || 0) || b.filed.localeCompare(a.filed));
  const out = new Map(); const ref = new Map(); // "concetto|anno" → valore corretto
  for (const f of fs) {
    const S = f.statements[st];
    const cols = S.cols.map((c, i) => ({ ...c, i })).filter((c) => c.fy && (c.months == null || c.months >= 12));
    const viaAnchor = [], viaRef = [];
    const top = new Map(); // concetto|anno → valore assoluto più grande (il totale, se il concetto si ripete per dimensione)
    for (const r of S.rows) {
      if (r.h || r.ps || r.sh || !r.c) continue;
      for (const c of cols) {
        const v = r.v[c.i]; if (v == null || !v) continue;
        const key = r.c + '|' + c.fy;
        if (!top.has(key) || Math.abs(v) > Math.abs(top.get(key).v)) top.set(key, { c: r.c, fy: c.fy, v });
      }
    }
    for (const { c, fy, v } of top.values()) {
      if (anchor && anchor[fy]) for (const [k, re] of Object.entries(ANCHOR_KEYS)) if (re.test(c) && anchor[fy][k]) viaAnchor.push(v / anchor[fy][k]);
      const rv = ref.get(c + '|' + fy); if (rv) viaRef.push(v / rv);
    }
    const k = factorOf(viaAnchor.length ? viaAnchor : viaRef);
    out.set(f.acc, k);
    for (const [key, { v }] of top) if (!ref.has(key)) ref.set(key, v * k);
  }
  return out;
}

/**
 * Prospetto pluriennale come depositato: unisce i depositi per concetto XBRL.
 * Le righe che nello stesso prospetto ripetono il concetto (es. ricavi per tipo, distinti solo da una dimensione)
 * sono tenute separate per etichetta. I titoli di gruppo sono quelli del deposito più recente.
 * mode: 'orig' = valore del deposito di quell'anno, 'last' = ultimo valore riesposto.
 * Restituisce { years: [fy], rows: [{ key, l, h, ps, sh, v: { fy: n } }], factors }.
 */
export function mergeAsReported(filings, st, mode = 'orig', anchor = null) {
  const fs = filings.filter((f) => f.statements && f.statements[st]).sort((a, b) => (b.fy || 0) - (a.fy || 0) || b.filed.localeCompare(a.filed));
  const factors = scaleFactors(fs, st, anchor);
  const rows = []; const idx = new Map(); const yearsSet = new Set();
  const norm = (l) => l.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  fs.forEach((f, fi) => {
    const S = f.statements[st]; const k = factors.get(f.acc) || 1;
    const counts = {}; for (const r of S.rows) if (r.c && !/Abstract$/.test(r.c)) counts[r.c] = (counts[r.c] || 0) + 1;
    const useCols = S.cols.map((c, i) => ({ ...c, i })).filter((c) => c.fy && (c.months == null || c.months >= 12));
    let prevPos = -1;
    for (const r0 of S.rows) {
      // Prospetti salvati con la versione precedente: una voce vera senza valori era marcata come titolo.
      const r = r0.h && r0.c && !/Abstract$/.test(r0.c) ? { ...r0, h: false } : r0;
      if (!r.h && r.v.every((x) => x == null)) continue;
      if (r.h && fi > 0) continue; // titoli di gruppo solo dal deposito più recente
      const scaled = (i) => (r.v[i] == null ? null : r.ps || r.sh ? r.v[i] : r.v[i] * k);
      let key = r.h ? 'h:' + (r.c || norm(r.l)) : r.c ? `${r.c}|${norm(r.l)}` : 'l:' + norm(r.l);
      let row = idx.get(key);
      if (!row && !r.h) {
        // Stessa voce con un'etichetta diversa (es. "Circulation" → "Subscription"): si riconosce dal concetto
        // e, se il concetto è usato da più righe, dai valori degli anni in comune.
        const same = rows.filter((x) => !x.h && (r.c ? x.c === r.c : x.key === key));
        const matches = same.filter((x) => useCols.some((c) => { const a = x.v[c.fy], b2 = scaled(c.i); return a != null && b2 != null && Math.abs(a - b2) <= Math.max(0.5, Math.abs(a) * 0.005); }));
        if (matches.length === 1) row = matches[0];
        else if (!same.length || !matches.length) {
          // Concetto cambiato tra un anno e l'altro (es. da voce aziendale a voce standard): stessi valori negli anni in comune.
          const eq = (a, b2) => a != null && b2 != null && a !== 0 && Math.abs(a - b2) <= Math.max(0.5, Math.abs(a) * 0.005);
          const cand = rows.filter((x) => !x.h && !!x.ps === !!r.ps && !!x.sh === !!r.sh && !x.taken?.has(f.acc)).filter((x) => {
            const ov = useCols.filter((c) => x.v[c.fy] != null && r.v[c.i] != null);
            return ov.length && ov.every((c) => eq(x.v[c.fy], scaled(c.i)));
          });
          if (cand.length === 1) row = cand[0];
        }
        if (row) {}
        else if (r.c && counts[r.c] === 1 && same.length === 1 && !matches.length && !useCols.some((c) => same[0].v[c.fy] != null)) row = same[0];
      }
      if (!row) {
        row = { key, c: r.c, l: r.l, h: r.h, ps: r.ps, sh: r.sh, v: {}, src: {} };
        rows.splice(prevPos + 1, 0, row);
        idx.set(key, row);
      }
      prevPos = rows.indexOf(row);
      if (r.h) continue;
      (row.taken ||= new Set()).add(f.acc);
      for (const c of useCols) {
        let val = r.v[c.i];
        if (val == null) continue;
        if (!r.ps && !r.sh) val *= k;
        yearsSet.add(c.fy);
        const own = c.fy === f.fy;
        const cur = row.src[c.fy];
        if (cur === undefined || (mode === 'orig' && own && !cur.own)) { row.v[c.fy] = val; row.src[c.fy] = { own, acc: f.acc }; }
      }
    }
  });
  const years = [...yearsSet].sort((a, b) => a - b);
  // Titoli senza voci con valori sotto di sé: si tolgono.
  for (const r of rows) delete r.taken;
  const keep = rows.filter((r, i) => { if (!r.h) return Object.keys(r.v).length > 0; const next = rows.slice(i + 1).find((x) => x.h || Object.keys(x.v).length); return next && !next.h; });
  return { years, rows: keep, factors };
}

// ---------------- Testo dei documenti (per leggerli e fare domande) ----------------
const BLOCK = /^(P|DIV|TR|LI|H[1-6]|TABLE|BR|SECTION|ARTICLE|TITLE)$/;
/** Testo semplice del documento (titoli e paragrafi su righe separate, celle di tabella separate da |). */
export function htmlToText(html) {
  return htmlToChunks(html, 1800, true);
}

/**
 * Divide il testo di un 10-K (o 20-F) nelle sue sezioni "Item". Per ogni Item tiene il tratto più lungo,
 * così l'indice iniziale (che ripete i titoli) non viene scambiato per la sezione vera.
 */
export function splitItems(text) {
  const re = /^[ \t]*(?:part\s+[ivx]+[ \t,.\-–—]*)?item[ \t\u00a0]*(\d{1,2}[a-c]?)(?:\.|:|\s|–|—|-)/gim;
  const hits = []; let m;
  while ((m = re.exec(text))) hits.push({ key: m[1].toUpperCase(), pos: m.index });
  const out = {};
  for (let i = 0; i < hits.length; i++) {
    const end = i + 1 < hits.length ? hits[i + 1].pos : text.length;
    const seg = text.slice(hits[i].pos, end);
    if (!out[hits[i].key] || seg.length > out[hits[i].key].length) out[hits[i].key] = seg;
  }
  for (const k of Object.keys(out)) if (out[k].length < 600) delete out[k];
  return out;
}

export function htmlToChunks(html, maxLen = 1800, textOnly = false) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,head').forEach((e) => e.remove());
  doc.querySelectorAll('[style*="display:none"],[style*="display: none"]').forEach((e) => e.remove());
  const parts = [];
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { const t = c.textContent.replace(/\s+/g, ' '); if (t.trim()) parts.push(t); }
      else if (c.nodeType === 1) {
        if (c.tagName === 'TD' || c.tagName === 'TH') { walk(c); parts.push(' | '); continue; }
        walk(c);
        if (BLOCK.test(c.tagName)) parts.push('\n');
      }
    }
  };
  walk(doc.body || doc);
  const text = parts.join('').replace(/[ \t]*\|[ \t|]*\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ');
  if (textOnly) return text;
  return textToChunks(text.split('\n'), maxLen);
}

// lines: righe di testo; tag(i): etichetta del punto (es. pagina). Riconosce i titoli "Item 1A." ecc. dei 10-K.
export function textToChunks(lines, maxLen = 1800, tagOf = null) {
  const chunks = []; let buf = '', sec = '', tag = '';
  const flush = () => { if (buf.trim().length > 40) chunks.push({ s: sec, p: tag, t: buf.trim() }); buf = ''; };
  lines.forEach((line, i) => {
    const l = line.trim(); if (!l) return;
    const m = l.match(/^(item\s+\d+[a-z]?)\.?\s*(.{0,90})$/i);
    if (m && l.length < 120) { flush(); sec = (m[1].replace(/\s+/g, ' ') + ' ' + m[2]).trim(); }
    if (tagOf) { const tg = tagOf(i); if (tg !== tag) { flush(); tag = tg; } }
    if (buf.length + l.length > maxLen) flush();
    buf += l + '\n';
  });
  flush();
  return chunks;
}
