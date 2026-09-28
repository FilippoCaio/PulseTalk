import type { Rapporti } from './vociAttive'
import { profiloValido } from './spettroVoce'
import { frase } from './usaLingua'

/**
 * Le bocche dei suoni, e come si passa dall'una all'altra.
 *
 * ## Cosa c'era prima, e perche' non poteva funzionare
 *
 * Tre assi — labbra tonde/larghe, mandibola chiusa/aperta, vocale/consonante —
 * e tre formule che li trasformavano in una larghezza e un'altezza. Le formule
 * le avevo scritte io, tarate sulle formanti di una voce maschile adulta, e
 * ogni volta che una vocale non tornava la correzione era spostare una banda:
 * il che salvava quella vocale e ne rompeva un'altra. E' successo tre volte di
 * fila, sempre allo stesso modo.
 *
 * Il difetto non era nelle bande. Era nell'idea che una bocca si possa ricavare
 * da tre numeri con una formula: gli assi si mescolano — la «u» ha poca energia
 * in alto **come** una «m» — e nessuna formula puo' separare due cose che sullo
 * stesso asse stanno nello stesso punto.
 *
 * ## Cosa c'e' adesso
 *
 * Una tabella. Per ogni suono due cose:
 *
 *   l'**impronta**   i tre rapporti grezzi misurati **su questa voce**, che
 *                    e' cio' che quel suono fa allo spettro di chi parla;
 *   la **bocca**     quanto larga, quanto alta e da che parte cresce, decisa
 *                    da chi guarda invece che ricavata.
 *
 * Parlando si misurano i tre rapporti e si guarda a quali impronte somigliano:
 * le bocche dei suoni vicini si fondono, pesate da quanto sono vicini. Una «u»
 * fa la bocca della «u» perche' assomiglia all'impronta della «u», non perche'
 * una formula abbia dedotto che le labbra sono tonde.
 *
 * Vuol dire anche che una collisione non e' piu' fatale: se nella tua voce «u»
 * e «m» avessero rapporti quasi uguali, la bocca sarebbe una via di mezzo fra
 * le due — brutta, ma non sbagliata — invece di saltare da una parte all'altra.
 */

/**
 * Cosa fa la faccia dicendo questo suono: la bocca, e di quanto cambiano gli
 * occhi.
 *
 * Il nome e' rimasto `Bocca` perche' e' la chiave con cui le tarature gia'
 * salvate si ritrovano — `vociTarate[].bocca` — e rinominarla vorrebbe dire
 * buttare via le bocche che qualcuno ha gia' disegnato. Quindi qui dentro
 * c'e' un numero che bocca non e', ed e' scritto per non doverlo scoprire
 * leggendo il codice.
 */
export interface Bocca {
  /**
   * Quanto larga, in rateo: zero e' una bocca senza larghezza, uno e' larga
   * quanto la faccia lo consente (`BOCCA_LARGA_MAX`).
   *
   * UN RATEO E NON UNA MISURA, ed e' il punto di tutto il meccanismo. Prima
   * qui c'erano unita' del disegno, e il volume portava la bocca **dalla riga
   * chiusa fino a queste**: vuol dire che a mezza voce la faccia era a mezza
   * strada da qualunque lettera, cioe' non ne faceva nessuna. La forma la
   * decideva il volume, e il suono la decorava.
   *
   * Adesso i due ruoli sono separati: questi due numeri sono la **forma**, e
   * la fa il suono; il volume la moltiplica e basta. Una «i» sussurrata e una
   * gridata sono la stessa bocca in due misure, che e' come funziona una
   * faccia vera.
   */
  larga: number
  /** Quanto alta, in rateo su `BOCCA_ALTA_MAX`. Sale e scende con la larghezza. */
  alta: number
  /** Negativo: si stira verso l'alto. Positivo: cala verso il mento. */
  verso: number
  /**
   * Di quanto si aprono o si chiudono gli occhi su questo suono.
   *
   * Uno **scarto**, non una misura: si somma alla grandezza che la curva del
   * volume ha gia' deciso (vedi `aperturaOcchi` nelle impostazioni). Zero vuol
   * dire «questo suono agli occhi non fa niente», ed e' il valore di serie di
   * tutti e sette — chi non lo tocca vede quello che vedeva.
   *
   * Serve perche' le due domande sono diverse. Il volume dice *quanto* si
   * spalancano, e su quello c'e' la curva; la lettera dice se questo
   * particolare suono li apre di piu' o di meno — una «a» gridata e una «m»
   * mugugnata hanno lo stesso volume e non la stessa faccia.
   */
  occhi: number
  /**
   * Quale suono ha vinto, fra quelli della tabella.
   *
   * Non serve al disegno vettoriale — quello fonde tutte le bocche e non
   * sceglie — ma serve all'**atlante**: un'immagine non si puo' fondere con
   * un'altra, quindi li' bisogna sapere quale casella mostrare, e la risposta
   * e' il suono piu' vicino a cio' che si sta sentendo.
   *
   * Viaggia dentro alla bocca invece che per una strada sua perche' la strada
   * c'e' gia': la bocca passa dallo spettro allo schermo attraverso quattro
   * moduli, e una seconda condotta parallela vorrebbe dire tenerle allineate.
   *
   * Facoltativa: le tabelle salvate prima che esistesse non ce l'hanno, e li'
   * vale `CHIAVE_ZITTO`.
   */
  chiave?: string
}

