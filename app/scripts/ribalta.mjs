/**
 * Porta la lingua sorgente dall'italiano all'inglese.
 *
 * ## Perche' si puo' fare a macchina
 *
 * La chiave, in questo progetto, **e' la frase**: `t('Entra')`, non
 * `t('atrio.entra')`. Cambiare lingua di partenza vuol dire quindi riscrivere
 * ogni chiave — e la tabella per farlo esiste gia', ed e' `lingue/en.ts`, che
 * per un anno ha detto esattamente «questa frase italiana in inglese si dice
 * cosi'».
 *
 * Lo script legge quella tabella, riscrive ogni `t('...')` e `frase('...')` dei
 * sorgenti con il corrispondente inglese, e produce `lingue/it.ts` girando la
 * tabella al contrario: da qui in avanti l'italiano e' una traduzione come le
 * altre.
 *
 * ## Le due cose che possono andare storte, e come vengono trattate
 *
 * **Due frasi italiane diverse con lo stesso inglese.** Diventerebbero una
 * chiave sola, e la traduzione italiana ne perderebbe una. Lo script si ferma
 * e le elenca: vanno distinte a mano, perche' quale delle due tenere e' un
 * giudizio.
 *
 * **Una chiave senza inglese.** Non dovrebbe capitarne — `frasi.mjs
 * --controlla` esiste apposta — ma se capita quella frase resterebbe italiana
 * dentro a un'app inglese. Anche qui lo script si ferma.
 *
 * ## I segnaposto restano in italiano
 *
 * `{quanti}`, `{canale}`, `{quale}`: sono nomi, e il secondo argomento di `t()`
 * li nomina allo stesso modo in cinquanta punti del codice. Rinominarli
 * vorrebbe dire toccare tutte quelle chiamate per un guadagno che nessun
 * traduttore vede — nel documento di traduzione un segnaposto e' una cosa da
 * ricopiare uguale, non da leggere.
 *
 *     node scripts/ribalta.mjs            riscrive sorgenti e pacchetti
 *     node scripts/ribalta.mjs --prova    dice cosa farebbe, senza toccare
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const QUI = fileURLToPath(new URL('.', import.meta.url))
const RADICE = join(QUI, '..', 'src')
const RENDERER = join(RADICE, 'renderer', 'src')
const LINGUE = join(RENDERER, 'lingue')
const PROVA = process.argv.includes('--prova')

// -- La tabella, letta compilandola invece che a occhio ----------------------
//
// `en.ts` e' TypeScript con dentro apostrofi tipografici e stringhe su piu'
// righe: leggerlo con un'espressione regolare vuol dire sbagliare su qualcuna
// e non accorgersene. Compilarlo e importarlo da' le coppie esatte.
const compilato = await build({
  entryPoints: [join(LINGUE, 'en.ts')],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  alias: { '@shared': join(RADICE, 'shared') }
})
const { default: EN } = await import(
  'data:text/javascript;base64,' +
    Buffer.from(compilato.outputFiles[0].text).toString('base64')
)

const coppie = Object.entries(EN)
console.log(`${coppie.length} coppie in en.ts`)

// -- I due controlli che fermano tutto ---------------------------------------
const perInglese = new Map()
for (const [it, en] of coppie) {
  if (!perInglese.has(en)) perInglese.set(en, [])
  perInglese.get(en).push(it)
}
const collisioni = [...perInglese.entries()].filter(([, quali]) => quali.length > 1)
if (collisioni.length > 0) {
  console.error('\nDue frasi italiane finiscono sulla stessa inglese. Vanno distinte a mano:')
  for (const [en, quali] of collisioni) {
    console.error(`\n  "${en}"`)
    for (const it of quali) console.error(`      <- ${it}`)
  }
  process.exit(1)
}

// -- I sorgenti ---------------------------------------------------------------
function sorgenti(cartella) {
  const trovati = []
  for (const nome of readdirSync(cartella)) {
    const percorso = join(cartella, nome)
    if (statSync(percorso).isDirectory()) {
      if (percorso === LINGUE) continue
      trovati.push(...sorgenti(percorso))
    } else if (nome.endsWith('.ts') || nome.endsWith('.tsx')) {
      trovati.push(percorso)
    }
  }
  return trovati
}

/**
 * Riscrive le chiavi di un sorgente.
 *
 * Si sostituisce **il contenuto** della stringa, non la stringa scritta: una
 * chiave con dentro un apostrofo sta fra virgolette, e cercare `'chiave'` non
 * la troverebbe mai.
 */
