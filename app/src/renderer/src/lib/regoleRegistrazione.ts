import type { RegolaRegistrazione } from '@shared/tipi'

/**
 * Le regole del consenso, senza niente attorno.
 *
 * ## Perche' stanno da sole
 *
 * `usaRegistrazione.ts` e' un hook: dentro ci sono LiveKit, un `MediaRecorder`,
 * mezza dozzina di effetti e il disco. Le decisioni che conta prendere bene
 * pero' non hanno bisogno di niente di tutto questo - sono conti su un elenco
 * di persone e sui loro attributi - e finche' vivevano li' dentro non c'era
 * modo di provarle senza una stanza vera con dentro persone vere.
 *
 * E' l'unica parte dell'applicazione in cui un difetto non fa un'interfaccia
 * brutta: fa registrare la voce di qualcuno che aveva detto di no. Il tipo di
 * regola che si rompe in silenzio a un riordino, e di cui nessuno si accorge
 * finche' non se ne accorge la persona sbagliata.
 *
 * ## La forma dei dati
 *
 * Le funzioni prendono `Presenza`, che e' cio' che resta di un partecipante
 * LiveKit una volta tolto tutto: chi e', come si chiama, cosa ha scritto nei
 * suoi attributi. Chi chiama fa la traduzione; qui non si sa nemmeno che
 * LiveKit esista.
 */

/** Un partecipante remoto, ridotto a cio' che serve a decidere. */
export interface Presenza {
  /** L'identita' sulla SFU. */
  identita: string
  /** Il nome da scrivere in una frase, se ce l'ha. */
  nome?: string | null
  /** `rec-consenso`: vale solo la stringa `si`. */
  consenso?: string | null
  /** `rec-risposta`, gia' letta: numero della domanda e si'/no. */
  risposta?: { n: number; si: boolean } | null
}

/** Come si chiama qualcuno in una frase. Il nome se c'e', l'identita' se no. */
export function nomeDi(chi: Presenza): string {
  return chi.nome || chi.identita
}

/**
 * Chi, fra i presenti, non ha detto di si'.
 *
 * Il consenso e' l'unica stringa `si`: qualunque altra cosa - assente, vuota,
 * `no`, un valore che non conosciamo perche' scritto da una versione piu'
 * nuova - vale come «non ha acconsentito». E' il verso giusto in cui
 * sbagliare: un attributo che non si sa leggere deve fermare la registrazione,
 * non lasciarla partire.
 */
export function chiManca(presenti: Presenza[]): string[] {
  return presenti.filter((p) => p.consenso !== 'si').map(nomeDi)
}

/** Cosa si sta per registrare, ridotto a cio' che decide a chi chiedere. */
export interface Bersaglio {
  cosa: 'chiamata' | 'schermo'
  /** L'identita' di chi sta mostrando quel contenuto. Nullo se non si sa. */
  contenutoDi: string | null
}

/**
 * A chi va chiesto il permesso.
 *
 * Due domande diverse sommate, e vanno tenute distinte perche' rispondono a
 * ragioni diverse:
 *
 *   il **bersaglio** - di chi e' la roba che finisce nel file. Il proprio
 *   schermo non riguarda nessun altro; lo schermo di un altro riguarda lui e
 *   lui soltanto; la chiamata intera riguarda tutti, perche' dentro ci sono le
 *   facce e le voci di tutti.
 *
 *   la **regola del server** - su «consenso di tutti» si chiede a tutti
 *   comunque, qualunque cosa si stia registrando. E' una condizione posta da
 *   chi amministra, e non dipende da cosa si inquadra.
 *
 * Il risultato e' l'unione, senza ripetizioni: a una persona si chiede una
 * volta sola anche quando cade in tutt'e due gli insiemi.
 */
export function aChiChiedere(
  scelto: Bersaglio,
  io: string,
  presenti: Presenza[],
  regola: RegolaRegistrazione
): string[] {
  const tutti = presenti.map((p) => p.identita)

  const perIlBersaglio =
    scelto.cosa === 'chiamata' || scelto.contenutoDi === null
      ? tutti
      : scelto.contenutoDi === io
        ? []
        : tutti.filter((id) => id === scelto.contenutoDi)

  const perLaRegola = regola === 'consenso-di-tutti' ? tutti : []

  return [...new Set([...perIlBersaglio, ...perLaRegola])]
}

