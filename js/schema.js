// schema.js — Le voci del bilancio riclassificato (schema standard, uguale per tutte le aziende).
// Ogni voce: id, etichetta italiana, prospetto (is, bs, cf, mk), tipo (m = importo in milioni, ps = per azione,
// sh = azioni in milioni, pct = percentuale), concetti XBRL della SEC in ordine di preferenza e nomi alternativi
// per il riconoscimento delle tabelle incollate (Refinitiv/DEGIRO, 10-K, Numbers).

export const STATEMENTS = {
  is: 'Conto economico',
  bs: 'Stato patrimoniale',
  cf: 'Rendiconto finanziario',
  mk: 'Dati di mercato',
};

// neg: la SEC lo pubblica positivo ma nello schema è un'uscita (segno meno).
// calc: voce che l'app calcola se manca (vedi fillDerived).
// sum: riga di totale (in grassetto).
export const FIELDS = [
  // ---------------- Conto economico ----------------
  { id: 'revenue', st: 'is', t: 'm', it: 'Ricavi', sum: 1,
    sec: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'SalesRevenueGoodsNet', 'SalesRevenueServicesNet', 'RevenuesNetOfInterestExpense'],
    al: ['revenue', 'total revenue', 'revenues', 'total revenues', 'net revenues', 'net revenue', 'net sales', 'sales', 'total net sales', 'total net revenue', 'ricavi', 'ricavi totali', 'ricavi delle vendite'] },
  { id: 'costOfRevenue', st: 'is', t: 'm', it: 'Costo del venduto',
    sec: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold', 'CostOfServices', 'CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization'],
    al: ['cost of revenue, total', 'cost of revenue', 'cost of revenues', 'cost of sales', 'cost of goods sold', 'total cost of revenues', 'costo del venduto'] },
  { id: 'grossProfit', st: 'is', t: 'm', it: 'Margine lordo', sum: 1, calc: 1,
    sec: ['GrossProfit'], al: ['gross profit', 'gross margin', 'margine lordo'] },
  { id: 'sga', st: 'is', t: 'm', it: 'Spese generali, amministrative e di vendita',
    sec: ['SellingGeneralAndAdministrativeExpense', 'GeneralAndAdministrativeExpense'],
    al: ['selling/ general/admin. expenses, total', 'selling, general and administrative', 'selling, general and administrative expenses', 'sg&a', 'general and administrative'] },
  { id: 'rnd', st: 'is', t: 'm', it: 'Ricerca e sviluppo',
    sec: ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
    al: ['research & development', 'research and development', 'r&d'] },
  { id: 'daIs', st: 'is', t: 'm', it: 'Ammortamenti (a conto economico)',
    sec: ['DepreciationAndAmortization', 'DepreciationDepletionAndAmortization'],
    al: ['depreciation/ amortization', 'depreciation and amortization'] },
  { id: 'unusual', st: 'is', t: 'm', it: 'Oneri (proventi) straordinari',
    sec: ['RestructuringCharges', 'AssetImpairmentCharges'], al: ['unusual expense (income)', 'restructuring charges'] },
  { id: 'totalOpex', st: 'is', t: 'm', it: 'Costi operativi totali', sum: 1,
    sec: ['CostsAndExpenses', 'OperatingCostsAndExpenses', 'OperatingExpenses', 'CostsAndExpensesExcludingInterest'], al: ['total operating expense', 'total operating expenses', 'total costs and expenses', 'costs and expenses'] },
  { id: 'operatingIncome', st: 'is', t: 'm', it: 'Reddito operativo (EBIT)', sum: 1,
    sec: ['OperatingIncomeLoss'], al: ['operating income', 'operating income (loss)', 'income from operations', 'operating profit', 'ebit', 'reddito operativo'] },
  { id: 'interestExpense', st: 'is', t: 'm', it: 'Interessi passivi',
    sec: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestAndDebtExpense', 'InterestExpenseNet', 'InterestExpenseOperating', 'InterestCostsIncurred'], al: ['interest expense', 'interest expense, net'] },
  { id: 'interestNet', st: 'is', t: 'm', it: 'Proventi (oneri) finanziari netti',
    sec: ['NonoperatingIncomeExpense', 'InterestIncomeExpenseNonoperatingNet'],
    al: ['interest inc.(exp.),net-non-op., total', 'interest exp.(inc.),net-operating, total', 'other income (expense), net', 'interest and other income, net'] },
  { id: 'pretaxIncome', st: 'is', t: 'm', it: 'Utile prima delle imposte', sum: 1,
    sec: ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic'],
    al: ['net income before taxes', 'income before income taxes', 'earnings before income taxes', 'income before taxes', 'pretax income', 'utile ante imposte'] },
  { id: 'incomeTax', st: 'is', t: 'm', it: 'Imposte sul reddito',
    sec: ['IncomeTaxExpenseBenefit'], al: ['provision for income taxes', 'income tax expense', 'income taxes', 'provision for income tax', 'income tax expense (benefit)', 'imposte'] },
  { id: 'netIncomeTotal', st: 'is', t: 'm', it: 'Utile netto (incl. terzi)', sum: 1,
    sec: ['ProfitLoss'], al: ['net income after taxes', 'net earnings including noncontrolling interests', 'net income including noncontrolling interests'] },
  { id: 'minorityIs', st: 'is', t: 'm', it: 'Utile di terzi',
    sec: ['NetIncomeLossAttributableToNoncontrollingInterest'], al: ['minority interest', 'net income attributable to noncontrolling interests', 'less: net earnings attributable to noncontrolling interests'], neg: 1 },
  { id: 'netIncome', st: 'is', t: 'm', it: 'Utile netto', sum: 1,
    sec: ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
    al: ['net income', 'net earnings', 'net income attributable to common stockholders', 'net earnings attributable to lennar', 'net income attributable to', 'utile netto'] },
  { id: 'dilutedShares', st: 'is', t: 'sh', it: 'Azioni medie diluite (milioni)',
    sec: ['WeightedAverageNumberOfDilutedSharesOutstanding'], al: ['diluted weighted average shares', 'diluted', 'weighted average shares outstanding - diluted', 'diluted weighted average shares outstanding'] },
  { id: 'epsDiluted', st: 'is', t: 'ps', it: 'EPS diluito',
    sec: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted'], al: ['diluted eps excluding extraord items', 'diluted eps', 'diluted earnings per share', 'earnings per share - diluted', 'diluted net income per share'] },
  { id: 'epsNormalized', st: 'is', t: 'ps', it: 'EPS diluito normalizzato',
    sec: [], al: ['diluted normalized eps', 'normalized eps', 'adjusted eps'] },
  { id: 'dps', st: 'is', t: 'ps', it: 'Dividendo per azione',
    sec: ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'], al: ['dps - common stock primary issue', 'dividends per share', 'cash dividends declared per share', 'dividends declared per common share', 'dps'] },

  // ---------------- Stato patrimoniale ----------------
  { id: 'cash', st: 'bs', t: 'm', it: 'Cassa e disponibilità liquide',
    sec: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'Cash', 'CashAndDueFromBanks'],
    al: ['cash & equivalents', 'cash and cash equivalents', 'cash and equivalents', 'cash'] },
  { id: 'shortTermInvestments', st: 'bs', t: 'm', it: 'Investimenti a breve',
    sec: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent', 'ShortTermInvestmentsAndMarketableSecurities'],
    al: ['short term investments', 'short-term investments', 'marketable securities', 'marketable securities, current'] },
  { id: 'cashAndSTI', st: 'bs', t: 'm', it: 'Liquidità e investimenti a breve', sum: 1, calc: 1,
    sec: ['CashCashEquivalentsAndShortTermInvestments'], al: ['cash and short term investments', 'cash, cash equivalents and short-term investments', 'cash, cash equivalents and marketable securities'] },
  { id: 'receivables', st: 'bs', t: 'm', it: 'Crediti commerciali',
    sec: ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent', 'AccountsNotesAndLoansReceivableNetCurrent'],
    al: ['total receivables, net', 'accounts receivable - trade, net', 'accounts receivable, net', 'accounts receivable', 'receivables, net', 'receivables'] },
  { id: 'inventory', st: 'bs', t: 'm', it: 'Rimanenze',
    sec: ['InventoryNet', 'InventoryRealEstate', 'RealEstateInventory', 'InventoryGross'], al: ['total inventory', 'inventories', 'inventory', 'inventory, net', 'total inventories'] },
  { id: 'otherCurrentAssets', st: 'bs', t: 'm', it: 'Altre attività correnti',
    sec: ['OtherAssetsCurrent', 'PrepaidExpenseAndOtherAssetsCurrent'], al: ['other current assets, total', 'other current assets', 'prepaid expenses and other current assets', 'prepaid expenses'] },
  { id: 'totalCurrentAssets', st: 'bs', t: 'm', it: 'Attività correnti', sum: 1,
    sec: ['AssetsCurrent'], al: ['total current assets', 'current assets', 'attività correnti'] },
  { id: 'ppeNet', st: 'bs', t: 'm', it: 'Immobilizzazioni materiali nette',
    sec: ['PropertyPlantAndEquipmentNet', 'PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization'],
    al: ['property/ plant/equipment, total - net', 'property, plant and equipment, net', 'property and equipment, net', 'ppe net'] },
  { id: 'goodwill', st: 'bs', t: 'm', it: 'Avviamento',
    sec: ['Goodwill'], al: ['goodwill, net', 'goodwill', 'avviamento'] },
  { id: 'intangibles', st: 'bs', t: 'm', it: 'Altre immobilizzazioni immateriali',
    sec: ['IntangibleAssetsNetExcludingGoodwill', 'FiniteLivedIntangibleAssetsNet'], al: ['intangibles, net', 'intangible assets, net', 'other intangible assets, net', 'intangible assets'] },
  { id: 'longTermInvestments', st: 'bs', t: 'm', it: 'Investimenti a lungo termine',
    sec: ['LongTermInvestments', 'EquityMethodInvestments', 'MarketableSecuritiesNoncurrent'], al: ['long term investments', 'long-term investments', 'investments'] },
  { id: 'totalAssets', st: 'bs', t: 'm', it: 'Totale attività', sum: 1,
    sec: ['Assets'], al: ['total assets', 'totale attivo', 'totale attività'] },
  { id: 'accountsPayable', st: 'bs', t: 'm', it: 'Debiti verso fornitori',
    sec: ['AccountsPayableCurrent', 'AccountsPayableTradeCurrent', 'AccountsPayableAndAccruedLiabilitiesCurrent'], al: ['accounts payable', 'accounts payable, trade', 'trade payables'] },
  { id: 'accruedExpenses', st: 'bs', t: 'm', it: 'Ratei e spese maturate',
    sec: ['AccruedLiabilitiesCurrent', 'EmployeeRelatedLiabilitiesCurrent'], al: ['accrued expenses', 'accrued liabilities', 'accrued and other liabilities'] },
  { id: 'shortTermDebt', st: 'bs', t: 'm', it: 'Debiti finanziari a breve',
    sec: ['ShortTermBorrowings', 'CommercialPaper', 'DebtCurrent'], al: ['notes payable/ short term debt', 'short-term debt', 'short-term borrowings', 'commercial paper'] },
  { id: 'currentLTDebt', st: 'bs', t: 'm', it: 'Quota corrente dei debiti a lungo',
    sec: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'], al: ['current port. of lt debt/ capital leases', 'current portion of long-term debt', 'current maturities of long-term debt'] },
  { id: 'totalCurrentLiabilities', st: 'bs', t: 'm', it: 'Passività correnti', sum: 1,
    sec: ['LiabilitiesCurrent'], al: ['total current liabilities', 'current liabilities', 'passività correnti'] },
  { id: 'longTermDebt', st: 'bs', t: 'm', it: 'Debiti finanziari a lungo',
    sec: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'SeniorNotes', 'LongTermNotesPayable'],
    al: ['total long term debt', 'long term debt', 'long-term debt', 'long-term debt, net', 'long-term debt, net of current portion', 'debiti a lungo'] },
  { id: 'totalDebt', st: 'bs', t: 'm', it: 'Debiti finanziari totali', sum: 1, calc: 1,
    sec: [], al: ['total debt', 'debiti finanziari'] },
  { id: 'minorityBs', st: 'bs', t: 'm', it: 'Patrimonio di terzi',
    sec: ['MinorityInterest'], al: ['minority interest', 'noncontrolling interests'] },
  { id: 'otherLiabilities', st: 'bs', t: 'm', it: 'Altre passività',
    sec: ['OtherLiabilitiesNoncurrent', 'OtherLiabilities'], al: ['other liabilities, total', 'other liabilities', 'other long-term liabilities'] },
  { id: 'totalLiabilities', st: 'bs', t: 'm', it: 'Totale passività', sum: 1, calc: 1,
    sec: ['Liabilities'], al: ['total liabilities', 'totale passività'] },
  { id: 'retainedEarnings', st: 'bs', t: 'm', it: 'Utili non distribuiti',
    sec: ['RetainedEarningsAccumulatedDeficit'], al: ['retained earnings (accumulated deficit)', 'retained earnings', 'accumulated deficit'] },
  { id: 'treasuryStock', st: 'bs', t: 'm', it: 'Azioni proprie', neg: 1,
    sec: ['TreasuryStockValue', 'TreasuryStockCommonValue'], al: ['treasury stock - common', 'treasury stock', 'treasury stock, at cost'] },
  { id: 'totalEquity', st: 'bs', t: 'm', it: 'Patrimonio netto', sum: 1,
    sec: ['StockholdersEquity'], al: ['total equity', "total stockholders' equity", "total shareholders' equity", 'total stockholders equity', "total lennar stockholders' equity", 'patrimonio netto'] },
  { id: 'sharesOutstanding', st: 'bs', t: 'sh', it: 'Azioni in circolazione (milioni)',
    sec: ['CommonStockSharesOutstanding', 'dei:EntityCommonStockSharesOutstanding'], al: ['total common shares outstanding', 'shares outstanding', 'common shares outstanding'] },

  // ---------------- Rendiconto finanziario ----------------
  { id: 'cfNetIncome', st: 'cf', t: 'm', it: 'Utile netto (punto di partenza)',
    sec: ['ProfitLoss', 'NetIncomeLoss'], al: ['net income/ starting line', 'net income', 'net earnings (including net earnings attributable to noncontrolling interests)', 'net earnings'] },
  { id: 'depreciation', st: 'cf', t: 'm', it: 'Ammortamenti',
    sec: ['DepreciationDepletionAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'DepreciationAndAmortization', 'Depreciation'],
    al: ['depreciation/ depletion', 'depreciation and amortization', 'depreciation, depletion and amortization', 'depreciation', 'ammortamenti'] },
  { id: 'deferredTaxes', st: 'cf', t: 'm', it: 'Imposte differite',
    sec: ['DeferredIncomeTaxExpenseBenefit', 'DeferredIncomeTaxesAndTaxCredits'], al: ['deferred taxes', 'deferred income taxes', 'deferred income tax expense (benefit)'] },
  { id: 'sbc', st: 'cf', t: 'm', it: 'Compensi in azioni',
    sec: ['ShareBasedCompensation', 'AllocatedShareBasedCompensationExpense'], al: ['stock-based compensation', 'share-based compensation', 'stock based compensation'] },
  { id: 'nonCashItems', st: 'cf', t: 'm', it: 'Altre poste non monetarie', calc: 1,
    sec: [], al: ['non-cash items', 'other non-cash items'] },
  { id: 'changesWC', st: 'cf', t: 'm', it: 'Variazione del capitale circolante', calc: 1,
    sec: [], al: ['changes in working capital', 'change in working capital'] },
  { id: 'cfo', st: 'cf', t: 'm', it: 'Flusso di cassa operativo', sum: 1,
    sec: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
    al: ['cash from operating activities', 'net cash provided by operating activities', 'net cash provided by (used in) operating activities', 'net cash from operating activities', 'flusso di cassa operativo'] },
  { id: 'cashTaxesPaid', st: 'cf', t: 'm', it: 'Imposte pagate',
    sec: ['IncomeTaxesPaidNet', 'IncomeTaxesPaid'], al: ['cash taxes paid', 'income taxes paid', 'income taxes paid, net', 'cash paid for income taxes'] },
  { id: 'cashInterestPaid', st: 'cf', t: 'm', it: 'Interessi pagati',
    sec: ['InterestPaidNet', 'InterestPaid'], al: ['cash interest paid', 'interest paid', 'cash paid for interest'] },
  { id: 'capex', st: 'cf', t: 'm', it: 'Investimenti in immobilizzazioni (capex)', neg: 1,
    sec: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsForCapitalImprovements'],
    al: ['capital expenditures', 'purchases of property and equipment', 'purchases of property, plant and equipment', 'capital expenditure', 'capex', 'net additions of operating properties and equipment'] },
  { id: 'otherInvesting', st: 'cf', t: 'm', it: 'Altri flussi di investimento', calc: 1,
    sec: [], al: ['other investing cash flow items, total', 'other investing cash flow item'] },
  { id: 'cfi', st: 'cf', t: 'm', it: 'Flusso di cassa da investimenti', sum: 1,
    sec: ['NetCashProvidedByUsedInInvestingActivities', 'NetCashProvidedByUsedInInvestingActivitiesContinuingOperations'],
    al: ['cash from investing activities', 'net cash used in investing activities', 'net cash provided by (used in) investing activities', 'net cash from investing activities'] },
  { id: 'dividendsPaid', st: 'cf', t: 'm', it: 'Dividendi pagati', neg: 1,
    sec: ['PaymentsOfDividends', 'PaymentsOfDividendsCommonStock'], al: ['total cash dividends paid', 'dividends paid', 'cash dividends paid', 'payments of dividends'] },
  { id: 'stockNet', st: 'cf', t: 'm', it: 'Emissione (riacquisto) di azioni, netto', calc: 1,
    sec: [], al: ['issuance (retirement) of stock, net', 'repurchases of common stock', 'purchase of treasury stock'] },
  { id: 'buybacks', st: 'cf', t: 'm', it: 'Riacquisto di azioni proprie', neg: 1,
    sec: ['PaymentsForRepurchaseOfCommonStock', 'PaymentsForRepurchaseOfEquity'], al: ['repurchases of common stock', 'purchases of treasury stock', 'share repurchases'] },
  { id: 'stockIssued', st: 'cf', t: 'm', it: 'Emissione di azioni',
    sec: ['ProceedsFromIssuanceOfCommonStock', 'ProceedsFromStockOptionsExercised'], al: ['proceeds from issuance of common stock'] },
  { id: 'debtNet', st: 'cf', t: 'm', it: 'Emissione (rimborso) di debito, netto',
    sec: ['ProceedsFromRepaymentsOfDebt', 'ProceedsFromRepaymentsOfLongTermDebtAndCapitalSecurities'], al: ['issuance (retirement) of debt, net'] },
  { id: 'cff', st: 'cf', t: 'm', it: 'Flusso di cassa da finanziamenti', sum: 1,
    sec: ['NetCashProvidedByUsedInFinancingActivities', 'NetCashProvidedByUsedInFinancingActivitiesContinuingOperations'],
    al: ['cash from financing activities', 'net cash used in financing activities', 'net cash provided by (used in) financing activities', 'net cash from financing activities'] },
  { id: 'netChangeCash', st: 'cf', t: 'm', it: 'Variazione netta della cassa', sum: 1,
    sec: ['CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsPeriodIncreaseDecreaseIncludingExchangeRateEffect', 'CashAndCashEquivalentsPeriodIncreaseDecrease', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsPeriodIncreaseDecreaseExcludingExchangeRateEffect'],
    al: ['net change in cash', 'net increase (decrease) in cash and cash equivalents', 'net increase (decrease) in cash'] },

  // ---------------- Dati di mercato e valutazioni manuali (per anno) ----------------
  { id: 'priceEnd', st: 'mk', t: 'ps', it: 'Prezzo a fine esercizio', al: ['prezzo azione alla fine dell’anno', "prezzo azione alla fine dell'anno", 'price at year end'] },
  { id: 'priceAvg', st: 'mk', t: 'ps', it: 'Prezzo medio dell’esercizio', al: ['prezzo medio dell’azione alla fine dell’anno', 'prezzo medio', 'average price'] },
  { id: 'marketCap', st: 'mk', t: 'm', it: 'Capitalizzazione a fine esercizio', al: ['market capitalization at the end of the year', 'market capitalization', 'capitalizzazione'] },
  { id: 'maintCapex', st: 'mk', t: 'm', it: 'Capex di mantenimento', al: ['maintenance capex', 'capex di mantenimento'] },
];

export const F = Object.fromEntries(FIELDS.map((f) => [f.id, f]));
export const byStatement = (st) => FIELDS.filter((f) => f.st === st);

const norm = (s) => String(s || '').toLowerCase()
  .replace(/\[.*?\]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').replace(/[\s:.]+$/g, '').trim();

// Righe "di servizio" delle tabelle Refinitiv/Numbers: non sono voci.
const META_ROWS = { 'fiscal period': 'year', 'period end date': 'end', 'period length': 'len', 'reporting currency': 'cur', source: 'src' };

/** Riconosce una riga incollata. Restituisce { meta } per le righe di servizio, { id } per una voce, oppure null. */
export function matchLabel(label, st) {
  const n = norm(label);
  if (META_ROWS[n]) return { meta: META_ROWS[n] };
  const pool = st ? FIELDS.filter((f) => f.st === st || f.st === 'mk') : FIELDS;
  for (const f of pool) if ((f.al || []).some((a) => norm(a) === n) || norm(f.it) === n) return { id: f.id };
  // Corrispondenza parziale prudente: l'etichetta inizia con un nome alternativo lungo.
  for (const f of pool) if ((f.al || []).some((a) => a.length >= 14 && n.startsWith(norm(a)))) return { id: f.id };
  return null;
}

/** Calcola le voci mancanti che si possono ricavare dalle altre (non sovrascrive i valori presenti). */
// Voci calcolate dall'app: solo formule esatte, e solo se TUTTE le voci della formula ci sono.
// Se ne manca anche una, la voce resta vuota e l'app dice quale manca (nessuna stima, nessuno zero presunto).
// rule: 'dep' = regola scelta dall'utente per il titolo (capex di mantenimento = ammortamenti).
export const FORMULAS = [
  { id: 'grossProfit', f: ['revenue', '-costOfRevenue'], t: 'Ricavi − Costo del venduto' },
  { id: 'cashAndSTI', f: ['cash', '+shortTermInvestments'], t: 'Liquidità + Investimenti a breve' },
  { id: 'totalDebt', f: ['shortTermDebt', '+currentLTDebt', '+longTermDebt'], t: 'Debiti a breve + Quota corrente debiti a lungo + Debiti a lungo' },
  { id: 'netIncomeTotal', f: ['netIncome', '-minorityIs'], t: 'Utile netto − Utile di terzi (con il suo segno)' },
  { id: 'cfNetIncome', f: ['netIncomeTotal'], t: 'Utile netto comprese le quote di terzi (conto economico)' },
  { id: 'stockNet', f: ['stockIssued', '+buybacks'], t: 'Emissioni di azioni + Riacquisti' },
  { id: 'otherInvesting', f: ['cfi', '-capex'], t: 'Flusso da investimenti − Capex' },
  { id: 'maintCapex', f: ['depreciation'], t: 'Regola scelta da te per questo titolo: capex di mantenimento = ammortamenti', rule: 'dep' },
  { id: 'marketCap', f: ['priceEnd', '*sharesOutstanding'], t: 'Prezzo a fine esercizio × Azioni in circolazione' },
];

export function fillDerived(v, opts = {}) {
  const ok = (x) => x != null && Number.isFinite(x);
  const out = { ...v };
  const why = {}, miss = {};
  for (let pass = 0; pass < 2; pass++) {
    for (const F of FORMULAS) {
      if (ok(out[F.id]) || (F.rule && opts.maintRule !== F.rule)) continue;
      const ops = F.f.map((x) => ({ op: /^[-+*]/.test(x) ? x[0] : '+', k: x.replace(/^[-+*]/, '') }));
      const lack = ops.filter((o) => !ok(out[o.k])).map((o) => o.k);
      if (lack.length) { miss[F.id] = lack; continue; }
      let val = 0;
      ops.forEach((o, i) => { const x = out[o.k]; if (i === 0) val = x; else if (o.op === '-') val -= x; else if (o.op === '*') val *= x; else val += x; });
      out[F.id] = val; (out.__calc ||= []).push(F.id); why[F.id] = F.t; delete miss[F.id];
    }
  }
  out.__why = why; out.__miss = miss;
  return out;
}

/** Valori di un anno con le voci derivate. */
export function yearValues(co, fy) {
  const y = co.years && co.years[fy];
  if (!y) return null;
  // Prezzi presi dallo storico (co.auto) come base; i valori inseriti o importati hanno la precedenza.
  const auto = (co.auto && co.auto[fy]) || {};
  const v = { ...y.v };
  for (const [k, x] of Object.entries(auto)) if (v[k] == null && x != null) v[k] = x;
  return fillDerived(v, { maintRule: co.settings && co.settings.maintRule });
}

export const sortedYears = (co) => Object.keys(co.years || {}).map(Number).sort((a, b) => a - b);
