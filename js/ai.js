// ai.js — Domande ai documenti depositati con un fornitore di AI a scelta (chiave personale).
// Usa le stesse impostazioni di The Ledger se presenti sullo stesso dispositivo; si possono cambiare qui.
// L'app funziona anche senza AI: i documenti restano consultabili e ricercabili.

import { textToChunks } from './sec.js';

export const PROVIDERS = {
  none: { label: 'Nessuna AI' },
  openai: { label: 'OpenAI', model: 'gpt-4o-mini', base: 'https://api.openai.com/v1' },
  anthropic: { label: 'Anthropic (Claude)', model: 'claude-haiku-5-5', base: 'https://api.anthropic.com/v1' },
  gemini: { label: 'Google Gemini', model: 'gemini-3.5-flash-lite', base: 'https://generativelanguage.googleapis.com/v1beta' },
  compatible: { label: 'Altro compatibile OpenAI (Mistral, OpenRouter, Ollama…)', model: '', base: '' },
};

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } };
export function loadAIConfig() {
  const own = read('ta.ai'); const led = read('bp.ai');
  if (own && own.provider) {
    // Fornitore scelto qui ma senza chiave: usa la chiave di The Ledger se è dello stesso fornitore.
    if (!own.key && led && led.provider === own.provider && led.key) return { ...own, key: led.key, from: 'own+ledger' };
    return { ...own, from: 'own' };
  }
  if (led && led.provider && led.provider !== 'none') return { ...led, from: 'ledger' };
  return { provider: 'none' };
}
export function saveAIConfig(c) { localStorage.setItem('ta.ai', JSON.stringify(c)); }
export const aiReady = (c) => c && c.provider && c.provider !== 'none' && PROVIDERS[c.provider] && (c.key || c.provider === 'compatible') && (c.model || PROVIDERS[c.provider].model);

async function post(url, headers, body) {
  let r;
  try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }); }
  catch (e) { throw new Error(`Non riesco a raggiungere il fornitore di AI (${new URL(url).host}): controlla la connessione o l'indirizzo.`); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && (j.error.message || (typeof j.error === 'string' ? j.error : ''))) || j.message || '';
    const hint = r.status === 401 || r.status === 403 ? ' — chiave API non valida o senza permessi.' : r.status === 404 ? ' — modello inesistente o indirizzo sbagliato.' : r.status === 429 ? ' — limite di utilizzo o credito esaurito.' : '';
    const err = new Error(`Errore AI ${r.status}${m ? ': ' + m : ''}${hint}`); err.status = r.status; throw err;
  }
  return j;
}

// Riprova con meno token di risposta se il modello non accetta il valore richiesto.
const tooMany = (e) => e && e.status === 400 && /max_tokens|max_completion_tokens|maxOutputTokens|maximum|too large|exceeds/i.test(e.message);

export async function chat(cfg, system, user, maxTokens = 1500) {
  for (const t of [maxTokens, 8192, 4096]) {
    if (t > maxTokens) continue;
    try { return await chatOnce(cfg, system, user, t); }
    catch (e) { if (!tooMany(e) || t === 4096) throw e; }
  }
}

async function chatOnce(cfg, system, user, maxTokens) {
  const p = PROVIDERS[cfg.provider]; const model = cfg.model || p.model;
  if (!aiReady(cfg)) throw new Error('AI non configurata: scegli il fornitore e inserisci la chiave in Impostazioni → AI.');
  if (cfg.provider === 'anthropic') {
    const j = await post(`${p.base}/messages`, { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] });
    return j.content.map((c) => c.text || '').join('');
  }
  if (cfg.provider === 'gemini') {
    const j = await post(`${p.base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.key)}`, {},
      { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { maxOutputTokens: maxTokens } });
    const c = j.candidates && j.candidates[0];
    if (!c || !c.content || !c.content.parts) throw new Error(`Gemini non ha restituito testo${c && c.finishReason ? ' (' + c.finishReason + ')' : ''}.`);
    return c.content.parts.filter((x) => !x.thought).map((x) => x.text || '').join('');
  }
  const base = cfg.provider === 'compatible' ? (cfg.base || '').replace(/\/+$/, '') : p.base;
  const auth = cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {};
  const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
  // I modelli OpenAI più recenti (gpt-5, o1/o3/o4) vogliono max_completion_tokens e non accettano temperature.
  const reasoning = /^(gpt-5|o\d)/i.test(model);
  let body = reasoning ? { model, max_completion_tokens: maxTokens * 3, messages } : { model, temperature: 0.2, max_tokens: maxTokens, messages };
  try {
    const j = await post(`${base}/chat/completions`, auth, body);
    return j.choices[0].message.content;
  } catch (e) {
    if (!/max_tokens|max_completion_tokens|temperature/i.test(e.message)) throw e;
    body = { model, max_completion_tokens: maxTokens * 3, messages };
    const j = await post(`${base}/chat/completions`, auth, body);
    return j.choices[0].message.content;
  }
}

