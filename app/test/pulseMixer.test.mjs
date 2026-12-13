import { test, describe, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as aspetta } from 'node:timers/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

/**
 * Il filo con Pulse Mixer.
 *
 * La parte che conta e' il muto: e' comandato da due lati, e sbagliandolo non
 * si rompe niente di visibile — si apre un microfono che la persona credeva
 * chiuso. Da una finestra si prova male, perche' i guasti stanno negli incroci
 * di pochi millisecondi; qui gli incroci si mettono in fila uno per uno.
 */
const compilato = await build({
  stdin: {
    contents: `export * from './src/shared/pulseMixer';
      export * from './src/renderer/src/lib/filoMixer';
      export { compensazioneDb } from './src/renderer/src/lib/timbro';
      export { creaClientePulseMixer } from './src/main/pulseMixer';
      export { IMPOSTAZIONI_INIZIALI } from './src/shared/tipi';`,
    resolveDir: fileURLToPath(new URL('..', import.meta.url))
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  alias: { '@shared': fileURLToPath(new URL('../src/shared', import.meta.url)) }
})

const {
  leggiRigaMixer,
  MIXER_ASSENTE,
  NESSUN_SEQ,
  nomeDiWindows,
  dispositivoPerNome,
  sovrapponi,
  creaFiloMuto,
  creaClientePulseMixer,
  compensazioneDb,
  IMPOSTAZIONI_INIZIALI
} = await import(
  'data:text/javascript;base64,' + Buffer.from(compilato.outputFiles[0].text).toString('base64')
)

const riga = (campi = {}) => JSON.stringify({ tipo: 'mixer', versione: '0.1.0', seq: 1, ...campi })

// -- Cio' che arriva ----------------------------------------------------------

describe('una riga del mixer', () => {
  test('quella del protocollo passa intera', () => {
    assert.deepEqual(
      leggiRigaMixer(
        '{"tipo":"mixer","versione":"0.1.0","seq":12,"microfonoNome":"Analogue 1 + 2 (Focusrite USB Audio)","canale":2,' +
          '"altoparlanteNome":"Speakers (Focusrite USB Audio)","guadagno":1.0,"soglia":0.01,"rumore":"forte",' +
          '"eco":"accesa","muto":false,"volumeUscita":1.0,' +
          '"timbro":{"tagliaBassiHz":80,"compressore":{"sogliaDb":-20,"rapporto":3,"recuperoDb":4},"eq":[0,0,2,0,-3]}}'
      ),
      {
        collegato: true,
        versione: '0.1.0',
        seq: 12,
        microfonoNome: 'Analogue 1 + 2 (Focusrite USB Audio)',
        canale: 2,
        altoparlanteNome: 'Speakers (Focusrite USB Audio)',
        guadagno: 1,
        soglia: 0.01,
        rumore: 'forte',
        eco: 'accesa',
        muto: false,
        volumeUscita: 1,
        timbro: {
          tagliaBassiHz: 80,
          compressore: { sogliaDb: -20, rapporto: 3, recuperoDb: 4 },
          eq: [0, 0, 2, 0, -3]
        }
      }
    )
  })

  test('cio che manca, o che non conosciamo, lo decide PulseTalk', () => {
    const vuoto = { ...MIXER_ASSENTE, collegato: true, versione: '0.1.0', seq: 1 }
    assert.deepEqual(leggiRigaMixer(riga()), vuoto)
    assert.deepEqual(
      leggiRigaMixer(
        riga({
          microfonoNome: '  ',
          canale: 3,
          altoparlanteNome: 7,
          guadagno: '1',
          soglia: null,
          rumore: 'Forte',
          eco: 'forte',
          muto: 'false',
          volumeUscita: {},
          novita: [1, 2]
        })
      ),
      vuoto
    )
  })

  test('i numeri si stringono, e un nome non e lungo quanto vuole', () => {
    const s = leggiRigaMixer(
      riga({ guadagno: 200, soglia: -3, volumeUscita: 1.5, microfonoNome: 'x'.repeat(5000) })
    )
    assert.equal(s.guadagno, 2)
    assert.equal(s.soglia, 0)
    assert.equal(s.volumeUscita, 1)
    assert.equal(s.microfonoNome.length, 300)
    assert.equal(leggiRigaMixer('{"tipo":"mixer","seq":1,"guadagno":1e999}').guadagno, null)
  })

  test('un seq che non e un numero di comando non si dichiara mai applicato', () => {
    for (const seq of [undefined, null, -1, 1.5, '3', 2 ** 60]) {
      assert.equal(leggiRigaMixer(riga({ seq })).seq, NESSUN_SEQ, String(seq))
    }
    assert.equal(leggiRigaMixer(riga({ seq: 0 })).seq, 0)
  })

  test('il resto non e per noi', () => {
    for (const r of ['', '   ', 'ciao', '{', 'null', '[]', '3', '{"tipo":"altro"}', '{"muto":true}']) {
      assert.equal(leggiRigaMixer(r), null, r)
    }
    // Uno StreamWriter di .NET mette il BOM davanti alla prima riga, se non gli
    // si dice di no. Perderla vorrebbe dire restare senza stato fino al primo
    // cambiamento.
    assert.equal(leggiRigaMixer('﻿' + riga({ seq: 4 }) + '\r').seq, 4)
  })
})

// -- I nomi -------------------------------------------------------------------

const disp = (kind, deviceId, label) => ({ kind, deviceId, label })
const ELENCO = [
  disp('audioinput', 'default', 'Default - Analogue 1 + 2 (Focusrite USB Audio)'),
  disp('audioinput', 'communications', 'Communications - Analogue 1 + 2 (Focusrite USB Audio)'),
  disp('audioinput', 'm1', 'Analogue 1 + 2 (Focusrite USB Audio)'),
  disp('audioinput', 'm2', 'Microfono (Webcam) (046d:0825)'),
  disp('audiooutput', 'default', 'Default - Line (2- Dell AC511 USB SoundBar) (413c:a503)'),
  disp('audiooutput', 'u1', 'Line (2- Dell AC511 USB SoundBar) (413c:a503)'),
  disp('audiooutput', 'u2', 'Cuffie (Gemelle)'),
  disp('audiooutput', 'u3', 'Cuffie (Gemelle)')
]

describe('i nomi di Windows e le etichette di Chromium', () => {
  test('si tolgono prefisso della regola e numeri USB, e nient altro', () => {
    assert.equal(
      nomeDiWindows('Default - Line (2- Dell AC511 USB SoundBar) (413c:a503)'),
      'Line (2- Dell AC511 USB SoundBar)'
    )
    assert.equal(nomeDiWindows('Communications - Cuffie'), 'Cuffie')
    assert.equal(nomeDiWindows('Microfono (USB)'), 'Microfono (USB)')
    assert.equal(nomeDiWindows('Analogue 1 + 2 (Focusrite)'), 'Analogue 1 + 2 (Focusrite)')
  })

  test('si prende il dispositivo vero, mai la voce generica', () => {
    const trova = (tipo, nome) => dispositivoPerNome(ELENCO, tipo, nome)?.deviceId ?? null
    assert.equal(trova('audioinput', 'Analogue 1 + 2 (Focusrite USB Audio)'), 'm1')
    assert.equal(trova('audiooutput', 'Line (2- Dell AC511 USB SoundBar)'), 'u1')
    assert.equal(trova('audioinput', 'Line (2- Dell AC511 USB SoundBar)'), null)
    assert.equal(trova('audiooutput', 'Cuffie (Gemelle)'), null)
    assert.equal(trova('audioinput', 'Staccato'), null)
    assert.equal(trova('audioinput', null), null)
  })
})

// -- I valori sopra a quelli salvati ------------------------------------------

describe('le impostazioni con sopra quelle del mixer', () => {
  const salvate = { ...IMPOSTAZIONI_INIZIALI, volumeMicrofono: 0.8, microfonoId: 'm2' }
  const con = (campi) => ({ ...MIXER_ASSENTE, collegato: true, seq: 1, ...campi })

  test('un mixer che non comanda niente restituisce lo stesso oggetto', () => {
    assert.equal(sovrapponi(salvate, con({}), ELENCO).efficaci, salvate)
    assert.equal(sovrapponi(salvate, MIXER_ASSENTE, ELENCO).efficaci, salvate)
    assert.equal(sovrapponi(salvate, con({ muto: false }), ELENCO).efficaci, salvate)
    assert.equal(sovrapponi(salvate, con({}), ELENCO).comandate.size, 0)
  })

  test('ognuno copre il suo, e le salvate restano com erano', () => {
    const prima = structuredClone(salvate)
    const { efficaci, comandate } = sovrapponi(
      salvate,
      con({
        microfonoNome: 'Analogue 1 + 2 (Focusrite USB Audio)',
        altoparlanteNome: 'Line (2- Dell AC511 USB SoundBar)',
        guadagno: 0,
        soglia: 0.2,
        rumore: 'spenta',
        eco: 'accesa',
        volumeUscita: 0.5,
        muto: true
      }),
      ELENCO
    )
    assert.deepEqual(efficaci, {
      ...salvate,
      microfonoId: 'm1',
      microfonoNome: 'Analogue 1 + 2 (Focusrite USB Audio)',
      altoparlanteId: 'u1',
      altoparlanteNome: 'Line (2- Dell AC511 USB SoundBar) (413c:a503)',
      volumeMicrofono: 0,
      sogliaMicrofono: 0.2,
      soppressioneRumore: 'spenta',
      cancellazioneEco: 'accesa',
      volumeUscita: 0.5,
      microfonoAllIngresso: false
    })
    assert.equal(comandate.size, 7)
    assert.deepEqual(salvate, prima)
  })

  test('la striscia di un microfono che non si trova non finisce su un altro', () => {
    const timbro = { tagliaBassiHz: 80, compressore: null, eq: null }
    const striscia = { canale: 2, guadagno: 2, soglia: 0.1, timbro }
    const altrove = sovrapponi(salvate, con({ ...striscia, microfonoNome: 'Staccato', rumore: 'forte' }), ELENCO)
    assert.deepEqual(altrove.efficaci, { ...salvate, soppressioneRumore: 'forte' })
    assert.deepEqual([...altrove.comandate], ['rumore'])
    assert.equal(altrove.timbro, null)

    const suo = sovrapponi(salvate, con({ ...striscia, microfonoNome: 'Analogue 1 + 2 (Focusrite USB Audio)' }), ELENCO)
    assert.equal(suo.efficaci.microfonoCanale, 2)
    // Con un ingresso solo l'eco non si puo' cancellare, e lo si deve vedere.
    assert.equal(suo.efficaci.cancellazioneEco, 'spenta')
    assert.ok(suo.comandate.has('eco'))
    assert.equal(suo.efficaci.volumeMicrofono, 2)
    assert.equal(suo.timbro, timbro)
  })

  test('un dispositivo che non si trova lascia quello scelto qui, e lo si dice', () => {
    const chiede = con({ microfonoNome: 'Staccato', altoparlanteNome: 'Cuffie (Gemelle)' })
    const { efficaci, comandate, introvabili } = sovrapponi(salvate, chiede, ELENCO)
    assert.equal(efficaci, salvate)
    assert.equal(comandate.size, 0)
    assert.deepEqual(introvabili, ['Staccato', 'Cuffie (Gemelle)'])
    // L'elenco senza etichette non e' ancora quello vero: non manca niente.
    const cieco = [disp('audioinput', '', '')]
    assert.deepEqual(sovrapponi(salvate, chiede, cieco).introvabili, [])
  })
})

// -- Il muto, dai due lati ----------------------------------------------------

/** Lascia finire le promesse. Non un timer: su Windows il piu' corto dura 15 ms. */
const giroDiEventi = () => new Promise((fatto) => setImmediate(fatto))

/**
 * Una chiamata finta con le regole di `usaSessione`: il desiderio si scrive
 * subito, il lavoro sulla traccia finisce dopo.
 */
function banco({ voluto = true, inChiamata = true, premiPerParlare = false } = {}) {
  const b = {
    mixer: { ...MIXER_ASSENTE },
    voluto,
    inChiamata,
    sordina: false,
    premiPerParlare,
    parla: false,
    detti: [],
    comandi: [],
    inCoda: [],
    ultimo: () => b.detti.at(-1),
    disegna() {
      filo.aggiorna(b.mixer, {
        inChiamata: b.inChiamata,
        muto: !b.voluto,
        sordina: b.sordina,
        parla: b.parla,
        condivideAudioDiSistema: false,
        premiPerParlare: b.premiPerParlare
      })
    },
    manda(campi) {
      b.mixer = { ...MIXER_ASSENTE, collegato: true, ...campi }
      b.disegna()
    },
    premi(acceso) {
      b.voluto = acceso
      b.disegna()
    },
    async finisci() {
      for (const fatto of b.inCoda.splice(0)) fatto()
      await giroDiEventi()
    }
  }
  const filo = creaFiloMuto({
    impostaMicrofono: (acceso) => {
      b.comandi.push(acceso)
      if (b.guasto) return Promise.reject(new Error('occupato'))
      b.voluto = acceso
      return new Promise((risolvi) => b.inCoda.push(risolvi))
    },
    manda: (stato) => b.detti.push(stato),
    finito: () => b.disegna()
  })
  return b
}

describe('il muto', () => {
  test('un comando si dichiara applicato solo quando e finito', async () => {
    const b = banco()
    b.manda({ seq: 1, muto: false })
    assert.deepEqual(b.comandi, [])
    assert.equal(b.ultimo().seq, 1)

    b.manda({ seq: 2, muto: true })
    b.disegna()
    assert.deepEqual(b.comandi, [false])
    assert.ok(b.detti.every((d) => d.seq !== 2), 'non prima di averlo fatto')

    await b.finisci()
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto], [2, true])

    b.manda({ seq: 3, muto: false })
    await b.finisci()
    assert.deepEqual(b.comandi, [false, true])
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto], [3, false])
  })

  test('due comandi di fila: si dichiara l ultimo, e solo in fondo', async () => {
    const b = banco()
    b.manda({ seq: 1, muto: false })
    b.manda({ seq: 2, muto: true })
    b.manda({ seq: 3, muto: true, guadagno: 1.5 })
    assert.ok(b.detti.every((d) => d.seq < 2))
    await b.finisci()
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto], [3, true])
  })

  test('con tutto a null non si comanda niente, e il seq si dichiara lo stesso', () => {
    const b = banco({ voluto: false })
    b.manda({ seq: 1 })
    b.manda({ seq: 2 })
    assert.deepEqual(b.comandi, [])
    assert.equal(b.ultimo().seq, 2)
  })

  test('chi si zittisce qui mentre il mixer sposta una manopola resta zitto', () => {
    const b = banco()
    b.manda({ seq: 1, muto: false })
    b.premi(false)
    b.manda({ seq: 2, muto: false, guadagno: 1.2 })
    assert.deepEqual(b.comandi, [])
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto], [2, true])
  })

  test('chi si riapre qui mentre il mixer sposta una manopola resta aperto', () => {
    const b = banco({ voluto: false })
    b.manda({ seq: 1, muto: true })
    b.premi(true)
    b.manda({ seq: 2, muto: true, guadagno: 1.2 })
    assert.deepEqual(b.comandi, [])
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto], [2, false])
  })

  test('aperto e subito richiuso qui: la notizia che torna indietro non riapre', () => {
    const b = banco({ voluto: false })
    b.manda({ seq: 1, muto: true })
    b.premi(true)
    b.premi(false)
    // Il mixer ha adottato la prima delle due, quando la seconda era per strada.
    b.manda({ seq: 2, muto: false })
    assert.deepEqual(b.comandi, [])
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto], [2, true])
    // E la richiesta vera che arriva dopo, invece, vale.
    b.manda({ seq: 3, muto: true })
    b.manda({ seq: 4, muto: false })
    assert.deepEqual(b.comandi, [true])
  })

  test('collegarsi non accende un microfono spento, ma lo spegne', () => {
    const spento = banco({ voluto: false })
    spento.manda({ seq: 5, muto: false })
    assert.deepEqual(spento.comandi, [])
    assert.deepEqual([spento.ultimo().seq, spento.ultimo().muto], [5, true])

    const acceso = banco()
    acceso.manda({ seq: 5, muto: true })
    assert.deepEqual(acceso.comandi, [false])
  })

  test('cominciare a comandare da gia collegati vale come collegarsi', () => {
    const b = banco({ voluto: false })
    b.manda({ seq: 1, muto: null })
    b.manda({ seq: 2, muto: false })
    b.manda({ seq: 3, muto: null })
    b.manda({ seq: 4, muto: false })
    assert.deepEqual(b.comandi, [])
  })

  test('entrare in chiamata non accende, e col mixer muto non dichiara prima del tempo', async () => {
    const b = banco({ inChiamata: false, voluto: false })
    b.manda({ seq: 1, muto: true })
    assert.equal(b.ultimo().seq, 1)
    b.manda({ seq: 2, muto: false })
    b.inChiamata = true
    b.disegna()
    assert.deepEqual(b.comandi, [], 'il passaggio di prima della chiamata non conta')

    const c = banco({ inChiamata: false, voluto: false })
    c.manda({ seq: 1, muto: true })
    c.detti.length = 0
    c.inChiamata = true
    c.voluto = true
    c.disegna()
    assert.deepEqual(c.comandi, [false])
    assert.ok(c.detti.every((d) => d.seq !== 1), 'direbbe al mixer che e aperto')
    await c.finisci()
    assert.deepEqual([c.ultimo().seq, c.ultimo().muto], [1, true])
  })

  test('sotto sordina il comando vale, e si scrive come desiderio', async () => {
    const b = banco()
    b.manda({ seq: 1, muto: false })
    b.sordina = true
    b.disegna()
    assert.equal(b.ultimo().muto, false, 'la sordina non e un muto')
    b.manda({ seq: 2, muto: true })
    await b.finisci()
    b.sordina = false
    b.disegna()
    assert.deepEqual(b.comandi, [false])
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto, b.ultimo().sordina], [2, true, false])
  })

  test('acceso e spento sotto sordina non fa perdere la riapertura dopo', () => {
    const b = banco({ voluto: false })
    b.manda({ seq: 1, muto: true })
    b.sordina = true
    b.premi(true)
    b.premi(false)
    b.sordina = false
    b.disegna()
    b.manda({ seq: 2, muto: false })
    assert.deepEqual(b.comandi, [true])
  })

  test('un sussurro aperto da muti non lascia aperta la stanza grande', () => {
    // Nel sussurro il microfono vero e' quello della stanzetta: il mixer lo
    // deve sapere aperto, e quando lo ripete indietro non c'e' niente da fare.
    const b = banco({ voluto: false })
    b.manda({ seq: 1, muto: true })
    b.premi(true)
    b.manda({ seq: 2, muto: false })
    b.premi(false)
    b.manda({ seq: 3, muto: true })
    assert.deepEqual(b.comandi, [])
  })

  test('col premi per parlare il mixer zittisce e non apre', () => {
    const b = banco({ premiPerParlare: true })
    b.manda({ seq: 1, muto: false })
    b.manda({ seq: 2, muto: true })
    b.manda({ seq: 3, muto: false })
    assert.deepEqual(b.comandi, [false])
    assert.equal(b.ultimo().premiPerParlare, true)
  })

  test('il mixer che si chiude da muto lascia muti, e quello nuovo riparte da zero', () => {
    const b = banco()
    b.manda({ seq: 1, muto: true })
    b.mixer = MIXER_ASSENTE
    b.disegna()
    assert.deepEqual(b.comandi, [false])
    assert.equal(b.ultimo().seq, NESSUN_SEQ)
    b.manda({ seq: 1, muto: false })
    assert.deepEqual(b.comandi, [false], 'non e il passaggio da muto ad aperto')
  })

  test('un microfono che non parte si dichiara chiuso', async () => {
    const b = banco({ voluto: false })
    b.manda({ seq: 1, muto: true })
    b.guasto = true
    b.manda({ seq: 2, muto: false })
    await giroDiEventi()
    assert.deepEqual([b.ultimo().seq, b.ultimo().muto], [2, true])
  })

  test('non si ripete cio che il mixer sa gia', () => {
    const b = banco()
    b.manda({ seq: 1, muto: false })
    const quanti = b.detti.length
    b.disegna()
    b.disegna()
    assert.equal(b.detti.length, quanti)
    b.parla = true
    b.disegna()
    assert.equal(b.detti.length, quanti + 1)
  })

  /**
   * Gli incroci a caso.
   *
   * Un mixer finto con le regole del protocollo, due code con dentro i
   * messaggi per strada, e gesti dei due lati mescolati alle consegne. Alla
   * fine, consegnato tutto, i due devono dire la stessa cosa; e il microfono
   * non deve essersi mai aperto da solo: se l'ultimo gesto di tutti e' stato
   * un «muto», e' muto.
   */
  test('qualunque incrocio finisce d accordo, e un muto per ultimo resta muto', async () => {
    for (let seme = 1; seme <= 400; seme++) {
      let caso = seme
      const dado = (n) => {
        caso = (caso * 1103515245 + 12345) % 2147483648
        return Math.floor((caso / 2147483648) * n)
      }
      const b = banco({ voluto: dado(2) === 1 })
      const mixer = { seq: 1, muto: dado(2) === 1 }
      const versoTalk = [{ ...mixer }]
      let letti = 0
      const cambia = (muto) => {
        mixer.seq++
        mixer.muto = muto
        versoTalk.push({ ...mixer })
      }
      const consegnaTalk = () => versoTalk.length && b.manda(versoTalk.shift())
      const consegnaMixer = () => {
        const s = b.detti[letti]
        if (!s) return
        letti++
        const adotta = s.seq === mixer.seq && s.inChiamata && !s.sordina && !s.premiPerParlare
        if (adotta && s.muto !== mixer.muto) cambia(s.muto)
      }
      const svuota = async () => {
        let giri = 0
        while (versoTalk.length || letti < b.detti.length || b.inCoda.length) {
          assert.ok(++giri < 100, `seme ${seme}: i due lati si rincorrono`)
          consegnaTalk()
          consegnaMixer()
          await b.finisci()
        }
      }

      for (let passo = 0; passo < 25; passo++) {
        const cosa = dado(7)
        if (cosa === 0) b.premi(!b.voluto)
        else if (cosa === 1) cambia(!mixer.muto)
        else if (cosa === 2) cambia(mixer.muto)
        else if (cosa === 3) {
          b.sordina = !b.sordina
          b.disegna()
        } else if (cosa === 4) await b.finisci()
        else if (cosa === 5) consegnaTalk()
        else consegnaMixer()
      }
      b.sordina = false
      b.disegna()
      await svuota()
      assert.equal(!b.voluto, mixer.muto, `seme ${seme}: i due lati non sono d accordo`)

      b.premi(true)
      if (dado(2)) consegnaMixer()
      b.premi(false)
      await svuota()
      assert.equal(b.voluto, false, `seme ${seme}: riaperto da solo`)
      assert.equal(mixer.muto, true, `seme ${seme}: il mixer non lo sa`)
    }
  })
})

