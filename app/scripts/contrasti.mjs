/**
 * Misura le tavolozze del daltonismo, invece di guardarle.
 *
 * ## Perche' serve uno script
 *
 * I colori che `lib/tema.ts` sostituisce quando qualcuno accende un aiuto per
 * il daltonismo non si possono scegliere a occhio: l'occhio che li sceglie e'
 * quello che quel problema non ce l'ha. Guardandoli si vedono quattro tinte
 * diverse e si e' contenti; a chi le usa ne arrivano due, e nessuno se ne
 * accorge finche' non lo dice.
 *
 * Questo script fa le due domande che contano, per ogni tinta e per ogni fondo
 * di ogni preset:
 *
 * 1. **Si legge?** Il rapporto di contrasto WCAG 2.1 deve stare sopra a 4,5,
 *    perche' questi colori sono testo — `text-male` dipinge la parola "Esci".
 * 2. **Si distingue dalle altre?** La distanza CIEDE2000 fra ogni coppia,
 *    misurata *dopo* aver simulato la carenza. Due colori diversi che la
 *    carenza porta nello stesso punto sono un colore solo, e il contrasto non
 *    se ne accorge.
 *
 * La simulazione e' quella di Brettel, Vienot e Mollon (1997), con le matrici
 * precalcolate per sRGB di libDaltonLens. E' lo stesso modello che usano gli
 * strumenti seri, e per la tritanopia e' l'unico che valga: l'approssimazione
 * di Vienot 1999, piu' diffusa perche' piu' corta, sul terzo asse sbaglia.
 *
 * ## Come si usa
 *
 *     node scripts/contrasti.mjs
 *
 * Stampa una riga per tavolozza e torna 1 se qualcosa e' sotto soglia. I valori
 * li legge da `renderer/src/lib/tema.ts` e da `shared/tema.ts`, cosi' non c'e'
 * una seconda copia da tenere allineata: se qualcuno ritocca un esadecimale la',
 * la prossima passata lo misura.
 *
 * ## Le soglie, e perche' quelle
 *
 * `CONTRASTO_MINIMO` e' 4,5 perche' e' la soglia AA per il testo normale.
 *
 * `DISTANZA_MINIMA` e' 20, e non e' una soglia di legge: non ne esistono. E'
 * scelta guardando la tavolozza di Okabe-Ito, quella che si cita ovunque come
 * riferimento sicuro, che sulle sue coppie piu' vicine sta fra 10 e 12. Venti
 * e' il doppio, e a schermo vuol dire due colori che nessuno scambia.
 *
 * L'acromatopsia non entra in questa misura, ed e' giusto: senza tinta restano
 * quattro grigi, la distanza fra due grigi e' solo la differenza di luce, e
 * sopra alla soglia di contrasto ce ne sta poca. Li si controlla solo il
 * contrasto.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const QUI = path.dirname(fileURLToPath(import.meta.url))
const SORGENTI = {
  tema: path.join(QUI, '../src/renderer/src/lib/tema.ts'),
  preset: path.join(QUI, '../src/shared/tema.ts')
}

const CONTRASTO_MINIMO = 4.5
const DISTANZA_MINIMA = 20

// -- sRGB, luce, Lab ----------------------------------------------------------

function daEsadecimale(testo) {
  const pulito = testo.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(pulito.slice(i, i + 2), 16) / 255)
}

function aEsadecimale(canali) {
  return (
    '#' +
    canali
      .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0'))
      .join('')
  )
}

const aLineare = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
const daLineare = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)

/** Il rapporto di contrasto WCAG 2.1, da 1 a 21. */
function contrasto(a, b) {
  const luce = (esa) => {
    const [r, g, bl] = daEsadecimale(esa).map(aLineare)
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const x = luce(a)
  const y = luce(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

function lab(esa) {
  const [r, g, b] = daEsadecimale(esa).map(aLineare)
  const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const Z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29)
  const [fx, fy, fz] = [f(X), f(Y), f(Z)]
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** La distanza percettiva CIEDE2000: quanto due colori sono due colori. */
function distanza(esaA, esaB) {
  const [L1, a1, b1] = lab(esaA)
  const [L2, a2, b2] = lab(esaB)
  const rad = Math.PI / 180
  const gra = 180 / Math.PI
  const C1 = Math.hypot(a1, b1)
  const C2 = Math.hypot(a2, b2)
  const Cm = (C1 + C2) / 2
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cm, 7) / (Math.pow(Cm, 7) + Math.pow(25, 7))))
  const ap1 = (1 + G) * a1
  const ap2 = (1 + G) * a2
  const Cp1 = Math.hypot(ap1, b1)
  const Cp2 = Math.hypot(ap2, b2)
  const angolo = (b, ap) => (b === 0 && ap === 0 ? 0 : (Math.atan2(b, ap) * gra + 360) % 360)
  const h1 = angolo(b1, ap1)
  const h2 = angolo(b2, ap2)
  const dL = L2 - L1
  const dC = Cp2 - Cp1
  let dh = 0
  if (Cp1 * Cp2 !== 0) {
    dh = h2 - h1
    if (dh > 180) dh -= 360
    else if (dh < -180) dh += 360
  }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh * rad) / 2)
  const Lm = (L1 + L2) / 2
  const Cpm = (Cp1 + Cp2) / 2
  let Hm = h1 + h2
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(h1 - h2) > 180) Hm += h1 + h2 < 360 ? 360 : -360
    Hm /= 2
  }
  const T =
    1 -
    0.17 * Math.cos((Hm - 30) * rad) +
    0.24 * Math.cos(2 * Hm * rad) +
    0.32 * Math.cos((3 * Hm + 6) * rad) -
    0.2 * Math.cos((4 * Hm - 63) * rad)
  const dTeta = 30 * Math.exp(-Math.pow((Hm - 275) / 25, 2))
  const Rc = 2 * Math.sqrt(Math.pow(Cpm, 7) / (Math.pow(Cpm, 7) + Math.pow(25, 7)))
  const Sl = 1 + (0.015 * Math.pow(Lm - 50, 2)) / Math.sqrt(20 + Math.pow(Lm - 50, 2))
  const Sc = 1 + 0.045 * Cpm
  const Sh = 1 + 0.015 * Cpm * T
  const Rt = -Math.sin(2 * dTeta * rad) * Rc
  return Math.sqrt(
    Math.pow(dL / Sl, 2) +
      Math.pow(dC / Sc, 2) +
      Math.pow(dH / Sh, 2) +
      Rt * (dC / Sc) * (dH / Sh)
  )
}

