import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ponte } from './ponte'

/**
 * Vetro liquido, lo stesso di Pulse Music: non una sfocatura, una lente.
 *
 * Quello che sta dietro si vede, appena smerigliato, e verso il bordo si
 * piega: il vetro ha uno spessore, e una lente spessa ai bordi tira dentro
 * quello che le sta intorno. Lo fa un filtro SVG usato come backdrop-filter:
 *
 * - una mappa di spostamento disegnata su misura del pannello: zero in mezzo,
 *   e nella fascia dell'orlo uno spostamento lungo la normale, che cresce come
 *   il profilo di una lente;
 * - lo spostamento si fa tre volte, poco diverso per rosso, verde e blu: la
 *   frangia di colore sull'orlo che hanno le lenti vere;
 * - sopra, l'orlo che prende la luce e il riflesso morbido, che stanno in
 *   `index.css` insieme al resto del vetro.
 *
 * ## Dove si usa, e dove no
 *
 * Solo sulle cose piccole che galleggiano sopra a qualcosa che si muove: il
 * pannello della voce sopra all'elenco dei canali, la barra dei comandi sopra
 * al video. Il filtro si ricalcola a ogni fotogramma in cui cambia cio' che ha
 * dietro, e su tutta la finestra di una chiamata sarebbe tempo tolto al
 * codificatore. Le lastre grandi stanno sullo sfondo fermo, e li' una lente non
 * avrebbe niente da piegare.
 *
 * Il filtro lo sa fare solo Chromium, e sull'Android costa troppo per quello
 * che rende: altrove resta la sfocatura, che e' cio' che fa ogni altro vetro
 * dell'applicazione.
 */

const lenteDisponibile =
  !ponte.android &&
  typeof CSS !== 'undefined' &&
  CSS.supports('backdrop-filter', 'url(#a) blur(1px)')

function mappaSpostamento(
  larghezza: number,
  altezza: number,
  raggio: number,
  orlo: number,
  piega: number
): string {
  const scala = 0.5
  const w = Math.max(2, Math.round(larghezza * scala))
  const h = Math.max(2, Math.round(altezza * scala))
  const tela = document.createElement('canvas')
  tela.width = w
  tela.height = h
  const pennello = tela.getContext('2d')
  if (!pennello) return ''
  const immagine = pennello.createImageData(w, h)
  const dati = immagine.data
  const r = Math.min(raggio, larghezza / 2, altezza / 2)
  const hx = larghezza / 2 - r
  const hy = altezza / 2 - r

  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      // Il punto nel pannello vero, rispetto al centro.
      const x = (px + 0.5) / scala - larghezza / 2
      const y = (py + 0.5) / scala - altezza / 2
      const qx = Math.abs(x) - hx
      const qy = Math.abs(y) - hy
      // Distanza dall'orlo verso l'interno, e la direzione verso l'orlo.
      let dentro: number
      let nx: number
      let ny: number
      if (qx > 0 && qy > 0) {
        const lunghezza = Math.hypot(qx, qy) || 1
        dentro = r - lunghezza
        nx = (qx / lunghezza) * Math.sign(x)
        ny = (qy / lunghezza) * Math.sign(y)
      } else if (qx > qy) {
        dentro = r - qx
        nx = Math.sign(x)
        ny = 0
      } else {
        dentro = r - qy
        nx = 0
        ny = Math.sign(y)
      }

      let dx = 0
      let dy = 0
      if (dentro > -1 && dentro < orlo) {
        // Il profilo della lente: piatto dentro, ripido sull'orlo.
        const t = 1 - Math.max(0, dentro) / orlo
        const forza = t * t * (3 - 2 * t)
        // Mai oltre l'orlo: fuori dal pannello il filtro non ha niente da
        // prendere, e quello che pescasse li' sarebbe vuoto, una seconda
        // cornice scura dentro la prima. Il canale che piega di piu' (il blu,
        // 1,12) arriva al massimo all'ultimo pixel.
        const portata = (piega * 1.12) / 2
        const limite = Math.min(1, Math.max(0, dentro - 1) / portata)
        dx = nx * Math.min(forza, limite)
        dy = ny * Math.min(forza, limite)
      }

      const indice = (py * w + px) * 4
      dati[indice] = Math.round(128 + dx * 127)
      dati[indice + 1] = Math.round(128 + dy * 127)
      dati[indice + 2] = 128
      dati[indice + 3] = 255
    }
  }

  pennello.putImageData(immagine, 0, 0)
  return tela.toDataURL()
}

