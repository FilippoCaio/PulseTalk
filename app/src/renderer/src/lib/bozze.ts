/**
 * Quello che si stava scrivendo, canale per canale.
 *
 * ## Il difetto da cui nasce
 *
 * Il compositore teneva il testo in uno stato suo, e `<Chat>` non ha una
 * `key`: passando da un canale di testo all'altro React riusa lo stesso
 * componente, quindi lo stato **resta**. Non «si perde la bozza» — succede di
 * peggio: la mezza frase scritta in `#generale` arriva in `#Acquisti` gia'
 * dentro alla casella, pronta da mandare nel posto sbagliato con un Invio
 * distratto.
 *
 * Azzerare il testo al cambio di canale toglie il pericolo e lascia il
 * fastidio: si perde comunque cio' che si stava scrivendo. Tenerlo per canale
 * toglie tutt'e due, ed e' meno codice di quanto sembri.
 *
 * ## Perche' anche su disco
 *
 * Una bozza in memoria sopravvive al cambio di canale e muore alla chiusura
 * dell'applicazione. Ma il momento in cui una frase a meta' vale di piu' e'
 * proprio quello in cui si e' interrotti - si chiude tutto, si va via, si
 * torna il giorno dopo - e ritrovarla li' e' la differenza fra un'applicazione
 * che ricorda e una che sembra sbadata. `localStorage` e' per questo
 * apparecchio, che e' la durata giusta: la bozza e' una cosa fra te e la tua
 * tastiera, non un dato da sincronizzare.
 *
 * ## Il tetto
 *
 * Uno spazio con duecento canali non deve poter riempire `localStorage` di
 * frasi mai mandate. Si tengono le trenta bozze piu' recenti; oltre, la piu'
 * vecchia esce. Trenta e' molto piu' di quanti canali si tengano aperti nella
 * testa, e molto meno di quanti ne abbia un server.
 */

const CHIAVE = 'pulsetalk:bozze'
const QUANTE = 30
/** Una bozza piu' lunga di cosi' non e' una bozza, e' un file. */
const LUNGHEZZA = 8000

/** `canale -> testo`, in ordine di ultimo tocco: la prima e' la piu' vecchia. */
let bozze: Map<number, string> | null = null

function carica(): Map<number, string> {
  if (bozze) return bozze
  bozze = new Map()
  try {
    const scritto = localStorage.getItem(CHIAVE)
    if (scritto) {
      const letto: unknown = JSON.parse(scritto)
      if (Array.isArray(letto)) {
        for (const riga of letto) {
          if (Array.isArray(riga) && typeof riga[0] === 'number' && typeof riga[1] === 'string') {
            bozze.set(riga[0], riga[1])
          }
        }
      }
    }
  } catch {
    // Memoria piena, finestra privata, dati puliti a mano: si riparte da
    // nessuna bozza. E' il caso in cui l'applicazione funziona lo stesso, ed
    // e' l'unica cosa che conti qui.
  }
  return bozze
}

function salva(): void {
  if (!bozze) return
  try {
    localStorage.setItem(CHIAVE, JSON.stringify([...bozze]))
  } catch {
    // Vedi sopra: non si scrive, e domani non c'e'. Non e' un errore da dire a
    // nessuno.
  }
}

/** Cosa si stava scrivendo qui. Stringa vuota se non c'era niente. */
export function leggiBozza(canale: number): string {
  return carica().get(canale) ?? ''
}

/**
 * Mette da parte cio' che c'e' adesso nella casella.
 *
 * La riscrittura toglie e rimette la chiave anche quando c'era gia': la `Map`
 * conserva l'ordine di inserimento, ed e' quello a dire quale bozza e' la piu'
 * vecchia quando ne va buttata una.
 */
export function scriviBozza(canale: number, testo: string): void {
  const tutte = carica()
  tutte.delete(canale)
  if (testo.trim()) tutte.set(canale, testo.slice(0, LUNGHEZZA))
  while (tutte.size > QUANTE) {
    const piuVecchia = tutte.keys().next().value
    if (piuVecchia === undefined) break
    tutte.delete(piuVecchia)
  }
  salva()
}