// -- Il filo vero -------------------------------------------------------------

describe('il filo', () => {
  // Un nome inventato: quello vero puo' essere di un mixer acceso davvero.
  const nome = `PulseMixer-prova-${process.pid}-${Date.now()}`
  const pipe = process.platform === 'win32' ? `\\\\.\\pipe\\${nome}` : join(tmpdir(), nome)
  const aperti = []
  after(() => {
    for (const chiudi of aperti) chiudi()
  })

  const apriServer = async () => {
    const prese = new Set()
    const s = { ricevute: [], collegamenti: 0, presa: null }
    const server = createServer((presa) => {
      s.collegamenti++
      s.presa = presa
      prese.add(presa)
      let resto = ''
      presa.setEncoding('utf8')
      presa.on('error', () => {})
      presa.on('close', () => prese.delete(presa))
      presa.on('data', (pezzo) => {
        const righe = (resto + pezzo).split('\n')
        resto = righe.pop()
        s.ricevute.push(...righe.map((r) => JSON.parse(r)))
      })
    })
    await new Promise((fatto) => server.listen(pipe, fatto))
    s.chiudi = () =>
      new Promise((fatto) => {
        server.close(fatto)
        for (const p of prese) p.destroy()
      })
    aperti.push(s.chiudi)
    return s
  }

  const finche = async (vero, cosa) => {
    for (let i = 0; i < 200; i++) {
      if (vero()) return
      await aspetta(10)
    }
    assert.fail(`mai successo: ${cosa}`)
  }

  const mio = {
    seq: 9,
    inChiamata: true,
    muto: false,
    sordina: false,
    parla: false,
    condivideAudioDiSistema: false,
    premiPerParlare: false
  }

  test('assente, righe spezzate, rumore, troppo, caduta e ritorno', async () => {
    const stati = []
    const filo = creaClientePulseMixer({
      pipe,
      attese: [20, 40],
      quandoCambia: (s) => stati.push(s)
    })
    aperti.push(() => filo.accendi(false))

    // Nessuno dall'altra parte: si tace, e non e' un cambiamento.
    filo.manda(mio)
    filo.accendi(true)
    filo.accendi(true)
    await aspetta(150)
    assert.deepEqual(stati, [])

    let s = await apriServer()
    await finche(() => s.ricevute.length >= 2, 'ciao e stato')
    assert.deepEqual(s.ricevute[0], {
      tipo: 'ciao',
      protocollo: 1,
      app: 'PulseTalk',
      pid: process.pid
    })
    assert.deepEqual(s.ricevute[1], { tipo: 'stato', ...mio, seq: NESSUN_SEQ })

    // Una riga a pezzi, con un carattere di due byte tagliato a meta'.
    const intera = Buffer.from(riga({ seq: 3, microfonoNome: 'Cuffià (USB)' }) + '\n')
    const taglio = intera.indexOf(0xc3) + 1
    s.presa.write(intera.subarray(0, taglio))
    await aspetta(30)
    assert.deepEqual(stati, [])
    s.presa.write(intera.subarray(taglio))
    await finche(() => stati.length === 1, 'la riga ricomposta')
    assert.equal(stati[0].microfonoNome, 'Cuffià (USB)')

    // Rumore in mezzo a due righe buone, tutto in un colpo; e la stessa riga
    // due volte, che non e' una notizia.
    s.presa.write(`boh\n\n{"tipo":"futuro"}\n[1]\n${riga({ seq: 4 })}\n${riga({ seq: 4 })}\n`)
    await finche(() => stati.length === 2, 'la riga buona dopo il rumore')
    assert.equal(filo.stato().seq, 4)

    filo.manda({ ...mio, seq: 4, muto: true })
    await finche(() => s.ricevute.length === 3, 'lo stato nuovo')
    assert.deepEqual(s.ricevute[2], { tipo: 'stato', ...mio, seq: 4, muto: true })

    // Una riga che non finisce mai non deve riempire la memoria: si stacca, e
    // ci si riprova.
    s.presa.write('x'.repeat(200 * 1024))
    await finche(() => s.collegamenti === 2, 'il collegamento rifatto')
    assert.deepEqual(stati.at(-1), MIXER_ASSENTE)
    await finche(() => s.ricevute.length >= 5, 'ciao e stato di nuovo')
    assert.equal(s.ricevute[4].seq, NESSUN_SEQ, 'un mixer nuovo non ha ancora comandato niente')

    // Anche finita, una riga cosi' non e' un messaggio.
    s.presa.write(riga({ seq: 8, riempitivo: 'x'.repeat(70 * 1024) }) + '\n' + riga({ seq: 5 }) + '\n')
    await finche(() => filo.stato().seq === 5, 'la riga dopo quella enorme')

    // Il mixer si chiude e torna.
    await s.chiudi()
    await finche(() => !filo.stato().collegato, 'la caduta')
    await aspetta(100)
    s = await apriServer()
    await finche(() => s.ricevute.length >= 2, 'il ritorno')
    s.presa.write(riga({ seq: 1, muto: true }) + '\n')
    await finche(() => filo.stato().collegato, 'lo stato del mixer nuovo')

    // Spento da qui, e' spento: niente altri tentativi.
    filo.accendi(false)
    assert.deepEqual(filo.stato(), MIXER_ASSENTE)
    await aspetta(150)
    assert.equal(s.collegamenti, 1)
    await s.chiudi()
  })

  test('chi accetta e chiude subito non viene inseguito', async () => {
    let quanti = 0
    const server = createServer((presa) => {
      quanti++
      presa.on('error', () => {})
      presa.destroy()
    })
    await new Promise((fatto) => server.listen(pipe, fatto))
    aperti.push(() => server.close())
    const filo = creaClientePulseMixer({ pipe, attese: [10, 10_000], quandoCambia: () => {} })
    filo.accendi(true)
    await aspetta(300)
    filo.accendi(false)
    server.close()
    assert.equal(quanti, 2)
  })
})