/** La chiave della bocca chiusa. Non e' un suono: e' l'assenza di suoni. */
export const CHIAVE_ZITTO = 'zitto'

/**
 * Le due misure su cui i ratei sono ratei.
 *
 * Stanno qui e non nel disegno perche' senza di loro un rateo non vuol dire
 * niente: sono la meta' del significato di ogni riga della tabella, e la
 * conversione delle tarature vecchie (vedi `tabella`) non saprebbe nemmeno
 * per quanto dividere.
 *
 * `BOCCA_LARGA_MAX` e' quanto puo' essere larga senza uscire dal viso, che a
 * quell'altezza e' largo trentaquattro per parte. `BOCCA_ALTA_MAX` e' il
 * corrispettivo in altezza; il muro vero pero' non e' questo, e' il mento —
 * `Personaggio` ha una guardia geometrica che tiene conto anche del verso.
 */
export const BOCCA_LARGA_MAX = 24
export const BOCCA_ALTA_MAX = 20

/**
 * Gli assi su cui un suono lascia la sua impronta.
 *
 * ## Erano tre, e tre non bastavano
 *
 * Il terzo si chiamava `chiusura` ed era `max(sibilanza, nasale)`: due fatti
 * indipendenti schiacciati su un numero solo. Una «s» e una «m» finivano
 * **nello stesso punto** di quell'asse — l'una perche' fischia, l'altra perche'
 * ronza — e l'unica cosa che le separava erano gli altri due assi, che sono
 * quelli delle vocali e su una consonante dicono poco.
 *
 * Con sette suoni la cosa reggeva a stento. Aggiungendo la «f» — che e' una
 * fricativa debole, quindi a meta' strada su quell'asse — ha smesso di reggere:
 * la «f» cadeva fra le vocali e la «m», cioe' proprio dove passa qualunque
 * frammento di parlato normale.
 *
 * Adesso sono quattro, e i due fatti stanno separati. Una «s» e' in alto sulla
 * sibilanza e a zero sulla nasalita'; una «m» il contrario; una «f» a meta'
 * sulla prima e a zero sulla seconda. Sono tre punti lontani invece di tre
 * punti in fila.
 */
export const ASSI = ['forma', 'apertura', 'sibilanza', 'nasalita'] as const

export type Asse = (typeof ASSI)[number]

/** I quattro numeri che descrivono un suono, nell'ordine di `ASSI`. */
export type Impronta = number[]

