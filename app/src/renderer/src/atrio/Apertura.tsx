import { useEffect, useState } from 'react'
import Marchio from './Marchio'
import { usaT } from '../lib/usaLingua'

/**
 * Il velo che si vede prima di tutto il resto.
 *
 * Sta **sopra** all'applicazione, non al posto suo: e' un foglio in `fixed`
 * appeso accanto alla radice, e sotto intanto l'applicazione fa il suo giro —
 * controlla la sessione, chiede il profilo, carica gli spazi. Se fosse una
 * schermata da attraversare, questi due secondi si sommerebbero all'attesa
 * vera invece di coprirla, e l'apertura piu' curata sarebbe anche quella che
 * fa partire l'applicazione piu' tardi.
 *
 * Non guarda il caricamento e non lo aspetta: dura quello che dura, poi si
 * toglie. Legarlo a "quando i dati sono pronti" vorrebbe dire un'apertura di
 * lunghezza diversa a ogni avvio — e sulla rete di casa, dove i dati arrivano
 * in duecento millisecondi, vorrebbe dire un lampo.
 */

/** Le lineette si muovono. Stessa durata di `.marchio-parla` in `index.css`. */
const VOCE = 1000
/** Il nome resta li' da solo, il tempo di leggerlo. */
const NOME = 700
/** E tutto svanisce sull'applicazione, che sotto e' gia' in piedi. */
const CONGEDO = 420

export default function Apertura(): React.JSX.Element | null {
  const { t } = usaT()
  const [passata, setPassata] = useState(false)

  // Lo smontaggio lo decide un tempo, non la fine dell'animazione.
  //
  // `animationend` sembrerebbe piu' preciso e invece e' la trappola: se la
  // finestra si apre dietro a un'altra, o l'utente cambia scrivania, il
  // browser mette in pausa le animazioni e quell'evento non arriva mai. Al
  // ritorno si troverebbe un foglio opaco incollato sopra all'applicazione,
  // per sempre. Un `setTimeout` va avanti comunque, e nel caso peggiore
  // toglie il velo senza dissolvenza — che e' esattamente quello che non
  // stava guardando nessuno.
  useEffect(() => {
    const scadenza = window.setTimeout(() => setPassata(true), VOCE + NOME + CONGEDO)
    return () => window.clearTimeout(scadenza)
  }, [])

  if (passata) return null

  return (
    <div
      className="apertura fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-fondo"
      style={{ animationDelay: `${VOCE + NOME}ms`, animationDuration: `${CONGEDO}ms` }}
      aria-hidden="true"
    >
      <Marchio parla className="h-24 w-24 text-vivo" />
      {/* Il nome c'e' dall'inizio, invisibile.
          Montarlo al momento giusto sarebbe stato piu' breve da scrivere e
          peggiore da guardare: comparendo allargherebbe la colonna, e il
          marchio si alzerebbe di venti pixel nel fotogramma in cui si legge
          la scritta. Cosi' lo spazio e' gia' suo e si muove solo l'inchiostro. */}
      <p
        className="apertura-nome text-xl font-semibold tracking-wide"
        style={{ animationDelay: `${VOCE}ms` }}
      >
        {t('PulseTalk')}
      </p>
    </div>
  )
}
