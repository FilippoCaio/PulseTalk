import type { Tema } from '@shared/tipi'
import { CHIAVI, coloriDi, esadecimale, leggiEsadecimale, luminosita, type Colori } from '@shared/tema'

/**
 * I colori, messi davvero sullo schermo.
 *
 * Il *cosa* sta in `@shared/tema` — i dodici ruoli, i tre preset, i conti che
 * ricavano un tema da una tavolozza — ed e' li' perche' non serve solo qui:
 * anche il processo principale deve sapere di che colore dipingere la finestra
 * prima che dentro ci sia una pagina, e una seconda copia di quei valori
 * diverge al primo ritocco.
 *
 * Qui resta il *dove*: `document`, che di la' non esiste. Tre funzioni, e la
 * copia in `localStorage` che permette di dipingere prima ancora di sapere.
 */

export * from '@shared/tema'

/**
 * Dove si tiene una copia del tema per l'avvio.
 *
 * Le impostazioni arrivano da un giro asincrono — IPC nell'app installata, una
 * lettura in `localStorage` nella pagina — e fino a quando non arrivano
 * l'interfaccia e' gia' disegnata con i colori di serie. Su un tema chiaro
 * quel vuoto e' un lampo nero a tutto schermo a ogni apertura.
 *
 * Quindi una copia sola, qui, letta e applicata prima ancora che React monti:
 * `localStorage` e' sincrono, e questo e' uno dei pochi casi in cui quella
 * proprieta' e' esattamente cio' che serve. Non e' la verita' — la verita'
 * resta nelle impostazioni — e' un'anticipazione che vive un decimo di secondo.
 */
const CHIAVE_COPIA = 'pulsetalk.tema'

/**
 * Scrive i dodici colori sulla radice del documento.
 *
 * Su `--pt-*` e non su `--color-*`, ed e' obbligatorio: `--color-*` e' cio' che
 * Tailwind ha gia' letto in fase di compilazione, e le utility con
 * un'opacita' — `bg-ok/10`, `bg-fondo-2/95` — se lo sono portato dentro
 * come colore fisso. Riscriverlo qui cambierebbe le tinte piene e lascerebbe
 * indietro tutte quelle trasparenti. Il perche' per esteso sta in `index.css`,
 * accanto alle due dichiarazioni.
 */
export function applicaColori(colori: Colori): void {
  const radice = document.documentElement
  const veri = correggi(perDaltonismo(colori, daltonismo), correzione)
  ultimi = colori
  for (const chiave of CHIAVI) radice.style.setProperty(`--pt-${chiave}`, veri[chiave])

  // La tinta che Android usa per la barra di sistema, e quella che il browser
  // mette intorno alla pagina: stanno fuori dal foglio di stile e vanno spinte
  // a mano, altrimenti restano quelle scritte nell'HTML.
  const meta = document.querySelector('meta[name="theme-color"]')
  // Il fondo *aggiustato*, non quello scelto: con il gamma acceso i due non
  // coincidono piu', e la barra di sistema di Android resterebbe dell'unico
  // colore che nella finestra non c'e'.
  if (meta) meta.setAttribute('content', veri.fondo)

  // `color-scheme` decide di che colore il browser disegna cio' che non e'
  // nostro: le barre di scorrimento native, la tendina di un `select`, il
  // calendario di un campo data. Su un tema chiaro restavano neri.
  const fondo = leggiEsadecimale(veri.fondo)
  radice.style.colorScheme = fondo && luminosita(fondo) > 0.5 ? 'light' : 'dark'
}

// -- Il daltonismo ------------------------------------------------------------

/**
 * I colori si aggiustano **qui dentro** e non da un'altra parte.
 *
 * `applicaColori` e' l'unico punto da cui i dodici valori arrivano sullo
 * schermo — ci passano il tema scelto, il tema salvato e ogni ritocco della
 * tavolozza. Un secondo posto che li riscrivesse dopo sarebbe una corsa: basta
 * un cambio di tema perche' il tema vinca e l'aggiustamento sparisca, e
 * sparirebbe proprio a chi ne ha bisogno.
 */