const CHIAMATA = /\b(t|frase)\(\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g

function contenuto(pezzo) {
  return pezzo
    .slice(1, -1)
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
}

/** Come si scrive questa frase in TypeScript, scegliendo gli apici che servono. */
function scrivi(testo) {
  if (!testo.includes("'")) return `'${testo}'`
  if (!testo.includes('"')) return `"${testo}"`
  return `'${testo.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

let riscritte = 0
const senzaInglese = new Set()

for (const file of sorgenti(RENDERER)) {
  const prima = readFileSync(file, 'utf8')
  const dopo = prima.replace(CHIAMATA, (intero, quale, pezzo) => {
    const chiave = contenuto(pezzo)
    const inglese = EN[chiave]
    if (inglese === undefined) {
      // Gia' in inglese - lo script gira due volte senza fare danni - oppure
      // scoperta, e allora va detto.
      if (!Object.values(EN).includes(chiave)) senzaInglese.add(chiave)
      return intero
    }
    riscritte++
    return `${quale}(${scrivi(inglese)}`
  })
  if (dopo !== prima && !PROVA) writeFileSync(file, dopo, 'utf8')
}

if (senzaInglese.size > 0) {
  console.error('\nChiavi senza inglese: riscriverle lascerebbe italiano dentro a un app inglese.')
  for (const c of senzaInglese) console.error('  ' + c)
  process.exit(1)
}

console.log(`${riscritte} chiavi riscritte nei sorgenti`)

// -- `it.ts`: la tabella girata ----------------------------------------------
const righe = coppie
  .map(([it, en]) => [en, it])
  .sort((a, b) => a[0].localeCompare(b[0], 'en'))
  .map(([en, it]) => {
    const riga = `  ${scrivi(en)}: ${scrivi(it)},`
    return riga.length <= 98 ? riga : `  ${scrivi(en)}:\n    ${scrivi(it)},`
  })
  .join('\n')
  .replace(/,$/, '')

const IT = `import type { Dizionario } from '@shared/lingue'

/**
 * Italiano.
 *
 * Nato girando \`en.ts\` il giorno in cui la lingua sorgente e' passata
 * all'inglese: fino a quel momento l'italiano era il sorgente e non aveva
 * bisogno di un pacchetto, perche' la chiave *era* la frase.
 *
 * Le chiavi sono le frasi inglesi per esteso, con gli stessi apostrofi
 * tipografici che stanno nel sorgente: una chiave che differisce di un
 * carattere e' una chiave che non esiste, e la frase resta inglese senza dire
 * perche'. \`scripts/frasi.mjs --controlla\` dice quali righe si sono
 * scollegate.
 *
 * I segnaposto fra graffe — \`{quanti}\`, \`{canale}\` — sono nomi che il codice
 * riempie: si ricopiano uguali, si possono spostare dentro alla frase, non si
 * traducono.
 */
const it: Dizionario = {
${righe}
}

export default it
`

if (!PROVA) writeFileSync(join(LINGUE, 'it.ts'), IT, 'utf8')
console.log(`${coppie.length} righe scritte in ${relative(RADICE, join(LINGUE, 'it.ts')).split(sep).join('/')}`)
if (PROVA) console.log('\n(prova: non ho scritto niente)')
