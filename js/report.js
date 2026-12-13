// report.js — Relazione annuale in italiano, esercizio per esercizio, ricavata dal 10-K (o dalla relazione in PDF):
// modello di business, strategia, note del management, rischi e voci straordinarie.
// Ogni sezione si basa solo sul testo del bilancio di quell'anno; il testo originale resta consultabile.

import { chat, search } from './ai.js';

export const SECTIONS = [
  { id: 'business', it: 'Modello di business', tokens: 7000 },
  { id: 'strategy', it: 'Strategia', tokens: 6000 },
  { id: 'mgmt', it: 'Note del management', tokens: 8000 },
  { id: 'risks', it: 'Rischi', tokens: 16000 },
  { id: 'extra', it: 'Voci straordinarie', tokens: 6000 },
];

// Parti del 10-K (e del 20-F) da cui si legge ogni sezione.
const ITEMS_10K = { business: ['1'], strategy: ['1', '7'], mgmt: ['7', '7A'], risks: ['1A'], extra: ['7', '8'] };
const ITEMS_20F = { business: ['4'], strategy: ['4', '5'], mgmt: ['5', '11'], risks: ['3'], extra: ['5', '18', '8'] };
const ITEM_NAMES = { '1': 'Item 1 – Business', '1A': 'Item 1A – Risk Factors', '7': 'Item 7 – MD&A', '7A': 'Item 7A – Market Risk', '8': 'Item 8 – Financial Statements', '3': 'Item 3 – Key Information', '4': 'Item 4 – Information on the Company', '5': 'Item 5 – Operating and Financial Review', '11': 'Item 11 – Market Risk', '18': 'Item 18 – Financial Statements' };

// Parole per cercare i passaggi quando il documento non ha le sezioni "Item" (PDF di società non americane).
const KEYWORDS = {
  business: ['business model', 'our business', 'segments', 'products', 'customers', 'markets', 'revenue', 'competition', 'employees', 'modello di business', 'attività', 'segmenti', 'clienti', 'prodotti', 'mercati'],
  strategy: ['strategy', 'strategic', 'priorities', 'objectives', 'targets', 'capital allocation', 'growth', 'plan', 'strategia', 'obiettivi', 'piano', 'priorità', 'allocazione del capitale'],
  mgmt: ['management discussion', 'results of operations', 'outlook', 'guidance', 'liquidity', 'compared to', 'increase', 'decrease', 'subsequent events', 'critical accounting', 'risultati', 'prospettive', 'liquidità', 'andamento'],
  risks: ['risk factors', 'risks', 'could adversely affect', 'may adversely', 'uncertainty', 'rischi', 'fattori di rischio', 'incertezze'],
  extra: ['impairment', 'restructuring', 'gain on sale', 'loss on sale', 'litigation', 'settlement', 'non-recurring', 'one-time', 'discontinued operations', 'write-down', 'special items', 'adjusted', 'svalutazione', 'ristrutturazione', 'plusvalenza', 'non ricorrenti', 'straordinari'],
};
const EXTRA_KEYS_8 = ['impairment', 'restructuring', 'gain', 'loss on', 'litigation', 'settlement', 'discontinued', 'write-down', 'write-off', 'acquisition-related', 'divestiture', 'unusual', 'nonrecurring'];

const LIMIT = 140000;

// Lingua delle sintesi: 'it' (tradotte) oppure 'en' (in inglese, come il bilancio).
export const getLang = () => { try { return localStorage.getItem('ta.lang') || 'it'; } catch { return 'it'; } };
export const setLang = (l) => { try { localStorage.setItem('ta.lang', l); } catch {} };
const langNote = (l) => (l === 'en' ? `\nIMPORTANTE: scrivi tutto il testo in INGLESE, senza tradurre, usando i termini esatti del bilancio. Mantieni la struttura e i separatori richiesti; i sottotitoli scrivili in inglese.` : '');   // caratteri per chiamata (circa 35.000 token)