export interface SuonoBocca {
  /** La lettera, che e' anche la chiave con cui si ritrova. */
  chiave: string
  /** Istruzione per pronunciare il suono isolato senza aggiungere il nome della lettera. */
  dice: string
  /** I quattro rapporti grezzi, nell'ordine di `ASSI`. */
  impronta: Impronta
  /** Dispersione delle vecchie prese, conservata per compatibilità; non altera la distanza. */
  scarto?: Impronta
  /**
   * Le prese: una impronta per ogni modo in cui quel suono e' stato detto.
   *
   * ## Perche' non basta la mediana
   *
   * Perche' una lettera non e' un punto. Una «a» detta piano e una «a» gridata
   * cadono in due posti diversi dello spazio — cambia la pendenza della
   * sorgente, cambia quanto si apre la mandibola — e la mediana fra le due
   * finisce **in mezzo**, cioe' in un punto in cui quella «a» non e' mai stata
   * detta. Peggio: il tragitto fra i due punti passa spesso addosso a
   * un'altra lettera, e in quel corridoio la faccia dice la lettera sbagliata.
   *
   * Con le prese la lettera diventa **due o tre punti** invece di uno, e la
   * distanza e' quella dal piu' vicino. Non serve piu' che il modo di parlare
   * assomigli alla media dei modi con cui si e' tarato: basta che assomigli a
   * uno di quelli.
   *
   * Facoltativo: le tarature di una presa sola non ce l'hanno, e li' vale la
   * sola `impronta` — che e' esattamente il comportamento di prima.
   */
  prese?: Impronta[]
  /** Profili spettrali associati alle prese, nello stesso ordine. */
  spettri?: number[][]
  bocca: Bocca
}

/**
 * I sette suoni, con le impronte di serie e le bocche di serie.
 *
 * Le impronte sono stime ricavate dalle formanti di una voce maschile adulta —
 * la stessa media di prima, e vale lo stesso avvertimento. Ma qui contano molto
 * meno: non sono soglie che decidono, sono punti di riferimento che la taratura
 * sostituisce con quelli veri. Prima una soglia sbagliata rompeva una vocale;
 * qui un'impronta sbagliata la fa somigliare un po' a quella accanto.
 *
 * Le bocche invece sono ratei, e sono la **forma** di ogni lettera: quanto e'
 * larga e quanto e' alta rispetto al massimo che la faccia consente. La «i» sta
 * a 0,95 per 0,10 — quasi tutta la larghezza e quasi niente altezza, cioe' una
 * fessura tirata — e la «u» a 0,22 per 0,55, che e' la stessa bocca girata di
 * novanta gradi. Il volume non entra: moltiplica tutti e due i numeri per lo
 * stesso valore, quindi cambia la misura e mai le proporzioni.
 */
export const SUONI_DI_SERIE: SuonoBocca[] = [
  { chiave: 'u', dice: frase('Say «u», twice for about a second, with a short pause'), impronta: [0.15, 0.2, 0.08, 0.25], bocca: { larga: 0.22, alta: 0.55, verso: -0.3, occhi: 0 } },
  { chiave: 'o', dice: frase('Say «o», twice for about a second, with a short pause'), impronta: [0.2, 0.35, 0.08, 0.22], bocca: { larga: 0.34, alta: 0.62, verso: -0.1, occhi: 0 } },
  { chiave: 'a', dice: frase('Say «a», twice for about a second, with a short pause'), impronta: [0.3, 0.75, 0.1, 0.15], bocca: { larga: 0.62, alta: 1, verso: 0.3, occhi: 0 } },
  { chiave: 'e', dice: frase('Say «e», twice for about a second, with a short pause'), impronta: [0.55, 0.35, 0.1, 0.18], bocca: { larga: 0.82, alta: 0.3, verso: 0, occhi: 0 } },
  { chiave: 'i', dice: frase('Say «i», twice for about a second, with a short pause'), impronta: [0.7, 0.2, 0.12, 0.2], bocca: { larga: 0.95, alta: 0.1, verso: -0.1, occhi: 0 } },
  { chiave: 's', dice: frase('Hiss «sss», twice, without saying «ess»'), impronta: [0.6, 0.4, 0.8, 0.1], bocca: { larga: 1, alta: 0.08, verso: 0, occhi: 0 } },
  { chiave: 'm', dice: frase('Hum «mmm» with closed lips, twice, without saying «em»'), impronta: [0.15, 0.3, 0.1, 0.78], bocca: { larga: 0.72, alta: 0.07, verso: 0, occhi: 0 } },

  /*
   * La «f» e la «l», arrivate dopo le sette.
   *
   * Sono le due che una faccia disegnata a mano fa vedere e le altre no, ed e'
   * il motivo per cui esistono qui: in un atlante di bocche ci sono quasi
   * sempre i denti sul labbro — la «f» — e la lingua che tocca il palato — la
   * «l» — perche' sono le due lettere che si **riconoscono guardando** senza
   * sentire niente. Con le sole sette, quelle due caselle non si sarebbero mai
   * potute mostrare.
   *
   * La «f» sta fra le vocali e la «s»: e' una fricativa come la «s», ma sorda,
   * diffusa e molto piu' debole — quindi la sibilanza c'e' e non domina. La
   * bocca e' una fessura bassa, appena tirata in su: e' il labbro di sotto che
   * sale contro i denti, non la mandibola che scende.
   *
   * La «l» invece e' quasi una vocale — suona, dura, e ha le formanti al
   * posto giusto — e infatti la sua impronta cade vicino a quella della «o».
   * Non e' un difetto: e' com'e' fatta. La fusione la tratta come tratta due
   * vocali vicine, e chi vuole separarle davvero le tara sulla propria voce,
   * che e' esattamente cio' per cui la taratura esiste.
   */
  { chiave: 'f', dice: frase('Blow «fff», twice for about a second, without saying «eff»'), impronta: [0.5, 0.25, 0.5, 0.12], bocca: { larga: 0.7, alta: 0.12, verso: -0.15, occhi: 0 } },
  { chiave: 'l', dice: frase('Hold «lll» with your tongue behind your upper teeth, without saying «el»'), impronta: [0.32, 0.42, 0.12, 0.35], bocca: { larga: 0.55, alta: 0.45, verso: 0.15, occhi: 0 } }
]

