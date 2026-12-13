/**
 * L'elenco delle frasi che l'applicazione traduce davvero.
 *
 * ## Perche' serve uno script
 *
 * La chiave di una traduzione e' la frase italiana per esteso. E' una scelta
 * che si paga: correggere un refuso nell'italiano scollega la traduzione, e la
 * frase torna italiana senza dire perche'. `mancanti()` in `lib/usaLingua.ts`
 * sa dire quali frasi un pacchetto non copre, ma solo se qualcuno gli passa
 * l'elenco di quelle usate — e quell'elenco non si puo' ricavare a schermo
 * acceso: sono chiamate a `t()` sparse in decine di file, e a schermo acceso ne
 * sono avvenute solo quelle delle schermate gia' viste.
 *
 * Questo script legge i sorgenti e lo scrive.
 *
 * ## Cosa riconosce, e cosa no
 *
 * Solo `t('...')`, `t("...")` e t con gli apici inclinati **senza segnaposto
 * dentro**: una chiave costruita a pezzi non e' una chiave, perche' il
 * traduttore non ha modo di scriverla nel suo pacchetto. I valori si passano
 * col secondo argomento, `t('Ciao {nome}', { nome })`, e li' il segnaposto fa
 * parte della chiave e si ritrova qui dentro.
 *
 * E' una lettura per espressioni regolari e non un albero sintattico: un
 * `t(qualcosa)` con dentro una variabile viene semplicemente ignorato, e va
 * bene cosi' — non c'e' niente che si possa mettere in un pacchetto.
 *
 * ## Come si usa
 *
 *     node scripts/frasi.mjs            elenca e riscrive src/shared/frasi.ts
 *     node scripts/frasi.mjs --controlla  non scrive niente: dice cosa manca
 *
 * Il secondo modo serve prima di rilasciare: confronta l'elenco con ogni
 * pacchetto in `src/renderer/src/lingue/` e stampa le frasi scoperte, senza
 * toccare niente. Stampa anche i testi scritti a schermo senza passare da
 * `t()`, che trova `nudi.mjs`.
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { testiNudi } from './nudi.mjs'

const QUI = fileURLToPath(new URL('.', import.meta.url))
const RADICE = join(QUI, '..', 'src')
const RENDERER = join(RADICE, 'renderer', 'src')
const PACCHETTI = join(RENDERER, 'lingue')
const USCITA = join(RADICE, 'shared', 'frasi.ts')

/** Tutti i sorgenti sotto una cartella. */
function sorgenti(cartella) {
  const trovati = []
  for (const nome of readdirSync(cartella)) {
    const percorso = join(cartella, nome)
    if (statSync(percorso).isDirectory()) {
      // I pacchetti di lingua sono pieni di frasi italiane, ma sono le chiavi
      // di cio' che si sta cercando: leggerli vorrebbe dire trovarsi l'elenco
      // gia' fatto e non accorgersi di una frase sparita dal sorgente.
      if (percorso === PACCHETTI) continue
      trovati.push(...sorgenti(percorso))
    } else if (nome.endsWith('.ts') || nome.endsWith('.tsx') || nome.endsWith('.mjs')) {
      trovati.push(percorso)
    }
  }
  return trovati
}

/**
 * Le chiavi dentro a un sorgente.
 *
 * `[^'\\]*(?:\\.[^'\\]*)*` e' una stringa con le sue fughe: senza, una frase
 * che contiene un apice sfuggito verrebbe tagliata a meta' e finirebbe
 * nell'elenco monca — cioe' come una chiave che nessun pacchetto potra' mai
 * coprire.
 */
