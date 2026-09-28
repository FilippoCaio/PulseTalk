/**
 * Dove guardano i personaggi: verso chi sta parlando, se e' in vista.
 *
 * ## Perche' e' una cosa locale, e non puo' essere altro
 *
 * La griglia la dispone il client: chi ha la striscia a destra e chi ce l'ha
 * sotto vedono la stessa stanza in due geometrie diverse. Quindi «guarda verso
 * Sara» non e' una direzione che si possa calcolare una volta e mandare in
 * giro — e' una direzione diversa su ogni schermo, e su ognuno e' quella
 * giusta. Il conto si fa dove si disegna, e non viaggia niente.
 *
 * Vuol dire anche che «cosa sta facendo il mio personaggio» non ha una
 * risposta sola. E' una conseguenza voluta: l'alternativa sarebbe far decidere
 * a qualcun altro dove guardano i miei occhi sul mio schermo.
 *
 * ## Chi conta come bersaglio
 *
 * Ogni riquadro di persona si annuncia qui, anche chi ha la camera accesa: si
 * guarda verso una persona che parla, non verso un disegno. Chi e' fuori dalla
 * vista invece non conta - se non lo vedo, non ho motivo di guardarlo - e
 * nemmeno se stessi: nessuno si gira verso di se'.
 *
 * ## Perche' un registro e non uno stato di React
 *
 * Le posizioni si leggono dal documento, e leggerle costa un calcolo del
 * layout: farlo per ogni riquadro dentro al suo disegno vorrebbe dire N letture
 * intercalate a N scritture, che e' il modo piu' caro di fare questa cosa. Qui
 * si leggono tutte insieme, quattro volte al secondo, e i personaggi trovano il
 * risultato gia' pronto.
 */

export interface Verso {
  x: number
  y: number
}

/** Guardare dritto davanti a se'. */
const FERMO: Verso = { x: 0, y: 0 }

/**
 * Ogni quanto si rileggono le posizioni.
 *
 * Non sessanta volte al secondo: uno sguardo ha motivo di cambiare quando
 * qualcuno apre bocca o quando la griglia si muove, e nessuna delle due cose
 * succede a ogni fotogramma. Fra un conto e l'altro le pupille ci arrivano
 * scivolando, che e' anche piu' giusto di uno scatto.
 */
const PASSO_MS = 250

/** Sotto questa misura un riquadro non e' un riquadro: e' un residuo. */
const MINIMO_PX = 8

const riquadri = new Map<string, HTMLElement>()
const parlano = new Set<string>()
const versi = new Map<string, Verso>()
let giro: number | null = null

/**
 * I due che stanno sussurrando, se ce ne sono: si guardano fra loro.
 *
 * Vince su tutto il resto, ed e' l'unica cosa che lo fa. Chi sta parlando in
 * un orecchio a qualcuno **guarda quel qualcuno**, non chi ha la parola nella
 * stanza: e' il gesto che rende leggibile a colpo d'occhio cosa sta
 * succedendo, senza scrivere niente da nessuna parte.
 *
 * E vale anche su se stessi, che e' l'altra eccezione: la regola dice «nessuno
 * si gira verso di se'» e «mentre parlo io guardo dritto», ma qui il proprio
 * personaggio deve girarsi verso l'altro come si gira il collo verso chi ti
 * sta accanto.
 *
 * Lo sa solo chi sussurra. L'invito e' un messaggio diretto fra i due (vedi
 * `usaSussurro.ts`), quindi sugli schermi degli altri questi due non si
 * guardano affatto: continuano a fare quello che facevano prima. Che e'
 * esattamente cio' che deve succedere — un sussurro che si vede da fuori non
 * e' un sussurro.
 */
let coppia: [string, string] | null = null

/** I due che si sussurrano, o `null` per nessuno. */
export function sussurrano(a: string | null, b: string | null): void {
  const nuova: [string, string] | null = a && b ? [a, b] : null
  const uguale =
    (nuova === null && coppia === null) ||
    (nuova !== null && coppia !== null && nuova[0] === coppia[0] && nuova[1] === coppia[1])
  if (uguale) return
  coppia = nuova
  // Subito, senza aspettare il giro: e' il momento in cui gli sguardi cambiano.
  calcola()
}

