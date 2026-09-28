import type { Impostazioni } from '@shared/tipi'
import { impostaCorrezione, impostaDaltonismo } from './tema'
import { ponte } from '../ponte'

/**
 * Le manopole dell'accessibilita', messe davvero sullo schermo.
 *
 * Un solo punto che scrive sulla radice del documento, come `lib/tema.ts` fa
 * per i colori. Il *cosa* sta nelle impostazioni, il *come* nel foglio di stile
 * (`index.css`, in fondo): qui resta il pezzo che li unisce, e resta corto
 * apposta — otto righe di scrittura, nessuna logica.
 *
 * Le due dei colori — saturazione e gamma — le passa avanti e basta: chi le
 * applica davvero e' `lib/tema.ts`, che e' l'unico punto da cui i dodici
 * valori arrivano sul documento, e che se le tiene per riapplicarle anche
 * quando a cambiare e' il tema.
 *
 * ## Perche' due manopole per la dimensione e non una
 *
 * «Testo» e «Zoom» sembrano la stessa cosa e non lo sono, e la differenza e'
 * proprio cio' che serve a chi le usa.
 *
 * Il **testo** cresce da solo: i pannelli restano dove sono, le icone pure, e
 * sullo schermo continua a starci quello che ci stava. E' la risposta a «non
 * leggo le scritte».
 *
 * Lo **zoom** cresce tutto insieme, come Ctrl+rotellina in un browser: e' la
 * risposta a «voglio vedere piu' roba» — si abbassa — oppure a «questo schermo
 * e' lontano» — si alza. Con una manopola sola chi voleva leggere meglio
 * perdeva meta' della finestra, e chi voleva vedere piu' cose si ritrovava con
 * scritte illeggibili.
 *
 * ## Perche' lo zoom non e' CSS
 *
 * Questa applicazione ha centotrenta misure di testo scritte in pixel e
 * qualche centinaio di misure di scatole. Un ingrandimento fatto in CSS le
 * lascerebbe indietro tutte: si otterrebbe un'interfaccia grande con dentro le
 * scritte di prima. Lo zoom della pagina invece lo fa il motore, sotto a tutto,
 * e non gli sfugge niente.
 */

/** Quanto spazio lascia ogni densita', come moltiplicatore dell'unita' base. */
const DENSITA: Record<Impostazioni['densitaVisiva'], number> = {
  // Non 0.75: sotto a questo valore i pulsanti diventano piu' piccoli del
  // bersaglio minimo che un dito riesce a prendere, e la densita' smetterebbe
  // di essere una preferenza per diventare un difetto.
  compatta: 0.85,
  normale: 1,
  comoda: 1.2
}

/** I due capi di ogni percentuale, perche' fuori di li' non e' piu' usabile. */
const TESTO_MIN = 80
const TESTO_MAX = 160
const ZOOM_MIN = 70
const ZOOM_MAX = 150
/**
 * Anche i due colori hanno dei capi, e per la stessa ragione degli altri.
 *
 * Il gamma non scende sotto a 60 ne' sale sopra a 160 perche' oltre quei due
 * punti i dodici colori si schiacciano tutti dalla stessa parte: il tema
 * diventa un foglio bianco o un foglio nero, e i contorni fra un pannello e
 * l'altro se ne vanno con loro. La saturazione invece puo' arrivare a zero —
 * li' resta la sola luminosita', che e' esattamente cio' che chiede
 * l'acromatopsia — e si ferma a 200: piu' su i canali sbattono contro il
 * fondoscala e le tinte tornano a somigliarsi, che e' il contrario di cio' per
 * cui si alza quel cursore.
 */
export const SATURAZIONE_MIN = 0
export const SATURAZIONE_MAX = 200
export const GAMMA_MIN = 60
export const GAMMA_MAX = 160

function fraILimiti(valore: number | undefined, minimo: number, massimo: number): number {
  const numero = Number(valore)
  if (!Number.isFinite(numero)) return 100
  return Math.min(massimo, Math.max(minimo, numero))
}

/** La scala del testo come moltiplicatore, pronta per il foglio di stile. */
export function scalaTestoDi(impostazioni: Partial<Impostazioni>): number {
  return fraILimiti(impostazioni.scalaTesto, TESTO_MIN, TESTO_MAX) / 100
}

export function applicaAccessibilita(impostazioni: Partial<Impostazioni>): void {
  const radice = document.documentElement

  radice.style.setProperty('--pt-testo-scala', String(scalaTestoDi(impostazioni)))
  radice.style.setProperty(
    '--pt-densita',
    String(DENSITA[impostazioni.densitaVisiva ?? 'normale'] ?? 1)
  )

  // Due attributi e non due classi: una classe su `<html>` la puo' togliere
  // chiunque scriva `className` sulla radice, un attributo dedicato no. E nel
  // foglio di stile si leggono meglio — `[data-contrasto='si']` dice da solo
  // cosa accende.
  if (impostazioni.contrastoElevato) radice.setAttribute('data-contrasto', 'si')
  else radice.removeAttribute('data-contrasto')

  if (impostazioni.sottolineaLink) radice.setAttribute('data-link', 'sottolineati')
  else radice.removeAttribute('data-link')

  impostaDaltonismo(impostazioni.daltonismo ?? 'nessuno')
  impostaCorrezione({
    saturazione: fraILimiti(impostazioni.saturazione, SATURAZIONE_MIN, SATURAZIONE_MAX),
    gamma: fraILimiti(impostazioni.gamma, GAMMA_MIN, GAMMA_MAX)
  })

  ponte.zoomInterfaccia(fraILimiti(impostazioni.zoomInterfaccia, ZOOM_MIN, ZOOM_MAX) / 100)
}
