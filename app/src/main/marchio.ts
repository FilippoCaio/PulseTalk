/**
 * I vertici del marchio e i colori, senza niente attorno.
 *
 * Stanno da soli perche' li leggono due mondi diversi: la targa disegnata in
 * HTML dentro all'applicazione, e quella disegnata in XAML dal guardiano che
 * sopravvive all'aggiornamento. Questo file non importa `electron`, ed e'
 * questa la proprieta' che conta: senza, `targaEsterna.ts` non si potrebbe
 * provare fuori da un'applicazione accesa, e uno XAML che non si compila
 * fallirebbe in silenzio — il guardiano semplicemente non partirebbe mai, e
 * l'unico segno sarebbe che la copertura torna a essere quella di prima.
 */

/** Il profilo, dagli stessi vertici dell'icona, portati da 0..1 a 0..100. */
export const PROFILO = [
  [0.23, 0.2], [0.298, 0.21], [0.352, 0.238], [0.392, 0.278],
  [0.416, 0.325], [0.426, 0.372],
  [0.406, 0.404], [0.4, 0.418],
  [0.418, 0.446], [0.44, 0.478], [0.462, 0.506], [0.482, 0.532],
  [0.488, 0.546], [0.476, 0.558], [0.452, 0.566], [0.424, 0.574],
  [0.448, 0.61], [0.466, 0.646], [0.45, 0.682], [0.43, 0.718],
  [0.45, 0.746], [0.464, 0.774],
  [0.436, 0.798], [0.386, 0.812], [0.33, 0.818]
]

/** Le tre lineette: y, inizio e fine. La piu' lunga e' quella di mezzo. */
export const VOCE = [
  { y: 0.468, da: 0.578, a: 0.692, durata: 1.15 },
  { y: 0.6, da: 0.578, a: 0.776, durata: 1.75 },
  { y: 0.732, da: 0.578, a: 0.692, durata: 1.42 }
]

export const FONDO = '#0b0e14'
export const VIVO = '#4f9cf9'
export const TESTO = '#98a2b8'
export const CHIARO = '#e6e9f0'
export const BORDO = '#232b3d'