export type Daltonismo =
  | 'nessuno'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'acromatopsia'

let daltonismo: Daltonismo = 'nessuno'
/** L'ultima tavolozza vera, per poterla ridipingere cambiando l'aggiustamento. */
let ultimi: Colori | null = null

/** Cambia l'aggiustamento e ridipinge subito con quello che c'e' gia'. */
export function impostaDaltonismo(quale: Daltonismo): void {
  if (daltonismo === quale) return
  daltonismo = quale
  ridipingi()
}

/**
 * Le due manopole che vengono dopo la tavolozza: quanta tinta, e quanta luce.
 *
 * Stanno accanto al daltonismo e non dentro, perche' rispondono a un'altra
 * domanda. La tavolozza sceglie **quali** tinte usare, e lo fa per chi due
 * tinte non le separa; queste due lavorano su cio' che esce da quella scelta —
 * una carenza parziale vede i colori, solo smorti, e per lei alzare la carica
 * fa piu' di qualunque cambio di tinta. Sono anche le uniche due che servono a
 * chi daltonico non e': su un pannello lucido di giorno il gamma e' l'unica
 * cosa che riporta a galla i grigi scuri.
 *
 * Cento e cento vuol dire «non toccare niente», ed e' il valore di serie: chi
 * non le apre non deve vedere differenze.
 */
export interface Correzione {
  /** Quanto sono cariche le tinte. 100 e' quella del tema, 0 e' grigio. */
  saturazione: number
  /** La curva della luce. Sopra a 100 schiarisce i mezzitoni, sotto li scurisce. */
  gamma: number
}

export const CORREZIONE_NEUTRA: Correzione = { saturazione: 100, gamma: 100 }

let correzione: Correzione = CORREZIONE_NEUTRA

/** Cambia le due manopole e ridipinge subito con la tavolozza che c'e' gia'. */
export function impostaCorrezione(quale: Correzione): void {
  if (correzione.saturazione === quale.saturazione && correzione.gamma === quale.gamma) return
  correzione = quale
  ridipingi()
}

/**
 * Ridipinge con la tavolozza di prima e l'aggiustamento di adesso.
 *
 * Senza `ultimi` si riparte dalla tavolozza di serie invece di non fare
 * niente: al primo avvio, prima che le impostazioni arrivino, nessuno ha
 * ancora dipinto nulla — e un aggiustamento che non si applica finche' non si
 * cambia tema e' un aggiustamento che sembra rotto.
 */
function ridipingi(): void {
  applicaColori(ultimi ?? coloriDi(null))
}