/**
 * La bocca del silenzio: larga quanto si puo' e quasi senza altezza, cioe' una
 * riga.
 *
 * Larga uno e non mezzo perche' l'enfasi la rimpicciolisce: a volume zero il
 * moltiplicatore vale poco piu' di mezzo, e una riga a rateo mezzo sarebbe un
 * trattino in mezzo alla faccia. Il rateo pieno moltiplicato per l'enfasi
 * minima da' la stessa riga di prima.
 */
export const BOCCA_ZITTA: Bocca = { larga: 1, alta: 0.16, verso: 0, occhi: 0, chiave: CHIAVE_ZITTO }

/**
 * Una tabella salvata, rimessa in piedi.
 *
 * Le tarature scritte prima che gli occhi esistessero non hanno quel numero, e
 * un campo che manca diventa `undefined`, che sommato a qualcosa fa `NaN` —
 * cioe' un attributo SVG invalido e una faccia che sparisce. Qui ogni bocca
 * riparte da quella zitta e ci si scrive sopra cio' che c'e' davvero: cio' che
 * manca resta al valore di riposo, che per gli occhi vuol dire «non toccarli».
 *
 * Vale anche per il domani: aggiungendo un campo nuovo alla bocca, le tabelle
 * di ieri continuano a funzionare senza che nessuno scriva una migrazione.
 *
 * ## E le tabelle scritte in unita' del disegno
 *
 * Fino a ieri `larga` e `alta` erano misure — la «i» stava a 12,3 per 4,5 — e
 * adesso sono ratei, che stanno fra zero e uno. Una tabella vecchia letta come
 * nuova darebbe una bocca dodici volte piu' larga della faccia; quindi si
 * riconosce e si converte, dividendo per le due misure di riferimento.
 *
 * Il segnale e' l'ordine di grandezza, e si guarda sull'**intera tabella**
 * invece che riga per riga: un rateo non passa mai uno, quindi un solo numero
 * sopra uno dice che sono tutte vecchie. Riga per riga sarebbe stato peggio —
 * una «m» tarata a 0,9 di larghezza e' un rateo legittimo, e da sola non
 * distingue niente.
 */
