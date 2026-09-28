import { FRASI } from '@shared/frasi'
import { LINGUE, type Dizionario } from '@shared/lingue'

/**
 * Il documento da riempire per fare una lingua nuova.
 *
 * ## A chi serve
 *
 * A chi si mette PulseTalk sul proprio NAS, o a un'azienda che lo usa
 * internamente, e vuole l'interfaccia nella propria lingua. Non deve
 * ricompilare niente, non deve aspettare che qualcuno pubblichi una versione:
 * scarica un foglio con dentro tutte le frasi dell'applicazione, scrive la
 * traduzione nella colonna accanto, e lascia il file nella cartella `lingue`
 * del server. Al riavvio dell'app la lingua c'e'.
 *
 * ## Perche' CSV, e non JSON
 *
 * Perche' chi traduce non e' chi programma. Un CSV si apre con Excel, con
 * Numbers, con LibreOffice, con Fogli Google; si manda per posta alla persona
 * che sa il tedesco; si rilegge fra sei mesi per correggere una riga. Un JSON
 * con milletrecento chiavi e' un file in cui una virgola fuori posto rompe
 * tutto e non dice dove.
 *
 * Il server accetta tutt'e due — vedi `pacchettiLingua.ts` — proprio per
 * questo: il JSON per chi lo genera da un programma, il CSV per chi lo scrive
 * a mano.
 *
 * ## Il modello si genera dall'app, non dalla build
 *
 * Cosi' contiene esattamente le frasi della versione che si sta usando. Un file
 * preparato in fabbrica invecchierebbe a ogni rilascio, e chi lo scarica non ha
 * modo di sapere che e' vecchio: si troverebbe con delle righe che non servono
 * piu' e senza quelle nuove, e la lingua verrebbe fuori tradotta a meta' senza
 * che nessuno abbia sbagliato niente.
 */

/** Il separatore. Il punto e virgola perche' le frasi contengono virgole. */
const SEPARATORE = ';'

/** La prima cella della prima riga: il titolo della colonna delle chiavi. */
const INTESTAZIONE = 'Original phrase (do not touch)'

/**
 * Un campo CSV, con le virgolette dove servono.
 *
 * Le virgolette dentro si raddoppiano: e' la regola del formato, ed e' quella
 * che ogni foglio di calcolo si aspetta. Le frasi di questa applicazione ne
 * contengono davvero — `spuntando "Condividi audio"` — quindi non e' un caso
 * teorico.
 */
