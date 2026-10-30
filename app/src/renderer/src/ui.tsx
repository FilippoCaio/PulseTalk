import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import type { ButtonHTMLAttributes, ElementType, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Chevron, Spunta } from './icone'
import { coloreDi } from './lib/avatar'
import { usaT } from './lib/usaLingua'

/**
 * I cinque pezzi che tornano ovunque.
 *
 * Non e' una libreria di componenti: sono cinque funzioni che tengono in un
 * posto solo le classi che altrimenti verrebbero ricopiate a mano venti volte,
 * con una differenza di due pixel ogni cinque copie.
 */

type Tono = 'normale' | 'vivo' | 'male' | 'acceso' | 'fantasma'

const TONI: Record<Tono, string> = {
  normale: 'bg-fondo-3 hover:bg-bordo text-testo border border-bordo',
  vivo: 'bottone-sfera bg-vivo hover:bg-vivo-2 text-fondo border border-transparent font-medium',
  male: 'bg-male/15 hover:bg-male/25 text-male border border-male/30',
  acceso: 'bg-ok/15 hover:bg-ok/25 text-ok border border-ok/30',
  /**
   * Il tono discreto — che pero' deve restare un pulsante.
   *
   * Era fondo trasparente e bordo trasparente: da fermo non si distingueva da
   * una riga di testo, e l'unico modo di scoprire che era premibile era
   * passarci sopra col cursore. Su «Collega un altro server» e «Esci da questo
   * dispositivo» — che di fantasma non hanno niente, sono le due uscite di
   * quella scheda — voleva dire due frasi grigie in mezzo al vuoto.
   *
   * Adesso ha un bordo e un velo di fondo: si vede che e' un pulsante senza
   * pesare quanto quelli normali, che restano piu' chiari. La differenza fra i
   * due toni la fa il contrasto del fondo, non l'esserci o non esserci.
   */
  fantasma: 'bg-fondo-3/60 hover:bg-fondo-3 text-testo-2 hover:text-testo border border-bordo'
}

export function Bottone({
  tono = 'normale',
  className = '',
  children,
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { tono?: Tono }): React.JSX.Element {
  return (
    <button
      {...resto}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${TONI[tono]} ${className}`}
    >
      {children}
    </button>
  )
}

/**
 * Il pulsante quadrato, quello con dentro solo un'icona.
 *
 * Stessi toni del `Bottone`, perche' stanno affiancati nella stessa barra e
 * due verdi diversi si vedrebbero. Il `title` non e' facoltativo: un'icona
 * senza nome si impara solo premendola, e in una chiamata premere per scoprire
 * cosa fa un pulsante e' esattamente cio' che non si vuole rischiare.
 */
export function BottoneIcona({
  tono = 'normale',
  title,
  className = '',
  children,
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { tono?: Tono; title: string }): React.JSX.Element {
  return (
    <button
      {...resto}
      title={title}
      aria-label={title}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${TONI[tono]} ${className}`}
    >
      {children}
    </button>
  )
}