export function tabella(salvati: SuonoBocca[] | null): SuonoBocca[] {
  if (!salvati || salvati.length === 0) return SUONI_DI_SERIE
  const inMisure = salvati.some((s) => (s.bocca?.larga ?? 0) > 1 || (s.bocca?.alta ?? 0) > 1)
  const per = new Map(salvati.map((s) => [s.chiave, s]))

  /*
   * Si parte dall'elenco di serie e si pesca cio' che e' stato salvato, invece
   * di restituire il salvato com'e'.
   *
   * E' la differenza fra aggiungere una lettera e non aggiungerla. Chi aveva
   * gia' tarato la voce ha sette righe sul disco; restituendo quelle, la «f» e
   * la «l» non esisterebbero per lui — non nella taratura, non nella fusione e
   * nemmeno nell'elenco delle caselle dell'atlante — e l'unico modo di farle
   * comparire sarebbe buttare via la taratura e rifarla da capo.
   *
   * Cosi' invece una lettera nuova entra con i suoi valori di serie e tutto il
   * resto resta com'era: la taratura di ieri vale ancora, e quella nuova la si
   * rifa' solo se si vuole.
   */
  return SUONI_DI_SERIE.map((serie) => {
    const suo = per.get(serie.chiave)
    if (!suo) return serie

    const bocca = { ...BOCCA_ZITTA, ...suo.bocca }
    // `dice` viene sempre da qui: e' il testo che si legge durante la
    // taratura, non un dato di chi tara, e una vecchia dicitura salvata
    // resterebbe scritta per sempre.
    //
    // L'impronta invece si tiene solo se e' della lunghezza giusta. Le
    // tarature fatte quando gli assi erano tre non si possono convertire in
    // quattro: il terzo era `max(sibilanza, nasale)`, cioe' un numero da cui
    // non si sa quale dei due venisse. Ricadono sui valori di serie e la
    // pagina dice di rifare la taratura — vedi `tarataDaVecchio`.
    const impronta =
      Array.isArray(suo.impronta) && suo.impronta.length === ASSI.length && suo.impronta.every(Number.isFinite)
        ? suo.impronta
        : serie.impronta
    const scarto =
      Array.isArray(suo.scarto) && suo.scarto.length === ASSI.length && suo.scarto.every((v) => Number.isFinite(v) && v >= 0) ? suo.scarto : undefined
    // Le prese storte si buttano una per una invece di buttarle tutte: una
    // taratura interrotta a meta' vale comunque per i suoni che ha finito.
    const prese = Array.isArray(suo.prese)
      ? suo.prese.filter((p) => Array.isArray(p) && p.length === ASSI.length && p.every(Number.isFinite))
      : undefined
    const fuso: SuonoBocca = {
      ...serie,
      ...suo,
      dice: serie.dice,
      impronta,
      scarto,
      prese: prese?.length ? prese : undefined,
      spettri: Array.isArray(suo.spettri) && suo.spettri.length === prese?.length &&
        prese?.length === suo.prese?.length && suo.spettri.every(profiloValido) ? suo.spettri : undefined,
      bocca
    }
    if (!inMisure) return fuso
    return {
      ...fuso,
      bocca: {
        ...bocca,
        larga: bocca.larga / BOCCA_LARGA_MAX,
        alta: bocca.alta / BOCCA_ALTA_MAX
      }
    }
  })
}

/** Le impronte vecchie restano leggibili, ma serve una nuova presa per ottenere lo spettro. */
export function tarataDaVecchio(salvati: SuonoBocca[] | null | undefined): boolean {
  if (!salvati || salvati.length === 0) return false
  return tabella(salvati).some((s) => !s.spettri?.length)
}

/**
 * Quanto la fusione e' decisa.
 *
 * Con 2 le bocche si mescolano parecchio e il parlato viene morbido ma
 * indistinto; con 6 il suono piu' vicino vince quasi sempre e si vedono le
 * lettere ma anche gli scatti. Quattro sta nel mezzo, ed e' l'esponente con cui
 * una «u» sembra una «u» senza che la bocca salti da una lettera all'altra.
 */
const DECISIONE = 4

/** Perche' una divisione per zero non diventi una bocca infinita. */
const UN_NIENTE = 1e-6

/**
 * Quanto contano i tre rapporti l'uno rispetto all'altro.
 *
 * La chiusura pesa il doppio: e' l'unica delle tre che separa **classi** di
 * suono invece che sfumature dentro alla stessa classe. Sbagliare fra «u» e
 * «o» costa una bocca un po' piu' tonda; sbagliare fra «u» e «m» costa una
 * bocca chiusa mentre uno sta parlando, che si vede da tre metri.
 */
const PESI: number[] = [1, 1, 1.7, 1.7]

/** Scala comune a tutte le lettere: uno scarto ampio non deve attirare altre vocali. */
function scarti(suoni: SuonoBocca[]): number[] {
  return ASSI.map((_, asse) => {
    const valori = suoni.flatMap((s) => (s.prese?.length ? s.prese : [s.impronta]).map((p) => p[asse]))
      .filter(Number.isFinite)
    return Math.max(0.15, Math.max(...valori) - Math.min(...valori))
  })
}

