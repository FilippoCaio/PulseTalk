import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { testiNudi } from '../scripts/nudi.mjs'

const CARTELLA = fileURLToPath(new URL('..', import.meta.url))

/** Cosa trova `testiNudi` in un sorgente scritto qui. */
function nudiDi(sorgente) {
  const cartella = mkdtempSync(join(tmpdir(), 'nudi-'))
  try {
    const file = join(cartella, 'Prova.tsx')
    writeFileSync(file, sorgente, 'utf8')
    return testiNudi([file]).map((n) => n.testo)
  } finally {
    rmSync(cartella, { recursive: true, force: true })
  }
}

describe('traduzione', () => {
  it('nessuna frase scoperta e nessun testo fuori da t()', () => {
    const esito = spawnSync(process.execPath, ['scripts/frasi.mjs', '--controlla'], {
      cwd: CARTELLA,
      encoding: 'utf8'
    })
    assert.equal(esito.status, 0, esito.stdout + esito.stderr)
  })

  it('riconosce un testo scritto a mano, dovunque stia', () => {
    assert.deepEqual(nudiDi(`const a = <p>Ciao a tutti</p>`), ['Ciao a tutti'])
    assert.deepEqual(nudiDi(`const a = <p title="Chiudi" />`), ['Chiudi'])
    assert.deepEqual(nudiDi(`const a = <p>{si ? 'muto' : 'acceso'}</p>`), ['muto', 'acceso'])
    assert.deepEqual(nudiDi(`const v = [{ id: 'm', nome: 'Membri' }]`), ['Membri'])
    assert.deepEqual(nudiDi(`const a = <p>{mondo.errore}</p>`), ['{mondo.errore}'])
  })

  it('lascia stare cio che e tradotto, o che non e una frase', () => {
    assert.deepEqual(nudiDi(`const a = <p title={t('Close')}>{t('Hello')}</p>`), [])
    assert.deepEqual(nudiDi(`const v = [{ id: 'm', nome: frase('Members') }]`), [])
    assert.deepEqual(nudiDi(`const a = <p className="flex">{t(errore)} 100%</p>`), [])
  })
})
