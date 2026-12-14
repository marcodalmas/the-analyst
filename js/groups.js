// Voci di sintesi per i prospetti "come depositati".
// Ogni riga depositata finisce in una voce standard (es. "Costi per prodotti e servizi venduti"); le voci
// sono sempre le stesse, nello stesso ordine, per tutti gli anni. Le righe con i nomi usati dalla società
// restano dentro la voce e si vedono aprendola.
//
// Una voce si riconosce, in quest'ordine: dal concetto XBRL, dal nome della riga, dal titolo di gruppo sotto
// cui si trova nel prospetto, dalla riga precedente. Le voci "chiave" (totali e risultati) sono in grassetto.

const G = (id, it, o = {}) => ({ id, it, ...o });

// c: concetto (nome locale, senza prefisso), l: nome della riga, h: titolo di gruppo, sec: sezioni ammesse.
export const GROUPS = {
  is: [
    G('rev', 'Ricavi', { c: /^(Revenues?|RevenueFromContractWithCustomer\w*|SalesRevenue\w*|RevenuesNetOfInterestExpense|\w*Revenues?)$/, l: /\b(revenues?|net sales|sales|circulation|subscriptions?|advertising)\b/, notL: /\b(cost|expense|deferred|unearned)/, notC: /Cost|Expense|Deferred|Unearned/, h: /^(net )?(revenues?|sales)\b/, tot: true }),
    G('cogs', 'Costi per prodotti e servizi venduti', { c: /^(CostOfRevenue|CostOfGoods\w*|CostOfServices\w*|CostOfGoodsAndServicesSold\w*|CostOfSales|CostDirect\w*|\w*ProductionCosts?\w*|CostOfHomes\w*|CostOfLand\w*)$/, l: /\b(cost of (sales|revenues?|goods|products|services|homes|land)|production costs?|raw materials|wages and benefits|cost of operations)\b/, h: /\b(production costs?|cost of (sales|revenues?|goods))\b/, cost: true }),
    // Costi per natura (compagnie aeree, servizi, utility…): valgono solo se la riga non sta già sotto un titolo come "Production costs".
    G('staff', 'Costi del personale', { weak: true, c: /^(LaborAndRelatedExpense|SalariesAndWages|SalariesWagesAndOfficersCompensation|EmployeeBenefitsAndShareBasedCompensation|\w*ProfitSharing\w*|\w*Salaries\w*)$/, l: /\b(salaries|wages|employee (costs|benefits|compensation)|personnel|staff costs|labor|profit sharing)\b/, sec: ['op'], cost: true }),
    G('fuel', 'Carburante ed energia', { weak: true, c: /(FuelCosts|AircraftFuel|\w*Fuel\w*|Energy\w*Expense|UtilitiesOperatingExpense\w*)/, l: /\b(fuel|energy|electricity|utilities)\b/, sec: ['op'], cost: true }),
    G('svc', 'Servizi, affitti e manutenzioni', { weak: true, c: /(ContractedServices|LandingFees|AircraftRental|AircraftMaintenance|OperatingLeaseCost|OperatingLeasesRentExpense|\w*Rent\w*Expense|MaintenanceCosts|RepairsAndMaintenance\w*|RegionalCarrier\w*|PassengerCommissions\w*|PassengerService\w*|\w*OutsideRepairs\w*|ProfessionalFees|OccupancyNet)/, l: /\b(contracted services|landing fees|rents?|rentals?|maintenance|outside repairs|regional carrier|commissions|passenger service|professional fees|occupancy|outsourc)/, sec: ['op'], cost: true }),
    G('gp', 'Margine lordo', { key: true, c: /^GrossProfit$/, l: /^gross (profit|margin)\b/ }),
    G('sga', 'Spese commerciali, generali e amministrative', { c: /^(SellingGeneralAndAdministrativeExpense|GeneralAndAdministrativeExpense|SellingAndMarketingExpense|MarketingExpense|AdvertisingExpense|SellingExpense|MarketingAndAdvertisingExpense|OtherSellingGeneralAndAdministrativeExpense|\w*SellingGeneral\w*)$/, l: /\b(selling|general (and|&) administrative|marketing|sales and marketing|promotion|distribution)\b/, h: /\b(selling|general (and|&) administrative)\b/, cost: true }),
    G('rd', 'Ricerca e sviluppo', { c: /^(ResearchAndDevelopmentExpense\w*|\w*ProductDevelopment\w*|\w*Technology\w*Expense)$/, l: /\b(research|product development|technology and development)\b/, cost: true }),
    G('da', 'Ammortamenti', { c: /^(Depreciation\w*|Amortization\w*|DepreciationDepletionAndAmortization|DepreciationAndAmortization|CostDepreciationAmortizationAndDepletion)$/, l: /\b(depreciation|amortization)\b/, notL: /\bexcluding\b|\bexclusive of\b/, cost: true }),
    G('oneoff', 'Voci non ricorrenti', { c: /(Restructuring|Impairment|Severance|Litigation|LossContingency|GainLossOnSale|GainLossOnDisposition|DisposalGroup|Multiemployer|PensionWithdrawal|AcquisitionRelated|BusinessCombinationAcquisitionRelated|SpecialItem|UnusualOrInfrequent|AssetImpairment|GoodwillImpairment|Settlement)/, l: /\b(restructuring|impairments?|severance|special items?|non-?recurring|one-?time|litigation|settlements?|(gain|loss) on (the )?sales?|(gain|loss) on dispos|write-?downs?|write-?offs?|acquisition-related|transaction costs|multiemployer|withdrawal|headquarters redesign|lease termination|government grants?|special charges)\b/, cost: true }),
    G('otherop', 'Altri costi e proventi operativi', { c: /^(OtherCostAndExpenseOperating|OtherOperatingIncomeExpenseNet|OtherOperatingIncome|OtherExpenses|OtherCostOfOperatingRevenue)$/, l: /\bother (operating )?(costs?|expenses?|charges)\b|\bother operating\b/, sec: ['op'], fallbackSec: 'op', cost: true }),
    G('opex', 'Totale costi operativi', { key: true, c: /^(CostsAndExpenses|OperatingExpenses|OperatingCostsAndExpenses|BenefitsLossesAndExpenses)$/, l: /^total (operating )?(costs|expenses|costs and expenses|operating costs)\b/ }),
    G('ebit', 'Risultato operativo', { key: true, c: /^OperatingIncomeLoss$/, l: /\b(operating (income|profit|loss|earnings)|income from operations|(loss|income) from operations|operating profit)\b/, notL: /\bnon-?operating\b|before|discontinued/ }),
    G('fin', 'Proventi e oneri finanziari e altri non operativi', { c: /(Interest|InvestmentIncome|Nonoperating|ForeignCurrency|EquityMethod|IncomeLossFromEquityMethod|ExtinguishmentOfDebt|DebtInstrument|GainLossOnInvestments|OtherComponentsOfNetPeriodicBenefit|DefinedBenefitPlanNetPeriodicBenefitCost|PensionIncome)/, l: /\b(interest|investment|non-?operating|other (income|expense)|foreign (currency|exchange)|equity in|joint ventures?|extinguishment|pension|financial (income|expense)|dividend income)\b/, notC: /Noncontrolling|Minority/, notL: /\b(noncontrolling|non-controlling|minority)\b/, sec: ['op', 'nonop'] }),
    G('ebt', 'Risultato prima delle imposte', { key: true, c: /IncomeLossFromContinuingOperationsBeforeIncomeTaxes\w*|IncomeLossBeforeIncomeTaxes/, l: /\b(before (provision for )?income taxes|before taxes|pre-?tax)\b/ }),
    G('tax', 'Imposte sul reddito', { c: /^(IncomeTaxExpenseBenefit\w*|CurrentIncomeTax\w*|DeferredIncomeTax\w*|IncomeTax\w*)$/, l: /\b(income tax|tax (expense|benefit|provision)|provision for (income )?taxes|taxes on income)\b/, cost: true }),
    G('cont', 'Risultato delle attività in funzionamento', { key: true, c: /^IncomeLossFromContinuingOperations$/, l: /\b(income|earnings|loss) from continuing operations\b/, notL: /before|per share/ }),
    G('disc', 'Attività cessate', { c: /DiscontinuedOperation/, l: /\bdiscontinued\b/ }),
    G('niTot', 'Utile netto (comprese le quote di terzi)', { key: true, c: /^ProfitLoss$/, l: /^net (income|earnings|loss)( \(loss\))?$/, notL: /attributable/ }),
    G('nci', 'Quota di terzi', { c: /NoncontrollingInterest|MinorityInterest/, l: /\b(noncontrolling|non-controlling|minority)\b/ }),
    G('ni', 'Utile netto del gruppo', { key: true, c: /^(NetIncomeLoss|NetIncomeLossAvailableToCommonStockholders\w*|NetIncomeLossAttributableToParent)$/, l: /\bnet (income|earnings|loss)\b/, notL: /\b(noncontrolling|non-controlling|minority|per share|comprehensive)\b/ }),
    G('oci', 'Altre componenti del risultato complessivo', { c: /ComprehensiveIncome|OtherComprehensive/, l: /\bcomprehensive\b/, noSum: true }),
    G('eps', 'Dati per azione', { ps: true, noSum: true }),
    G('shares', 'Numero di azioni (milioni)', { sh: true, noSum: true }),
    G('other', 'Altre voci', { fallback: true }),
  ],
  bs: [
    G('cash', 'Liquidità e titoli a breve', { c: /^(Cash\w*|ShortTermInvestments|MarketableSecuritiesCurrent|AvailableForSaleSecuritiesDebtSecuritiesCurrent|AvailableForSaleSecuritiesCurrent|HeldToMaturitySecuritiesCurrent|RestrictedCash\w*|CashAndCashEquivalentsAtCarryingValue|CashCashEquivalentsAndShortTermInvestments)$/, l: /\b(cash|short-term (investments|marketable)|marketable securities|money market|time deposits)\b/, notL: /long-term|non-?current/, sec: ['ca'] }),
    G('recv', 'Crediti', { c: /Receivable/, l: /\breceivables?\b/, sec: ['ca'] }),
    G('inv', 'Rimanenze', { c: /^Inventor\w*|RealEstateInventor\w*|InventoryRealEstate\w*/, l: /\binventor(y|ies)\b|\bfinished homes\b|\bland (and land )?under development\b|\bconstruction in progress\b/, h: /\binventor(y|ies)\b/, sec: ['ca', 'nca'] }),
    G('othca', 'Altre attività correnti', { c: /^(PrepaidExpense\w*|OtherAssetsCurrent|PrepaidExpenseAndOtherAssetsCurrent|IncomeTaxesReceivable|DeferredCostsCurrent|AssetsHeldForSale\w*)$/, l: /\b(prepaid|other current assets|held for sale)\b/, sec: ['ca'], fallbackSec: 'ca' }),
    G('totca', 'Totale attività correnti', { key: true, c: /^AssetsCurrent$/, l: /^total current assets\b/ }),
    G('ppe', 'Immobilizzazioni materiali', { c: /^(PropertyPlantAndEquipment\w*|AccumulatedDepreciation\w*|Land|Buildings\w*|LeaseholdImprovements\w*|MachineryAndEquipment\w*|ConstructionInProgress\w*)$/, l: /\b(property|plant|equipment|buildings|leasehold|machinery|accumulated depreciation|furniture|land)\b/, h: /\bproperty, plant\b|\bproperty and equipment\b/, sec: ['nca'] }),
    G('rou', 'Diritti d\'uso (leasing)', { c: /OperatingLeaseRightOfUseAsset|FinanceLeaseRightOfUseAsset/, l: /\bright[- ]of[- ]use\b/, sec: ['nca', 'ca'] }),
    G('gw', 'Avviamento e immobilizzazioni immateriali', { c: /^(Goodwill|IntangibleAssets\w*|IndefiniteLivedIntangible\w*|FiniteLivedIntangible\w*|IndefiniteLivedTrademarks)$/, l: /\b(goodwill|intangible|trademarks?|trade names?)\b/, sec: ['nca'] }),
    G('invest', 'Partecipazioni e investimenti', { c: /(LongTermInvestments|EquityMethodInvestments|MarketableSecuritiesNoncurrent|AvailableForSaleSecuritiesDebtSecuritiesNoncurrent|InvestmentsInAffiliates|\w*Investments\w*)/, l: /\b(investments?|joint ventures|long-term marketable|unconsolidated entities|affiliates)\b/, sec: ['nca', 'ca'] }),
    G('othnca', 'Altre attività non correnti', { c: /^(OtherAssetsNoncurrent|DeferredIncomeTaxAssetsNet|DeferredTaxAssets\w*|AssetsNoncurrent\w*|DefinedBenefitPlanAssets\w*|OtherAssets)$/, l: /\b(other assets|deferred (income )?tax(es)? assets|pension assets|other non-?current assets)\b/, sec: ['nca'], fallbackSec: 'nca' }),
    G('ta', 'Totale attivo', { key: true, c: /^Assets$/, l: /^total assets\b/ }),
    G('ap', 'Debiti verso fornitori', { c: /^AccountsPayable\w*$/, l: /\baccounts payable\b|\btrade payables?\b/, sec: ['cl'] }),
    G('std', 'Debiti finanziari a breve', { c: /^(DebtCurrent|ShortTermBorrowings|LongTermDebtCurrent|CommercialPaper|NotesPayableCurrent|LinesOfCreditCurrent|FinanceLeaseLiabilityCurrent|SeniorNotesCurrent|ConvertibleNotesPayableCurrent|\w*DebtCurrent)$/, l: /\b(current portion of (long-term )?debt|short-term (debt|borrowings)|commercial paper|notes payable|current maturities|lines? of credit)\b/, sec: ['cl'] }),
    G('othcl', 'Altre passività correnti', { c: /^(AccruedLiabilities\w*|EmployeeRelatedLiabilitiesCurrent|ContractWithCustomerLiabilityCurrent|DeferredRevenueCurrent|OtherLiabilitiesCurrent|AccountsPayableAndAccruedLiabilitiesCurrent|TaxesPayableCurrent|AccruedIncomeTaxesCurrent|DividendsPayableCurrent|OperatingLeaseLiabilityCurrent|LiabilitiesOfDisposalGroup\w*)$/, l: /\b(accrued|unexpired subscriptions|deferred revenue|contract liabilit|other current liabilities|payroll|taxes payable|dividends payable|customer deposits)\b/, sec: ['cl'], fallbackSec: 'cl' }),
    G('totcl', 'Totale passività correnti', { key: true, c: /^LiabilitiesCurrent$/, l: /^total current liabilities\b/ }),
    G('ltd', 'Debiti finanziari a lungo', { c: /^(LongTermDebt\w*|SeniorNotes\w*|NotesPayable\w*|ConvertibleDebt\w*|ConvertibleNotesPayable\w*|FinanceLeaseLiability\w*|LongTermLineOfCredit|SecuredDebt|UnsecuredDebt|OtherLongTermDebt\w*|DebtInstrumentCarryingAmount|LongTermNotesPayable)$/, l: /\b(long-term debt|senior notes|notes payable|term loan|borrowings|finance lease|debentures|convertible|mortgage notes|credit facilit|debt)\b/, sec: ['ncl', 'cl'] }),
    G('lease', 'Debiti per leasing operativo', { c: /^OperatingLeaseLiability\w*$/, l: /\boperating lease liabilit/, sec: ['ncl'] }),
    G('pens', 'Fondi pensione e benefici ai dipendenti', { c: /(PensionAndOtherPostretirement|DefinedBenefitPension|DefinedBenefitPlanLiabilities|PostemploymentBenefits|OtherPostretirement)/, l: /\b(pension|postretirement|retirement|post-employment|multiemployer)\b/, sec: ['ncl'] }),
    G('othncl', 'Altre passività non correnti', { c: /^(OtherLiabilitiesNoncurrent|DeferredIncomeTaxLiabilities\w*|DeferredTaxLiabilities\w*|LiabilitiesNoncurrent\w*|DeferredRevenueNoncurrent|ContractWithCustomerLiabilityNoncurrent|OtherLiabilities)$/, l: /\b(other liabilities|deferred (income )?tax(es)?|other non-?current liabilities)\b/, sec: ['ncl'], fallbackSec: 'ncl' }),
    G('tl', 'Totale passività', { key: true, c: /^Liabilities$/, l: /^total liabilities$/ }),
    G('temp', 'Azioni rimborsabili', { c: /TemporaryEquity|RedeemableNoncontrolling/, l: /\bredeemable\b/ }),
    G('eq', 'Patrimonio netto del gruppo', { c: /^(StockholdersEquity|CommonStock\w*|PreferredStock\w*|AdditionalPaidInCapital\w*|RetainedEarnings\w*|TreasuryStock\w*|AccumulatedOtherComprehensiveIncome\w*|CommonStocksIncludingAdditionalPaidInCapital)$/, l: /\b(common stock|preferred stock|paid-in|retained earnings|accumulated (deficit|other comprehensive)|treasury|stockholders|shareholders)\b/, sec: ['eq', 'ncl'], fallbackSec: 'eq', tot: true }),
    G('nci', 'Patrimonio di terzi', { c: /MinorityInterest|NoncontrollingInterest/, l: /\b(noncontrolling|non-controlling|minority)\b/, sec: ['eq'] }),
    G('te', 'Totale patrimonio netto', { key: true, c: /^StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest$/, l: /^total equity$/ }),
    G('tle', 'Totale passività e patrimonio netto', { key: true, c: /^LiabilitiesAndStockholdersEquity$/, l: /^total liabilities and\b/ }),
    G('eps', 'Dati per azione', { ps: true, noSum: true }),
    G('shares', 'Numero di azioni (milioni)', { sh: true, noSum: true }),
    G('other', 'Altre voci', { fallback: true }),
  ],
  cf: [
    G('ni', 'Utile netto', { key: true, c: /^(NetIncomeLoss|ProfitLoss|IncomeLossFromContinuingOperations|NetIncomeLossAttributableToParent)$/, l: /^net (income|earnings|loss)\b/, sec: ['op'] }),
    G('noncash', 'Rettifiche non monetarie', { c: /(Depreciation|Amortization|ShareBasedCompensation|AllocatedShareBasedCompensation|DeferredIncomeTax|Impairment|GainLoss|IncomeLossFromEquityMethod|EquityMethodInvestment|PensionExpense|DefinedBenefitPlan|OtherNoncash|RestructuringCharges|ProvisionForDoubtful|NoncashOrPartNoncash|IncomeLossFromDiscontinued|ExcessTaxBenefit)/, l: /\b(depreciation|amortization|stock-based|share-based|deferred (income )?tax|impairment|(gain|loss) on|equity in|non-?cash|pension|write-?downs?|write-?offs?|valuation adjustments|compensation expense)\b/, sec: ['op'] }),
    G('wc', 'Variazioni del capitale circolante', { c: /^IncreaseDecrease\w*$/, l: /\b(changes? in|accounts receivable|inventor|accounts payable|accrued|prepaid|other assets|other liabilities|unexpired|deferred revenue|receivables|payables|contract)\b/, h: /\b(changes? in operating|operating assets and liabilities|working capital)\b/, sec: ['op'] }),
    G('othop', 'Altre voci operative', { fallbackSec: 'op', sec: ['op'] }),
    G('cfo', 'Flusso di cassa operativo', { key: true, c: /^NetCashProvidedByUsedInOperatingActivities\w*$/, l: /\bnet cash (provided by|used in|from|\(used in\)|provided by \(used in\)).*operating\b|operating activities$/, notL: /discontinued/ }),
    G('capex', 'Investimenti in immobilizzazioni', { c: /^(PaymentsToAcquirePropertyPlantAndEquipment|PaymentsToAcquireProductiveAssets|CapitalExpenditure\w*|PaymentsToDevelopSoftware|PaymentsForSoftware|PaymentsToAcquireIntangibleAssets|ProceedsFromSaleOfPropertyPlantAndEquipment|PaymentsForProceedsFromProductiveAssets)$/, l: /\b(capital expenditures|purchases? of property|additions to property|capitalized software|purchases? of (fixed|intangible)|sale of property|proceeds from (the )?sale of (assets|property|land|buildings))\b/, sec: ['inv'] }),
    G('acq', 'Acquisizioni e cessioni', { c: /(PaymentsToAcquireBusinesses|ProceedsFromDivestiture|ProceedsFromSaleOfBusiness|PaymentsToAcquireBusinessesNetOfCashAcquired|ProceedsFromSaleOfEquityMethod|DisposalGroup)/, l: /\b(acquisitions?|business(es)? acquired|divestitures?|sale of (a )?business|net of cash acquired)\b/, sec: ['inv'] }),
    G('secs', 'Titoli e investimenti finanziari', { c: /(MarketableSecurities|Investments|AvailableForSale|HeldToMaturity|ShortTermInvestments|EquitySecurities|TradingSecurities)/, l: /\b(marketable securities|investments|maturities|available-for-sale|securities)\b/, sec: ['inv'] }),
    G('othinv', 'Altre voci di investimento', { fallbackSec: 'inv', sec: ['inv'] }),
    G('cfi', 'Flusso di cassa da investimenti', { key: true, c: /^NetCashProvidedByUsedInInvestingActivities\w*$/, l: /\bnet cash .*investing\b|investing activities$/, notL: /discontinued/ }),
    G('debt', 'Debiti finanziari', { c: /(Debt|Borrowings|NotesPayable|LinesOfCredit|CommercialPaper|FinanceLease|SeniorNotes|LongTermLineOfCredit|DebtIssuanceCosts)/, l: /\b(debt|borrowings|notes|credit facilit|repayments?|loans?|commercial paper|finance lease)\b/, sec: ['fin'] }),
    G('div', 'Dividendi', { c: /Dividends/, l: /\bdividends?\b/, sec: ['fin'] }),
    G('equity', 'Azioni proprie ed emissioni di azioni', { c: /(RepurchaseOfCommonStock|PaymentsForRepurchase|ProceedsFromIssuanceOfCommonStock|ProceedsFromStockOptionsExercised|ShareBasedPaymentArrangement|PaymentsRelatedToTaxWithholding|ProceedsFromIssuanceOrSaleOfEquity|PaymentsForRepurchaseOfEquity)/, l: /\b(repurchases?|treasury|share|stock|options exercised|withholding)\b/, sec: ['fin'] }),
    G('othfin', 'Altre voci finanziarie', { fallbackSec: 'fin', sec: ['fin'] }),
    G('cff', 'Flusso di cassa da finanziamenti', { key: true, c: /^NetCashProvidedByUsedInFinancingActivities\w*$/, l: /\bnet cash .*financing\b|financing activities$/, notL: /discontinued/ }),
    G('fx', 'Effetto dei cambi', { c: /EffectOfExchangeRate/, l: /\bexchange rate\b/ }),
    G('chg', 'Variazione della liquidità', { key: true, c: /PeriodIncreaseDecrease/, l: /\b(net )?(increase|decrease|change) in cash\b/ }),
    G('beg', 'Liquidità a inizio anno', { key: true, l: /\bbeginning of (the )?(year|period)\b/ }),
    G('end', 'Liquidità a fine anno', { key: true, l: /\bend of (the )?(year|period)\b/ }),
    G('supp', 'Informazioni supplementari', { c: /(InterestPaid|IncomeTaxesPaid|Noncash|SupplementalCashFlow)/, l: /\b(paid|supplemental|non-?cash)\b/, noSum: true, sec: ['end'], fallbackSec: 'end' }),
    G('other', 'Altre voci', { fallback: true }),
  ],
};