function calcola(): void {
  const larghezza = window.innerWidth
  const altezza = window.innerHeight

  // Prima tutte le letture, poi tutti i conti: mescolarle costringerebbe il
  // browser a ricalcolare il layout a ogni giro.
  const centri = new Map<string, Verso>()
  for (const [identita, elemento] of riquadri) {
    const r = elemento.getBoundingClientRect()
    if (r.width < MINIMO_PX || r.height < MINIMO_PX) continue
    if (r.bottom < 0 || r.top > altezza || r.right < 0 || r.left > larghezza) continue
    centri.set(identita, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }

  for (const identita of riquadri.keys()) {
    const mio = centri.get(identita)
    if (!mio) {
      versi.set(identita, FERMO)
      continue
    }

    // Chi sussurra guarda il suo, e non gli importa di chi ha la parola.
    const altro =
      coppia === null
        ? null
        : coppia[0] === identita
          ? coppia[1]
          : coppia[1] === identita
            ? coppia[0]
            : null
    if (altro) {
      const suo = centri.get(altro)
      if (suo) {
        versi.set(identita, verso(mio, suo))
        continue
      }
    }

    // Mentre parlo io: dritto davanti.
    if (parlano.has(identita)) {
      versi.set(identita, FERMO)
      continue
    }

    let vicino: Verso | null = null
    let distanza = Infinity
    for (const [altro, suo] of centri) {
      if (altro === identita || !parlano.has(altro)) continue
      const quanto = Math.hypot(suo.x - mio.x, suo.y - mio.y)
      if (quanto < distanza) {
        distanza = quanto
        vicino = suo
      }
    }

    if (!vicino) {
      versi.set(identita, FERMO)
      continue
    }

    versi.set(identita, verso(mio, vicino))
  }
}

/** Da qui a li', normalizzato: la direzione e basta, senza la distanza. */
function verso(da: Verso, a: Verso): Verso {
  const dx = a.x - da.x
  const dy = a.y - da.y
  const lunghezza = Math.hypot(dx, dy) || 1
  return { x: dx / lunghezza, y: dy / lunghezza }
}

function accendi(): void {
  if (giro !== null) return
  giro = window.setInterval(calcola, PASSO_MS)
}

function spegni(): void {
  if (giro === null || riquadri.size > 0) return
  window.clearInterval(giro)
  giro = null
}

/**
 * Questo riquadro esiste e sta qui. Torna la funzione per dimenticarlo.
 *
 * Da chiamare su ogni riquadro di **persona**, non solo su quelli col
 * personaggio: chi ha la camera accesa e parla e' un bersaglio come gli altri.
 */
export function registraRiquadro(identita: string, elemento: HTMLElement): () => void {
  riquadri.set(identita, elemento)
  accendi()
  calcola()
  return () => {
    // Solo se e' ancora il suo: due riquadri della stessa persona che si
    // scambiano il posto — succede passando in primo piano — altrimenti il
    // primo a smontare cancellerebbe la registrazione del secondo.
    if (riquadri.get(identita) !== elemento) return
    riquadri.delete(identita)
    versi.delete(identita)
    // Chi se n'e' andato smette anche di parlare. Senza questa riga un nome
    // resterebbe nell'insieme per tutta la sera: non farebbe danni — un
    // fantasma non ha un centro, quindi nessuno lo guarda — ma sarebbe un
    // insieme che cresce e non cala mai.
    parlano.delete(identita)
    spegni()
  }
}

/** Se questa persona sta parlando adesso. */
export function diceCheParla(identita: string, parla: boolean): void {
  const prima = parlano.has(identita)
  if (prima === parla) return
  if (parla) parlano.add(identita)
  else parlano.delete(identita)
  // Subito, senza aspettare il giro: e' il momento in cui lo sguardo cambia.
  calcola()
}

/** Da che parte guardare, gia' normalizzato. Da leggere dentro a un rAF. */
export function versoDi(identita: string): Verso {
  return versi.get(identita) ?? FERMO
}