// -- la simulazione -----------------------------------------------------------

/**
 * Brettel, Vienot e Mollon 1997, con le matrici precalcolate di libDaltonLens.
 *
 * Il piano di confusione di ogni carenza e' spezzato in due mezzi piani, e la
 * normale dice da che parte cade un colore: e' quella la ragione delle due
 * matrici per tipo, e saltarla e' l'errore che rende sbagliata la tritanopia
 * nelle simulazioni piu' corte.
 */
const CARENZE = {
  protanopia: {
    uno: [0.1451, 1.20165, -0.34675, 0.10447, 0.85316, 0.04237, 0.00429, -0.00603, 1.00174],
    due: [0.14115, 1.16782, -0.30897, 0.10495, 0.8573, 0.03776, 0.00431, -0.00586, 1.00155],
    normale: [0.00048, 0.00393, -0.00441]
  },
  deuteranopia: {
    uno: [0.36198, 0.86755, -0.22953, 0.26099, 0.64512, 0.09389, -0.01975, 0.02686, 0.99289],
    due: [0.37009, 0.8854, -0.25549, 0.25889, 0.63481, 0.1063, -0.0178, 0.02785, 0.98996],
    normale: [-0.00281, -0.00611, 0.00892]
  },
  tritanopia: {
    uno: [1.01354, 0.14268, -0.15622, -0.01181, 0.87561, 0.13619, 0.07707, 0.81208, 0.11085],
    due: [0.93337, 0.19999, -0.13336, 0.05809, 0.82565, 0.11626, -0.37923, 1.13825, 0.24098],
    normale: [0.0396, -0.02831, -0.01129]
  }
}

