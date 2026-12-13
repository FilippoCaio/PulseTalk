import type { TimbroMixer } from '@shared/pulseMixer'

/**
 * Il timbro della voce deciso da Pulse Mixer: taglia-bassi, compressore,
 * equalizzatore.
 *
 * PulseTalk di suo non ha queste manopole, e chi non usa il mixer non deve
 * pagarle: senza timbro i nodi non esistono e la catena resta quella di
 * sempre, campione per campione.
 *
 * Sta fra la manopola e il limitatore. Dopo il cancello, cosi' la soglia e il
 * misuratore continuano a vedere la voce di prima; prima del limitatore,
 * perche' alzare una banda o il recupero del compressore puo' sfondare, ed e'
 * il limitatore che lo impedisce.
 */

/** Le stesse cinque bande dell'equalizzatore di Pulse Mixer. */
const FREQUENZE = [80, 250, 1000, 4000, 12000]
const Q_CAMPANA = 0.9
/** Butterworth. Per il passa-alto Web Audio vuole il Q in decibel. */
const Q_PASSA_ALTO_DB = 20 * Math.log10(Math.SQRT1_2)

/**
 * Quanto Web Audio alza da solo il suono dopo un compressore senza ginocchio.
 * Lo prescrive la specifica, e Pulse Mixer non lo fa: si toglie, o il recupero
 * scelto la' arriverebbe qui piu' alto.
 */
export function compensazioneDb(sogliaDb: number, rapporto: number): number {
  return -0.6 * (sogliaDb - sogliaDb / rapporto)
}

const lineare = (db: number): number => Math.pow(10, db / 20)

export interface Timbro {
  entrata: AudioNode
  uscita: AudioNode
  /**
   * Gira i nodi che ci sono gia'. Falso se servirebbero nodi diversi: allora
   * va rifatto. Trascinando un cursore si passa sempre di qui, e rifare i
   * filtri a ogni scatto azzererebbe la loro memoria: sono schiocchi.
   */
  gira(timbro: TimbroMixer | null): boolean
}

/** I nodi del timbro gia' in fila, o `null` se non c'e' niente da fare. */
export function creaTimbro(contesto: BaseAudioContext, voluto: TimbroMixer | null): Timbro | null {
  if (!voluto) return null
  const nodi: AudioNode[] = []

  const taglio = voluto.tagliaBassiHz !== null ? contesto.createBiquadFilter() : null
  if (taglio) {
    taglio.type = 'highpass'
    taglio.Q.value = Q_PASSA_ALTO_DB
    nodi.push(taglio)
  }

  const compressore = voluto.compressore ? contesto.createDynamicsCompressor() : null
  const recupero = compressore ? contesto.createGain() : null
  if (compressore && recupero) {
    compressore.knee.value = 0
    compressore.attack.value = 0.005
    compressore.release.value = 0.12
    nodi.push(compressore, recupero)
  }

  const bande = voluto.eq
    ? FREQUENZE.map((frequenza, i) => {
        const banda = contesto.createBiquadFilter()
        banda.type = i === 0 ? 'lowshelf' : i === FREQUENZE.length - 1 ? 'highshelf' : 'peaking'
        banda.frequency.value = frequenza
        banda.Q.value = Q_CAMPANA
        nodi.push(banda)
        return banda
      })
    : null

  if (!nodi.length) return null
  nodi.reduce((da, a) => da.connect(a))

  const applica = (timbro: TimbroMixer, imposta: (parametro: AudioParam, valore: number) => void): void => {
    if (taglio && timbro.tagliaBassiHz !== null) imposta(taglio.frequency, timbro.tagliaBassiHz)
    if (compressore && recupero && timbro.compressore) {
      const { sogliaDb, rapporto, recuperoDb } = timbro.compressore
      imposta(compressore.threshold, sogliaDb)
      imposta(compressore.ratio, rapporto)
      imposta(recupero.gain, lineare(recuperoDb - compensazioneDb(sogliaDb, rapporto)))
    }
    bande?.forEach((banda, i) => imposta(banda.gain, timbro.eq?.[i] ?? 0))
  }
  applica(voluto, (parametro, valore) => {
    parametro.value = valore
  })

  return {
    entrata: nodi[0],
    uscita: nodi[nodi.length - 1],
    gira: (timbro) => {
      const stessi =
        !!timbro &&
        (timbro.tagliaBassiHz !== null) === !!taglio &&
        !!timbro.compressore === !!compressore &&
        !!timbro.eq === !!bande
      if (stessi) {
        applica(timbro, (parametro, valore) =>
          parametro.setTargetAtTime(valore, contesto.currentTime, 0.02)
        )
      }
      return stessi
    }
  }
}
