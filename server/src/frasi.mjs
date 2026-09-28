/**
 * Le frasi che il server manda all'applicazione, e come l'applicazione le
 * ritrova nel suo dizionario.
 *
 * ## Il server scrive in inglese
 *
 * Come il client: l'inglese e' la lingua sorgente, e ogni altra lingua e' un
 * pacchetto che vive dall'altra parte (`app/src/renderer/src/lingue/`). Il
 * server non sa in che lingua e' accesa l'app di chi gli parla, e non deve
 * saperlo: manda la frase inglese, e la traduce chi la mostra. Una frase che
 * manca dal pacchetto resta inglese, che e' una lingua vera, invece di un
 * messaggio in una lingua che chi legge magari non parla.
 *
 * ## `frase()` non fa niente
 *
 * Restituisce la stringa com'e'. Serve a `app/scripts/frasi.mjs`, che legge
 * anche questa cartella per sapere quali frasi il pacchetto italiano deve
 * coprire.
 *
 * ## `riempi()` tiene da parte la chiave
 *
 * Una frase con dentro un pezzo che cambia — «unknown role: {ruolo}» — arriva
 * al client gia' riempita, e riempita non e' piu' una chiave: nessun
 * dizionario contiene «unknown role: moderatore». Per tradurla il client deve
 * avere accanto la frase con i segnaposto e i valori, e li riceve nei campi
 * `chiave` e `valori` della risposta.
 *
 * Il problema e' portarceli. Queste frasi nascono in fondo alle chiamate — nei
 * permessi, nel database, dentro a un provider — e risalgono come stringhe:
 * in un `{ errore }` restituito, nel messaggio di un `Error` lanciato, dentro a
 * un `.send()` scritto a mano. Cambiare la forma di tutte quelle strade voleva
 * dire toccare ogni rotta. Invece la chiave resta qui, legata alla stringa
 * riempita, e il gancio `preSerialization` di `server.mjs` la riattacca alla
 * risposta: qualunque strada abbia fatto la stringa, se arriva in `errore` com'e'
 * uscita da qui, il client la ritrova.
 *
 * Il ricordo e' corto apposta — le ultime `RICORDATE` frasi — perche' una
 * risposta parte millisecondi dopo che la frase e' nata. Due frasi diverse
 * che si riempiono nella stessa stringa si confondono: e' il caso di due
 * errori identici parola per parola, cioe' lo stesso messaggio.
 */

const RICORDATE = 500;
const recenti = new Map();

/** Segna una frase che il client traduce. Non fa niente. */
export function frase(testo) {
  return testo;
}

/**
 * Riempie i segnaposto `{nome}` e ricorda da quale frase viene il risultato.
 *
 * I valori diventano stringhe subito: sono quello che il client rimettera' al
 * posto dei segnaposto nella frase tradotta, e JSON non ha altro da offrire.
 */
export function riempi(chiave, valori = {}) {
  const testi = {};
  for (const [nome, valore] of Object.entries(valori)) testi[nome] = String(valore);
  const testo = chiave.replace(/\{(\w+)\}/g, (intero, nome) => (nome in testi ? testi[nome] : intero));
  recenti.delete(testo);
  recenti.set(testo, { chiave, valori: testi });
  if (recenti.size > RICORDATE) recenti.delete(recenti.keys().next().value);
  return testo;
}

/** La frase con i segnaposto da cui e' nato un testo riempito, se c'e'. */
export function origineDi(testo) {
  return typeof testo === 'string' ? (recenti.get(testo) ?? null) : null;
}