/** Cosa e' successo alla domanda numero `n`. */
export type EsitoDomanda =
  /** Qualcuno ha detto di no: si ferma tutto, e si dice chi. */
  | { esito: 'rifiutata'; chi: string }
  /** Manca ancora la risposta di qualcuno: si aspetta. */
  | { esito: 'aspetta' }
  /** Hanno detto di si' tutti quelli a cui si e' chiesto. */
  | { esito: 'permessa'; chi: string[] }

/**
 * Le risposte alla domanda, lette insieme.
 *
 * ## Il numero della domanda non e' burocrazia
 *
 * Una risposta vale per **quella** domanda. Senza il numero, un si' detto
 * dieci minuti fa a «posso registrare il tuo schermo?» varrebbe come risposta
 * a «posso registrare la chiamata?» chiesta adesso - cioe' un permesso dato
 * per una cosa e speso per un'altra. Le risposte con un numero diverso da
 * quello atteso si scartano come se non ci fossero.
 *
 * ## Chi se n'e' andato non risponde piu'
 *
 * A chi si e' scollegato fra la domanda e adesso non si aspetta niente:
 * `presenti` e' l'elenco di chi c'e' **ora**, e chi non c'e' esce dal conto.
 * Altrimenti bastava che uno chiudesse il portatile per bloccare per sempre la
 * registrazione di tutti gli altri.
 *
 * ## Un no solo basta
 *
 * Non si contano i si' contro i no: il primo no ferma tutto. Un consenso a
 * maggioranza non e' un consenso.
 */
export function leggiRisposte(n: number, chiesto: string[], presenti: Presenza[]): EsitoDomanda {
  const perIdentita = new Map(presenti.map((p) => [p.identita, p]))
  const daSentire = chiesto.filter((id) => perIdentita.has(id))

  let quantiSi = 0
  for (const id of daSentire) {
    const chi = perIdentita.get(id)
    const risposta = chi?.risposta
    if (!risposta || risposta.n !== n) continue
    if (!risposta.si) return { esito: 'rifiutata', chi: nomeDi(chi!) }
    quantiSi++
  }

  if (quantiSi < daSentire.length) return { esito: 'aspetta' }
  return { esito: 'permessa', chi: daSentire }
}

/**
 * Si deve fermare la registrazione in corso?
 *
 * Due ragioni, e sono diverse fra loro:
 *
 *   **la regola del server**. Su «consenso di tutti» basta che entri qualcuno
 *   che non ha detto di si' perche' la registrazione debba finire. Un consenso
 *   che vale solo per chi c'era all'inizio non e' una regola, e' un momento.
 *
 *   **il ritiro**. Chi aveva detto di si' alla domanda `n` e adesso dice di no
 *   ha tolto il permesso, e vale da quell'istante. Il file gia' scritto resta:
 *   sono minuti in cui il si' c'era davvero.
 *
 * Il numero della domanda serve anche qui, e per il motivo di prima: senza,
 * un `no` fermo da prima della domanda verrebbe letto come un ritiro appena
 * avvenuto, e la registrazione non partirebbe mai.
 */
export function deveFermarsi({
  regola,
  presenti,
  permessi,
  domanda
}: {
  regola: RegolaRegistrazione
  presenti: Presenza[]
  /** Chi aveva detto di si', e a chi quindi si guarda per il ritiro. */
  permessi: string[]
  /** Il numero della domanda a cui quei si' rispondevano. */
  domanda: number
}): { ferma: boolean; motivo?: 'regola' | 'ritiro'; chi?: string } {
  if (regola === 'consenso-di-tutti') {
    const mancanti = chiManca(presenti)
    if (mancanti.length > 0) return { ferma: true, motivo: 'regola', chi: mancanti[0] }
  }

  for (const chi of presenti) {
    if (!permessi.includes(chi.identita)) continue
    const risposta = chi.risposta
    if (risposta && risposta.n === domanda && !risposta.si) {
      return { ferma: true, motivo: 'ritiro', chi: nomeDi(chi) }
    }
  }

  return { ferma: false }
}
