# The Analyst

Valutazione dei titoli come nel tuo foglio Numbers "Stock Analysis", senza il limite dei 6 anni:

- **Bilanci riclassificati**: conto economico, stato patrimoniale e rendiconto in uno schema standard, per tutti gli anni disponibili (dalla SEC circa dal 2009; prima incollando le tabelle o dai PDF).
- **Bilanci come depositati**: i prospetti con le voci e l'ordine dei 10-K della società, anno per anno e uniti su più anni. Ci sono anche le note e i dettagli di ogni deposito e il link al documento originale.
- **Indici** anno per anno, con le soglie del tuo foglio. **Checklist** e **valore intrinseco** (owner earnings attualizzati, 3 scenari) sul periodo che scegli tu.
- **Documenti**: i 10-K da aprire sul sito della SEC e da "preparare" per farci domande con l'AI. Si possono caricare anche relazioni annuali in PDF.
- **Relazione annuale** per ogni esercizio, tradotta in italiano dal 10-K di quell'anno: modello di business, strategia, note del management, rischi (uno per uno, con i nuovi rispetto all'anno prima) e voci straordinarie. Sotto ogni sezione c'è il testo originale per verificare la traduzione.
- **Incidenze sui ricavi** di ogni costo, con la variazione in punti percentuali anno su anno e la classifica dei costi più pesanti, sia sullo schema riclassificato sia sulle voci della società.
- **Voci straordinarie**: svalutazioni, ristrutturazioni, plus e minusvalenze, contenziosi e attività cessate dai dati XBRL, con l'effetto stimato sull'utile netto.
- **Confronto** tra più titoli e tra anni diversi dello stesso titolo.
- **Archivio ed esportazione**: ogni valutazione si salva con data, prezzo, parametri e scenari. Ogni titolo si esporta in Excel (.xlsx, che si apre anche con Numbers), in CSV o in un file completo (JSON). Il file completo si reimporta anche fra molti anni e i dati vengono uniti: gli anni nuovi si aggiungono ai vecchi e non si perde nulla.

I bilanci sono dati pubblici: l'app non usa password né cifratura. Si sincronizza su iPhone e Mac con lo stesso progetto Supabase di The Ledger, in una tabella separata.

## 1. Pubblicala su GitHub Pages (una volta sola)

1. Su github.com crea un repository pubblico chiamato **the-analyst** (account marcodalmas).
2. "Add file → Upload files": trascina **tutto il contenuto** di questa cartella: index.html, style.css, sw.js, manifest.webmanifest, supabase.sql e le cartelle js, icons e supabase. Poi "Commit changes".
3. Settings → Pages → Source: "Deploy from a branch", branch **main**, cartella **/ (root)** → Save.
4. Dopo un paio di minuti l'app è su **https://marcodalmas.github.io/the-analyst/**.

Sta sullo stesso indirizzo di The Ledger e The Portfolio, quindi su ogni dispositivo riprende da lì l'indirizzo di Supabase, le chiavi dei prezzi e le impostazioni dell'AI.

## 2. Tabella per la sincronizzazione

Nel progetto Supabase di The Ledger apri SQL Editor → New query, incolla il contenuto di **supabase.sql** e premi Run. Lo script crea la tabella `analyst_records`, che puoi leggere solo tu.

## 3. Funzione "sec" (per scaricare i dati dalla SEC)

Il sito della SEC non si può leggere direttamente da una pagina web, quindi ci passa una piccola funzione su Supabase:

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Come nome scrivi **sec**, incolla il contenuto di `supabase/functions/sec/index.ts` e premi **Deploy**.
3. Facoltativo ma consigliato: Edge Functions → **Secrets** → aggiungi `SEC_CONTACT` con valore `Nome Cognome tua@email.it`. La SEC chiede a chi scarica i dati di indicare un contatto.

La funzione legge solo indirizzi pubblici della SEC: l'elenco dei ticker, i bilanci XBRL, i depositi e i loro file. Funziona solo dopo l'accesso con il tuo account.

## 4. Primo avvio