function campo(valore: string): string {
  // Anche la virgola, e non e' un di piu': un lettore che accetta tutt'e due i
  // separatori — e il nostro lo fa, per reggere i fogli salvati da un Excel in
  // inglese — spezzerebbe «— dal microfono della chiamata, senza riaprirlo» in
  // due campi. L'ha trovato la prova del giro completo, non la rilettura.
  if (!/[",;\n\r]/.test(valore)) return valore
  return '"' + valore.replace(/"/g, '""') + '"'
}

/**
 * Il modello, pronto da salvare.
 *
 * `esistente` riempie la seconda colonna con quello che c'e' gia': serve a
 * correggere una lingua invece di rifarla, che e' il caso piu' frequente dopo
 * la prima volta. Senza, la colonna e' vuota.
 */
export function modelloCsv(codice: string, esistente?: Dizionario): string {
  const nome = LINGUE.find((l) => l.nome && l.codice === codice)?.nome ?? codice

  const righe = [
    // Una riga di intestazione che dice cosa fare, invece di due lettere che
    // non lo dicono: questo foglio lo apre qualcuno che non ha letto nessuna
    // documentazione, e la prima riga e' l'unica che legge di sicuro.
    [campo(INTESTAZIONE), campo(`Translation into ${nome}`)].join(SEPARATORE),
    ...FRASI.map((frase) => [campo(frase), campo(esistente?.[frase] ?? '')].join(SEPARATORE))
  ]

  // Il BOM davanti, e non e' pignoleria: senza, Excel su Windows legge un CSV
  // come se fosse nella tabella locale e le lettere accentate diventano segni
  // a caso. Con il BOM lo apre in UTF-8 senza chiedere niente a nessuno.
  return '﻿' + righe.join('\r\n') + '\r\n'
}

/**
 * Legge un CSV riempito e ne fa un dizionario.
 *
 * Scritto qui e non solo nel server perche' lo usa anche `pacchettiLingua`: un
 * `fr.csv` lasciato nella cartella del server arriva al client cosi' com'e', e
 * a trasformarlo e' questo.
 *
 * Le righe con la traduzione vuota si saltano: una chiave che vale la stringa
 * vuota vorrebbe dire "questa frase non esiste", e a schermo lascerebbe un
 * buco. Non tradotta significa che resta in inglese, che e' il comportamento
 * giusto per un foglio riempito a meta'.
 */
export function leggiCsv(testo: string): Dizionario {
  const dizionario: Dizionario = {}
  for (const riga of righeDi(testo.replace(/^﻿/, ''))) {
    const [chiave, valore] = riga
    if (!chiave || !valore) continue
    dizionario[chiave] = valore
  }
  // La prima riga e' l'intestazione: se qualcuno l'ha lasciata, la sua
  // "traduzione" e' il titolo della colonna. Si toglie per nome, non per
  // posizione, cosi' regge anche un file da cui l'intestazione e' sparita.
  // Anche l'intestazione di prima, in italiano: i fogli gia' riempiti
  // restano validi.
  delete dizionario[INTESTAZIONE]
  delete dizionario['Frase originale (non toccare)']
  return dizionario
}

/**
 * Le righe di un CSV, rispettando le virgolette.
 *
 * Una frase puo' contenere il separatore e perfino un a capo — le virgolette
 * esistono per questo — quindi tagliare su `\n` e su `;` darebbe righe spezzate
 * a caso. Sono venti righe di codice, ed evitano di tirarsi dentro una
 * libreria per leggere due colonne.
 */
function righeDi(testo: string): string[][] {
  const righe: string[][] = []
  let riga: string[] = []
  let campo = ''
  let fraVirgolette = false
  const separatore = separatoreDi(testo)

  for (let i = 0; i < testo.length; i++) {
    const c = testo[i]

    if (fraVirgolette) {
      if (c !== '"') {
        campo += c
      } else if (testo[i + 1] === '"') {
        // Due virgolette di fila, dentro alle virgolette, sono una virgoletta.
        campo += '"'
        i++
      } else {
        fraVirgolette = false
      }
      continue
    }

    if (c === '"' && campo === '') {
      fraVirgolette = true
    } else if (c === separatore) {
      riga.push(campo)
      campo = ''
    } else if (c === '\n') {
      riga.push(campo)
      righe.push(riga)
      riga = []
      campo = ''
    } else if (c !== '\r') {
      campo += c
    }
  }

  if (campo || riga.length > 0) {
    riga.push(campo)
    righe.push(riga)
  }
  return righe
}

/**
 * Con che segno sono separate le colonne di questo file.
 *
 * Si guarda la prima riga, fuori dalle virgolette, e vince il primo dei due che
 * compare. Deciderlo per file e non per carattere e' la differenza fra un
 * lettore che regge le frasi con la virgola dentro e uno che le taglia a meta':
 * accettare tutt'e due i segni sempre vuol dire non saperne leggere nessuno.
 *
 * Serve perche' i due segni esistono davvero: qui si scrive il punto e virgola,
 * perche' le frasi sono piene di virgole, ma un foglio salvato da un Excel in
 * inglese torna indietro con le virgole — e chi lo rimanda non ha sbagliato
 * niente.
 */
function separatoreDi(testo: string): string {
  let fraVirgolette = false
  for (const c of testo) {
    if (c === '"') fraVirgolette = !fraVirgolette
    else if (fraVirgolette) continue
    else if (c === ';' || c === ',') return c
    else if (c === '\n') break
  }
  return SEPARATORE
}