const SYSTEM = (co, label, fy) => `Sei un analista finanziario e un traduttore professionista dall'inglese all'italiano, esperto di bilanci (US GAAP e IFRS).
Lavori SOLO sul testo del ${label} dell'esercizio ${fy} di ${co} che ti viene fornito.
Regole:
1. Non aggiungere informazioni che non sono nel testo, nessuna opinione tua, nessuna conoscenza esterna (nemmeno su anni successivi).
2. Traduzione fedele e completa nel significato: riporta numeri, percentuali, date, valute e unità esattamente come nel testo, senza arrotondare né convertire.
3. Usa la terminologia contabile e finanziaria italiana corretta (es. revenues = ricavi, operating income = reddito operativo, net earnings = utile netto, impairment = svalutazione, backlog = portafoglio ordini, guidance = previsioni, share repurchase = riacquisto di azioni proprie). Alla prima occorrenza di un termine tecnico ambiguo o di un concetto specifico dell'azienda, metti l'originale inglese tra parentesi.
4. Nomi di società, marchi, prodotti, segmenti e programmi restano in originale.
5. Distingui sempre ciò che il bilancio presenta come fatto avvenuto da ciò che presenta come obiettivo, previsione o possibilità.
6. Se un'informazione richiesta non è nel testo, scrivi "Il bilancio non lo indica." Non inventare.
7. Scrivi in italiano corretto e scorrevole. Formato Markdown: sottotitoli con ###, elenchi puntati con -, grassetto con **.`;

// Ogni sezione ha due livelli: una SINTESI da leggere subito e un APPROFONDIMENTO completo ("Leggi di più").
const TWO = (sintesi, approfondimento) => `Rispondi in DUE PARTI, usando esattamente questi separatori, ciascuno su una riga a sé:
=== SINTESI ===
${sintesi}
=== APPROFONDIMENTO ===
${approfondimento}
L'approfondimento NON deve ripetere la sintesi con altre parole: deve essere la versione completa e dettagliata, fedele al bilancio, con tutte le cifre, i nomi e gli esempi che il testo riporta.`;

