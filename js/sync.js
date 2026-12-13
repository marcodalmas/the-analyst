// sync.js — Sincronizzazione con il progetto Supabase di The Ledger (tabella analyst_records) e accesso
// alla funzione "sec" che scarica i dati della SEC (il sito della SEC non è leggibile direttamente dal browser).

const LS = 'ta.sync';
const TABLE = 'analyst_records';
const q = (v) => encodeURIComponent(`"${String(v).replace(/"/g, '')}"`);

const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } };

export class Sync {
  constructor() {
    this.cfg = readLS(LS) || {};
    // Indirizzo e chiave pubblica del progetto: si riprendono da The Portfolio o The Ledger sullo stesso dispositivo.
    if (!this.cfg.url) {
      const other = readLS('tp.sync') || readLS('bp.sync');
      if (other && other.url && other.key) { this.cfg.url = other.url; this.cfg.key = other.key; this.cfg.email = other.session && other.session.email; this.save(); }
    }
  }
  get configured() { return !!(this.cfg.url && this.cfg.key); }
  get loggedIn() { return !!(this.cfg.session && this.cfg.session.refresh_token); }
  save() { localStorage.setItem(LS, JSON.stringify(this.cfg)); }

  setServer(url, key) {
    let u = url.trim();
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { u = new URL(u).origin; } catch { u = u.replace(/\/+$/, ''); }
    this.cfg.url = u; this.cfg.key = key.trim(); this.save();
  }

  async _auth(path, body) {
    const r = await fetch(`${this.cfg.url}/auth/v1/${path}`, { method: 'POST', headers: { apikey: this.cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || `Errore ${r.status}`);
    return j;
  }
  _setSession(j) {
    if (!j.access_token) return false;
    this.cfg.session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 60000, user_id: j.user && j.user.id, email: j.user && j.user.email };
    this.save(); return true;
  }
  async signIn(email, password) { this._setSession(await this._auth('token?grant_type=password', { email, password })); }
  signOut() { delete this.cfg.session; delete this.cfg.lastTs; delete this.cfg.lastId; this.save(); }

  async token() {
    const s = this.cfg.session;
    if (!s) throw new Error('Accesso al database non effettuato (Impostazioni → Database)');
    if (Date.now() > s.expires_at) this._setSession(await this._auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token }));
    return this.cfg.session.access_token;
  }

  async _rest(path, opts = {}) {
    const token = await this.token();
    const r = await fetch(`${this.cfg.url}/rest/v1/${path}`, { ...opts, headers: { apikey: this.cfg.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    if (!r.ok) {
      const t = await r.text();
      if (r.status === 404 || /does not exist|Could not find the table/i.test(t)) throw new Error('Tabella "analyst_records" non trovata: esegui lo script supabase.sql di The Analyst nel progetto Supabase.');
      throw new Error(`Database: errore ${r.status} ${t.slice(0, 160)}`);
    }
    return r.status === 204 ? null : r.json().catch(() => null);
  }

  // Scarica le modifiche remote, poi carica quelle locali. Vince la versione più recente.
  async run(store) {
    let pulled = 0, pushed = 0;
    let lastTs = this.cfg.lastTs || '1970-01-01T00:00:00Z', lastId = this.cfg.lastId || '';
    for (;;) {
      const after = lastId ? `or=(server_ts.gt.${q(lastTs)},and(server_ts.eq.${q(lastTs)},id.gt.${q(lastId)}))` : `server_ts=gt.${encodeURIComponent(lastTs)}`;
      const rows = await this._rest(`${TABLE}?select=id,updated,deleted,data,server_ts&${after}&order=server_ts.asc,id.asc&limit=200`);
      if (!rows || !rows.length) break;
      const up = [];
      for (const r of rows) {
        const cur = await store.rawGet(r.id);
        if (!cur || Number(r.updated) > cur.updated) up.push({ id: r.id, updated: Number(r.updated), deleted: r.deleted, data: r.data, dirty: 0 });
        lastTs = r.server_ts; lastId = r.id;
      }
      if (up.length) { await store.rawPutMany(up); pulled += up.length; }
      if (rows.length < 200) break;
    }
    const dirty = (await store.rawAll()).filter((r) => r.dirty);
    for (let i = 0; i < dirty.length; i += 50) {
      const batch = dirty.slice(i, i + 50);
      await this._rest(`${TABLE}?on_conflict=user_id,id`, {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(batch.map((r) => ({ user_id: this.cfg.session.user_id, id: r.id, updated: r.updated, deleted: r.deleted, data: r.data }))),
      });
      const still = [];
      for (const r of batch) { const cur = await store.rawGet(r.id); if (cur && cur.updated === r.updated) still.push({ ...cur, dirty: 0 }); }
      await store.rawPutMany(still);
      pushed += batch.length;
    }
    this.cfg.lastTs = lastTs; this.cfg.lastId = lastId; this.cfg.lastSync = Date.now(); this.save();
    return { pulled, pushed };
  }

  // Parametri dell'archivio di The Ledger sullo stesso database: servono a usare la stessa password.
  async ledgerMeta() {
    const token = await this.token();
    const r = await fetch(`${this.cfg.url}/rest/v1/records?id=eq.__meta&select=ct`, { headers: { apikey: this.cfg.key, Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const rows = await r.json().catch(() => null);
    return rows && rows[0] ? JSON.parse(rows[0].ct) : null;
  }

  // ---- Funzione "sec" su Supabase ----
  /** Verifica della funzione: restituisce { ok, msg } con l'indirizzo chiamato e la risposta. */
  async secCheck() {
    const url = `${this.cfg.url}/functions/v1/sec?path=${encodeURIComponent('/files/company_tickers.json')}`;
    let token;
    try { token = await this.token(); } catch (e) { return { ok: false, msg: e.message }; }
    try {
      const r = await fetch(url, { headers: { apikey: this.cfg.key, Authorization: `Bearer ${token}` } });
      const t = await r.text();
      if (r.ok) { let n = 0; try { n = Object.keys(JSON.parse(t)).length; } catch {} return { ok: true, msg: `Funziona: la SEC ha risposto con ${n.toLocaleString('it-IT')} società.` }; }
      return { ok: false, msg: `Indirizzo chiamato: ${this.cfg.url}/functions/v1/sec — risposta ${r.status}: ${t.slice(0, 200)}` };
    } catch (e) { return { ok: false, msg: `Indirizzo chiamato: ${this.cfg.url}/functions/v1/sec — errore di rete: ${e.message}` }; }
  }

  async secFetch(path, as = 'json') {
    if (!this.configured) throw new Error('Per scaricare dalla SEC serve il collegamento a Supabase (Impostazioni → Database).');
    const token = await this.token();
    const r = await fetch(`${this.cfg.url}/functions/v1/sec?path=${encodeURIComponent(path)}`, { headers: { apikey: this.cfg.key, Authorization: `Bearer ${token}` } });
    if (r.status === 404) {
      const t = await r.text();
      if (/function not found|NOT_FOUND|Requested function/i.test(t)) throw new Error(`Supabase non trova una funzione chiamata "sec" in questo progetto (${this.cfg.url}/functions/v1/sec). Controlla in Supabase → Edge Functions che il nome sia esattamente "sec" e che il progetto sia lo stesso dell'indirizzo indicato.`);
      throw new Error('Documento non trovato alla SEC.');
    }
    if (!r.ok) throw new Error(`SEC: errore ${r.status} ${(await r.text()).slice(0, 140)}`);
    return as === 'text' ? r.text() : r.json();
  }
}
