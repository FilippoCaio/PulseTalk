import type { CartellaSpazi, Spazio } from '@shared/tipi'
import { frase } from './usaLingua'

/**
 * Le cartelle della barra: i conti, senza niente che disegni.
 *
 * Sta a parte da `BarraSpazi.tsx` perche' e' l'unica parte di questa faccenda
 * che si puo' sbagliare in silenzio. Trascinare un'icona sopra un'altra sembra
 * un gesto, ma sotto e' una lista che si riordina, uno spazio che deve
 * sparire da dove stava prima, e una cartella che puo' restare con un solo
 * membro dentro — cioe' non piu' una cartella. Qui sono funzioni pure che
 * prendono l'elenco di prima e tornano quello di dopo.
 *
 * ## La regola che tiene su tutto: una cartella ha almeno due spazi
 *
 * Con uno solo non raccoglie niente — e' un'icona dentro a un'icona, con due
 * clic invece di uno per arrivare allo stesso posto. Quindi si scioglie da
 * sola, e nessuno deve ricordarsi di farlo: succede tirandone fuori il
 * penultimo, e succede anche quando uno spazio dentro alla cartella smette di
 * esistere perche' se ne e' usciti da un altro computer.
 */

/** I colori fra cui si sceglie il fondo di una cartella aperta. */
export const COLORI_CARTELLA = [
  '#4f9cf9',
  '#7b5cff',
  '#e0479e',
  '#f4525a',
  '#f5a524',
  '#3ecf8e',
  '#00b8d4',
  '#8a93a8'
]

/** Come si chiama una cartella a cui non e' stato dato un nome. */
export const NOME_PREDEFINITO = frase('Folder')

/** Una riga della barra: uno spazio da solo, o una cartella con dentro i suoi. */
export type Elemento =
  | { tipo: 'spazio'; spazio: Spazio }
  | { tipo: 'cartella'; cartella: CartellaSpazi; spazi: Spazio[] }