function simula(esa, carenza) {
  const c = CARENZE[carenza]
  if (!c) return esa
  const lin = daEsadecimale(esa).map(aLineare)
  const dalla = lin[0] * c.normale[0] + lin[1] * c.normale[1] + lin[2] * c.normale[2]
  const m = dalla >= 0 ? c.uno : c.due
  const fuori = [0, 1, 2].map((r) => m[r * 3] * lin[0] + m[r * 3 + 1] * lin[1] + m[r * 3 + 2] * lin[2])
  return aEsadecimale(fuori.map(daLineare))
}

// -- i valori, letti dal codice -----------------------------------------------

const CODICE = {
  tema: fs.readFileSync(SORGENTI.tema, 'utf8'),
  preset: fs.readFileSync(SORGENTI.preset, 'utf8')
}

/** I dodici colori di un preset, dal suo blocco in `shared/tema.ts`. */
function preset(nome) {
  const inizio = CODICE.preset.indexOf(`\n  ${nome}: {`)
  if (inizio < 0) throw new Error(`preset ${nome} non trovato in shared/tema.ts`)
  const pezzo = CODICE.preset.slice(inizio, CODICE.preset.indexOf('\n  }', inizio))
  return Object.fromEntries(
    [...pezzo.matchAll(/'?([a-z-]+(?:-\d)?)'?: '(#[0-9a-fA-F]{6})'/g)].map((m) => [m[1], m[2].toLowerCase()])
  )
}

/** Le due tavolozze — scuro e chiaro — di un aggiustamento in `lib/tema.ts`. */
function aggiustamento(nome) {
  const inizio = CODICE.tema.indexOf(`const ${nome}: Record<Verso, Aggiustamento> = {`)
  if (inizio < 0) throw new Error(`aggiustamento ${nome} non trovato in lib/tema.ts`)
  const pezzo = CODICE.tema.slice(inizio, CODICE.tema.indexOf('\n}\n', inizio))
  const fuori = {}
  for (const verso of ['scuro', 'chiaro']) {
    const da = pezzo.indexOf(`  ${verso}: {`)
    const blocco = pezzo.slice(da, pezzo.indexOf('\n  }', da))
    fuori[verso] = Object.fromEntries(
      [...blocco.matchAll(/'?([a-z-]+(?:-\d)?)'?: '(#[0-9a-fA-F]{6})'/g)].map((m) => [m[1], m[2].toLowerCase()])
    )
  }
  return fuori
}

/** I quattro gradini dell'acromatopsia, piu' il vivo al passaggio. */
function grigi() {
  const inizio = CODICE.tema.indexOf('const GRIGI:')
  const pezzo = CODICE.tema.slice(inizio, CODICE.tema.indexOf('\n]', inizio))
  const livelli = Object.fromEntries(
    [...pezzo.matchAll(/\['([a-z-]+(?:-\d)?)', ([\d.]+)\]/g)].map((m) => [m[1], Number(m[2])])
  )
  livelli['vivo-2'] = Number(CODICE.tema.match(/const GRIGIO_VIVO_2 = ([\d.]+)/)[1])
  return livelli
}

// -- la misura ----------------------------------------------------------------

const PRESET = { pulse: preset('pulse'), scuro: preset('scuro'), chiaro: preset('chiaro') }
const FONDI = ['fondo', 'fondo-2', 'fondo-3']
const SENSO = ['vivo', 'ok', 'attenzione', 'male']
const grigio = (livello) =>
  '#' + Math.round(Math.min(1, Math.max(0, livello)) * 255).toString(16).padStart(2, '0').repeat(3)

