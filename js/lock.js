// lock.js — Accesso con password (la stessa di The Ledger, se c'è) e sblocco con Face ID / Touch ID (passkey).
// The Analyst contiene bilanci pubblici: la password protegge l'accesso all'app; i dati non sono cifrati
// come in The Ledger e The Portfolio.

const LS = 'ta.vault';
const PK = 'ta.passkey';
const VERIFIER = 'bilancio-personale-ok';
const LEDGER_DB = 'bilancio-personale';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const getVault = () => { try { return JSON.parse(localStorage.getItem(LS)) || null; } catch { return null; } };
export const setVault = (v) => localStorage.setItem(LS, JSON.stringify(v));

async function deriveKey(password, saltB64, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: iter || 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Verifica la password con i parametri di un archivio (di The Ledger o di quest'app). */
export async function checkPassword(meta, password) {
  const key = await deriveKey(password, meta.salt, meta.iter);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(meta.viv) }, key, unb64(meta.vct));
    return JSON.parse(dec.decode(pt)) === VERIFIER;
  } catch { return false; }
}

/** Crea i parametri per una password nuova, solo per quest'app. */
export async function makeVault(password) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = await deriveKey(password, salt, 310000);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(VERIFIER)));
  return { salt, viv: b64(iv), vct: b64(ct), iter: 310000, src: 'own', created: Date.now() };
}

/** Parametri dell'archivio di The Ledger su questo dispositivo (stesso indirizzo web), se c'è. */
export function readLedgerMeta() {
  return new Promise((res) => {
    let r;
    try { r = indexedDB.open(LEDGER_DB); } catch { return res(null); }
    r.onupgradeneeded = () => { try { r.transaction.abort(); } catch {} res(null); };
    r.onerror = () => res(null);
    r.onsuccess = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('kv')) { db.close(); return res(null); }
      const g = db.transaction('kv', 'readonly').objectStore('kv').get('meta');
      g.onsuccess = () => { db.close(); res(g.result || null); };
      g.onerror = () => { db.close(); res(null); };
    };
  });
}

// ---------------- Face ID / Touch ID (passkey del dispositivo) ----------------
export const passkeySupported = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
export const getPasskey = () => { try { return JSON.parse(localStorage.getItem(PK)) || null; } catch { return null; } };
export const removePasskey = () => localStorage.removeItem(PK);

export async function registerPasskey() {
  if (!passkeySupported()) throw new Error('Questo browser non supporta Face ID / Touch ID per le web app.');
  const cred = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'The Analyst' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'the-analyst', displayName: 'The Analyst' },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000,
    },
  });
  if (!cred) throw new Error('Attivazione annullata');
  localStorage.setItem(PK, JSON.stringify({ id: b64(cred.rawId), at: Date.now() }));
}

/** Chiede Face ID / Touch ID. Restituisce true se riconosciuto. */
export async function unlockWithPasskey() {
  const pk = getPasskey(); if (!pk) return false;
  const a = await navigator.credentials.get({
    publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(pk.id) }], userVerification: 'required', timeout: 60000 },
  });
  return !!a;
}
