# 🎲 Tombola ibrida (digitale + cartacea)

Tombolone da proiettare, cartella sul cellulare via QR code, cartelle di carta in PDF e una regia che verifica le vincite in automatico.

## Come si gioca

1. Apri il sito e crea una partita: ricevi il **codice partita** e il **PIN di regia** (6 cifre).
2. Su ogni dispositivo apri `https://<tuo-sito>/g/<CODICE>` e scegli cosa fa:
   - 📽️ **Proiettore / Tombolone**: il tabellone a schermo intero (PIN richiesto);
   - 🎛️ **Regia**: estrazioni, verifica cartelle, premi, proiettore, stampa, personalizzazione (PIN richiesto);
   - 🖨️ **Stampa cartelle**: PDF delle cartelle di carta (PIN richiesto);
   - 📱 **Gioca dal telefono**: la cartella del giocatore;
   - 📺 **Schermo secondario**: tombolone in sola visione.
3. Dalla regia premi **📽️ Proietta il tombolone**: si apre la finestra (sul secondo schermo se il browser lo consente), clicca “Avvia proiezione”.
4. I ragazzi inquadrano il QR sul tombolone e ricevono **una cartella a testa**; toccano i numeri per coprirli.
   La pagina è essenziale: ultimo numero, cartella e avvisi di vincita. Girando il telefono in orizzontale si vede solo la cartella a tutto schermo.
5. Chi non usa il telefono riceve una cartella di carta stampata dal PDF (3 grandi o 10 compatte per foglio A4, con lo stesso tema).
6. Chi fa ambo/terno/… va al tombolone e dice il **numero della cartella**: la regia lo scrive e vede subito se è valido (anche se la vincita è “vecchia”, cioè fatta qualche estrazione prima).

### Estrazione
Il tombolone è pulito: niente menu, solo un piccolo tasto *Schermo intero* in basso a sinistra (sparisce a tutto schermo). Tutti i comandi sono in regia.
- **👜 Sacchetto**: si estrae a mano e si clicca il numero sul tombolone (o lo si scrive in regia).
- **🎲 Digitale**: pulsante *Estrai* in regia (o barra spaziatrice sul tombolone) oppure **automatico** ogni N secondi.
Ogni numero compare grande al centro, poi vola sulla sua casella; a lato c'è la colonna degli ultimi estratti (smorfia napoletana e annuncio vocale attivabili dal menu Personalizza).

### Cartelle
Generate in **serie da 6** come quelle vere: 3 righe × 9 colonne, 5 numeri per riga, colonne per decina, e ogni serie contiene tutti i numeri da 1 a 90 una sola volta. Le cartelle vengono assegnate in ordine di serie, quindi le cartelle vicine non hanno numeri in comune e non vincono insieme.

### Premi e regola delle righe
- In regia si sceglie **quanti premi per tipo** (es. 3 ambi, 2 terni, 1 tombola): un premio resta in palio finché non sono assegnati tutti.
- Ogni premio di riga viene registrato con la sua riga.
- **Regola delle righe** (interruttore in regia): una riga che ha vinto un premio non può vincere quello subito dopo,
  ma quello successivo sì (dopo l'ambo niente terno ma quaterna; dopo il terno niente quaterna ma cinquina).
  Le altre righe restano libere: possono rifare ambo, oppure il ragazzo può non ritirarlo e puntare al terno.
  La verifica mostra riga per riga cosa è valido e perché; il telefono avvisa il ragazzo della scelta.

### Mani e partite
- **🔄 Nuova mano**: tombolone e premi azzerati, stesse cartelle.
- **🆕 Nuova partita**: azzeramento completo. Tutti i telefoni escono e i ragazzi rientrano scrivendo di nuovo il nome;
  le cartelle vengono rigenerate e la numerazione riparte da 1. Le cartelle di carta vecchie non valgono più: si stampano di nuovo.

### Se un telefono esce
La cartella e i segnalini sono salvati sia sul telefono sia sul server: riaprendo il link tutto torna com'era. Da un altro telefono si rientra con **numero cartella + PIN** (nell'ingranaggio ⚙️ della pagina del ragazzo).
Se un ragazzo perde il PIN, in regia (*Giocatori e cartelle*) c'è l'elenco con nome, cartella e PIN, con ricerca per nome o numero di cartella.

### Messaggi sul proiettore
Dalla regia, *💬 Messaggio*: si scrive il testo (o si sceglie una frase pronta) e lo si manda al tombolone. Finché è visibile, in cima alla regia c'è una striscia gialla con **✕ Togli messaggio** per toglierlo. Il tombolone resta a schermo intero e un proiettore che si ricarica mostra di nuovo il messaggio ancora attivo.

### Personalizzazione
Dal menu 🎨 *Personalizza* (tombolone o regia): titolo, sottotitolo, logo e tema (Parrocchia, Tradizionale, Natale, Avvento, Estate, Primavera, Sera), tutti sobri e leggibili anche col proiettore. Valgono per tombolone, telefoni e PDF.

Ci sono anche quattro temi natalizi illustrati: **Renne**, **Palline**, **Babbo Natale** e **Neve**. Hanno disegni leggeri sullo sfondo, nelle caselle vuote delle cartelle (anche quelle di carta) e una decorazione sulla pallina dell'ultimo numero: corna di renna, gancio della pallina, cappello di Babbo Natale o fiocco di neve.

## Pubblicazione gratuita su Render

1. Crea un database gratuito su [MongoDB Atlas](https://www.mongodb.com/atlas) (cluster M0), un utente e consenti l'accesso da `0.0.0.0/0`. Copia la stringa `mongodb+srv://...`.
2. Su [Render](https://render.com): **New → Blueprint**, scegli questo repository (usa `render.yaml`), e inserisci `MONGODB_URI` quando richiesto.
   In alternativa **New → Web Service**: build `npm ci`, start `npm start`, piano Free, variabile `MONGODB_URI`.
3. Fatto: il sito è su `https://<nome>.onrender.com`.

Note sul piano gratuito di Render: il servizio si addormenta dopo ~15 minuti senza visite e al primo accesso impiega 30-60 secondi a ripartire. **Aprilo qualche minuto prima della tombolata**. Senza `MONGODB_URI` funziona lo stesso, ma i dati restano solo in memoria e si perdono al riavvio.

Variabili opzionali: `PUBLIC_URL` (indirizzo usato nel QR, se diverso da quello rilevato), `MONGODB_DB` (nome del database, predefinito `tombola`).

## In locale

```bash
npm install
npm start      # http://localhost:3000
npm test       # controlla 2000 serie di cartelle
```
