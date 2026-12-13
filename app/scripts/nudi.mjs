/**
 * I testi che si leggono a schermo senza passare dalla traduzione.
 *
 * `frasi.mjs` raccoglie cio' che sta dentro a `t()` e controlla che i pacchetti
 * lo coprano. Un testo scritto a mano e' invisibile a quel controllo proprio
 * perche' non ci sta dentro: i nomi dei permessi e i colori del tema sono
 * rimasti italiani per mesi con il controllo verde.
 *
 * Qui serve l'albero sintattico: per sapere se una stringa si legge bisogna
 * sapere dove sta, e un'espressione regolare non lo sa. `typescript` c'e' gia',
 * e' lo stesso di `npm run typecheck`.
 *
 * ## Cosa segnala
 *
 * - il testo scritto fra due tag, e le stringhe rese come figli;
 * - gli attributi che si leggono: `title`, `aria-label`, `etichetta`...
 * - le tabelle: `{ nome: 'Membri' }`, con una maiuscola o uno spazio dentro;
 * - un errore o una `frase()` resi come sono: sono chiavi, non traduzioni;
 * - una data formattata con una lingua fissa.
 *
 * ## Cosa non vede
 *
 * Una stringa messa in una variabile con un altro nome e resa tre funzioni piu'
 * in la'. Seguirla vorrebbe dire riscrivere il compilatore; `frase()` esiste
 * per quei casi.
 *
 * Cio' che e' giusto cosi' — marchi, esempi di indirizzi, sigle — sta in
 * `LASCIATI`, con il motivo.
 */

import { readFileSync } from 'node:fs'
import ts from 'typescript'

/** Attributi JSX e proprieta' di tabella che finiscono sotto agli occhi. */
const SI_LEGGE =
  /^(title|alt|label|placeholder|aria-label|nome|sotto|testo|titolo|etichetta|aiuto|spiegazione|dove|descrizione|nota)$/

/** Un errore arriva dove si mostra come chiave: va tradotto li'. */
const E_UN_ERRORE = /^(errore|guaio)$/

/** Testi che non si traducono, e perche'. */
const LASCIATI = new Set([
  // Marchi, e nomi che sono uguali in ogni lingua.
  'PulseTalk', 'YouTube', 'Unsplash', 'Spotify', 'AI Chat', 'AI Image', '● Auto Writer',
  'BOT', 'GIF', '3D', 'Zoom', 'fps', 'ms', 'kbit/s', 'Mbit/s',
  // Esempi di cio' che si scrive in un campo: nomi utente, chiavi, modelli.
  'marco', '@marco', 'filippo', 'sk-…', 'gpt-transcribe', 'gpt-5',
  // Le facce finte dell'anteprima dell'overlay.
  'Kovanth', 'Acetaminophen', 'Scynder',
  // I nomi dei file che il server scrive.
  'settimana-', '.json'
])

const parola = (testo) => /\p{L}{2}/u.test(testo)

export function testiNudi(files) {
  const trovati = []

  for (const file of files) {
    // `lingue.ts` elenca le lingue, ognuna col suo nome; `obs.tsx` e' la pagina
    // dentro a OBS, che un pacchetto di lingua non lo carica.
    if (!/\.tsx?$/.test(file) || /(shared.lingue\.ts|obs\.tsx)$/.test(file)) continue
    const tsx = file.endsWith('.tsx')
    const albero = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      tsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    )

    const segna = (nodo, grezzo) => {
      // I puntini in testa e in coda separano un marchio dal resto della riga.
      const testo = grezzo.replace(/\s+/g, ' ').replace(/^[\s·]+|[\s·]+$/g, '')
      if (!parola(testo) || LASCIATI.has(testo)) return
      // Un indirizzo o un percorso d'esempio si riconoscono dalla forma: una
      // parola sola, con dentro una barra, un punto o un segno di domanda.
      if (/^[^{\s]*\w[./]\S*$|^[/?]\S+$/.test(testo) && !/\p{L}[.…]$/u.test(testo)) return
      const riga = albero.getLineAndCharacterOfPosition(nodo.getStart(albero)).line + 1
      trovati.push({ file, riga, testo: testo.slice(0, 90) })
    }

    /** Cio' che un'espressione mette a schermo, ramo per ramo. */
    const reso = (n) => {
      if (ts.isParenthesizedExpression(n)) reso(n.expression)
      else if (ts.isConditionalExpression(n)) {
        reso(n.whenTrue)
        reso(n.whenFalse)
      } else if (ts.isBinaryExpression(n)) {
        // Di `a && b` si vede solo `b`; di `a ?? b` e `a || b` tutti e due.
        if (n.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken) reso(n.left)
        reso(n.right)
      } else if (ts.isStringLiteralLike(n)) segna(n, n.text)
      else if (ts.isTemplateExpression(n)) {
        segna(n, [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' '))
        for (const s of n.templateSpans) reso(s.expression)
      } else if (ts.isCallExpression(n) && n.expression.getText(albero) === 'frase') {
        segna(n, n.getText(albero))
      } else if (ts.isPropertyAccessExpression(n) && E_UN_ERRORE.test(n.name.text)) {
        segna(n, `{${n.getText(albero)}}`)
      } else if (ts.isIdentifier(n) && E_UN_ERRORE.test(n.text)) {
        segna(n, `{${n.text}}`)
      }
    }

    const visita = (n) => {
      if (ts.isJsxText(n)) segna(n, n.text)
      else if (ts.isJsxExpression(n) && n.expression && !ts.isJsxAttribute(n.parent)) {
        reso(n.expression)
      } else if (ts.isJsxAttribute(n) && SI_LEGGE.test(n.name.getText(albero)) && n.initializer) {
        if (ts.isStringLiteral(n.initializer)) segna(n, n.initializer.text)
        else if (ts.isJsxExpression(n.initializer) && n.initializer.expression) {
          reso(n.initializer.expression)
        }
      } else if (
        ts.isPropertyAssignment(n) &&
        SI_LEGGE.test(n.name.getText(albero)) &&
        ts.isStringLiteralLike(n.initializer) &&
        // Le tabelle hanno anche nomi macchina: `{ nome: 'forte' }`. Quelli
        // sono una parola minuscola sola, un testo quasi mai.
        /^\p{Lu}\p{Ll}|\p{L} \p{L}/u.test(n.initializer.text) &&
        // E hanno classi di stile, che di spazi sono piene.
        !/(^| )(flex|w-|h-|text-|bg-)/.test(n.initializer.text)
      ) {
        segna(n, n.initializer.text)
      } else if (ts.isStringLiteralLike(n) && n.text === 'it-IT') {
        segna(n, "'it-IT'")
      }
      ts.forEachChild(n, visita)
    }
    visita(albero)
  }

  return trovati
}