function chiaviDi(testo) {
  const trovate = []
  const regole = [
    /\bt\(\s*'([^'\\]*(?:\\.[^'\\]*)*)'/g,
    /\bt\(\s*"([^"\\]*(?:\\.[^"\\]*)*)"/g,
    /\bt\(\s*`([^`$\\]*(?:\\.[^`$\\]*)*)`/g,
    // `frase()` non traduce: segna una chiave scritta lontano da dove si
    // mostra — una tabella di costanti, un elenco di nomi di stato — che
    // altrimenti da qui non si vedrebbe. Vedi `lib/usaLingua.ts`.
    /\bfrase\(\s*'([^'\\]*(?:\\.[^'\\]*)*)'/g,
    /\bfrase\(\s*"([^"\\]*(?:\\.[^"\\]*)*)"/g,
    // `traduciOra()` traduce subito una frase con dei valori dentro, fuori da
    // un componente; `testo()` e' la stessa cosa nel processo principale, e
    // `riempi()` nel server (vedi `server/src/frasi.mjs`).
    /\b(?:traduciOra|testo|riempi)\(\s*'([^'\\]*(?:\\.[^'\\]*)*)'/g,
    /\b(?:traduciOra|testo|riempi)\(\s*"([^"\\]*(?:\\.[^"\\]*)*)"/g
  ]
  for (const regola of regole) {
    for (const trovata of testo.matchAll(regola)) {
      trovate.push(trovata[1].replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\'))
    }
  }
  return trovate
}

/**
 * Le chiavi di un pacchetto, lette a occhio invece che importandolo.
 *
 * Importarlo vorrebbe dire compilare TypeScript dentro a uno script che
 * altrimenti non ha bisogno di niente. Qui basta sapere **quali** chiavi ci
 * sono, non cosa valgono, e le chiavi sono la parte a sinistra dei due punti.
 */
function chiaviPacchetto(testo) {
  const trovate = new Set()
  for (const t of testo.matchAll(/^\s*'([^'\\]*(?:\\.[^'\\]*)*)':/gm)) {
    trovate.add(t[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'))
  }
  // Anche fra virgolette: una frase che contiene un apostrofo si scrive cosi',
  // ed e' il caso normale da quando la lingua sorgente e' l'inglese. Leggere
  // solo gli apici singoli faceva risultare scoperte sette righe che c'erano.
  for (const t of testo.matchAll(/^\s*"([^"\\]*(?:\\.[^"\\]*)*)":/gm)) {
    trovate.add(t[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'))
  }
  // Le chiavi di una parola sola stanno senza apici: `Continua: 'Continue'`.
  for (const t of testo.matchAll(/^\s*([A-Za-z\u00c0-\u00ff][\w\u00c0-\u00ff]*):\s*'/gm)) {
    trovate.add(t[1])
  }
  return trovate
}

// Il renderer, e il processo principale: le frasi che quello disegna da solo
// (la schermata dell'aggiornamento, il riquadro dei messaggi diretti) e quelle
// che manda alla finestra da tradurre stanno nello stesso pacchetto.
// E il server: le sue frasi arrivano all'app come errori e come etichette del
// pannello dell'istanza, e le traduce lo stesso pacchetto. Il file che le
// definisce e' escluso, perche' nei suoi commenti ci sono esempi e non chiavi.
//
// E cio' che finestra e processo principale hanno in comune: i permessi, le
// qualita' di condivisione, i colori del tema. Le loro tabelle sono disegnate a
// schermo, e finche' questa cartella non si leggeva restavano in italiano in
// ogni lingua senza che il controllo se ne accorgesse. Si saltano l'elenco che
// questo script scrive e il file che definisce `frase()`.
const CONDIVISI = join(RADICE, 'shared')
const SERVER = join(RADICE, '..', '..', 'server', 'src')
const files = [
  ...sorgenti(RENDERER),
  ...sorgenti(join(RADICE, 'main')),
  ...sorgenti(CONDIVISI).filter((f) => f !== USCITA && !f.endsWith('lingue.ts')),
  ...sorgenti(SERVER).filter((f) => !f.endsWith('frasi.mjs'))
]
const usate = new Map()
for (const file of files) {
  const testo = readFileSync(file, 'utf8')
  for (const chiave of chiaviDi(testo)) {
    if (!usate.has(chiave)) usate.set(chiave, [])
    usate.get(chiave).push(relative(RADICE, file).split(sep).join('/'))
  }
}

const ordinate = [...usate.keys()].sort((a, b) => a.localeCompare(b, 'it'))

if (process.argv.includes('--controlla')) {
  console.log(`${ordinate.length} frasi, in ${files.length} sorgenti letti.`)
  let scoperte = 0
  for (const nome of readdirSync(PACCHETTI)) {
    if (!nome.endsWith('.ts')) continue
    const dentro = chiaviPacchetto(readFileSync(join(PACCHETTI, nome), 'utf8'))
    const mancano = ordinate.filter((frase) => !dentro.has(frase))
    const avanzano = [...dentro].filter((frase) => !usate.has(frase))
    console.log(`\n${nome}: ${dentro.size} tradotte, ${mancano.length} scoperte`)
    for (const frase of mancano.slice(0, 40)) console.log(`  manca   ${frase}`)
    if (mancano.length > 40) console.log(`  … e altre ${mancano.length - 40}`)
    // Una chiave che nessuno usa piu' e' quasi sempre una frase italiana
    // ritoccata: la traduzione e' ancora buona, va solo riagganciata.
    for (const frase of avanzano) console.log(`  scollegata  ${frase}`)
    scoperte += mancano.length
  }

  // Il contrario: i testi che a schermo ci vanno, ma in `t()` non ci passano.
  // Non sono chiavi, quindi il confronto qui sopra non li puo' vedere.
  const nudi = testiNudi([...sorgenti(RENDERER), ...sorgenti(CONDIVISI)].filter((f) => f !== USCITA))
  console.log(`\n${nudi.length} testi fuori dalla traduzione`)
  for (const { file, riga, testo } of nudi) {
    console.log(`  fuori   ${relative(RADICE, file).split(sep).join('/')}:${riga}  ${testo}`)
  }
  process.exit(scoperte > 0 || nudi.length > 0 ? 1 : 0)
}

const righe = ordinate.map((frase) => `  ${JSON.stringify(frase)}`).join(',\n')
writeFileSync(
  USCITA,
  `/**
 * Ogni frase che l'applicazione passa da \`t()\`.
 *
 * Generato da \`scripts/frasi.mjs\`: non si scrive a mano. Serve a
 * \`mancanti()\` per dire quali frasi un pacchetto di lingua non copre — una
 * domanda a cui a schermo acceso non si puo' rispondere, perche' le chiamate
 * avvenute sono solo quelle delle schermate gia' aperte.
 */
export const FRASI: readonly string[] = [
${righe}
]
`,
  'utf8'
)
console.log(`${ordinate.length} frasi scritte in ${relative(RADICE, USCITA).split(sep).join('/')}`)