const TASKS = {
  business: () => TWO(
    `Sintesi del MODELLO DI BUSINESS in 200-350 parole: cosa fa la società, segmenti, come guadagna, clienti e mercati, elementi distintivi.`,
    `Descrizione completa del MODELLO DI BUSINESS come esposta nel bilancio, 1.200-2.500 parole, con questi sottotitoli (quelli senza informazioni nel testo li ometti):
### Cosa fa la società e storia essenziale
### Segmenti operativi (per ciascuno: attività, prodotti, peso su ricavi e risultati se indicato)
### Prodotti, servizi e marchi
### Clienti, mercati geografici e concentrazione dei clienti
### Come genera i ricavi (fonti di ricavo, prezzi, ricorrenza, contratti, portafoglio ordini)
### Processo operativo e catena del valore (produzione, approvvigionamento, terreni/impianti, tecnologia)
### Canali di vendita e distribuzione
### Fornitori, materie prime e input chiave
### Concorrenza e posizionamento dichiarato
### Proprietà intellettuale, regolamentazione e aspetti ambientali rilevanti
### Stagionalità
### Dipendenti e organizzazione (numero, sindacati, cultura se descritta)`),
  strategy: () => TWO(
    `Sintesi della STRATEGIA in 150-300 parole: obiettivi principali, leve, allocazione del capitale.`,
    `Descrizione completa della STRATEGIA indicata nel bilancio, 900-2.000 parole:
### Visione e obiettivi dichiarati
### Priorità e iniziative strategiche (una per una, con dettagli e tempi)
### Leve di crescita (prodotti, mercati, acquisizioni, efficienza, tecnologia)
### Allocazione del capitale (investimenti, acquisizioni, dividendi, riacquisti, debito, con importi)
### Obiettivi quantitativi e orizzonte temporale (solo se indicati)
### Cosa è già stato realizzato nell'esercizio
### Rischi o condizioni a cui la strategia è legata, se il bilancio li collega
Distingui sempre gli obiettivi dichiarati da quanto già realizzato.`),
  mgmt: () => TWO(
    `Sintesi delle NOTE DEL MANAGEMENT (MD&A) in 200-350 parole: i fatti e le cifre più importanti dell'esercizio e le prospettive.`,
    `Riepilogo completo delle NOTE SPECIALI DEL MANAGEMENT (commento del management sui risultati, MD&A), 1.500-3.000 parole, con sottotitoli come:
### Contesto e fatti rilevanti dell'esercizio
### Ricavi e margini: andamento e cause indicate (con tutte le cifre e le variazioni)
### Andamento per segmento
### Costi operativi, oneri finanziari e imposte
### Liquidità, flussi di cassa, debito e fonti di finanziamento
### Impegni, obbligazioni contrattuali e operazioni fuori bilancio
### Stime contabili critiche e cambiamenti di principi contabili
### Rischi di mercato (tassi, cambi, materie prime) se trattati
### Prospettive, previsioni ed eventi successivi alla chiusura`),
  risks: (prev) => TWO(
    `Sintesi dei RISCHI: per ogni categoria (### titolo), l'elenco dei rischi con il titolo in italiano in grassetto e UNA frase di spiegazione. Elenca TUTTI i rischi, senza accorparli.`,
    `Riepilogo completo dei FATTORI DI RISCHIO, senza ridurli a parole chiave:
- Mantieni la suddivisione per categorie del documento (### per ogni categoria).
- Per OGNI singolo fattore di rischio: il titolo in italiano in grassetto, subito dopo tra parentesi il titolo originale inglese (abbreviato se molto lungo), poi un paragrafo di 4-8 frasi che spiega in cosa consiste il rischio, perché riguarda la società, quali effetti potrebbe avere secondo il bilancio, con le cifre, gli esempi e i riferimenti a eventi passati che il testo riporta.
- Non accorpare rischi diversi e non saltarne nessuno.`) + (prev ? `
Questi sono i titoli dei rischi dell'esercizio precedente:
${prev}
In entrambe le parti segna con [NUOVO] i rischi che non c'erano l'anno prima. Alla fine dell'approfondimento aggiungi "### Rischi non più citati" con quelli dell'anno prima che non compaiono più (se nessuno, scrivi "Nessuno").` : ''),
  extra: () => TWO(
    `Sintesi delle VOCI STRAORDINARIE O NON RICORRENTI in 100-250 parole: quali sono, importi e se aumentano o riducono il risultato. Se non ce ne sono, dillo.`,
    `Analisi completa delle VOCI STRAORDINARIE O NON RICORRENTI che hanno condizionato i risultati: svalutazioni (impairment), ristrutturazioni, plus o minusvalenze da cessioni, utili o perdite su investimenti e strumenti finanziari, contenziosi e transazioni, effetti fiscali una tantum, costi di acquisizione o integrazione, attività cessate, eventi eccezionali (catastrofi, pandemie, cambi), rettifiche di valore delle rimanenze.
Per ciascuna voce:
- **Voce**: descrizione e causa come spiegata nel bilancio
  - Importo e periodo
  - Voce di bilancio interessata e segmento
  - Effetto sul risultato (lo riduce o lo aumenta) e se il bilancio lo considera ricorrente o no
Chiudi con "### Risultati al netto delle voci straordinarie" SOLO se il bilancio stesso fornisce cifre rettificate (es. "adjusted" o non-GAAP); altrimenti scrivi che il bilancio non le fornisce.`),
};

/** Divide la risposta nelle due parti. */
export function splitTwo(text) {
  const t = String(text || '');
  const i = t.indexOf('=== SINTESI ==='), j = t.indexOf('=== APPROFONDIMENTO ===');
  if (i >= 0 && j > i) return { md: t.slice(i + 15, j).trim(), more: t.slice(j + 23).trim() };
  if (j >= 0) return { md: t.slice(0, j).replace('=== SINTESI ===', '').trim(), more: t.slice(j + 23).trim() };
  return { md: t.replace('=== SINTESI ===', '').trim(), more: '' };
}