function id(): string {
  // Nessuna libreria e nessun `crypto.randomUUID` — che nelle WebView vecchie
  // non c'e': serve solo un valore che non ricapiti, e il tempo piu' un caso
  // bastano per una lista che arriva a una decina di righe.
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

/**
 * Toglie dalle cartelle cio' che non esiste piu', e scioglie quelle rimaste
 * troppo vuote.
 *
 * Si chiama **prima di disegnare**, a ogni giro, e non solo quando qualcosa
 * cambia: l'elenco degli spazi arriva dal server e puo' essere diverso da
 * quello di ieri per ragioni che non passano da questa barra — si e' usciti da
 * uno spazio dal telefono, un admin ne ha chiuso uno. Una cartella che
 * contiene un numero morto disegnerebbe un buco.
 */
export function ripulisci(cartelle: CartellaSpazi[], spazi: Spazio[]): CartellaSpazi[] {
  const vivi = new Set(spazi.map((s) => s.id))
  const visti = new Set<number>()

  return cartelle
    .map((cartella) => ({
      ...cartella,
      // Anche i doppioni se ne vanno: uno spazio sta in una cartella sola, e
      // due copie vorrebbero dire la stessa icona disegnata in due posti.
      spazi: cartella.spazi.filter((quale) => {
        if (!vivi.has(quale) || visti.has(quale)) return false
        visti.add(quale)
        return true
      })
    }))
    .filter((cartella) => cartella.spazi.length >= 2)
}

/**
 * L'ordine in cui la barra disegna le cose.
 *
 * Una cartella prende il posto del **suo primo spazio** nell'elenco che arriva
 * dal server: cosi' raccogliere due icone non fa saltare la barra: la cartella
 * nasce dove stava la prima delle due, e tutto il resto non si muove. Ordinare
 * le cartelle a parte — tutte in testa, o tutte in coda — avrebbe fatto
 * ballare l'intera fila a ogni trascinamento.
 */
export function disponi(spazi: Spazio[], cartelle: CartellaSpazi[]): Elemento[] {
  const pulite = ripulisci(cartelle, spazi)
  const doveSta = new Map<number, CartellaSpazi>()
  for (const cartella of pulite) {
    for (const quale of cartella.spazi) doveSta.set(quale, cartella)
  }

  const fuori: Elemento[] = []
  const gia = new Set<string>()

  for (const spazio of spazi) {
    const cartella = doveSta.get(spazio.id)
    if (!cartella) {
      fuori.push({ tipo: 'spazio', spazio })
      continue
    }
    if (gia.has(cartella.id)) continue
    gia.add(cartella.id)
    fuori.push({
      tipo: 'cartella',
      cartella,
      // Nell'ordine della cartella e non in quello del server: dentro a una
      // cartella l'ordine lo ha deciso chi ci ha messo le cose dentro.
      spazi: cartella.spazi
        .map((quale) => spazi.find((s) => s.id === quale))
        .filter((s): s is Spazio => Boolean(s))
    })
  }

  return fuori
}

/** In quale cartella sta questo spazio, se ci sta. */
export function cartellaDi(cartelle: CartellaSpazi[], spazio: number): CartellaSpazi | null {
  return cartelle.find((c) => c.spazi.includes(spazio)) ?? null
}

/** Toglie uno spazio da ogni cartella. Chi resta con meno di due si scioglie. */
function estrai(cartelle: CartellaSpazi[], spazio: number): CartellaSpazi[] {
  return cartelle
    .map((c) => ({ ...c, spazi: c.spazi.filter((q) => q !== spazio) }))
    .filter((c) => c.spazi.length >= 2)
}

/**
 * Trascinato `mosso` sopra `fermo`: nasce una cartella con dentro tutti e due.
 *
 * Se `fermo` sta gia' in una cartella, `mosso` la raggiunge invece di crearne
 * una seconda: sarebbe l'unico modo di ottenere una cartella dentro a una
 * cartella, e due livelli di annidamento in una barra alta sessantaquattro
 * pixel non si disegnano.
 *
 * Un colore a caso e nessun nome, e vanno insieme. Il nome vero lo si mette
 * quando serve — spesso non serve, perche' le icone dentro si riconoscono da
 * sole — mentre un colore serve subito: e' l'unica cosa che distingue due
 * cartelle chiuse una accanto all'altra.
 */
export function unisci(
  cartelle: CartellaSpazi[],
  mosso: number,
  fermo: number
): CartellaSpazi[] {
  if (mosso === fermo) return cartelle

  const destinazione = cartellaDi(cartelle, fermo)
  const senzaIlMosso = estrai(cartelle, mosso)

  if (destinazione) {
    // La cartella puo' essersi sciolta togliendo il mosso — succede quando i
    // due stavano gia' insieme in una cartella da due. In quel caso non c'e'
    // piu' niente in cui entrare, e il gesto non ha fatto nulla.
    const ancora = senzaIlMosso.find((c) => c.id === destinazione.id)
    if (!ancora) return cartelle
    return senzaIlMosso.map((c) =>
      c.id === destinazione.id ? { ...c, spazi: [...c.spazi, mosso] } : c
    )
  }

  return [
    ...senzaIlMosso,
    {
      id: id(),
      nome: '',
      colore: COLORI_CARTELLA[Math.floor(Math.random() * COLORI_CARTELLA.length)],
      spazi: [fermo, mosso],
      aperta: true
    }
  ]
}

/** Aggiunge uno spazio a una cartella per nome, trascinandocelo sopra. */
export function metti(
  cartelle: CartellaSpazi[],
  cartella: string,
  spazio: number
): CartellaSpazi[] {
  const senza = estrai(cartelle, spazio)
  const ancora = senza.find((c) => c.id === cartella)
  if (!ancora) return cartelle
  return senza.map((c) => (c.id === cartella ? { ...c, spazi: [...c.spazi, spazio] } : c))
}

/** Cambia qualcosa di una cartella: il nome, il colore, se e' aperta. */
export function ritocca(
  cartelle: CartellaSpazi[],
  cartella: string,
  modifiche: Partial<Pick<CartellaSpazi, 'nome' | 'colore' | 'aperta'>>
): CartellaSpazi[] {
  return cartelle.map((c) => (c.id === cartella ? { ...c, ...modifiche } : c))
}

/**
 * Scioglie la cartella: gli spazi tornano nella fila, da soli.
 *
 * Niente conferma, e non e' una svista: non si perde niente. Gli spazi restano
 * tutti dov'erano, e rifare la cartella costa un trascinamento — che e' meno
 * di quanto costerebbe leggere una finestra che chiede «sei sicuro?» ogni
 * volta.
 */
export function sciogli(cartelle: CartellaSpazi[], cartella: string): CartellaSpazi[] {
  return cartelle.filter((c) => c.id !== cartella)
}