const local = (c) => String(c || '').replace(/^[a-z0-9-]+[_:]/i, '');
const low = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

// Sezioni del prospetto: chiudono quando si incontra la voce chiave indicata.
const SECTIONS = {
  is: { start: 'op', after: { ebit: 'nonop' } },
  bs: { start: 'ca', after: { totca: 'nca', ta: 'cl', totcl: 'ncl', tl: 'eq' } },
  cf: { start: 'op', after: { cfo: 'inv', cfi: 'fin', cff: 'end' } },
};
const SEC_HEAD = {
  bs: [[/\bcurrent assets\b/, 'ca'], [/\bcurrent liabilities\b/, 'cl'], [/\b(stockholders|shareholders)'? equity\b|\bequity\b/, 'eq'], [/\bliabilities\b/, 'ncl']],
  cf: [[/\boperating activities\b/, 'op'], [/\binvesting activities\b/, 'inv'], [/\bfinancing activities\b/, 'fin'], [/\bsupplemental\b/, 'end']],
};

function matchGroup(defs, r, sec, head) {
  const c = local(r.c), l = low(r.l), hd = low(head);
  const allowed = (g) => !g.sec || g.sec.includes(sec);
  if (r.ps) return defs.find((g) => g.ps);
  if (r.sh) return defs.find((g) => g.sh);
  const byL = (g) => g.l && g.l.test(l) && !(g.notL && g.notL.test(l));
  const byC = (g) => g.c && g.c.test(c) && !(g.notC && g.notC.test(c)) && !(g.notL && g.notL.test(l));
  // 1) concetto: prima le voci chiave, poi le altre
  for (const g of defs) if (g.key && byC(g)) return g;
  const byConcept = defs.find((g) => !g.key && allowed(g) && byC(g));
  if (byConcept && !byConcept.weak) return byConcept;
  // 2) nome della riga
  for (const g of defs) if (g.key && byL(g)) return g;
  const lab = defs.find((g) => !g.key && allowed(g) && byL(g));
  // Una voce "per natura" cede il posto al titolo di gruppo (es. "Wages" sotto "Production costs").
  const hg = hd ? defs.find((g) => !g.key && !g.weak && allowed(g) && ((g.h && g.h.test(hd)) || (g.l && g.l.test(hd) && !(g.notL && g.notL.test(hd))))) : null;
  if (byConcept && !hg) return byConcept;
  if (lab && !(lab.weak && hg)) return lab;
  if (hg) return hg;
  // 3) titolo di gruppo
  if (hd) for (const g of defs) if (!g.key && allowed(g) && ((g.h && g.h.test(hd)) || (g.l && g.l.test(hd) && !(g.notL && g.notL.test(hd))))) return g;
  return null;
}

/**
 * m: risultato di mergeAsReported. Restituisce [{ id, it, key, cost, noSum, rows: [riga], total: riga|null, v: { fy: n }, sum: bool }]
 * nell'ordine standard, solo le voci con almeno un valore.
 */
export function groupAsReported(m, st) {
  const defs = GROUPS[st]; if (!defs) return null;
  const S = SECTIONS[st] || { start: 'op', after: {} };
  let sec = S.start, head = '', prev = null;
  const assign = new Map(defs.map((g) => [g.id, []]));
  for (const r of m.rows) {
    if (r.h) {
      head = r.l;
      for (const [re, s] of SEC_HEAD[st] || []) if (re.test(low(r.l))) { sec = s; break; }
      prev = null; continue;
    }
    let g = matchGroup(defs, r, sec, head);
    if (!g && prev && !prev.key && !prev.ps && !prev.sh && !prev.weak) g = prev;
    if (!g) g = defs.find((x) => x.fallbackSec === sec) || defs.find((x) => x.fallback);
    assign.get(g.id).push(r);
    prev = g;
    if (g.key && S.after[g.id]) { sec = S.after[g.id]; head = ''; prev = null; }
  }
  const years = m.years;
  const has = (r, y) => r.v[y] != null && Number.isFinite(r.v[y]);
  const out = [];
  for (const g of defs) {
    const rows = assign.get(g.id).filter((r) => years.some((y) => has(r, y)));
    if (!rows.length) continue;
    const v = {}; let total = null, sum = false;
    if (g.key || g.noSum) {
      // Voce chiave: la riga con più anni; gli anni mancanti dalle altre righe (stesso totale con un altro nome).
      const ord = rows.slice().sort((a, b) => years.filter((y) => has(b, y)).length - years.filter((y) => has(a, y)).length);
      total = ord[0];
      if (!g.noSum) for (const y of years) { const r = ord.find((x) => has(x, y)); if (r) v[y] = r.v[y]; }
    } else {
      // Righe di totale: nome "Total …" oppure valore uguale alla somma delle altre righe della voce.
      const near = (a, b) => Math.abs(a - b) <= Math.max(0.6, Math.abs(a) * 0.006);
      const isTot = (t) => {
        if (/^total\b|\btotal$/i.test(t.l.trim())) return true;
        if (rows.length < 3) return false;
        let tested = 0;
        for (const y of years) {
          if (!has(t, y)) continue;
          const others = rows.filter((x) => x !== t && has(x, y));
          if (others.length < 2) continue;
          if (!near(t.v[y], others.reduce((s, x) => s + x.v[y], 0))) return false;
          tested++;
        }
        return tested > 0;
      };
      const tots = rows.filter(isTot);
      const leaves = rows.filter((r) => !tots.includes(r));
      total = tots.sort((a, b) => Math.abs(Object.values(b.v)[0] || 0) - Math.abs(Object.values(a.v)[0] || 0))[0] || null;
      for (const y of years) {
        const t = tots.filter((x) => has(x, y)).sort((a, b) => Math.abs(b.v[y]) - Math.abs(a.v[y]))[0];
        if (t) v[y] = t.v[y];
        else { const ls = leaves.filter((x) => has(x, y)); if (ls.length) { v[y] = ls.reduce((s, x) => s + x.v[y], 0); if (ls.length > 1) sum = true; } }
      }
    }
    out.push({ id: g.id, it: g.it, key: !!g.key, cost: !!g.cost, noSum: !!g.noSum, ps: !!g.ps, sh: !!g.sh, rows, total, v, sum });
  }
  return out;
}
