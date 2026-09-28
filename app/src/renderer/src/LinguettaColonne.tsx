import type { CSSProperties } from 'react'
import { Chevron } from './icone'
import { usaT } from './lib/usaLingua'

/**
 * La linguetta che chiude e riapre la sezione di sinistra.
 *
 * Lo stesso pulsante in due posti: attaccato al bordo delle colonne mentre si
 * legge o si scrive, e dentro all'overlay quando si e' in chiamata — li' va e
 * viene col cursore insieme a tutti gli altri comandi, invece di restare
 * acceso sul bordo di un video per tutta la sera.
 *
 * Sta in un file suo perche' quello che deve restare uguale non e' l'aspetto
 * ma cio' che dice: il verso del chevron, il titolo e `aria-expanded`
 * raccontano la stessa cosa tre volte, e tenerli allineati a mano in due file
 * diversi e' il modo in cui si finisce con una freccia che indica da una parte
 * e una scritta che dice l'altra.
 *
 * Dove sta e' invece affare di chi la disegna: posizione e trasparenza
 * arrivano da fuori in `className`, e sono l'unica differenza fra le due.
 *
 * Solo da 768 pixel in su, in tutti e due i posti e per lo stesso motivo:
 * sotto, quelle colonne non sono colonne ma il cassetto della navigazione, e
 * chiuderlo vorrebbe dire lasciare il telefono senza un modo di cambiare
 * canale.
 */
export function LinguettaColonne({
  ritirate,
  alterna,
  className = '',
  style
}: {
  ritirate: boolean
  alterna: () => void
  className?: string
  style?: CSSProperties
}): React.JSX.Element {
  const { t } = usaT()
  const cosaFa = ritirate ? t('Show servers and channels') : t('Hide servers and channels')

  return (
    <button
      type="button"
      onClick={alterna}
      title={cosaFa}
      aria-label={cosaFa}
      aria-expanded={!ritirate}
      /* Nessuna opacita', nessuna sfocatura, e nessun cambio di fondo sotto al
         cursore: il fondo dev'essere **lo stesso** del pannello a cui e'
         attaccata, e i tre difetti erano tutti li'.

         L'opacita' al 70% la faceva un'altra tinta - il colore della colonna
         mescolato a cio' che aveva dietro - mentre i raccordi ai fianchi sono
         dipinti pieni: la linguetta si staccava dalla colonna proprio nel punto
         in cui doveva esserne la continuazione. E il fondo che si schiariva
         passandoci sopra disegnava dentro un rettangolo arrotondato che i
         raccordi non seguivano, cioe' un secondo bordo dentro al primo.

         Sotto al cursore adesso cambia solo la freccia. */
      className={`hidden h-16 w-5 items-center justify-center rounded-r-lg border border-l-0 border-bordo bg-fondo-2 text-testo-3 hover:text-testo md:flex ${className}`}
      style={style}
    >
      <Chevron className={`h-4 w-4 ${ritirate ? '-rotate-90' : 'rotate-90'}`} />
    </button>
  )
}