/**
 * Le quattro tinte che portano un significato, rifatte per chi non le separa.
 *
 * Si toccano solo `vivo`, `ok`, `attenzione` e `male`: sono le uniche che
 * *dicono* qualcosa — questo va, questo guarda, questo no — e sono quindi le
 * uniche in cui confondere due colori vuol dire capire il contrario. Fondi,
 * bordi e testi restano quelli scelti: li' il colore non e' un'informazione, e
 * riscriverli vorrebbe dire togliere il tema a chi lo ha scelto.
 *
 * ## Due tavolozze per carenza, non una
 *
 * Ogni carenza ne ha due, una per i fondi scuri e una per i chiari, e la scelta
 * la fa la luce del fondo come gia' faceva l'acromatopsia. Non e' un vezzo: un
 * colore leggibile su nero ha, per costruzione, la luminosita' sbagliata su
 * bianco. Con una tavolozza sola — pensata sul tema scuro — sul tema chiaro
 * l'ambra arrivava a 1,5 su 21 di contrasto: accendere l'aiuto per il
 * daltonismo rendeva l'applicazione *meno* leggibile di quanto fosse prima. Ora
 * ogni valore sta sopra a 4,5 su tutti e tre i fondi di ogni preset, che e' la
 * soglia AA per il testo, e questi colori sono testo: `text-male` dipinge la
 * parola "Esci".
 *
 * ## Come sono stati scelti
 *
 * Non a occhio. Ogni tavolozza e' passata per la simulazione di Brettel 1997 —
 * quella con cui gli strumenti seri fanno vedere a chi ci vede cosa arriva a
 * chi non ci vede — e di li' si sono misurate due cose: il contrasto WCAG di
 * ogni tinta su ogni fondo, e la distanza CIEDE2000 fra ogni coppia di tinte
 * *dopo* la simulazione. La seconda e' quella che conta davvero: due colori
 * diversi che la carenza porta nello stesso punto sono un colore solo.
 *
 * Le distanze peggiori, a carenza applicata, sono 24 sui fondi scuri e 21 sui
 * chiari. Per dare una misura: la tavolozza di Okabe-Ito, quella che si cita
 * come riferimento sicuro, sulle sue coppie piu' vicine sta fra 10 e 12. Le
 * tinte di prima stavano a 6,8 sulla tritanopia, cioe' praticamente insieme.
 *
 * ## Le tre carenze, e cosa si sposta
 *
 * Il principio e' quello che i giochi di mira usano da anni, ed e' l'unico che
 * regga: non si prova a salvare quattro tinte, perche' non ci sono. Si prende
 * **l'asse che la carenza conserva**, ci si mettono due gruppi agli estremi, e
 * dentro ogni gruppo i due colori si separano per **luminosita'**. Tinta contro
 * tinta fra i gruppi, chiaro contro scuro dentro. Le due che non devono mai
 * confondersi — `ok` e `male`, il microfono acceso e quello spento — stanno
 * sempre su gruppi opposti.
 *
 * **Protanopia e deuteranopia** — le due del rosso-verde, insieme il 99% dei
 * casi — conservano l'asse blu-giallo. Da una parte `vivo` blu e `ok` verde
 * acqua, dall'altra `attenzione` giallo chiaro e `male` ambra scura. Il rosso
 * non si puo' tenere: un protanope lo vede scurissimo, e su fondo scuro finisce
 * sotto la soglia di contrasto prima ancora di essere confuso con qualcosa. Per
 * lo stesso motivo `attenzione` e' molto piu' chiaro di `male`: la carenza
 * schiarisce l'arancio fin quasi al giallo, e senza quel salto di luce i due
 * tornerebbero un colore solo.
 *
 * **Tritanopia** — la rara, blu-giallo — conserva invece l'asse rosso-verde,
 * ed e' quella su cui le tinte di prima sbagliavano di piu': ci mettevano
 * magenta, arancio e rosso, che un tritanope vede come tre rossi. Qui il verde
 * di `ok` resta verde e il rosso di `male` resta rosso, `attenzione` sale a
 * un'ambra chiara — un tritanope la vede rosata, ma molto piu' chiara del
 * rosso — e `vivo` lascia il blu, che gli scivolerebbe nel verde, per il viola.
 *
 * **Acromatopsia** non e' una confusione fra tinte: e' l'assenza di tinta.
 * Nessuna tavolozza la aggiusta, e infatti qui non si sceglie nessun colore —
 * si scelgono quattro **luminosita'** ben distanti fra loro, sul lato opposto a
 * quella del fondo. Su fondo scuro sono quattro grigi che salgono verso il
 * bianco, su fondo chiaro quattro che scendono verso il nero. E' l'unica cosa
 * che resta leggibile quando la tinta non arriva.
 */
type Aggiustamento = Pick<Colori, 'vivo' | 'vivo-2' | 'ok' | 'attenzione' | 'male'>

const ROSSO_VERDE: Record<Verso, Aggiustamento> = {
  scuro: {
    vivo: '#4c9dfa',
    'vivo-2': '#7cb8ff',
    ok: '#54b6a2',
    attenzione: '#fff494',
    male: '#ce7e05'
  },
  chiaro: {
    vivo: '#2a69c8',
    // Piu' scuro, non piu' chiaro, come nel preset chiaro: e' il vivo *sotto al
    // cursore*, e su un fondo bianco schiarire vuol dire sparire.
    'vivo-2': '#1c4d99',
    ok: '#1d7267',
    attenzione: '#8f6208',
    male: '#652222'
  }
}

