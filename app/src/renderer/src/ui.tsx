import { useEffect } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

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
  vivo: 'bg-vivo hover:bg-vivo-2 text-fondo border border-transparent font-medium',
  male: 'bg-male/15 hover:bg-male/25 text-male border border-male/30',
  acceso: 'bg-ok/15 hover:bg-ok/25 text-ok border border-ok/30',
  fantasma: 'bg-transparent hover:bg-fondo-3 text-testo-2 hover:text-testo border border-transparent'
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
      <span className="mb-1.5 block text-xs font-medium tracking-wide text-testo-2 uppercase">
        {etichetta}
      </span>
      {children}
      {aiuto && <span className="mt-1.5 block text-xs leading-relaxed text-testo-3">{aiuto}</span>}
    </label>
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
    <div
      className="velo absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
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
            Annulla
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
 * Un quadrato girato di quarantacinque gradi, mezzo dentro al pannello e mezzo
 * fuori, con il bordo solo sui due lati che restano in vista - dopo la
 * rotazione sono quelli che guardano verso l'origine. La meta' dentro finisce
 * sotto al pannello, che ha lo stesso fondo, quindi la giunzione non si vede
 * e la punta sembra parte della stessa scatola invece che un triangolo
 * appoggiato sopra.
 *
 * Un quadrato ruotato e non un triangolo in SVG per una ragione precisa: il
 * bordo. Un triangolo disegnato con i `border` di CSS - il trucco vecchio - un
 * contorno non lo puo' avere, e questi pannelli il contorno ce l'hanno; farlo
 * in SVG vorrebbe dire ridipingerlo a mano a ogni cambio di tavolozza, mentre
 * qui fondo e bordo sono le stesse due variabili del pannello.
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
 */
export function Freccetta({
  verso,
  scostamento = 0
}: {
  /** Da che parte guarda la punta, cioe' dove sta l'origine del pannello. */
  verso: 'alto' | 'sinistra'
  /** Quanto la punta si sposta dal centro del lato, in pixel. */
  scostamento?: number
}): React.JSX.Element {
  const dentro = `clamp(16px, calc(50% + ${scostamento}px), calc(100% - 16px))`

  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute h-3 w-3 rotate-45 rounded-[3px] border-bordo bg-fondo-2 ${
        verso === 'alto'
          ? '-top-[7px] -translate-x-1/2 border-t border-l'
          : '-left-[7px] -translate-y-1/2 border-b border-l'
      }`}
      style={verso === 'alto' ? { left: dentro } : { top: dentro }}
    />
  )
}
