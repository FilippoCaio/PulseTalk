/**
 * Il marchio: un profilo, e tre lineette che gli escono dalla bocca.
 *
 * Sono le coordinate di `scripts/make-icon.mjs` — quelle che diventano
 * `build/icon.ico`, cioe' l'icona nella barra delle applicazioni — gia'
 * specchiate (`1 - x`, il viso guarda a sinistra) e portate da 0..1 a 0..100,
 * che e' l'unica misura in cui un `viewBox` si legge senza contare gli zeri.
 *
 * RICOPIATE E NON CONDIVISE, ed e' una scelta. Quel file e' un `.mjs` che si
 * lancia con `node` a mano: non passa da Vite ne' dal typecheck, e per
 * importarlo da qui servirebbe un modulo di mezzo che esisterebbe solo per
 * custodire venticinque coppie di numeri. Il disegno cambia una volta ogni
 * mai; se cambia, cambia in due posti, e sono questi due.
 *
 * La spezzata e' **aperta**: l'ultimo vertice non torna al primo, quindi la
 * nuca non c'e' e resta un profilo — fronte, naso, labbra, mento — che
 * comincia e finisce nel vuoto. Chiuderla vorrebbe dire disegnare una testa.
 */
const PROFILO = [
  '77,20 70.2,21 64.8,23.8 60.8,27.8 58.4,32.5 57.4,37.2',
  '59.4,40.4 60,41.8',
  '58.2,44.6 56,47.8 53.8,50.6 51.8,53.2 51.2,54.6 52.4,55.8 54.8,56.6 57.6,57.4',
  '55.2,61 53.4,64.6 55,68.2 57,71.8 55,74.6 53.6,77.4',
  '56.4,79.8 61.4,81.2 67,81.8'
].join(' ')

/** Dove le lineette toccano la bocca. E' da qui che si allungano. */
const BOCCA = 42.2

/**
 * Le tre lineette della voce.
 *
 * La piu' lunga e' quella di mezzo: tre segmenti uguali sarebbero il menu a
 * panino di una pagina web, tre disuguali sembrano qualcosa che esce.
 */
const VOCE = [
  { y: 46.8, punta: 30.8 },
  { y: 60, punta: 22.4 },
  { y: 73.2, punta: 30.8 }
]

export default function Marchio({
  parla = false,
  className = 'h-14 w-14'
}: {
  /** Le lineette si allungano e si accorciano per un secondo, poi si posano. */
  parla?: boolean
  className?: string
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      // Lo stesso spessore del profilo e delle lineette, come nell'icona: un
      // disegno a tratto con due spessori diversi sembra due disegni
      // accostati.
      strokeWidth={3.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <polyline points={PROFILO} />
      <g className={parla ? 'marchio-parla' : undefined}>
        {VOCE.map((linea) => (
          <line
            key={linea.y}
            x1={BOCCA}
            y1={linea.y}
            x2={linea.punta}
            y2={linea.y}
            // L'origine della scala sta sulla bocca, non al centro del
            // segmento: cosi' le lineette *escono* invece di gonfiarsi da
            // sole in mezzo al vuoto. Sta qui e non nel foglio di stile
            // perche' e' un punto diverso per ogni riga.
            style={{ transformOrigin: `${BOCCA}px ${linea.y}px` }}
          />
        ))}
      </g>
    </svg>
  )
}