/** Testo di partenza per una sezione: le parti "Item" giuste, oppure i passaggi più pertinenti. */
export function sourceFor(doc, sectionId) {
  const isF = /20-F|40-F/i.test(doc.form || '');
  const map = isF ? ITEMS_20F : ITEMS_10K;
  const S = doc.sections || {};
  const parts = [];
  const keys = map[sectionId] || [];
  const budget = sectionId === 'strategy' ? [90000, 60000] : sectionId === 'extra' ? [100000, 45000] : [LIMIT * 3];
  keys.forEach((k, i) => {
    if (!S[k]) return;
    let t = S[k];
    if (sectionId === 'extra' && (k === '8' || k === '18')) {
      // Dalle note al bilancio prende solo i passaggi sulle voci straordinarie.
      const chunks = t.split(/\n{2,}/).map((x, n) => ({ t: x, i: n }));
      const hits = search(chunks, EXTRA_KEYS_8, 40).sort((a, b) => a.i - b.i);
      t = hits.map((h) => h.t).join('\n\n');
    }
    const cap = budget[Math.min(i, budget.length - 1)];
    parts.push({ name: ITEM_NAMES[k] || `Item ${k}`, text: t.slice(0, cap), cut: t.length > cap });
  });
  if (!parts.length && doc.chunks && doc.chunks.length) {
    const hits = search(doc.chunks, KEYWORDS[sectionId], 45).sort((a, b) => a.i - b.i);
    const t = hits.map((h) => `[${[h.s, h.p].filter(Boolean).join(' · ')}]\n${h.t}`).join('\n\n');
    parts.push({ name: 'Passaggi più pertinenti del documento', text: t, cut: false, retrieval: true });
  }
  return parts;
}

const titlesOf = (md) => (md || '').split('\n').map((l) => l.match(/^\s*[-*]?\s*\*\*(.+?)\*\*/)).filter(Boolean).map((m) => '- ' + m[1].replace(/\[NUOVO\]\s*/g, '').trim()).slice(0, 120).join('\n');

/**
 * Genera una sezione. doc: { title, form, fy, sections, chunks }. prevRisks: markdown dei rischi dell'anno prima.
 * Se il testo è più lungo del limite, lo legge a pezzi (appunti dettagliati in italiano) e poi li unisce.
 */
export async function generateSection(cfg, sectionId, doc, company, prevRisks, onStep) {
  const sec = SECTIONS.find((s) => s.id === sectionId);
  const parts = sourceFor(doc, sectionId);
  if (!parts.length) throw new Error('Nel documento non trovo il testo per questa sezione.');
  const label = doc.form ? `bilancio annuale (${doc.form})` : 'bilancio annuale';
  const system = SYSTEM(company, label, doc.fy) + langNote(getLang());
  const task = TASKS[sectionId](sectionId === 'risks' ? titlesOf(prevRisks) : null);
  const full = parts.map((p) => `===== ${p.name} =====\n${p.text}`).join('\n\n');
  let md;
  if (full.length <= LIMIT) {
    if (onStep) onStep(1, 1);
    md = await chat(cfg, system, `${task}\n\nTESTO DEL BILANCIO:\n\n${full}`, sec.tokens);
  } else {
    const pieces = [];
    for (let i = 0; i < full.length; i += LIMIT - 4000) pieces.push(full.slice(Math.max(0, i - 2000), i + LIMIT - 4000));
    const notes = [];
    for (let i = 0; i < pieces.length; i++) {
      if (onStep) onStep(i + 1, pieces.length + 1);
      notes.push(await chat(cfg, system, `Questa è la parte ${i + 1} di ${pieces.length} del testo. Prendi appunti DETTAGLIATI in italiano, fedeli al testo e con tutte le cifre, utili per questo compito (lo completerai dopo aver letto tutte le parti):\n${task}\n\nTESTO (parte ${i + 1}):\n\n${pieces[i]}`, Math.min(6000, sec.tokens)));
    }
    if (onStep) onStep(pieces.length + 1, pieces.length + 1);
    md = await chat(cfg, system, `${task}\n\nHai letto il bilancio a pezzi e hai preso questi appunti fedeli al testo. Usali per scrivere la sezione completa (non citare gli appunti):\n\n${notes.map((n, i) => `--- Appunti parte ${i + 1} ---\n${n}`).join('\n\n')}`, sec.tokens);
  }
  const two = splitTwo(md);
  return {
    md: two.md,
    more: two.more,
    at: new Date().toISOString(),
    model: `${cfg.provider}${cfg.model ? ' · ' + cfg.model : ''}`,
    src: parts.map((p) => p.name + (p.cut ? ' (in parte)' : '')).join(', '),
    chars: full.length,
    lang: getLang(),
  };
}

/** Stima approssimativa del testo da inviare (per avvisare sui costi prima di generare tutto). */
export function estimateChars(doc) {
  return SECTIONS.reduce((a, s) => a + sourceFor(doc, s.id).reduce((b, p) => b + p.text.length, 0), 0);
}