export function Vetro({
  children,
  raggio,
  orlo = 14,
  piega = 22,
  smeriglio = 4,
  className = '',
  style
}: {
  children: ReactNode
  /** Il raggio degli angoli, in pixel: la mappa deve conoscerlo. */
  raggio: number
  /** Quanto e' larga la fascia dell'orlo che piega, e quanto piega. */
  orlo?: number
  piega?: number
  /** Quanto e' smerigliato il vetro. */
  smeriglio?: number
  className?: string
  style?: CSSProperties
}): React.JSX.Element {
  const scatola = useRef<HTMLDivElement | null>(null)
  const id = `vetro${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [misura, setMisura] = useState({ larghezza: 0, altezza: 0 })
  const [mappa, setMappa] = useState('')

  useEffect(() => {
    const elemento = scatola.current
    if (!elemento || !lenteDisponibile) return
    const misurala = (): void => {
      const larghezza = Math.round(elemento.offsetWidth)
      const altezza = Math.round(elemento.offsetHeight)
      setMisura((prima) =>
        prima.larghezza === larghezza && prima.altezza === altezza
          ? prima
          : { larghezza, altezza }
      )
    }
    misurala()
    const osservatore = new ResizeObserver(misurala)
    osservatore.observe(elemento)
    return () => osservatore.disconnect()
  }, [])

  useEffect(() => {
    if (!lenteDisponibile || !misura.larghezza || !misura.altezza) return
    // Un attimo di pazienza: mentre si trascina il bordo della finestra la
    // misura cambia a ogni fotogramma, e la mappa si rifa' solo alla fine.
    const attesa = window.setTimeout(
      () => setMappa(mappaSpostamento(misura.larghezza, misura.altezza, raggio, orlo, piega)),
      60
    )
    return () => window.clearTimeout(attesa)
  }, [misura.larghezza, misura.altezza, raggio, orlo, piega])

  const canale = (nome: string, matrice: string, quanto: number): ReactNode => (
    <>
      <feDisplacementMap
        in="morbido"
        in2="mappa"
        scale={quanto}
        xChannelSelector="R"
        yChannelSelector="G"
        result={`${nome}spostato`}
      />
      <feColorMatrix in={`${nome}spostato`} type="matrix" values={matrice} result={nome} />
    </>
  )

  return (
    <div
      ref={scatola}
      className={`lente ${className}`}
      style={{
        ...style,
        borderRadius: raggio,
        ...(lenteDisponibile && mappa ? { backdropFilter: `url(#${id})` } : {})
      }}
    >
      {lenteDisponibile && (
        <svg aria-hidden width="0" height="0" className="absolute">
          <filter
            id={id}
            x="0"
            y="0"
            width={misura.larghezza}
            height={misura.altezza}
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={mappa || undefined}
              x="0"
              y="0"
              width={misura.larghezza}
              height={misura.altezza}
              preserveAspectRatio="none"
              result="mappa"
            />
            <feGaussianBlur in="SourceGraphic" stdDeviation={smeriglio} result="sfocato" />
            <feColorMatrix in="sfocato" type="saturate" values="1.7" result="morbido" />
            {canale('rosso', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', piega)}
            {canale('verde', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', piega * 1.06)}
            {canale('blu', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', piega * 1.12)}
            <feComposite
              in="rosso"
              in2="verde"
              operator="arithmetic"
              k1="0"
              k2="1"
              k3="1"
              k4="0"
              result="rv"
            />
            <feComposite in="rv" in2="blu" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" />
          </filter>
        </svg>
      )}
      {children}
    </div>
  )
}