/** I preset di un verso, perche' una tavolozza va provata su tutti i suoi fondi. */
function presetDelVerso(verso) {
  return verso === 'chiaro' ? { chiaro: PRESET.chiaro } : { pulse: PRESET.pulse, scuro: PRESET.scuro }
}

function misura(nome, tinte, verso, carenze) {
  const casi = [...carenze, null]
  let peggiorContrasto = { valore: Infinity, dove: '' }
  let peggiorDistanza = { valore: Infinity, dove: '' }

  for (const [nomePreset, base] of Object.entries(presetDelVerso(verso))) {
    for (const carenza of casi) {
      const vista = (esa) => (carenza ? simula(esa, carenza) : esa)
      for (const [chiave, tinta] of Object.entries(tinte))
        for (const fondo of FONDI) {
          const valore = contrasto(vista(tinta), vista(base[fondo]))
          if (valore < peggiorContrasto.valore)
            peggiorContrasto = { valore, dove: `${chiave} su ${fondo} di ${nomePreset}${carenza ? ', ' + carenza : ''}` }
        }
    }
  }
  for (const carenza of casi) {
    const vista = (esa) => (carenza ? simula(esa, carenza) : esa)
    for (let i = 0; i < SENSO.length; i++)
      for (let j = i + 1; j < SENSO.length; j++) {
        const valore = distanza(vista(tinte[SENSO[i]]), vista(tinte[SENSO[j]]))
        if (valore < peggiorDistanza.valore)
          peggiorDistanza = { valore, dove: `${SENSO[i]}/${SENSO[j]}${carenza ? ', ' + carenza : ''}` }
      }
  }

  // I grigi dell'acromatopsia non hanno una tinta da confondere: la loro
  // distanza e' solo differenza di luce, e sopra alla soglia di contrasto non
  // ce n'e' abbastanza per venti. Li si misura solo il contrasto.
  const guardaDistanza = carenze.length > 0
  const rotto =
    peggiorContrasto.valore < CONTRASTO_MINIMO ||
    (guardaDistanza && peggiorDistanza.valore < DISTANZA_MINIMA)

  console.log(
    `${rotto ? 'NO ' : 'si '} ${nome.padEnd(24)} contrasto ${peggiorContrasto.valore.toFixed(2)} (${peggiorContrasto.dove})`
  )
  console.log(
    `     ${''.padEnd(24)} distanza  ${peggiorDistanza.valore.toFixed(1)} (${peggiorDistanza.dove})${guardaDistanza ? '' : ' — non conta, sono grigi'}`
  )
  return rotto
}

const ROSSO_VERDE = aggiustamento('ROSSO_VERDE')
const TRITANOPIA = aggiustamento('TRITANOPIA')
const LIVELLI = grigi()

const acromatopsia = (verso) =>
  Object.fromEntries(
    Object.entries(LIVELLI).map(([chiave, livello]) => [
      chiave,
      grigio(verso === 'chiaro' ? 1 - livello : livello)
    ])
  )

let rotti = 0
console.log(`soglie: contrasto ${CONTRASTO_MINIMO}, distanza ${DISTANZA_MINIMA}\n`)
for (const verso of ['scuro', 'chiaro']) {
  rotti += misura(`protanopia ${verso}`, ROSSO_VERDE[verso], verso, ['protanopia'])
  rotti += misura(`deuteranopia ${verso}`, ROSSO_VERDE[verso], verso, ['deuteranopia'])
  rotti += misura(`tritanopia ${verso}`, TRITANOPIA[verso], verso, ['tritanopia'])
  rotti += misura(`acromatopsia ${verso}`, acromatopsia(verso), verso, [])
}

console.log(
  rotti === 0
    ? '\nTutte le tavolozze stanno sopra le soglie.'
    : `\n${rotti} tavolozze sotto soglia.`
)
process.exit(rotti === 0 ? 0 : 1)