/**
 * Traduzione integrale in italiano del testo di una sezione (a pezzi, senza riassumere).
 * Restituisce { text, at, model, src, cut }.
 */
export async function translateFull(cfg, sectionId, doc, company, onStep) {
  const parts = sourceFor(doc, sectionId).filter((p) => !p.retrieval || true);
  if (!parts.length) throw new Error('Nel documento non trovo il testo per questa sezione.');
  // Per la strategia e le voci straordinarie la fonte è ampia: si traduce la parte principale.
  const main = sectionId === 'strategy' || sectionId === 'extra' ? parts.slice(0, 1) : parts;
  const text = main.map((p) => `### ${p.name}\n\n${p.text}`).join('\n\n');
  const paras = text.split(/\n{1,}/); const pieces = []; let buf = '';
  for (const p of paras) { if (buf.length + p.length > 9000 && buf) { pieces.push(buf); buf = ''; } buf += p + '\n'; }
  if (buf.trim()) pieces.push(buf);
  const sys = `Sei un traduttore professionista dall'inglese all'italiano, specializzato in bilanci e documenti societari (US GAAP, IFRS, SEC). Traduci il testo del bilancio di ${company} (esercizio ${doc.fy}) in italiano INTEGRALMENTE: non riassumere, non omettere frasi, non aggiungere nulla. Mantieni titoli, paragrafi ed elenchi; le tabelle rendile come elenchi o tabelle Markdown. Riporta cifre, date, valute e unità esattamente. Usa la terminologia contabile italiana corretta; nomi propri, marchi e segmenti restano in originale; per i termini tecnici ambigui metti l'originale inglese tra parentesi alla prima occorrenza. Restituisci solo la traduzione, in Markdown.`;
  const out = [];
  for (let i = 0; i < pieces.length; i++) {
    if (onStep) onStep(i + 1, pieces.length);
    out.push(await chat(cfg, sys, `Parte ${i + 1} di ${pieces.length}. Traduci integralmente:\n\n${pieces[i]}`, 6000));
  }
  return { text: out.join('\n\n'), at: new Date().toISOString(), model: `${cfg.provider}${cfg.model ? ' · ' + cfg.model : ''}`, src: main.map((p) => p.name + (p.cut ? ' (in parte)' : '')).join(', '), pieces: pieces.length };
}

/** Numero di pezzi della traduzione integrale (per avvisare prima di partire). */
export function fullPieces(doc, sectionId) {
  const parts = sourceFor(doc, sectionId);
  const main = sectionId === 'strategy' || sectionId === 'extra' ? parts.slice(0, 1) : parts;
  return Math.ceil(main.reduce((a, p) => a + p.text.length, 0) / 9000);
}

// ---------------- "Ponte" verso l'abbonamento Claude o ChatGPT ----------------
/**
 * Prepara un unico testo (istruzioni + parti del 10-K) da incollare o allegare in Claude o ChatGPT.
 * sectionIds: sezioni da scrivere. Restituisce { text, chars, src }.
 */