export function Campo({
  etichetta,
  aiuto,
  children
}: {
  etichetta: string
  aiuto?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  return (
    <label className="block">
      {/* La stessa `Intestazione` che apre le sezioni, e non una copia con un
          peso suo. Erano due stringhe identiche tranne che per `font-medium`
          contro `font-semibold`: stessa misura, stesso colore, stessa
          spaziatura, stesso maiuscoletto — cioe' non una gerarchia, ma un peso
          che nessuno aveva scelto. Il nome di un campo e il nome di una
          sezione fanno lo stesso mestiere, dire cos'e' la cosa qui sotto, e
          adesso lo fanno con lo stesso segno. */}
      <Intestazione come="span" className="mb-1.5 block">
        {etichetta}
      </Intestazione>
      {children}
      {aiuto && <span className="mt-1.5 block text-xs leading-relaxed text-testo-3">{aiuto}</span>}
    </label>
  )
}

/**
 * La scrittura minuta, e il motivo per cui e' un pezzo solo.
 *
 * Sotto ai quattordici pixel del corpo del testo questa applicazione ha quattro
 * mestieri diversi, e per un pezzo li ha avuti senza nome: erano centocinque
 * stringhe di classi scritte a mano, e centocinque copie di una misura in
 * pixel sono centocinque occasioni di scriverne centosei leggermente diversa.
 * Era gia' successo, e si vedeva: due etichette maiuscole identiche tranne per
 * il peso, la stessa etichetta scritta con le classi in ordine diverso in due
 * file, e in due componenti la stessa etichetta reinventata in casa.
 *
 * I QUATTRO MESTIERI, che e' la parte che vale la pena leggere:
 *
 * - `Didascalia` e' la riga smorta sotto a qualcosa. Non ha nome ne' forma: e' la
 *   spiegazione di un comando, il secondo nome di una riga, l'orario che non
 *   si va a cercare. Undici pixel, o dieci dove lo spazio e' quello che e'.
 * - `Etichetta` nomina il comando che le sta subito sotto. Maiuscoletto largo,
 *   peso normale: si legge quando la si cerca e sparisce quando non la si
 *   cerca, che e' esattamente cio' che deve fare una didascalia.
 * - `Titoletto` nomina un *gruppo* di righe — le categorie di una colonna, la
 *   coda di una sessione. Piu' largo di spaziatura e semigrassetto, perche' lo
 *   si legge scorrendo e non fermandosi.
 * - `Intestazione` apre una sezione dentro a un pannello. E' l'unico dei
 *   quattro a stare a dodici pixel e sul testo secondario, cioe' l'unico che
 *   si vede senza cercarlo.
 * - `Numero` e' una `Didascalia` con le cifre di larghezza fissa, e sta a parte per
 *   quello: un volume che passa da 9% a 10% mentre si trascina il cursore,
 *   senza cifre tabulari, sposta di un pixel tutto cio' che ha a destra.
 *
 * `come` esiste perche' l'elemento non e' sempre lo stesso e non deve esserlo:
 * sopra a una tabella l'etichetta e' la riga delle intestazioni, dentro a un
 * menu e' un `div`, accanto a un cursore e' uno `span`. La classe e' la stessa
 * cosa, il tag no, e forzarne uno solo vorrebbe dire un `p` dentro a un
 * `thead`.
 *
 * `tono` esiste perche' il colore qui porta un significato — un conteggio che
 * diventa ambra e' un avvertimento — e passarlo dentro a `className` non
 * avrebbe funzionato: Tailwind decide chi vince fra due `text-*` dall'ordine
 * in cui stanno nel foglio, non dall'ordine in cui si scrivono nell'attributo,
 * quindi un `text-attenzione` aggiunto da fuori sarebbe stato una scommessa.
 */

/*
 * Le due misure, scritte per esteso e non cucite attorno a una variabile.
 *
 * Sarebbe stato piu' corto e non avrebbe funzionato: Tailwind le classi le
 * trova leggendo i sorgenti come testo, e una classe composta a tempo di
 * esecuzione non la legge nessuno. Scritte qui, le due regole finiscono nel
 * foglio; cucite attorno alla misura sarebbero finite in un foglio che non le
 * contiene, e la scrittura minuta sarebbe uscita della misura di serie.
 *
 * Ed e' anche il motivo per cui i commenti qui intorno non nominano nessuna
 * classe per esteso: lo scanner legge tutto, commenti compresi, e una classe
 * scritta per spiegarla finisce nel foglio come regola vera. E' successo
 * davvero, con una classe che non esisteva da nessuna altra parte.
 */
const MISURE = {
  10: 'text-[calc(10px*var(--pt-testo-scala))]',
  11: 'text-[calc(11px*var(--pt-testo-scala))]'
} as const

type TonoTesto = 'smorto' | 'secondario' | 'vivo' | 'ok' | 'attenzione' | 'male'

const TONI_TESTO: Record<TonoTesto, string> = {
  smorto: 'text-testo-3',
  secondario: 'text-testo-2',
  vivo: 'text-vivo',
  ok: 'text-ok',
  attenzione: 'text-attenzione',
  male: 'text-male'
}

export function Didascalia({
  come: Come = 'span',
  misura = 11,
  tono = 'smorto',
  className = '',
  title,
  children
}: {
  come?: ElementType
  misura?: 10 | 11
  tono?: TonoTesto
  className?: string
  title?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <Come className={`${MISURE[misura]} ${TONI_TESTO[tono]} ${className}`} title={title}>
      {children}
    </Come>
  )
}

export function Etichetta({
  come: Come = 'span',
  tono = 'smorto',
  className = '',
  title,
  children
}: {
  come?: ElementType
  tono?: TonoTesto
  className?: string
  title?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <Come
      className={`${MISURE[11]} tracking-wide ${TONI_TESTO[tono]} uppercase ${className}`}
      title={title}
    >
      {children}
    </Come>
  )
}

export function Titoletto({
  come: Come = 'div',
  misura = 11,
  tono = 'smorto',
  className = '',
  title,
  children
}: {
  come?: ElementType
  misura?: 10 | 11
  tono?: TonoTesto
  className?: string
  title?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <Come
      className={`${MISURE[misura]} font-semibold tracking-wider ${TONI_TESTO[tono]} uppercase ${className}`}
      title={title}
    >
      {children}
    </Come>
  )
}

export function Intestazione({
  come: Come = 'h3',
  className = '',
  children
}: {
  come?: ElementType
  className?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <Come className={`text-xs font-semibold tracking-wide text-testo-2 uppercase ${className}`}>
      {children}
    </Come>
  )
}

export function Numero({
  come: Come = 'span',
  misura = 11,
  tono = 'smorto',
  className = '',
  title,
  children
}: {
  come?: ElementType
  misura?: 10 | 11
  tono?: TonoTesto
  className?: string
  title?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <Come className={`numeri ${MISURE[misura]} ${TONI_TESTO[tono]} ${className}`} title={title}>
      {children}
    </Come>
  )
}

/**
 * La pastiglia dei conteggi: i non letti, quanti sono dentro, quanti mancano.
 *
 * Cinque copie scritte a mano, e nelle cinque copie due sbagli che una sola
 * scrittura non poteva fare.
 *
 * IL PRIMO E' IL COLORE DI CIO' CHE C'E' SCRITTO SOPRA. Tre delle cinque
 * mettevano il colore del fondo sopra alla pastiglia, due mettevano il bianco.
 * Il bianco sopra al rosso dell'applicazione sta a 3,39 di contrasto sul tema
 * di serie e 3,29 su quello grigio — cioe' sotto la soglia, e per giunta a
 * dieci pixel, che e' la misura piu' piccola che l'applicazione usi. Il colore
 * del fondo sopra allo stesso rosso sta a 5,70. Non e' una questione di gusti:
 * il bianco su un rosso acceso e' una delle coppie che il WCAG boccia sempre,
 * e sembra giusta solo perche' la si vede dappertutto.
 *
 * IL SECONDO E' LA FORMA, e resta fuori di proposito. Due delle cinque sono
 * cerchi appoggiati sopra a un'icona, tre sono pastiglie in fila dentro a una
 * riga: la misura la porta chi la usa, con `className`. Inventare una forma
 * sola avrebbe voluto dire spostare di due pixel dei cerchi che stanno addosso
 * a un'icona per farli somigliare a delle pastiglie che stanno in un elenco.
 */
export function Pastiglia({
  tono = 'vivo',
  className = '',
  children
}: {
  tono?: 'vivo' | 'ok' | 'male'
  className?: string
  children: ReactNode
}): React.JSX.Element {
  const fondi = { vivo: 'bg-vivo', ok: 'bg-ok', male: 'bg-male' }
  return (
    <span
      className={`numeri inline-flex items-center justify-center rounded-full ${MISURE[10]} font-semibold text-fondo ${fondi[tono]} ${className}`}
    >
      {children}
    </span>
  )
}

/*
 * Le misure dell'avatar di ripiego, che erano sei per cinque posti.
 *
 * Sei combinazioni di altezza e corpo per la stessa cosa: cinque, sei, sette e
 * otto quadretti, e l'otto scritto due volte con due corpi diversi — undici
 * pixel in una colonna, dodici in un elenco, per due avatar della stessa
 * misura. Non e' una gerarchia con cinque gradini, e' un gradino ricopiato
 * cinque volte con la mano che tremava.
 *
 * Adesso i gradini hanno un nome, e il corpo del testo lo porta il gradino:
 * chiedere `grande` e' l'unico modo di avere l'avatar grande, e non c'e' piu'
 * un posto dove scrivere un'altezza senza accorgersi che il corpo va con lei.
 */
const MISURE_INIZIALI = {
  minima: 'h-5 w-5 text-[calc(9px*var(--pt-testo-scala))]',
  piccola: 'h-6 w-6 text-[calc(10px*var(--pt-testo-scala))]',
  media: 'h-7 w-7 text-[calc(11px*var(--pt-testo-scala))]',
  grande: 'h-8 w-8 text-xs',
  piena: 'h-full w-full text-sm'
} as const

/**
 * L'avatar di chi non ha una foto: le iniziali sul colore della sua identita'.
 *
 * Il colore lo sceglie `coloreDi` e non chi chiama, che e' la regola che vale
 * la pena tenere in un posto solo: due persone che si chiamano allo stesso
 * modo devono avere due colori diversi, quindi il seme e' l'identita' e mai il
 * nome. Nove copie scritte a mano erano nove occasioni di passare il nome.
 *
 * Il nero al 75% sopra ai dieci colori della tavolozza regge: il peggiore —
 * il rosso — sta a 4,73, cioe' sopra la soglia anche per il corpo piu' piccolo
 * dei cinque. E' l'unica cosa che qui dentro non si puo' cambiare da fuori,
 * apposta.
 */
export function Iniziali({
  identita,
  misura = 'media',
  className = '',
  title,
  children
}: {
  identita: string
  misura?: keyof typeof MISURE_INIZIALI
  className?: string
  title?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-black/75 ${MISURE_INIZIALI[misura]} ${className}`}
      style={{ background: coloreDi(identita) }}
      title={title}
    >
      {children}
    </span>
  )
}

export const classiInput =
  'w-full rounded-lg border border-bordo bg-fondo px-3 py-2 text-sm text-testo outline-none transition-colors placeholder:text-testo-3 focus:border-vivo'

export function Avviso({
  tono = 'male',
  children
}: {
  tono?: 'male' | 'attenzione' | 'neutro'
  children: ReactNode
}): React.JSX.Element {
  const colori =
    tono === 'male'
      ? 'border-male/40 bg-male/10 text-male'
      : tono === 'attenzione'
        ? 'border-attenzione/40 bg-attenzione/10 text-attenzione'
        : 'border-bordo bg-fondo-2 text-testo-2'
  return (
    <div className={`rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed ${colori}`}>
      {children}
    </div>
  )
}

/**
 * "Sicuro?", fatto bene.
 *
 * Esiste per un caso solo, ed e' quello che l'ha richiesta: cliccare un canale
 * vocale mentre si e' gia' dentro a un altro. Prima si usciva e si entrava
 * senza dire niente — e chi aveva sbagliato riga si ritrovava fuori da una
 * conversazione, con gli altri che lo vedevano sparire.
 *
 * Esc annulla, ed e' la cosa che si preme d'istinto quando ci si accorge di
 * aver cliccato la riga sbagliata.
 */
export function Conferma({
  titolo,
  testo,
  azione,
  tono = 'vivo',
  conferma,
  chiudi
}: {
  titolo: string
  testo: ReactNode
  azione: string
  tono?: Tono
  conferma: () => void
  chiudi: () => void
}): React.JSX.Element {
  const { t } = usaT()
  useEffect(() => {
    const tasto = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return
      evento.stopPropagation()
      chiudi()
    }
    document.addEventListener('keydown', tasto, true)
    return () => document.removeEventListener('keydown', tasto, true)
  }, [chiudi])

  return (
    // Il clic sullo sfondo si ferma qui. Sopra a un altro pannello — le
    // impostazioni, quelle di uno spazio — lo stesso clic ne chiuderebbe due, e
    // chi voleva solo annullare si ritroverebbe fuori da tutto.
    //
    // `pointer-events-auto` non e' ridondante: una finestra che fa una domanda
    // e' l'ultima cosa che puo' permettersi di lasciar passare i clic, e basta
    // un antenato `pointer-events-none` — ce n'e' piu' d'uno, le colonne che
    // galleggiano sopra ai riquadri — perche' li lasci passare tutti. Successo
    // con la richiesta di registrare: si leggeva benissimo, e i due pulsanti
    // rispondevano ai riquadri di sotto.
    <div
      className="velo pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      onClick={(evento) => {
        evento.stopPropagation()
        chiudi()
      }}
    >
      <div
        className="pannello w-full max-w-md rounded-2xl border border-bordo bg-fondo-2 p-5"
        onClick={(evento) => evento.stopPropagation()}
      >
        <h2 className="font-semibold">{titolo}</h2>
        <p className="mt-2 text-sm leading-relaxed text-testo-2">{testo}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Bottone tono="fantasma" onClick={chiudi}>
            {t('Cancel')}
          </Bottone>
          <Bottone tono={tono} onClick={conferma}>
            {azione}
          </Bottone>
        </div>
      </div>
    </div>
  )
}

/** Il pallino della qualita' di connessione, da verde a rosso. */
export function Pallino({ colore }: { colore: string }): React.JSX.Element {
  return <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: colore }} />
}

/**
 * Un blocco di impostazioni: titolo, una riga di spiegazione, e il contenuto.
 *
 * Sta qui e non dentro al pannello delle impostazioni perche' adesso i pannelli
 * sono due — quello dell'applicazione e quello di ogni server — e due copie
 * della stessa intestazione divergono di due pixel al primo ritocco.
 */
export function Sezione({
  titolo,
  sotto,
  children
}: {
  titolo: string
  sotto?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">{titolo}</h3>
        {sotto && <p className="mt-0.5 text-xs text-testo-3">{sotto}</p>}
      </div>
      {children}
    </section>
  )
}

/** Una casella con accanto cosa fa, e sotto perche'. */
export function Interruttore({
  acceso,
  cambia,
  titolo,
  sotto,
  disabilitato = false
}: {
  acceso: boolean
  cambia: (valore: boolean) => void
  titolo: string
  sotto: string
  disabilitato?: boolean
}): React.JSX.Element {
  return (
    <label className={`flex items-start gap-2.5 ${disabilitato ? 'opacity-50' : 'cursor-pointer'}`}>
      <input
        type="checkbox"
        className="mt-0.5 accent-vivo"
        checked={acceso}
        disabled={disabilitato}
        onChange={(e) => cambia(e.target.checked)}
      />
      <span className="text-sm">
        {titolo}
        <span className="mt-0.5 block text-xs leading-relaxed text-testo-3">{sotto}</span>
      </span>
    </label>
  )
}

/**
 * La freccetta che dice da dove nasce un pannello.
 *
 * Un pannello ancorato senza freccia e' un rettangolo che compare vicino a
 * qualcosa, e "vicino" e' ambiguo: passando sopra a una fila di icone strette
 * il cartellino sembra appartenere a quella di fianco tanto quanto a quella
 * giusta. La punta toglie l'ambiguita' senza aggiungere parole - e' lo stesso
 * gesto dei fumetti, ed e' il motivo per cui Discord ce l'ha su tutti i suoi.
 *
 * ## Com'e' fatta
 *
 * Un triangolo in SVG, largo quattordici pixel e sporgente sette, con la punta
 * appena smussata. La base sta sopra al bordo del pannello e lo copre con lo
 * stesso fondo, e il contorno corre solo sui due lati obliqui: la giunzione
 * non si vede, e la punta sembra uscire dalla scatola invece di esserci
 * appoggiata.
 *
 * Prima era un quadrato girato di quarantacinque gradi con l'angolo
 * arrotondato a tre pixel: su un quadrato da dodici quel raggio si leggeva
 * come una punta gonfia, piu' una freccina disegnata che un fumetto. Il
 * triangolo dice la stessa cosa con meno inchiostro. Fondo e contorno sono
 * `fill-fondo-2` e `stroke-bordo`, cioe' le stesse due variabili del pannello:
 * un cambio di tavolozza li raggiunge senza ridipingere niente a mano.
 *
 * ## Lo scostamento
 *
 * `scostamento` dice di quanto la punta si sposta dal centro del lato, e serve
 * quando il pannello non ha potuto centrarsi sulla sua origine perche' sarebbe
 * uscito dallo schermo. In quel caso il pannello sta fermo dov'e' e la punta
 * si sposta: e' lei a dover indicare l'origine, non la scatola.
 *
 * Il `clamp` la tiene dentro ai suoi bordi anche quando lo scostamento e'
 * grosso, e lo fa in CSS invece che con un conto in JavaScript: le percentuali
 * dentro a `clamp` si risolvono sulla larghezza vera dell'elemento, che qui
 * nessuno ha misurato - il pannello e' largo quanto il suo contenuto. Sedici
 * pixel di margine perche' la punta non finisca dentro all'angolo arrotondato,
 * dove uscirebbe dal contorno invece che dal lato dritto.
 *
 * ## Oppure la distanza dal bordo
 *
 * `posizione` mette la punta a tanti pixel dall'inizio del lato, senza passare
 * dal centro. Serve al pannello che si apre accanto a una riga: lo scostamento
 * dal centro chiede di sapere quanto e' alto il pannello, e quella misura e'
 * una fotografia presa in un istante - il pannello cresce dopo, quando
 * arrivano le restrizioni - mentre la distanza fra la cima del pannello e la
 * riga non cambia con l'altezza. Con lo scostamento la punta cadeva una decina
 * di pixel sotto alla persona che l'aveva aperto.
 */
/**
 * I quattro triangoli, ognuno nella sua scatola.
 *
 * La base sta sul bordo del pannello (l'ultimo pixel della scatola, che finisce
 * sopra al contorno e lo copre), la punta sette pixel fuori. Il percorso e'
 * aperto: il riempimento lo chiude da solo, il contorno no, ed e' cosi' che la
 * base resta senza linea.
 */
const PUNTE: Record<
  'alto' | 'basso' | 'sinistra' | 'destra',
  { d: string; orizzontale: boolean; classe: string }
> = {
  alto: { d: 'M0 8 L6 1.4 Q7 0.3 8 1.4 L14 8', orizzontale: true, classe: '-top-2 -translate-x-1/2' },
  basso: { d: 'M0 0 L6 6.6 Q7 7.7 8 6.6 L14 0', orizzontale: true, classe: '-bottom-2 -translate-x-1/2' },
  sinistra: { d: 'M8 0 L1.4 6 Q0.3 7 1.4 8 L8 14', orizzontale: false, classe: '-left-2 -translate-y-1/2' },
  destra: { d: 'M0 0 L6.6 6 Q7.7 7 6.6 8 L0 14', orizzontale: false, classe: '-right-2 -translate-y-1/2' }
}

export function Freccetta({
  verso,
  scostamento = 0,
  posizione
}: {
  /** Da che parte guarda la punta, cioe' dove sta l'origine del pannello. */
  verso: 'alto' | 'basso' | 'sinistra' | 'destra'
  /** Quanto la punta si sposta dal centro del lato, in pixel. */
  scostamento?: number
  /** A quanti pixel dall'inizio del lato sta la punta. Vince su `scostamento`. */
  posizione?: number
}): React.JSX.Element {
  const dove = posizione !== undefined ? `${posizione}px` : `calc(50% + ${scostamento}px)`
  const dentro = `clamp(16px, ${dove}, calc(100% - 16px))`
  // In alto e in basso la punta scorre lungo la larghezza, ai lati lungo
  // l'altezza: e' lo stesso `clamp`, letto sull'asse del lato su cui sta.
  const punta = PUNTE[verso]
  const larghezza = punta.orizzontale ? 14 : 8
  const altezza = punta.orizzontale ? 8 : 14

  return (
    <svg
      aria-hidden
      width={larghezza}
      height={altezza}
      viewBox={`0 0 ${larghezza} ${altezza}`}
      className={`pointer-events-none absolute overflow-visible ${punta.classe}`}
      style={punta.orizzontale ? { left: dentro } : { top: dentro }}
    >
      <path d={punta.d} className="fill-fondo-2 stroke-bordo" strokeWidth={1} strokeLinejoin="round" />
    </svg>
  )
}

/**
 * La tendina, disegnata qui dentro.
 *
 * ## Cosa aveva il `<select>` che non andava
 *
 * Si veste per meta'. Il rettangolo chiuso prende i nostri colori, i nostri
 * bordi e il nostro carattere; l'elenco che si apre premendolo no — quello lo
 * disegna il sistema operativo, e non c'e' regola CSS che lo raggiunga. In
 * un'applicazione tutta scura voleva dire che per scegliere un microfono si
 * apriva in faccia un rettangolo bianco di un altro programma, con la sua
 * ombra, il suo carattere e le sue righe azzurre.
 *
 * Da qui in avanti l'elenco e' nostro: lo stesso pannello dei menu della sala,
 * le stesse righe, e una spunta su cio' che e' scelto al posto dell'evidenziato
 * di sistema.
 *
 * ## Le voci restano `<option>`
 *
 * Chi la usa scrive cio' che scriveva prima — `<option value="...">nome</option>`,
 * anche dentro a un `map` o a un `&&` — e questo componente le legge dai propri
 * figli invece di riceverle in un array. Non e' nostalgia del `<select>`: e' che
 * cosi' l'elenco resta **dove si legge**, in mezzo al modulo che lo riguarda,
 * invece di diventare una costante da andare a cercare piu' su. Le `<option>`
 * non vengono mai disegnate: sono la dichiarazione di cosa c'e' dentro, e basta.
 *
 * ## Appesa al `body`
 *
 * Per la stessa ragione del menu del riquadro: `position: fixed` smette di
 * essere fissa alla finestra appena sopra c'e' un antenato con un `transform` o
 * un `backdrop-filter`, e questa tendina si apre anche dentro alla barra dei
 * comandi, che ha tutt'e due. Attaccata al `body` la domanda non si pone. In
 * cambio il pannello si porta un `data-tendina`: chi si chiude al clic fuori
 * deve poterlo riconoscere, perche' nel DOM e' fuori da tutto ma per chi guarda
 * e' dentro al menu che l'ha aperto.
 */

/** Quanto la tendina sta lontana dal bordo della finestra, e dal suo pulsante. */
const MARGINE_TENDINA = 8
const DISTANZA_TENDINA = 6
/** Sotto questa larghezza le voci non si leggono: i pulsanti piccoli la allargano. */
const LARGHEZZA_MINIMA = 176

interface VoceTendina {
  valore: string
  etichetta: ReactNode
  spenta: boolean
}

/**
 * Le `<option>` fra i figli, ridotte a dati.
 *
 * Ricorsiva sui frammenti: `<>...</>` non e' un elemento che si disegna, e
 * `Children.toArray` appiattisce gli array ma non lo apre.
 */
function vociDaiFigli(figli: ReactNode): VoceTendina[] {
  const trovate: VoceTendina[] = []
  for (const figlio of Children.toArray(figli)) {
    if (!isValidElement(figlio)) continue
    const dentro = figlio.props as {
      value?: string | number
      disabled?: boolean
      children?: ReactNode
    }
    if (figlio.type === 'option') {
      trovate.push({
        valore: String(dentro.value ?? ''),
        etichetta: dentro.children,
        spenta: dentro.disabled === true
      })
    } else if (figlio.type === Fragment) {
      trovate.push(...vociDaiFigli(dentro.children))
    }
  }
  return trovate
}

/** Il testo di una voce, per cercarla scrivendo. Icone e tag spariscono. */
function testoDi(nodo: ReactNode): string {
  if (typeof nodo === 'string' || typeof nodo === 'number') return String(nodo)
  if (Array.isArray(nodo)) return nodo.map(testoDi).join('')
  if (isValidElement(nodo)) return testoDi((nodo.props as { children?: ReactNode }).children)
  return ''
}

/** Dove sta il pannello: sotto al pulsante se ci sta, sopra se non ci sta. */
interface PostoTendina {
  sinistra: number
  /** Da qui in giu' si allarga, cioe' quanto e' largo il pulsante. */
  larghezza: number
  /** Fin qui, cioe' fino al bordo della finestra: oltre non ci sta. */
  massima: number
  altezza: number
  alto?: number
  basso?: number
}

export function Tendina({
  valore,
  cambia,
  children,
  className = '',
  disabilitato = false,
  apre,
  titolo,
  'aria-label': etichetta
}: {
  valore: string | number
  /** La voce scelta. Non viene chiamata riscegliendo quella che c'era gia'. */
  cambia: (valore: string) => void
  /** Le `<option>`, come in un `<select>`. */
  children: ReactNode
  className?: string
  disabilitato?: boolean
  /** All'apertura: serve a chi si carica l'elenco solo quando qualcuno guarda. */
  apre?: () => void
  titolo?: string
  'aria-label'?: string
}): React.JSX.Element {
  const voci = vociDaiFigli(children)
  const sceltaOra = String(valore)
  // Come il `<select>`: con un valore che non e' fra le voci si mostra la
  // prima, invece di lasciare il pulsante vuoto.
  const scelta = voci.find((v) => v.valore === sceltaOra) ?? voci[0]

  const [aperta, setAperta] = useState(false)
  const [attiva, setAttiva] = useState(0)
  const [posto, setPosto] = useState<PostoTendina | null>(null)
  const bottone = useRef<HTMLButtonElement>(null)
  const pannello = useRef<HTMLDivElement>(null)
  const scritto = useRef({ testo: '', quando: 0 })
  const id = useId()

  const apri = (): void => {
    if (disabilitato || voci.length === 0) return
    const dove = voci.findIndex((v) => v.valore === sceltaOra)
    setAttiva(dove < 0 ? 0 : dove)
    setAperta(true)
    apre?.()
  }

  const chiudi = (): void => {
    setAperta(false)
    bottone.current?.focus({ preventScroll: true })
  }

  const scegli = (voce: VoceTendina): void => {
    setAperta(false)
    bottone.current?.focus({ preventScroll: true })
    // Come il `<select>`, che non annuncia niente se si riprende cio' che c'era
    // gia': ci sono tendine il cui `cambia` fa una cosa - assegnare un ruolo -
    // e rifarla per un clic a vuoto sarebbe un effetto senza una scelta dietro.
    if (voce.valore !== sceltaOra) cambia(voce.valore)
  }

  /** La prima voce viva a partire da `da`, andando in `passo`. */
  const viva = (da: number, passo: number): number => {
    for (let i = da; i >= 0 && i < voci.length; i += passo) {
      if (!voci[i].spenta) return i
    }
    return attiva
  }

  // Dove disegnarla. Si rifa' anche scorrendo e ridimensionando: il pulsante
  // sotto puo' muoversi, e una tendina che resta ferma dov'era si stacca da
  // cio' che l'ha aperta.
  useLayoutEffect(() => {
    if (!aperta) return
    const sistema = (): void => {
      const b = bottone.current?.getBoundingClientRect()
      if (!b) return
      const larghezza = Math.min(
        Math.max(b.width, LARGHEZZA_MINIMA),
        window.innerWidth - MARGINE_TENDINA * 2
      )
      const sinistra = Math.min(
        Math.max(MARGINE_TENDINA, b.left),
        window.innerWidth - larghezza - MARGINE_TENDINA
      )
      // Larga almeno quanto il pulsante, e oltre quanto le serve: le voci
      // lunghe - «Español — non ancora tradotto» - dentro alla misura del
      // pulsante finivano tutte con tre puntini, e tre puntini su ogni riga
      // non lasciano scegliere niente.
      const massima = window.innerWidth - sinistra - MARGINE_TENDINA
      const sotto = window.innerHeight - b.bottom - DISTANZA_TENDINA - MARGINE_TENDINA
      const sopra = b.top - DISTANZA_TENDINA - MARGINE_TENDINA
      // Sotto quando ci sta, e quando sopra non e' comunque piu' larga: e' il
      // verso in cui ci si aspetta di vederla, e cambiarlo per due pixel di
      // guadagno confonde piu' di quanto aiuti.
      const giu = sotto >= Math.min(240, sopra) || sotto >= sopra
      setPosto(
        giu
          ? { sinistra, larghezza, massima, altezza: sotto, alto: b.bottom + DISTANZA_TENDINA }
          : {
              sinistra,
              larghezza,
              massima,
              altezza: sopra,
              basso: window.innerHeight - b.top + DISTANZA_TENDINA
            }
      )
    }
    sistema()
    window.addEventListener('resize', sistema)
    // In cattura, perche' a scorrere e' quasi sempre un pannello interno e non
    // la finestra: lo scorrimento non risale da solo fino a qui.
    window.addEventListener('scroll', sistema, true)
    return () => {
      window.removeEventListener('resize', sistema)
      window.removeEventListener('scroll', sistema, true)
    }
  }, [aperta])

  // Il clic fuori la chiude, e il pulsante che l'ha aperta non conta come
  // fuori: la' decide il suo stesso `onClick`, o premerlo sarebbe una chiusura
  // seguita subito da una riapertura.
  useEffect(() => {
    if (!aperta) return
    const fuori = (e: MouseEvent): void => {
      const bersaglio = e.target
      if (!(bersaglio instanceof Node)) return
      if (pannello.current?.contains(bersaglio)) return
      if (bottone.current?.contains(bersaglio)) return
      setAperta(false)
    }
    const via = (): void => setAperta(false)
    window.addEventListener('mousedown', fuori, true)
    window.addEventListener('blur', via)
    return () => {
      window.removeEventListener('mousedown', fuori, true)
      window.removeEventListener('blur', via)
    }
  }, [aperta])

  /**
   * Il fuoco entra nel pannello: da li' le frecce lo muovono, e chi legge con
   * la voce sente l'elenco invece del pulsante che l'ha aperto.
   *
   * Legato a `disegnata` e non ad `aperta`, e la differenza si vedeva alla
   * prima apertura di ogni tendina: `aperta` diventa vera un disegno prima che
   * si sappia **dove** mettere il pannello, e in quel momento il pannello non
   * c'e' ancora - il fuoco restava dov'era, di solito su una casella di testo,
   * e le lettere finivano li' dentro invece che nella ricerca.
   */
  const disegnata = aperta && posto !== null
  useEffect(() => {
    if (disegnata) pannello.current?.focus({ preventScroll: true })
  }, [disegnata])

  // La voce attiva resta in vista anche quando l'elenco e' piu' lungo del
  // pannello — con i microfoni di un computer vero succede sempre.
  useEffect(() => {
    if (!disegnata) return
    document.getElementById(`${id}-${attiva}`)?.scrollIntoView({ block: 'nearest' })
  }, [disegnata, attiva, id])

  /**
   * Scrivendo si salta alla voce che comincia cosi', come nel `<select>`.
   *
   * Le bandierine e i cancelletti davanti al nome non contano: chi cerca il
   * tedesco preme «d», e la voce si chiama «🇩🇪 Deutsch». Il confronto parte
   * dalla prima lettera vera, che e' quella che si ha in mente.
   */
  const cerca = (lettera: string): void => {
    const adesso = Date.now()
    const testo = (adesso - scritto.current.quando < 800 ? scritto.current.testo : '') + lettera
    scritto.current = { testo, quando: adesso }
    const cercato = testo.toLowerCase()
    const dove = voci.findIndex(
      (v) =>
        !v.spenta &&
        testoDi(v.etichetta)
          .replace(/^[^\p{L}\p{N}]+/u, '')
          .toLowerCase()
          .startsWith(cercato)
    )
    if (dove >= 0) setAttiva(dove)
  }

  const tasti = (e: React.KeyboardEvent): void => {
    if (!aperta) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        apri()
      }
      return
    }
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      chiudi()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setAttiva(viva(attiva + 1, 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setAttiva(viva(attiva - 1, -1))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setAttiva(viva(0, 1))
    } else if (e.key === 'End') {
      e.preventDefault()
      setAttiva(viva(voci.length - 1, -1))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const voce = voci[attiva]
      if (voce && !voce.spenta) scegli(voce)
    } else if (e.key.length === 1) {
      cerca(e.key)
    }
  }

  return (
    <>
      <button
        ref={bottone}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={aperta}
        aria-label={etichetta}
        title={titolo}
        disabled={disabilitato || voci.length === 0}
        onClick={() => (aperta ? chiudi() : apri())}
        onKeyDown={tasti}
        className={`inline-flex items-center justify-between gap-2 text-left ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">{scelta?.etichetta}</span>
        <Chevron
          className={`h-4 w-4 shrink-0 text-testo-3 transition-transform ${
            aperta ? 'rotate-180' : ''
          }`}
        />
      </button>

      {aperta &&
        posto &&
        createPortal(
          <div
            ref={pannello}
            data-tendina
            role="listbox"
            tabIndex={-1}
            aria-activedescendant={`${id}-${attiva}`}
            onKeyDown={tasti}
            className="menu-comparsa fixed z-[120] overflow-y-auto overscroll-contain rounded-xl border border-bordo bg-fondo-2 p-1.5 shadow-xl shadow-black/40 outline-none"
            style={{
              left: posto.sinistra,
              top: posto.alto,
              bottom: posto.basso,
              width: 'max-content',
              minWidth: posto.larghezza,
              maxWidth: posto.massima,
              maxHeight: posto.altezza
            }}
          >
            {voci.map((v, i) => {
              const presa = v.valore === sceltaOra
              return (
                <button
                  key={`${v.valore}-${i}`}
                  id={`${id}-${i}`}
                  type="button"
                  role="option"
                  aria-selected={presa}
                  disabled={v.spenta}
                  onMouseMove={() => !v.spenta && setAttiva(i)}
                  onClick={() => scegli(v)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors ${
                    v.spenta
                      ? 'cursor-not-allowed text-testo-3 opacity-60'
                      : i === attiva
                        ? 'bg-fondo-3 text-testo'
                        : 'text-testo-2'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{v.etichetta}</span>
                  {presa && <Spunta className="h-3.5 w-3.5 shrink-0 text-vivo" />}
                </button>
              )
            })}
          </div>,
          document.body
        )}
    </>
  )
}
