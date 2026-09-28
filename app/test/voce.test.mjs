import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

// Compila solo i moduli puri, senza Electron, microfono o DOM.
const compiled = await build({
  stdin: {
    contents: `export * from './src/renderer/src/lib/bocche';
      export * from './src/renderer/src/lib/vociAttive';
      export * from './src/renderer/src/lib/spettroVoce';
      export * from './src/renderer/src/lib/taraturaVoce';`,
    resolveDir: fileURLToPath(new URL('..', import.meta.url))
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
  // Gli alias `@shared/*` stanno nei `paths` del tsconfig del renderer.
  tsconfig: fileURLToPath(new URL('../tsconfig.web.json', import.meta.url))
})
const voce = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))
const { ASSI, SUONI_DI_SERIE, BOCCA_ZITTA, boccaDaRapporti, boccaDaMisura,
  rapportiDaSpettro, taraSuono, preparaPresa, verificaTaratura, tabella,
  tarataDaVecchio, configuraAnalizzatoreVoce, DB_MINIMO, DB_MASSIMO } = voce
const rapporti = (impronta, spettro) => ({ ...Object.fromEntries(ASSI.map((a, i) => [a, impronta[i]])), spettro })
const curva = (indice) => Array.from({ length: 16 }, (_, i) => 0.1 + 0.8 * Math.exp(-(((i - indice) / 1.4) ** 2)))

test('i campioni non misurabili non diventano energia nelle bande larghe', () => {
  const r = rapportiDaSpettro(new Uint8Array(1024), 48000 / 2048)
  assert.equal(r.sibilanza, 0)
  assert.equal(r.nasalita, 0)
  assert.ok(r.spettro.every((x) => x === 0))
})

test('analizzatori con scala e risoluzione identiche e spazio per i picchi forti', () => {
  const nodo = {}
  configuraAnalizzatoreVoce(nodo)
  assert.deepEqual(nodo, { fftSize: 2048, minDecibels: -100, maxDecibels: -10, smoothingTimeConstant: 0 })
})

test('la mediana fra due prese non ruba una vocale mai pronunciata', () => {
  const [u, o] = SUONI_DI_SERIE
  const suoni = [
    { ...u, impronta: [0.5, 0.5, 0.1, 0.1], prese: [[0.1, 0.1, 0.1, 0.1], [0.9, 0.9, 0.1, 0.1]] },
    { ...o, impronta: [0.51, 0.51, 0.1, 0.1] }
  ]
  assert.equal(boccaDaRapporti(rapporti([0.5, 0.5, 0.1, 0.1]), suoni).chiave, 'o')
})

test('una taratura dispersa non allarga il bersaglio sopra una lettera più vicina', () => {
  const [u, o] = SUONI_DI_SERIE
  const suoni = [
    { ...u, impronta: [0.2, 0.2, 0.1, 0.1], scarto: [0.01, 0.01, 0.01, 0.01] },
    { ...o, impronta: [0.8, 0.8, 0.1, 0.1], scarto: [0.9, 0.9, 0.9, 0.9] }
  ]
  assert.equal(boccaDaRapporti(rapporti([0.45, 0.45, 0.1, 0.1]), suoni).chiave, 'u')
})

test('distingue tutte le nove lettere anche quando i quattro rapporti coincidono', () => {
  const suoni = SUONI_DI_SERIE.map((s, i) => ({
    ...s, impronta: [0.3, 0.3, 0.2, 0.2], prese: [[0.3, 0.3, 0.2, 0.2]], spettri: [curva(i * 1.7)]
  }))
  for (let i = 0; i < suoni.length; i++) {
    const r = rapporti([0.3, 0.3, 0.2, 0.2], curva(i * 1.7 + 0.12))
    assert.equal(boccaDaRapporti(r, suoni).chiave, suoni[i].chiave)
  }
  const f = suoni.find((s) => s.chiave === 'f')
  assert.equal(boccaDaMisura(rapporti(f.impronta, f.spettri[0]), 0.006, suoni).chiave, 'f')
  assert.deepEqual(boccaDaMisura(rapporti(f.impronta, f.spettri[0]), 0.001, suoni), BOCCA_ZITTA)
  assert.deepEqual(boccaDaMisura(rapporti(f.impronta, Array(16).fill(1)), 0.006, suoni), BOCCA_ZITTA)
})