describe('il timbro chiesto dal mixer', () => {
  const timbro = (v) => leggiRigaMixer(riga({ timbro: v })).timbro

  test('assente, vuoto o storto vuol dire nessun timbro', () => {
    for (const v of [undefined, null, 3, 'x', {}, { eq: [0, 0, 0, 0, 0] }, { eq: [1, 2] }, { compressore: {} }]) {
      assert.equal(timbro(v), null)
    }
  })

  test('i valori si stringono, e una parte storta non porta via le altre', () => {
    assert.deepEqual(timbro({ tagliaBassiHz: 80, compressore: { sogliaDb: -200, rapporto: 99, recuperoDb: -3 }, eq: 'x' }), {
      tagliaBassiHz: 80,
      compressore: { sogliaDb: -60, rapporto: 20, recuperoDb: 0 },
      eq: null
    })
    assert.deepEqual(timbro({ tagliaBassiHz: 1, eq: [3, 40, null, 0, -40] }), {
      tagliaBassiHz: 20,
      compressore: null,
      eq: [3, 12, 0, 0, -12]
    })
  })

  test('la compensazione di Web Audio e quella della specifica', () => {
    // Soglia -20, rapporto 4: a fondo scala escono -15 dB, e la specifica ne rida' il 60%.
    assert.equal(compensazioneDb(-20, 4), 9)
    assert.ok(Math.abs(compensazioneDb(-20, 1)) < 1e-12)
  })
})