export function buildBridge(doc, company, sectionIds, prevRisks, ticker = '') {
  const lang = getLang();
  const label = doc.form ? `bilancio annuale (${doc.form})` : 'bilancio annuale';
  // Parti del bilancio senza doppioni: per ogni parte tiene la versione più lunga richiesta.
  const byName = new Map();
  for (const id of sectionIds) for (const p of sourceFor(doc, id)) {
    const cur = byName.get(p.name);
    if (!cur || p.text.length > cur.text.length) byName.set(p.name, p);
  }
  const parts = [...byName.values()];
  const secs = SECTIONS.filter((x) => sectionIds.includes(x.id));
  const tasks = secs.map((x) => `--- ${x.id} (${x.it}) ---\n${TASKS[x.id](x.id === 'risks' ? titlesOf(prevRisks) : null)}`).join('\n\n');
  const fname = `${ticker || 'titolo'}-${doc.fy}-relazione.md`;
  const text = `# Istruzioni per l'analisi del bilancio ${doc.fy} di ${company}

## Consegna
Crea un FILE scaricabile in formato Markdown chiamato ${fname} con il risultato (se non puoi creare file, scrivi lo stesso contenuto direttamente nella risposta).
La prima riga del file deve essere esattamente:
=== THE ANALYST · ${ticker} · ${doc.fy} ===
Poi le sezioni richieste, nel formato indicato qui sotto. Non aggiungere altro prima o dopo.

${SYSTEM(company, label, doc.fy)}${langNote(lang)}

## Cosa devi scrivere
${secs.length > 1 ? `Scrivi ${secs.length} sezioni, una dopo l'altra, nell'ordine: ${secs.map((x) => `${x.id} (${x.it})`).join(', ')}.` : `Scrivi la sezione ${secs[0].id} (${secs[0].it}).`}
Ogni sezione deve iniziare con una riga che contiene SOLO il suo codice, così:
=== SEZIONE: ${secs[0].id} ===
e dentro ogni sezione usa i separatori === SINTESI === e === APPROFONDIMENTO === come indicato sotto.
Se la risposta è troppo lunga per un solo messaggio, fermati alla fine di una sezione e scrivi CONTINUA: ti chiederò di proseguire con la sezione successiva.

## Istruzioni per ogni sezione
${tasks}

# Testo del bilancio (${doc.form || 'relazione annuale'} ${doc.fy})

${parts.map((p) => `===== ${p.name}${p.cut ? ' (prima parte)' : ''} =====\n${p.text}`).join('\n\n')}
`;
  return { text, chars: text.length, src: parts.map((p) => p.name + (p.cut ? ' (in parte)' : '')).join(', '), lang };
}

/** Legge la risposta incollata e la divide nelle sezioni. sectionIds: sezioni attese (se è una sola, i codici non servono). */
export function parseBridge(answer, sectionIds) {
  const clean = String(answer || '').replace(/^\s*CONTINUA\s*$/gim, '').replace(/\r/g, '');
  const re = /^\s*(?:#+\s*)?=+\s*SEZIONE\s*:\s*([a-z]+)\s*=+\s*$/gim;
  const marks = []; let m;
  while ((m = re.exec(clean))) marks.push({ id: m[1].toLowerCase(), start: m.index, end: re.lastIndex });
  const out = {};
  if (!marks.length) {
    if (sectionIds.length === 1) { const t = splitTwo(clean); if (t.md) out[sectionIds[0]] = t; }
    return out;
  }
  marks.forEach((mk, i) => {
    if (!SECTIONS.some((x) => x.id === mk.id)) return;
    const body = clean.slice(mk.end, i + 1 < marks.length ? marks[i + 1].start : clean.length);
    const t = splitTwo(body);
    if (t.md || t.more) {
      // Se la stessa sezione arriva in due messaggi (dopo CONTINUA), si uniscono.
      if (out[mk.id]) out[mk.id] = { md: out[mk.id].md || t.md, more: [out[mk.id].more, t.more].filter(Boolean).join('\n\n') };
      else out[mk.id] = t;
    }
  });
  return out;
}

/** Legge l'intestazione "=== THE ANALYST · TICKER · ANNO ===" di un file di risposta. */
export function parseHeader(text) {
  const m = String(text || '').match(/=+\s*THE ANALYST\s*[·\-|]\s*([A-Z0-9.\-]+)\s*[·\-|]\s*(\d{4})\s*=+/i);
  return m ? { ticker: m[1].toUpperCase(), fy: +m[2] } : null;
}

/** Testo di un file .md, .txt o .docx (Word, anche esportato da Pages). */
export async function readAnswerFile(file) {
  const name = (file.name || '').toLowerCase();
  if (!name.endsWith('.docx')) return file.text();
  const buf = new Uint8Array(await file.arrayBuffer());
  const xml = await unzipEntry(buf, 'word/document.xml');
  if (!xml) throw new Error(`${file.name}: non riesco a leggere il file Word`);
  // Paragrafi → righe; testo dei "run" concatenato.
  return xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

// Lettore ZIP minimo (per i .docx): cerca un file nella directory centrale e lo decomprime con DecompressionStream.
async function unzipEntry(u8, wanted) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const fname = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    if (fname === wanted) {
      const lnl = dv.getUint16(off + 26, true), lxl = dv.getUint16(off + 28, true);
      const data = u8.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
      if (method === 0) return dec.decode(data);
      const ds = new DecompressionStream('deflate-raw');
      const out = await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer();
      return dec.decode(out);
    }
    p += 46 + nlen + xlen + clen;
  }
  return null;
}