1. Apri l'app e vai su Impostazioni → Database. Indirizzo e chiave sono già compilati se usi The Ledger su quel dispositivo: inserisci email e password del database e premi Accedi.
2. Impostazioni → Backup → **Importa** il file `the-analyst-import-LEN-NYT.json`. Contiene Lennar e New York Times presi dai tuoi due fogli Numbers, con i tuoi scenari, gli owner earnings scelti e i giudizi (moat, crescita stabile).
3. Apri un titolo e tocca ↻. L'app aggiorna i bilanci dalla SEC (anche gli anni prima del 2020), la quotazione, lo storico dei prezzi e il Treasury a 30 anni.
4. Su iPhone: Condividi → "Aggiungi alla schermata Home". Su Mac (Safari): File → "Aggiungi al Dock".

Prezzi: usa le chiavi gratuite di Finnhub e Alpha Vantage già inserite in The Portfolio. Alpha Vantage gratuito consente 25 richieste al giorno.
AI: usa il fornitore e la chiave di The Ledger, oppure altri scelti in Impostazioni → AI. Alle domande manda solo i passaggi pertinenti del documento.

## Come calcola (e cosa cambia rispetto al foglio)

- **Periodo libero**: scegli dal–al (5, 10, 15, 20 anni o tutti). Medie, CAGR, dollar test, TSR e checklist si ricalcolano su quel periodo.
- **CAGR** su (ultimo anno − primo anno) intervalli. Nel foglio 6 bilanci erano divisi per 6, ma gli anni di crescita sono 5.
- **PFN** = liquidità e investimenti a breve − debiti finanziari totali (positiva = cassa netta). Nel foglio Lennar la formula puntava ai crediti commerciali meno le azioni privilegiate.
- **Owner earnings** = flusso di cassa operativo − capex di mantenimento. Utile + ammortamenti + poste non monetarie + Δ circolante è, per costruzione del rendiconto, il flusso operativo depositato: l'app usa quel totale invece di ricostruirlo. Il capex di mantenimento non è una voce di bilancio: lo inserisci tu anno per anno (Riclassificati → Dati di mercato) oppure scegli, per quel titolo, la regola "uguale agli ammortamenti".
- **Dollar test** = Δ capitalizzazione / utili trattenuti, calcolati negli anni dopo il primo del periodo.
- **Crescita stabile** automatica: CAGR positivo e al massimo un calo ogni 5 anni. Puoi sempre decidere tu con Sì/No.
- **Valore intrinseco**: identico al foglio. Owner earnings di partenza: la media del periodo, l'ultimo anno oppure un valore a mano. Tasso: Treasury 30 anni, Ke o altro. I risultati di Lennar e NYT tornano con quelli dei fogli.
- **Nessun dato inventato.** Una voce calcolata (corsivo) esiste solo se la formula è esatta e ci sono tutte le voci che usa: una voce mancante non vale mai zero. Se manca qualcosa la cella dice **n.c.** (non calcolabile) e, toccandola, quale voce manca. Medie e somme del periodo si calcolano solo se ci sono tutti gli anni. Quando i dati SEC standard non hanno una voce, l'app può proporti le righe esatte del 10-K depositato: le usa solo se le confermi, e le registra come valori tuoi con il riferimento al deposito.
- I valori che inserisci o incolli (con il punto blu) non vengono sovrascritti dagli aggiornamenti SEC.

## Relazione annuale con il tuo abbonamento Claude o ChatGPT

Non serve una chiave API. In **Relazione annuale** premi "Prepara il … per Claude o ChatGPT": l'app crea un file con le istruzioni e le parti del 10-K. Allegalo in una nuova chat di Claude o ChatGPT, invia, copia la risposta e incollala con "Incolla la risposta": l'app la divide da sola nelle sezioni. Si può fare per tutto l'esercizio o per una sezione alla volta. La lingua delle sintesi (italiano o inglese) si sceglie in Impostazioni → AI. Il testo originale si legge sempre con "Leggi l'originale".

## Più esercizi insieme