test('compatibilità delle bocche salvate e rifiuto di profili corrotti o incompleti', () => {
  const s = { ...SUONI_DI_SERIE[0], bocca: { larga: 0.4, alta: 0.6, verso: 0.1, occhi: 2 },
    prese: [[0.1, 0.2, 0.1, 0.1]], spettri: [Array(16).fill(NaN)] }
  const letti = tabella([s])
  assert.equal(letti.length, 9)
  assert.equal(letti[0].bocca.larga, 0.4)
  assert.equal(letti[0].spettri, undefined)
  assert.ok(tarataDaVecchio([s]))
  assert.ok(Number.isFinite(boccaDaRapporti(rapporti([0.3, 0.3, 0.2, 0.2], curva(2)), letti).larga))
})

test('la presa scarta click, pause e brevi transizioni e conserva fotogrammi reali', () => {
  const buono = rapporti([0.3, 0.4, 0.1, 0.2], curva(4))
  const click = rapporti([1, 1, 1, 1], curva(12))
  const presa = preparaPresa([click, null, ...Array(20).fill(buono), null, click, null, ...Array(20).fill(buono)])
  assert.ok(presa.length >= 12)
  assert.ok(presa.every((r) => r === buono))
  assert.deepEqual(preparaPresa(Array(100).fill(null)), [])
  assert.deepEqual(preparaPresa([buono, buono, null, buono]), [])
})

test('la verifica segnala registrazioni della stessa vocale sotto due nomi', () => {
  const r = rapporti([0.3, 0.4, 0.1, 0.2], curva(4))
  const prese = Array.from({ length: 3 }, () => Array(20).fill(r))
  const suoni = SUONI_DI_SERIE.slice(0, 2).map((s) => taraSuono(s, prese))
  const avvisi = verificaTaratura(suoni, { u: prese, o: prese })
  assert.ok(avvisi.some((a) => a.includes('O confused with U')))
})

// Spettri sintetici con risonanze indipendenti dalle bande del rilevatore.
const risonanze = {
  a: [[730, 160, -26], [1250, 200, -34], [2600, 230, -44]],
  o: [[500, 120, -26], [900, 150, -35], [2400, 220, -49]],
  u: [[300, 100, -26], [800, 120, -39], [2300, 180, -51]],
  e: [[450, 100, -26], [2000, 180, -33], [2700, 200, -43]],
  i: [[270, 90, -26], [2350, 170, -33], [3100, 180, -43]],
  m: [[200, 70, -26], [1100, 100, -59]],
  l: [[350, 110, -26], [1150, 170, -35], [2850, 210, -42]],
  f: [[1800, 1500, -54], [5200, 2800, -48]],
  s: [[6500, 1600, -30]]
}
function sintetico(lettera, spostamento = 1, gain = 0, rate = 48000) {
  const spettro = Uint8Array.from({ length: 1024 }, (_, i) => {
    const hz = i * rate / 2048
    const db = Math.max(-95, ...risonanze[lettera].map(([centro, largo, picco]) =>
      picco - 12 * ((hz - centro * spostamento) / largo) ** 2)) + gain
    return Math.round(255 * Math.max(0, Math.min(1, (db - DB_MINIMO) / (DB_MASSIMO - DB_MINIMO))))
  })
  return rapportiDaSpettro(spettro, rate / 2048)
}

test('spettro → taratura → bocca: vocali, F, M, S e L con volume e risonanze variati', () => {
  for (const rate of [44100, 48000]) {
    const suoni = SUONI_DI_SERIE.map((s) => taraSuono(s, [0.98, 1, 1.02].map((shift) =>
      Array.from({ length: 20 }, (_, i) => sintetico(s.chiave, shift, -i / 3, rate)))))
    for (const s of suoni) for (const gain of [-12, -3, 8]) for (const shift of [0.99, 1.01]) {
      assert.equal(boccaDaRapporti(sintetico(s.chiave, shift, gain, rate), suoni).chiave,
        s.chiave, `${s.chiave}, gain=${gain}, shift=${shift}, rate=${rate}`)
    }
  }
})