const TRITANOPIA: Record<Verso, Aggiustamento> = {
  scuro: {
    vivo: '#907acd',
    'vivo-2': '#b0a0e6',
    ok: '#3ce0a0',
    attenzione: '#ffd675',
    male: '#fa3d50'
  },
  chiaro: {
    vivo: '#7c5aaf',
    'vivo-2': '#5d3f89',
    ok: '#037c54',
    attenzione: '#613d00',
    male: '#ce243b'
  }
}

export const AGGIUSTAMENTI: Record<
  Exclude<Daltonismo, 'nessuno' | 'acromatopsia'>,
  Record<Verso, Aggiustamento>
> = {
  protanopia: ROSSO_VERDE,
  // La stessa tavolozza della protanopia, e non una copia: l'asse che le due
  // carenze conservano e' lo stesso, e due elenchi per lo stesso problema
  // sarebbero due cose da tenere allineate senza motivo.
  deuteranopia: ROSSO_VERDE,
  tritanopia: TRITANOPIA
}

/**
 * I quattro gradini di luminosita' dell'acromatopsia, dal piu' forte in giu'.
 *
 * Il gradino piu' basso non sta dov'e' per gusto: sotto a 0,58 un grigio non
 * arriva a 4,5 di contrasto ne' sul fondo sollevato scuro ne', ribaltato, su
 * quello chiaro — lo 0,5 di prima ne faceva 4,1 e 3,4. I quattro gradini sono
 * quindi tutto lo spazio che resta sopra a quella soglia, diviso in parti
 * uguali: piu' vicini non serve, piu' lontani non ci stanno.
 */
const GRIGI: [keyof Colori, number][] = [
  ['male', 0.99],
  ['attenzione', 0.861],
  ['vivo', 0.723],
  ['ok', 0.585]
]

/** Il vivo al passaggio, fra il gradino di `vivo` e quello sopra. */
const GRIGIO_VIVO_2 = 0.8

function grigio(valore: number): string {
  const canale = Math.round(Math.min(1, Math.max(0, valore)) * 255)
  return `#${canale.toString(16).padStart(2, '0').repeat(3)}`
}

/**
 * Il verso di un tema: non quale preset e', ma quanta luce ha dietro.
 *
 * Una tavolozza scritta da chi usa l'applicazione puo' avere qualunque fondo, e
 * cio' che decide se un accento va schiarito o scurito e' solo quello.
 */
export type Verso = 'scuro' | 'chiaro'

export function versoDi(colori: Colori): Verso {
  const fondo = leggiEsadecimale(colori.fondo)
  return fondo && luminosita(fondo) > 0.5 ? 'chiaro' : 'scuro'
}

function perDaltonismo(colori: Colori, quale: Daltonismo): Colori {
  if (quale === 'nessuno') return colori
  const verso = versoDi(colori)

  if (quale === 'acromatopsia') {
    const fuori = { ...colori }
    for (const [chiave, livello] of GRIGI) {
      // Su fondo chiaro i quattro gradini si ribaltano: il piu' "forte" e' il
      // piu' scuro, perche' e' quello che stacca di piu' da cio' che ha dietro.
      fuori[chiave] = grigio(verso === 'chiaro' ? 1 - livello : livello)
    }
    fuori['vivo-2'] = grigio(verso === 'chiaro' ? 1 - GRIGIO_VIVO_2 : GRIGIO_VIVO_2)
    return fuori
  }

  return { ...colori, ...AGGIUSTAMENTI[quale][verso] }
}