function quantoDista(suono: SuonoBocca, vivi: Rapporti, spazio: number[], usaSpettro: boolean): number {
  // La mediana globale puo' cadere sopra un'altra lettera, senza essere mai stata pronunciata.
  const punti = suono.prese?.length ? suono.prese : [suono.impronta]
  let minimo = Infinity
  for (let presa = 0; presa < punti.length; presa++) {
    const punto = punti[presa]
    let quadrato = 0
    for (let asse = 0; asse < ASSI.length; asse++) {
      const passi = ((vivi[ASSI[asse]] - punto[asse]) / (spazio[asse] * 0.45)) * PESI[asse]
      quadrato += passi * passi
    }
    if (usaSpettro) {
      const profilo = suono.spettri![presa]
      let spettrale = 0
      for (let i = 0; i < profilo.length; i++) {
        spettrale += ((vivi.spettro![i] - profilo[i]) / 0.15) ** 2
      }
      // Lo spettro decide; i rapporti aiutano quando due profili sono quasi uguali.
      quadrato = 0.15 * quadrato + 0.85 * spettrale / profilo.length
    }
    minimo = Math.min(minimo, quadrato)
  }
  return minimo
}

/** Non confrontare una distanza spettrale con una distanza dei soli rapporti. */
function usaProfili(vivi: Rapporti, suoni: SuonoBocca[]): boolean {
  return profiloValido(vivi.spettro) && suoni.every((s) =>
    s.prese?.length && s.spettri?.length === s.prese.length && s.spettri.every(profiloValido))
}

/**
 * La distanza fra il punto misurato e ogni suono, dal piu' vicino.
 *
 * Non serve a disegnare niente: serve a **guardare**. Quando la faccia non
 * riconosce le lettere, la domanda e' sempre la stessa — il punto misurato
 * finisce vicino all'impronta giusta, o da un'altra parte? — e senza un modo
 * di vederlo si finisce a spostare le impronte a caso, che e' esattamente il
 * difetto che aveva questo sistema quando era fatto di formule.
 *
 * La distanza e' quella normalizzata della fusione: uno vuol dire «lontano un
 * bersaglio», quindi sotto a uno e' dentro, sopra a due e' un'altra lettera.
 */
export function distanze(
  vivi: Rapporti,
  suoni: SuonoBocca[]
): { chiave: string; distanza: number }[] {
  const spazio = scarti(suoni)
  const usaSpettro = usaProfili(vivi, suoni)

  return suoni
    .map((suono) => ({
      chiave: suono.chiave,
      distanza: Math.sqrt(quantoDista(suono, vivi, spazio, usaSpettro))
    }))
    .sort((a, b) => a.distanza - b.distanza)
}

/**
 * Dai rapporti e dal profilo spettrale alla bocca da disegnare.
 *
 * Non sceglie il suono piu' vicino: li fonde tutti, pesati per l'inverso della
 * distanza elevata a `DECISIONE`. Fra una vocale e l'altra si passa da un buco
 * al successivo senza scatti, che e' quello che fa una bocca vera — e senza
 * questo la faccia sillaberebbe invece di parlare.
 */
export function boccaDaRapporti(vivi: Rapporti, suoni: SuonoBocca[]): Bocca {
  if (suoni.length === 0) return BOCCA_ZITTA
  const spazio = scarti(suoni)
  const usaSpettro = usaProfili(vivi, suoni)

  let peso = 0
  let larga = 0
  let alta = 0
  let verso = 0
  let occhi = 0

  // Il piu' vicino, tenuto da parte mentre si fonde: al disegno vettoriale non
  // serve, all'atlante si'. Costa un confronto per suono su una tabella di
  // sette righe, cioe' niente.
  let vicino = suoni[0].chiave
  let minimo = Infinity

  for (const suono of suoni) {
    const quadrato = quantoDista(suono, vivi, spazio, usaSpettro)
    if (quadrato < minimo) {
      minimo = quadrato
      vicino = suono.chiave
    }
    const quanto = 1 / (Math.pow(Math.sqrt(quadrato), DECISIONE) + UN_NIENTE)
    peso += quanto
    larga += suono.bocca.larga * quanto
    alta += suono.bocca.alta * quanto
    verso += suono.bocca.verso * quanto
    occhi += suono.bocca.occhi * quanto
  }

  return {
    larga: larga / peso,
    alta: alta / peso,
    verso: verso / peso,
    occhi: occhi / peso,
    chiave: vicino
  }
}
