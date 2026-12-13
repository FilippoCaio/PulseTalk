import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

/**
 * Le regole che, sbagliate, non fanno un'interfaccia brutta.
 *
 * Tre pezzi, e tutt'e tre scelti per la stessa ragione: se cedono, cedono in
 * silenzio. Il consenso alla registrazione decide se la voce di qualcuno che
 * ha detto di no finisce in un file; il confronto fra versioni decide se
 * un'installazione si aggiorna o resta indietro credendo di essere a posto; le
 * bozze decidono in quale canale finisce una frase scritta a meta'.
 *
 * Si compilano con esbuild come in `voce.test.mjs`: sono moduli TypeScript, e
 * questo e' il modo che questo progetto ha gia' scelto per provarli senza
 * tirarsi dentro un ambiente di build.
 */
const compilato = await build({
  stdin: {
    contents: `export * from './src/renderer/src/lib/regoleRegistrazione';
      export * from './src/shared/versione';
      export { leggiBozza, scriviBozza } from './src/renderer/src/lib/bozze';
      export { modelloCsv, leggiCsv } from './src/renderer/src/lib/modelloLingua';
      export { audioCoperti } from './src/renderer/src/lib/audioCoperto';
      export { FRASI } from './src/shared/frasi';`,
    resolveDir: fileURLToPath(new URL('..', import.meta.url))
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  // `@shared/...` e' un alias di questo progetto: fuori da Vite va risolto a
  // mano, altrimenti esbuild lo cerca in node_modules e non lo trova.
  alias: { '@shared': fileURLToPath(new URL('../src/shared', import.meta.url)) }
})

const modulo = await import(
  'data:text/javascript;base64,' +
    Buffer.from(compilato.outputFiles[0].text).toString('base64')
)

const {
  chiManca,
  aChiChiedere,
  leggiRisposte,
  deveFermarsi,
  confrontaVersioni,
  versioneValida,
  analizzaVersione,
  leggiBozza,
  scriviBozza,
  modelloCsv,
  leggiCsv,
  FRASI
} = modulo

/** Un partecipante, con i valori di serie che servono quasi sempre. */
const chi = (identita, dettagli = {}) => ({ identita, nome: identita, ...dettagli })

// -- Il consenso -------------------------------------------------------------

describe('chi non ha detto di si', () => {
  test('manca chi non ha l attributo, chi lo ha vuoto e chi ha detto no', () => {
    const presenti = [
      chi('u1', { consenso: 'si' }),
      chi('u2'),
      chi('u3', { consenso: '' }),
      chi('u4', { consenso: 'no' })
    ]
    assert.deepEqual(chiManca(presenti), ['u2', 'u3', 'u4'])
  })

  test('un valore che non conosciamo vale come un no', () => {
    // Scritto da una versione piu' nuova, o da un programma modificato: il
    // verso giusto in cui sbagliare e' fermare, non lasciar fare.
    assert.deepEqual(chiManca([chi('u1', { consenso: 'forse' })]), ['u1'])
  })

  test('si usa il nome quando c e, l identita quando manca', () => {
    assert.deepEqual(chiManca([{ identita: 'u9', nome: 'Ada' }]), ['Ada'])
    assert.deepEqual(chiManca([{ identita: 'u9' }]), ['u9'])
  })
})

describe('a chi si chiede il permesso', () => {
  const presenti = [chi('u1'), chi('u2'), chi('u3')]

  test('il proprio schermo non riguarda nessun altro', () => {
    const chiesto = aChiChiedere({ cosa: 'schermo', contenutoDi: 'io' }, 'io', presenti, 'libera')
    assert.deepEqual(chiesto, [])
  })

  test('lo schermo di un altro riguarda lui e lui soltanto', () => {
    const chiesto = aChiChiedere({ cosa: 'schermo', contenutoDi: 'u2' }, 'io', presenti, 'libera')
    assert.deepEqual(chiesto, ['u2'])
  })

  test('la chiamata intera riguarda tutti', () => {
    const chiesto = aChiChiedere({ cosa: 'chiamata', contenutoDi: null }, 'io', presenti, 'libera')
    assert.deepEqual(chiesto, ['u1', 'u2', 'u3'])
  })

  test('la regola del server allarga a tutti anche sul proprio schermo', () => {
    const chiesto = aChiChiedere(
      { cosa: 'schermo', contenutoDi: 'io' },
      'io',
      presenti,
      'consenso-di-tutti'
    )
    assert.deepEqual(chiesto, ['u1', 'u2', 'u3'])
  })

  test('a una persona si chiede una volta sola', () => {
    const chiesto = aChiChiedere(
      { cosa: 'schermo', contenutoDi: 'u2' },
      'io',
      presenti,
      'consenso-di-tutti'
    )
    assert.equal(new Set(chiesto).size, chiesto.length)
    assert.equal(chiesto.length, 3)
  })
})

describe('le risposte alla domanda', () => {
  test('un si di tutti apre la strada', () => {
    const esito = leggiRisposte(
      7,
      ['u1', 'u2'],
      [chi('u1', { risposta: { n: 7, si: true } }), chi('u2', { risposta: { n: 7, si: true } })]
    )
    assert.deepEqual(esito, { esito: 'permessa', chi: ['u1', 'u2'] })
  })

  test('un no solo ferma tutto, e si sa chi', () => {
    const esito = leggiRisposte(
      7,
      ['u1', 'u2'],
      [
        chi('u1', { risposta: { n: 7, si: true } }),
        { identita: 'u2', nome: 'Bea', risposta: { n: 7, si: false } }
      ]
    )
    assert.deepEqual(esito, { esito: 'rifiutata', chi: 'Bea' })
  })

  test('finche uno non risponde si aspetta', () => {
    const esito = leggiRisposte(7, ['u1', 'u2'], [chi('u1', { risposta: { n: 7, si: true } }), chi('u2')])
    assert.deepEqual(esito, { esito: 'aspetta' })
  })

  test('un si a una domanda di prima non vale per questa', () => {
    // E' la regola per cui la risposta porta dentro il numero: senza, un
    // permesso dato per lo schermo varrebbe per la chiamata intera.
    const esito = leggiRisposte(8, ['u1'], [chi('u1', { risposta: { n: 7, si: true } })])
    assert.deepEqual(esito, { esito: 'aspetta' })
  })

  test('un no a una domanda di prima non ferma questa', () => {
    const esito = leggiRisposte(8, ['u1'], [chi('u1', { risposta: { n: 7, si: false } })])
    assert.deepEqual(esito, { esito: 'aspetta' })
  })

  test('chi se n e andato non blocca piu nessuno', () => {
    const esito = leggiRisposte(
      7,
      ['u1', 'sparito'],
      [chi('u1', { risposta: { n: 7, si: true } })]
    )
    assert.deepEqual(esito, { esito: 'permessa', chi: ['u1'] })
  })

  test('senza nessuno da sentire si parte', () => {
    assert.deepEqual(leggiRisposte(1, [], []), { esito: 'permessa', chi: [] })
  })
})

describe('quando la registrazione deve fermarsi', () => {
  const base = { regola: 'libera', permessi: ['u1'], domanda: 3 }

  test('con la regola libera, chi entra senza aver detto niente non ferma', () => {
    const esito = deveFermarsi({ ...base, presenti: [chi('u1'), chi('nuovo')] })
    assert.equal(esito.ferma, false)
  })

  test('col consenso di tutti, chi entra senza aver detto si ferma', () => {
    const esito = deveFermarsi({
      ...base,
      regola: 'consenso-di-tutti',
      presenti: [chi('u1', { consenso: 'si' }), { identita: 'n1', nome: 'Cip' }]
    })
    assert.deepEqual(esito, { ferma: true, motivo: 'regola', chi: 'Cip' })
  })

  test('chi aveva detto si e cambia idea ferma tutto', () => {
    const esito = deveFermarsi({
      ...base,
      presenti: [{ identita: 'u1', nome: 'Dan', consenso: 'si', risposta: { n: 3, si: false } }]
    })
    assert.deepEqual(esito, { ferma: true, motivo: 'ritiro', chi: 'Dan' })
  })

  test('un no vecchio non e un ritiro', () => {
    // Se contasse, la registrazione non partirebbe mai dopo un rifiuto: quel
    // `no` resta scritto negli attributi finche' non lo si sovrascrive.
    const esito = deveFermarsi({
      ...base,
      presenti: [chi('u1', { consenso: 'si', risposta: { n: 2, si: false } })]
    })
    assert.equal(esito.ferma, false)
  })

  test('il no di chi non aveva mai dato il permesso non ferma niente', () => {
    const esito = deveFermarsi({
      ...base,
      permessi: [],
      presenti: [chi('u1', { risposta: { n: 3, si: false } })]
    })
    assert.equal(esito.ferma, false)
  })
})

// -- Le versioni -------------------------------------------------------------

describe('confronto fra versioni', () => {
  test('ordina per numero e non per stringa', () => {
    // Confrontate come testo, "0.9.0" verrebbe dopo "0.10.0": e' l'errore che
    // fa credere aggiornata un'installazione che non lo e'.
    assert.equal(confrontaVersioni('0.10.0', '0.9.0'), 1)
    assert.equal(confrontaVersioni('1.0.0', '1.0.1'), -1)
    assert.equal(confrontaVersioni('2.3.4', '2.3.4'), 0)
  })

  test('una prerelease viene prima della versione piena', () => {
    assert.equal(confrontaVersioni('1.0.0-beta', '1.0.0'), -1)
    assert.equal(confrontaVersioni('1.0.0', '1.0.0-beta'), 1)
  })

  test('fra due prerelease vince la piu avanti', () => {
    assert.equal(confrontaVersioni('1.0.0-alpha', '1.0.0-beta'), -1)
    assert.equal(confrontaVersioni('1.0.0-alpha.2', '1.0.0-alpha.10'), -1)
  })

  test('il build metadata non conta', () => {
    assert.equal(confrontaVersioni('1.0.0+abc', '1.0.0+xyz'), 0)
  })

  test('una versione inventata non passa per buona', () => {
    for (const brutta of ['', 'uno', '1', '1.2', '1.2.3.4', '01.2.3', null, 7, undefined]) {
      assert.equal(versioneValida(brutta), false, `doveva rifiutare ${JSON.stringify(brutta)}`)
    }
    assert.equal(versioneValida('1.2.3'), true)
    assert.deepEqual(analizzaVersione('1.2.3'), {
      maggiore: 1,
      minore: 2,
      patch: 3,
      prerelease: []
    })
  })

  test('confrontare una versione non valida e un errore, non uno zero', () => {
    // Zero vorrebbe dire "sono uguali", cioe' "non c e niente da aggiornare":
    // il silenzio piu' pericoloso possibile per questo modulo.
    assert.throws(() => confrontaVersioni('1.2', '1.2.3'), /non valida/)
  })
})

// -- Le bozze ----------------------------------------------------------------

describe('le bozze dei canali', () => {
  // `localStorage` non esiste in node: se ne mette uno finto, che e' anche il
  // modo di provare che il modulo non esplode dove non c e.
  const magazzino = new Map()
  globalThis.localStorage = {
    getItem: (k) => magazzino.get(k) ?? null,
    setItem: (k, v) => magazzino.set(k, String(v)),
    removeItem: (k) => magazzino.delete(k)
  }

  test('ogni canale si tiene la sua', () => {
    scriviBozza(1, 'ciao di qua')
    scriviBozza(2, 'ciao di la')
    assert.equal(leggiBozza(1), 'ciao di qua')
    assert.equal(leggiBozza(2), 'ciao di la')
  })

  test('un canale senza bozza risponde vuoto, non undefined', () => {
    assert.equal(leggiBozza(999), '')
  })

  test('svuotare la casella toglie la bozza', () => {
    scriviBozza(3, 'qualcosa')
    scriviBozza(3, '')
    assert.equal(leggiBozza(3), '')
  })

  test('solo spazi non e una bozza', () => {
    scriviBozza(4, '   \n  ')
    assert.equal(leggiBozza(4), '')
  })

  test('oltre il tetto esce la piu vecchia, non la piu recente', () => {
    for (const k of [...magazzino.keys()]) magazzino.delete(k)
    for (let i = 0; i < 35; i++) scriviBozza(100 + i, `bozza ${i}`)
    assert.equal(leggiBozza(100), '', 'la prima doveva uscire')
    assert.equal(leggiBozza(134), 'bozza 34', "l'ultima doveva restare")
  })

  test('riscrivere una bozza la rimette in fondo alla coda', () => {
    for (const k of [...magazzino.keys()]) magazzino.delete(k)
    for (let i = 0; i < 30; i++) scriviBozza(200 + i, `b${i}`)
    scriviBozza(200, 'toccata di nuovo')
    scriviBozza(999, 'la trentunesima')
    assert.equal(leggiBozza(200), 'toccata di nuovo', 'quella toccata doveva restare')
    assert.equal(leggiBozza(201), '', 'a uscire doveva essere la successiva')
  })
})

// -- Il foglio della traduzione ----------------------------------------------

describe('il modello di traduzione', () => {
  test('ha una riga per frase, piu l intestazione', () => {
    const righe = modelloCsv('fr').trim().split('\r\n')
    assert.equal(righe.length, FRASI.length + 1)
    assert.match(righe[0], /^\uFEFF?Original phrase/)
  })

  test('riempie la colonna con la traduzione che c e gia', () => {
    const csv = modelloCsv('it', { [FRASI[0]]: 'gia tradotta' })
    assert.match(csv, /gia tradotta/)
  })

  test('quello che scrive si rilegge uguale', () => {
    // Il giro completo: se andata e ritorno non coincidono, una lingua
    // riempita a mano perde delle righe e nessuno sa quali.
    const dizionario = Object.fromEntries(FRASI.map((f, i) => [f, 'x' + i]))
    const riletto = leggiCsv(modelloCsv('de', dizionario))
    assert.deepEqual(riletto, dizionario)
  })

  test('regge le frasi con dentro virgolette, punti e virgola e a capo', () => {
    // Sono tutte cose che una frase di questa app contiene davvero: c e una
    // riga che cita spuntando "Condividi audio".
    const strane = {
      'con "virgolette" dentro': 'con "virgolette" tradotte',
      'con; punto e virgola': 'con; punto e virgola',
      'con\na capo': 'con\na capo'
    }
    const csv = [
      'Frase originale (non toccare);Traduzione',
      ...Object.entries(strane).map(
        ([k, v]) => `"${k.replaceAll('"', '""')}";"${v.replaceAll('"', '""')}"`
      )
    ].join('\r\n')
    assert.deepEqual(leggiCsv(csv), strane)
  })

  test('una riga senza traduzione non entra: resta la frase originale', () => {
    const csv = 'Frase originale (non toccare);Traduzione\r\nCiao;\r\nGrazie;Merci'
    assert.deepEqual(leggiCsv(csv), { Grazie: 'Merci' })
  })

  test('l intestazione non diventa una traduzione', () => {
    const riletto = leggiCsv(modelloCsv('es'))
    assert.equal(riletto['Frase originale (non toccare)'], undefined)
  })
})

describe('schermo intero e finestra condivisi insieme', () => {
  const { audioCoperti } = modulo
  const schermo = { id: 'schermo', siSente: true }
  const finestra = { id: 'finestra', siSente: true }

  test('chi sente il computer intero non risente la finestra', () => {
    assert.deepEqual([...audioCoperti([schermo, finestra], 'schermo')], ['finestra'])
    // Conta la dichiarazione, non chi e' partito prima.
    assert.deepEqual([...audioCoperti([finestra, schermo], 'schermo')], ['finestra'])
  })

  test('chi segue solo la finestra la sente', () => {
    const chiuso = { ...schermo, siSente: false }
    assert.equal(audioCoperti([chiuso, finestra], 'schermo').size, 0)
    assert.equal(audioCoperti([finestra], 'schermo').size, 0)
  })

  test('due finestre diverse suonano tutte e due', () => {
    const altra = { id: 'altra', siSente: true }
    assert.equal(audioCoperti([finestra, altra], '').size, 0)
    // Chi condivide con una versione di prima non dichiara niente.
    assert.equal(audioCoperti([schermo, finestra], undefined).size, 0)
  })
})
