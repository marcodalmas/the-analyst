// store.js — Archivio locale (IndexedDB). I bilanci sono dati pubblici: niente cifratura né password.
// Record sincronizzati: co:<TICKER> (azienda, bilanci riclassificati, giudizi, parametri),
// ar:<TICKER>:<n. deposito> (prospetti come depositati), rep:<TICKER>:<esercizio> (relazione annuale in italiano),
// cfg:main (impostazioni).
// Solo su questo dispositivo (kv): testo dei documenti per le domande all'AI, cache dei prezzi.

const DB_NAME = 'the-analyst';
const DB_VER = 1;

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = (db, store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode); const s = t.objectStore(store); let out;
  Promise.resolve(fn(s)).then((v) => { out = v; });
  t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
});
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export class Store {
  async open() {
    this.db = await idb();
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch {}
    return this;
  }
  async getKV(k) { return tx(this.db, 'kv', 'readonly', (s) => req(s.get(k))); }
  async setKV(k, v) { return tx(this.db, 'kv', 'readwrite', (s) => s.put(v, k)); }
  async delKV(k) { return tx(this.db, 'kv', 'readwrite', (s) => s.delete(k)); }
  async kvKeys() { return tx(this.db, 'kv', 'readonly', (s) => req(s.getAllKeys())); }

  async rawAll() { return tx(this.db, 'records', 'readonly', (s) => req(s.getAll())); }
  async rawGet(id) { return tx(this.db, 'records', 'readonly', (s) => req(s.get(id))); }
  async rawPutMany(recs) { return tx(this.db, 'records', 'readwrite', (s) => { for (const r of recs) s.put(r); }); }

  async put(id, data) {
    const rec = { id, updated: Date.now(), deleted: false, data, dirty: 1 };
    await this.rawPutMany([rec]);
    return rec;
  }
  async putMany(items) {
    const now = Date.now();
    await this.rawPutMany(items.map(([id, data], i) => ({ id, updated: now + i, deleted: false, data, dirty: 1 })));
  }
  async remove(id) { await this.rawPutMany([{ id, updated: Date.now(), deleted: true, data: null, dirty: 1 }]); }

  async loadState() {
    const st = { co: new Map(), ar: new Map(), rep: new Map(), cfg: {} };
    for (const r of await this.rawAll()) {
      if (r.deleted || !r.data) continue;
      const i = r.id.indexOf(':'); const kind = r.id.slice(0, i), key = r.id.slice(i + 1);
      if (kind === 'cfg') st.cfg = { ...st.cfg, ...r.data };
      else if (st[kind]) st[kind].set(key, r.data);
    }
    return st;
  }
  async counts() { const r = await this.rawAll(); return { total: r.length, dirty: r.filter((x) => x.dirty).length }; }

  async exportBackup() {
    const records = (await this.rawAll()).filter((r) => !r.deleted).map(({ dirty, ...r }) => r);
    return { app: 'the-analyst', version: 1, exported: new Date().toISOString(), records };
  }
  /**
   * Importa un backup o il file di un titolo. Non cancella nulla: per i titoli unisce anni, voci, prospetti,
   * relazioni e valutazioni salvate (i valori già presenti e quelli inseriti a mano hanno la precedenza).
   * Restituisce { added, merged }.
   */
  async importBackup(data) {
    if (!data || data.app !== 'the-analyst' || !Array.isArray(data.records)) throw new Error('File non valido: non è un file di The Analyst');
    const existing = new Map((await this.rawAll()).map((r) => [r.id, r]));
    const put = []; let added = 0, merged = 0; const now = Date.now();
    for (const r of data.records) {
      if (!r || !r.id || r.deleted || !r.data) continue;
      const cur = existing.get(r.id);
      if (!cur || cur.deleted || !cur.data) { put.push({ id: r.id, updated: now + put.length, deleted: false, data: r.data, dirty: 1 }); added++; continue; }
      const kind = r.id.split(':')[0];
      let data2 = null;
      if (kind === 'co') data2 = mergeCompany(cur.data, r.data);
      else if (kind === 'rep') data2 = mergeReport(cur.data, r.data);
      else if (kind === 'cfg') data2 = { ...r.data, ...cur.data };
      else continue; // prospetti come depositati: già presenti, non cambiano
      if (JSON.stringify(data2) !== JSON.stringify(cur.data)) { put.push({ id: r.id, updated: now + put.length, deleted: false, data: data2, dirty: 1 }); merged++; }
    }
    await this.rawPutMany(put);
    return { added, merged, total: added + merged };
  }
  async wipe() {
    await tx(this.db, 'records', 'readwrite', (s) => s.clear());
    await tx(this.db, 'kv', 'readwrite', (s) => s.clear());
  }
}

// ---------------- Unione dei dati importati ----------------
const has = (x) => x != null && !(typeof x === 'number' && !Number.isFinite(x));
function unionBy(a = [], b = [], key) { const m = new Map(a.map((x) => [x[key], x])); for (const x of b) if (!m.has(x[key])) m.set(x[key], x); return [...m.values()]; }

export function mergeCompany(cur, inc) {
  const out = { ...inc, ...cur };
  out.years = { ...(inc.years || {}) };
  for (const [fy, y] of Object.entries(cur.years || {})) {
    const o = out.years[fy];
    if (!o) { out.years[fy] = y; continue; }
    const v = { ...(o.v || {}) }, man = { ...(o.man || {}) };
    for (const [k, val] of Object.entries(y.v || {})) {
      // Vince il valore già presente, salvo che solo quello importato sia stato inserito a mano.
      if (!has(v[k]) || (y.man && y.man[k]) || !(o.man && o.man[k])) { v[k] = val; if (y.man && y.man[k]) man[k] = true; }
    }
    out.years[fy] = { ...o, ...y, v, man, x: { ...(o.x || {}), ...(y.x || {}) } };
  }
  out.auto = { ...(inc.auto || {}), ...(cur.auto || {}) };
  out.filings = unionBy(cur.filings, inc.filings, 'acc').sort((a, b) => String(b.filed).localeCompare(String(a.filed)));
  out.docs = unionBy(cur.docs, inc.docs, 'id');
  out.snapshots = unionBy(cur.snapshots, inc.snapshots, 'id').sort((a, b) => String(a.at).localeCompare(String(b.at)));
  out.judgments = { ...(inc.judgments || {}), ...(cur.judgments || {}) };
  out.val = cur.val || inc.val;
  if (inc.notes && cur.notes && !cur.notes.includes(inc.notes)) out.notes = cur.notes + '\n\n— Note importate —\n' + inc.notes;
  else out.notes = cur.notes || inc.notes || '';
  return out;
}

export function mergeReport(cur, inc) {
  const sections = { ...(inc.sections || {}) };
  for (const [k, v] of Object.entries(cur.sections || {})) if (!sections[k] || String(v.at) >= String(sections[k].at)) sections[k] = v;
  return { ...inc, ...cur, sections };
}