/**
 * La saturazione e il gamma, applicati a un colore solo.
 *
 * Due conti in fila e nessun filtro CSS sulla radice, ed e' una scelta che va
 * detta: `filter` su `<html>` sarebbe una riga sola, ma un elemento filtrato
 * diventa il blocco di contenimento di tutto cio' che ha dentro, e in
 * quest'app dentro ci sono le finestre `fixed` — la domanda del permesso, i
 * menu, gli avvisi. Si sposterebbero tutte. E un filtro laverebbe anche i
 * video: le facce e gli schermi condivisi non sono il tema, e nessuno ha
 * chiesto di ritoccarli.
 *
 * La saturazione e' la stessa matrice di `saturate()` — si tiene ferma la
 * luminosita' e si allontana il colore dal suo grigio — cosi' caricare le
 * tinte non sfonda i contrasti. Il gamma e' quello vero, l'esponente: sopra a
 * 100 solleva i mezzitoni e lascia stare il nero e il bianco, che e'
 * esattamente cio' che serve quando un fondo scuro sparisce nel riflesso.
 */
export function correggiColore(esa: string, { saturazione, gamma }: Correzione): string {
  const rgb = leggiEsadecimale(esa)
  if (!rgb) return esa

  const s = Math.max(0, saturazione) / 100
  const luce = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b
  const esponente = 100 / Math.max(1, gamma)

  const canale = (v: number): number => {
    const carico = luce + (v - luce) * s
    const fra = Math.min(255, Math.max(0, carico)) / 255
    return 255 * fra ** esponente
  }

  return esadecimale({ r: canale(rgb.r), g: canale(rgb.g), b: canale(rgb.b) })
}

/** Le due manopole su tutta la tavolozza. Neutre, la tavolozza esce com'era. */
export function correggi(colori: Colori, quale: Correzione): Colori {
  if (quale.saturazione === 100 && quale.gamma === 100) return colori
  const fuori = { ...colori }
  for (const chiave of CHIAVI) fuori[chiave] = correggiColore(colori[chiave], quale)
  return fuori
}

/**
 * La tavolozza come la si vedrebbe scegliendo *questo* aggiustamento.
 *
 * Serve alle anteprime nelle impostazioni, che devono mostrare tutti i casi
 * insieme e non possono quindi leggerli dalle variabili del documento: li'
 * c'e' solo quello acceso. Sta qui e non li' perche' due elenchi degli stessi
 * dodici valori divergono al primo ritocco, e a divergere sarebbe proprio
 * l'anteprima su cui qualcuno sceglie — e perche' e' la stessa catena che
 * dipinge davvero, presa un passo prima del documento.
 */
export function paletteVista(
  tema: Tema | undefined | null,
  quale: Daltonismo,
  aggiusta: Correzione = CORREZIONE_NEUTRA
): Colori {
  return correggi(perDaltonismo(coloriDi(tema), quale), aggiusta)
}

/** Applica un tema e ne lascia la copia per la prossima apertura. */
export function applicaTema(tema: Tema | undefined | null): void {
  const colori = coloriDi(tema)
  applicaColori(colori)
  try {
    localStorage.setItem(CHIAVE_COPIA, JSON.stringify(colori))
  } catch {
    // Spazio finito, o `localStorage` negato in una finestra privata: si perde
    // solo l'anticipazione all'avvio, e il tema vero arriva un istante dopo.
  }
}

/**
 * Il tema di ieri, rimesso su prima del primo disegno.
 *
 * Si chiama da `main.tsx`, fuori da React e prima di `createRoot`.
 */
export function applicaTemaSalvato(): void {
  try {
    const letto = localStorage.getItem(CHIAVE_COPIA)
    if (!letto) return
    const colori = JSON.parse(letto) as Partial<Colori>
    // Solo se ci sono tutti e dodici e sono tutti leggibili: mezza copia
    // dipingerebbe un'app meta' di un tema e meta' dell'altro.
    if (CHIAVI.some((c) => !colori[c] || !leggiEsadecimale(colori[c]!))) return
    applicaColori(colori as Colori)
  } catch {
    // Una copia rotta non deve impedire l'avvio: si parte dai colori di serie.
  }
}