"Prepara i file per tutti gli anni" divide gli esercizi in file da 2–5 anni (3 consigliato). Allega un file in una chat: Claude o ChatGPT lavorano un esercizio alla volta e restituiscono un file "TICKER-ANNO-relazione.md" per ciascuno. Poi li importi tutti insieme: l'app riconosce titolo ed esercizio dalla prima riga.

## Password, Face ID e aggiornamenti

- Al primo avvio scegli se entrare con la password di The Ledger (consigliato) o con una password solo per The Analyst. L'app si blocca da sola dopo 5 minuti in background.
- Impostazioni → Sicurezza: "Attiva Face ID / Touch ID" su ogni dispositivo, "Blocca ora", "Cerca aggiornamenti".
- La password protegge l'accesso all'app. I bilanci sono pubblici, quindi i dati non sono cifrati come in The Ledger e The Portfolio.

## Relazione annuale: come funziona

L'app scarica il testo del 10-K di ogni anno e ne ricava le parti giuste: Item 1 per modello di business e strategia, Item 1A per i rischi, Item 7 per le note del management, Item 7 e le note al bilancio per le voci straordinarie. Le manda al fornitore di AI che hai scelto, con istruzioni precise: usare solo quel testo, tradurre in modo fedele, riportare le cifre senza arrotondarle, lasciare il termine inglese tra parentesi quando serve e scrivere "il bilancio non lo indica" quando un'informazione manca. Ogni sezione ha tre livelli di lettura:
- **Sintesi**: sempre in vista.
- **Leggi di più**: l'approfondimento completo, per esempio 1.200–2.500 parole per il modello di business, e per i rischi un paragrafo per ogni fattore di rischio.
- **Traduzione integrale**: a richiesta, la traduzione completa in italiano della parte del bilancio da cui viene la sezione, fatta a pezzi senza riassumere.

Le sezioni restano salvate e sincronizzate, quindi le generi una volta sola. Per traduzioni più curate puoi scegliere un modello più grande in Impostazioni → AI.

Per le relazioni in PDF (società non americane o anni prima del 2009), quando le carichi indica l'esercizio: anche quelle avranno la loro relazione annuale.

## Conservare i dati nel tempo

- **Salva questa valutazione** (nella Sintesi o nel Valore intrinseco) archivia la valutazione del giorno.
- **Esporta e conserva** (nella Sintesi) crea il file Excel, il CSV dei bilanci o il file completo del titolo.
- **Impostazioni → Backup → Importa** accetta il file di un titolo o il backup completo e unisce i dati: per gli anni già presenti restano i valori attuali, salvo quelli che nel file risultano inseriti a mano.

## Prospetti come depositati: voci di sintesi

Nella scheda "Come depositati" conto economico, stato patrimoniale e rendiconto sono mostrati per **voci di sintesi** in italiano (Ricavi, Costi per prodotti e servizi venduti, Spese commerciali generali e amministrative, Liquidità, Debiti finanziari a lungo, Flusso di cassa operativo…), uguali per tutti gli anni. Tocca una voce per aprire le righe del bilancio con i nomi usati dalla società in ciascun anno. L'app assegna le righe in base al codice XBRL, al nome della riga e al titolo sotto cui si trova. Il valore della voce è il totale riportato nel bilancio o, se manca, la somma delle righe (Σ). "Riga per riga" mostra il prospetto com'è depositato. Nell'Excel le righe sono raggruppate sotto ogni voce.

## Limiti da sapere

- Per le società che non depositano alla SEC (es. europee) i dati vanno incollati o letti dal PDF della relazione annuale.
- I dati XBRL della SEC partono dal 2009–2011. Per gli anni precedenti c'è il documento originale, che si può anche "preparare" per le domande.
- I bilanci XBRL usano i nomi delle voci scelti dalla società: alcune voci dello schema riclassificato possono mancare e vanno completate a mano.
- Dopo un frazionamento azionario, prezzi storici ed EPS degli anni vecchi possono essere su basi diverse.
- Non è una consulenza finanziaria: è uno strumento per le tue analisi.
