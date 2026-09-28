import type { AtlanteBocca } from '@shared/tipi'
import { CHIAVE_ZITTO } from './bocche'
import { frase, traduciOra } from './usaLingua'

/**
 * L'atlante delle bocche: i conti, e il modo di farne entrare uno.
 *
 * ## Cos'e' un atlante, in due righe
 *
 * Un'immagine sola con dentro tutte le bocche, in griglia. Per mostrarne una
 * non si ritaglia niente: si mette l'immagine intera dentro a una finestrella
 * grande quanto **una** casella e la si sposta finche' la casella giusta cade
 * nella finestrella. E' quello che fa Unity con gli atlas, ed e' quello che il
 * web fa da vent'anni con gli sprite CSS — due numeri e nessuna elaborazione.
 *
 * ## Perche' un atlante e non dieci file
 *
 * Perche' e' una cosa sola. Un file solo da scegliere, un dato solo da
 * salvare, e nessuna possibilita' che la nona immagine sia di venti pixel piu'
 * grande delle altre otto — che con dieci file separati succede, e si vede
 * come una bocca che salta di misura a meta' frase.
 *
 * ## Perche' si rimpicciolisce entrando
 *
 * Perche' finisce dentro alle impostazioni, che nel browser stanno in
 * `localStorage` — cinque megabyte in tutto, per **tutto**. Una griglia da
 * 1786x880 in PNG puo' pesare mezzo megabyte, e come data URL un terzo in piu'.
 * A schermo quella bocca e' larga quaranta pixel: la meta' della risoluzione e'
 * gia' piu' di quanto serva, e cio' che si guadagna in nitidezza non lo vede
 * nessuno.
 */

/** Quanto puo' essere larga l'immagine dopo l'importazione. */
const LARGHEZZA_MAX = 1024

/** E quanto puo' pesare il file che si sceglie, prima di guardarci dentro. */
const INGRESSO_MAX = 16 * 1024 * 1024

/** Quante caselle ha una griglia, di serie: quella dell'immagine di esempio. */
export const COLONNE_DI_SERIE = 5
export const RIGHE_DI_SERIE = 2

/**
 * Le chiavi da assegnare, nell'ordine in cui conviene deciderle.
 *
 * Dieci: il silenzio, le cinque vocali e quattro consonanti. Sono dieci anche
 * le caselle di una griglia cinque per due, che e' la forma piu' comune di
 * questi atlanti — e non e' un caso: la «f» e la «l» sono entrate nella tabella
 * dei suoni proprio perche' in un atlante disegnato a mano ci sono quasi
 * sempre, e con le sole sette quelle due caselle non si sarebbero mai potute
 * mostrare.
 *
 * L'ordine e' quello in cui conviene deciderle e non quello della tabella: il
 * silenzio per primo perche' e' quello che si vede piu' a lungo, poi le vocali
 * che sono le piu' frequenti, e le consonanti in fondo.
 */
export const CHIAVI_ATLANTE = ['zitto', 'a', 'e', 'i', 'o', 'u', 's', 'm', 'f', 'l']

/** Cosa si dice di ogni chiave a chi sta assegnando le caselle. */
export const NOMI_CHIAVI: Record<string, string> = {
  zitto: 'Silenzio',
  a: '«a»',
  e: '«e»',
  i: '«i»',
  o: '«o»',
  u: '«u»',
  s: '«s»',
  m: '«m»',
  f: '«f»',
  l: '«l»'
}

/** Quante caselle ci sono in tutto. */
export function quanteCelle(atlante: AtlanteBocca): number {
  return Math.max(1, atlante.colonne) * Math.max(1, atlante.righe)
}

/** Riga e colonna di una casella, contando da zero e per righe. */
export function dovEla(atlante: AtlanteBocca, cella: number): { colonna: number; riga: number } {
  const colonne = Math.max(1, atlante.colonne)
  const dentro = Math.max(0, Math.min(quanteCelle(atlante) - 1, Math.round(cella)))
  return { colonna: dentro % colonne, riga: Math.floor(dentro / colonne) }
}

/**
 * Quale casella per questo suono.
 *
 * Cio' che non e' stato assegnato ricade sul silenzio, e il silenzio non
 * assegnato ricade sulla prima casella: una bocca sbagliata si vede e si
 * sistema, una bocca che sparisce sembra un guasto del disegno.
 */
export function cellaDi(atlante: AtlanteBocca, chiave: string | undefined): number {
  const celle = atlante.celle ?? {}
  const scelta = celle[chiave ?? CHIAVE_ZITTO] ?? celle[CHIAVE_ZITTO] ?? 0
  return Math.max(0, Math.min(quanteCelle(atlante) - 1, Math.round(scelta)))
}

/** Un atlante nuovo, con tutte le chiavi ancora da assegnare. */
export function atlanteNuovo(
  immagine: string,
  colonne = COLONNE_DI_SERIE,
  righe = RIGHE_DI_SERIE
): AtlanteBocca {
  return { immagine, colonne, righe, celle: {} }
}

/** Il file scelto e' oltre a cio' che si riesce a leggere. */
export class TroppoGrossa extends Error {
  constructor() {
    super(traduciOra('more than {mb} MB: too much to read', { mb: INGRESSO_MAX / (1024 * 1024) }))
  }
}

/**
 * Il file scelto, letto e rimpicciolito, pronto per le impostazioni.
 *
 * Sempre PNG in uscita, anche se entra un JPEG: le bocche vogliono lo sfondo
 * trasparente — vanno appoggiate sopra alla faccia — e il JPEG la trasparenza
 * non ce l'ha. Chi porta un JPEG con lo sfondo dentro vedra' il rettangolo, e
 * quello lo dice il pannello.
 */
export async function leggiAtlante(file: File): Promise<string> {
  if (file.size > INGRESSO_MAX) throw new TroppoGrossa()

  const url = URL.createObjectURL(file)
  try {
    const immagine = await new Promise<HTMLImageElement>((fatto, male) => {
      const img = new Image()
      img.onload = () => fatto(img)
      img.onerror = () => male(new Error(frase('this image will not open')))
      img.src = url
    })

    const scala = Math.min(1, LARGHEZZA_MAX / Math.max(1, immagine.naturalWidth))
    const larga = Math.max(1, Math.round(immagine.naturalWidth * scala))
    const alta = Math.max(1, Math.round(immagine.naturalHeight * scala))

    const tela = document.createElement('canvas')
    tela.width = larga
    tela.height = alta
    const pennello = tela.getContext('2d')
    if (!pennello) throw new Error(frase('this browser cannot resize images'))
    // Meglio la qualita' del tempo: succede una volta sola, mentre qualcuno
    // sta guardando il pannello.
    pennello.imageSmoothingQuality = 'high'
    pennello.drawImage(immagine, 0, 0, larga, alta)

    return tela.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
