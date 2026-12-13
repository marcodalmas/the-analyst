// Funzione "sec" per The Analyst — scarica dalla SEC (EDGAR) i dati pubblici dei bilanci e li passa all'app.
// Serve perché il sito della SEC non permette la lettura diretta dalle pagine web (CORS) e chiede
// un'intestazione User-Agent con un contatto. Legge solo indirizzi pubblici della SEC, niente altro.
//
// Installazione: Supabase → Edge Functions → Deploy a new function → Via Editor → nome "sec" → incolla questo file → Deploy.
// Facoltativo: Edge Functions → Secrets → SEC_CONTACT = "Nome Cognome tua@email.it" (la SEC chiede un contatto).

const ALLOWED: Array<[RegExp, string]> = [
  [/^\/files\/company_tickers\.json$/, 'https://www.sec.gov'],
  [/^\/submissions\/CIK\d{10}(-submissions-\d{3})?\.json$/, 'https://data.sec.gov'],
  [/^\/api\/xbrl\/companyfacts\/CIK\d{10}\.json$/, 'https://data.sec.gov'],
  [/^\/Archives\/edgar\/data\/\d{1,10}\/\d{18}\/[A-Za-z0-9._-]+$/, 'https://www.sec.gov'],
  [/^\/Archives\/edgar\/data\/\d{1,10}\/\d{18}\/?$/, 'https://www.sec.gov'],
];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const path = new URL(req.url).searchParams.get('path') || '';
  const rule = ALLOWED.find(([re]) => re.test(path));
  if (!rule) return new Response('Indirizzo non consentito', { status: 400, headers: CORS });
  const ua = Deno.env.get('SEC_CONTACT') || 'The Analyst personal research app admin@example.com';
  const r = await fetch(rule[1] + path, { headers: { 'User-Agent': ua, 'Accept-Encoding': 'gzip, deflate' } });
  const headers = new Headers(CORS);
  headers.set('Content-Type', r.headers.get('Content-Type') || 'application/octet-stream');
  headers.set('Cache-Control', 'private, max-age=3600');
  return new Response(r.body, { status: r.status, headers });
});