// ---------------- Ricerca nei documenti (BM25) ----------------
const STOP = new Set('the of and to in a for on is are was were be by with as that this from or at an it its our we their which have has not'.split(' '));
const toks = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

export function search(chunks, terms, k = 10) {
  const q = [...new Set(terms.flatMap(toks))];
  if (!q.length) return [];
  const N = chunks.length; const df = {}; const tf = [];
  let avgLen = 0;
  chunks.forEach((c, i) => {
    const t = toks(c.t); avgLen += t.length; const m = {};
    for (const w of t) m[w] = (m[w] || 0) + 1;
    tf[i] = { m, len: t.length };
    for (const w of q) if (m[w]) df[w] = (df[w] || 0) + 1;
  });
  avgLen = avgLen / (N || 1);
  const k1 = 1.4, b = 0.75;
  const scored = chunks.map((c, i) => {
    let s = 0;
    for (const w of q) {
      const f = tf[i].m[w]; if (!f) continue;
      const idf = Math.log(1 + (N - (df[w] || 0) + 0.5) / ((df[w] || 0) + 0.5));
      s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * tf[i].len / avgLen));
    }
    return { i, s };
  }).filter((x) => x.s > 0).sort((a, b2) => b2.s - a.s).slice(0, k);
  return scored.map((x) => ({ ...chunks[x.i], i: x.i, score: x.s }));
}

const where = (c) => [c.s, c.p].filter(Boolean).join(' · ') || 'documento';

/**
 * Domanda a uno o più documenti. docs: [{ title, chunks }]. Prima chiede all'AI le parole da cercare
 * (in inglese e in italiano, perché i 10-K sono in inglese), poi le manda i passaggi più pertinenti.
 */
export async function ask(cfg, docs, question, company) {
  let terms = [question];
  try {
    const t = await chat(cfg, 'Rispondi solo con JSON.', `Per cercare in un bilancio annuale (10-K o relazione annuale) i passaggi che rispondono alla domanda qui sotto, dammi 10-16 parole chiave o brevi espressioni, sia in inglese sia nella lingua della domanda, inclusi i termini tecnici contabili usati nei 10-K. Formato: {"terms":["..."]}\nDomanda: ${question}`, 300);
    const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    if (Array.isArray(j.terms)) terms = terms.concat(j.terms);
  } catch {}
  const pool = docs.flatMap((d, di) => d.chunks.map((c) => ({ ...c, doc: d.title, di })));
  const hits = search(pool, terms, 12);
  if (!hits.length) return { answer: 'Non ho trovato passaggi pertinenti nei documenti scelti. Prova a riformulare la domanda o a sceglierne altri.', hits: [] };
  const ctx = hits.map((h, n) => `[${n + 1}] (${h.doc} — ${where(h)})\n${h.t}`).join('\n\n---\n\n');
  const sys = `Sei un analista finanziario. Rispondi in italiano, in modo preciso e sintetico, usando SOLO i passaggi forniti dai documenti di ${company}. Cita le fonti tra parentesi quadre col numero del passaggio, es. [2]. Se i passaggi non bastano per rispondere, dillo chiaramente e indica cosa manca. Riporta numeri e importi esattamente come nei documenti, con l'unità di misura.`;
  const answer = await chat(cfg, sys, `Domanda: ${question}\n\nPassaggi:\n\n${ctx}`, 1400);
  return { answer, hits };
}

// ---------------- PDF (relazioni annuali dal sito dell'azienda) ----------------
let pdfjs = null;
export async function pdfToChunks(file, onProgress) {
  if (!pdfjs) { pdfjs = await import('./vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href; }
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const lines = [], page = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    let line = '', lastY = null;
    for (const it of tc.items) {
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (lastY != null && y != null && Math.abs(y - lastY) > 3) { lines.push(line); page.push(p); line = ''; }
      line += (line && !line.endsWith(' ') ? ' ' : '') + it.str; lastY = y;
    }
    if (line) { lines.push(line); page.push(p); }
    if (onProgress) onProgress(p, doc.numPages);
  }
  return { pages: doc.numPages, chunks: textToChunks(lines, 1800, (i) => `p. ${page[i]}`) };
}

/** Prova veloce del fornitore scelto. */
export async function testAI(cfg) {
  const t0 = Date.now();
  const out = await chat(cfg, 'Rispondi in italiano in una frase.', 'Traduci in italiano: "Net earnings attributable to the company increased 12%."', 100);
  return `Funziona (${PROVIDERS[cfg.provider].label}${cfg.model ? ' · ' + cfg.model : ' · ' + PROVIDERS[cfg.provider].model}, ${((Date.now() - t0) / 1000).toFixed(1)} s): «${String(out).trim().slice(0, 160)}»`;
}