// ---------------- Più esercizi in un solo file ----------------
// Per stare nei limiti di una chat, ogni esercizio porta le parti essenziali, accorciate se molto lunghe.
export function compactParts(doc) {
  const out = []; const used = new Set();
  const add = (p, cap, sec) => {
    if (!p) return; const key = p.retrieval ? `${p.name}|${sec}` : p.name;
    if (used.has(key)) return; used.add(key);
    out.push({ name: p.retrieval ? `${p.name} (${sec})` : p.name, text: p.text.slice(0, cap), cut: p.cut || p.text.length > cap });
  };
  add(sourceFor(doc, 'business')[0], 32000, 'business');
  add(sourceFor(doc, 'risks')[0], 42000, 'risks');
  add(sourceFor(doc, 'mgmt')[0], 45000, 'mgmt');
  const ex = sourceFor(doc, 'extra'); add(ex.find((p) => /Item (8|18)/.test(p.name)) || ex[0], 12000, 'extra');
  return out;
}

/** docs: [{ doc, fy }] dal più vecchio al più recente. Un file con istruzioni e il testo di più esercizi. */
export function buildBridgeMulti(items, company, ticker, prevRisksFirst) {
  const lang = getLang();
  const fys = items.map((x) => x.fy);
  const tasks = SECTIONS.map((x) => `--- ${x.id} (${x.it}) ---\n${TASKS[x.id](x.id === 'risks' && prevRisksFirst ? titlesOf(prevRisksFirst) : null)}`).join('\n\n');
  const text = `# Istruzioni per l'analisi dei bilanci ${fys.join(', ')} di ${company}

## Consegna
Il testo contiene ${items.length} esercizi. Lavora UN ESERCIZIO ALLA VOLTA, dal più vecchio al più recente.
Per ogni esercizio crea un FILE scaricabile in formato Markdown chiamato ${ticker}-ANNO-relazione.md (se non puoi creare file, scrivi il contenuto direttamente nella risposta).
La prima riga di ogni file deve essere esattamente:
=== THE ANALYST · ${ticker} · ANNO ===
(con l'anno dell'esercizio al posto di ANNO). Poi le ${SECTIONS.length} sezioni nel formato indicato sotto.
Dopo ogni esercizio fermati e scrivi CONTINUA: io ti risponderò "continua" e passerai al successivo.
Per i rischi, a partire dal secondo esercizio segna con [NUOVO] quelli che non c'erano nell'esercizio precedente e chiudi l'approfondimento con "### Rischi non più citati".

${SYSTEM(company, 'bilancio annuale', fys.join(', '))}${langNote(lang)}

## Formato di ogni esercizio
Ogni sezione inizia con una riga che contiene SOLO il suo codice, ad esempio:
=== SEZIONE: business ===
e dentro ogni sezione usa i separatori === SINTESI === e === APPROFONDIMENTO ===. Le sezioni, nell'ordine: ${SECTIONS.map((x) => `${x.id} (${x.it})`).join(', ')}.

## Istruzioni per ogni sezione
${tasks}

${items.map(({ doc, fy }) => `##### ESERCIZIO ${fy} (${doc.form || 'relazione annuale'}) #####\n\n${compactParts(doc).map((p) => `===== ${fy} · ${p.name}${p.cut ? ' (in parte)' : ''} =====\n${p.text}`).join('\n\n')}`).join('\n\n')}
`;
  return { text, chars: text.length, fys };
}

/** Divide un testo che contiene più esercizi (intestazioni "=== THE ANALYST · TICKER · ANNO ===") in pezzi. */
export function splitByHeader(text) {
  const re = /=+\s*THE ANALYST\s*[·\-|]\s*([A-Z0-9.\-]+)\s*[·\-|]\s*(\d{4})\s*=+/gi;
  const hits = []; let m;
  while ((m = re.exec(text))) hits.push({ ticker: m[1].toUpperCase(), fy: +m[2], start: m.index, end: re.lastIndex });
  return hits.map((h, i) => ({ ticker: h.ticker, fy: h.fy, text: text.slice(h.end, i + 1 < hits.length ? hits[i + 1].start : text.length) }));
}
