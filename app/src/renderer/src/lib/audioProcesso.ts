import { ponte } from '../ponte'
import { frase } from './usaLingua'
import indirizzoCodaPcm from './codaPcm.worklet.js?url&no-inline'

/**
 * I campioni che arrivano dal processo condiviso, rimessi dentro a una traccia.
 *
 * Dall'altra parte c'e' un eseguibile che cattura l'audio di *un* processo — o
 * di tutto il computer tranne noi — e scrive campioni grezzi: 48000 Hz, due
 * canali, 16 bit interi con segno, interlacciati. Vedi `main/audioProcesso.ts`
 * per il perche' quella strada esista, che e' la parte che conta.
 *
 * Qui c'e' solo il pezzo che li rimette in una `MediaStreamTrack`, cosi' che
 * da `pubblica.ts` in giu' nessuno debba sapere da dove vengono: e' una
 * traccia audio come quella che consegnava `getDisplayMedia`, e prende la sua
 * strada.
 *
 * ## Il thread della pagina non li vede passare
 *
 * I campioni viaggiano su una `MessagePort` aperta dal processo principale, e
 * la porta finisce dentro a un AudioWorklet (`codaPcm.worklet.js`): da li' in
 * poi coda, cuscino e conversione stanno sul thread dell'audio. Prima
 * passavano dall'IPC al thread della pagina e da li' a uno ScriptProcessor, che
 * gira anche lui sul thread della pagina: ogni ridisegno pesante di React
 * durante una chiamata era un buco che si sentiva come uno schiocco.
 *
 * ## Il ripiego
 *
 * Il worklet si carica per indirizzo, e la pagina servita da `file://` — il
 * caso in cui il servitore di loopback non parte, vedi `main/sito.ts` — non
 * puo' caricare moduli. Li' si torna allo ScriptProcessor, che legge la stessa
 * porta dal thread della pagina: peggio, ma suona.
 */

const FREQUENZA = 48000

/**
 * Quanto suono si tiene da parte prima di suonarlo.
 *
 * I campioni fanno un giro — l'eseguibile, una pipe, il processo principale,
 * la porta — e non arrivano a intervalli regolari: un pacchetto in ritardo,
 * con la coda vuota, e' un buco che si sente come uno schiocco. Sul thread
 * dell'audio bastano ottanta millesimi; il ripiego, che dipende dal thread
 * della pagina, ne vuole di piu'.
 */
const CUSCINO_WORKLET = Math.round(FREQUENZA * 0.08)
const CUSCINO_RIPIEGO = Math.round(FREQUENZA * 0.12)

/**
 * E quanto e' troppo.
 *
 * Se chi consuma va piu' piano di chi produce la coda cresce e il suono va
 * sempre piu' in ritardo, per sempre. Oltre mezzo secondo si butta via il
 * passato e si torna al cuscino.
 */
const CODA_MASSIMA = Math.round(FREQUENZA * 0.5)

export interface AudioDiProcesso {
  /** La traccia da pubblicare, indistinguibile da una catturata. */
  traccia: MediaStreamTrack
  /** Vero se e' l'audio di una sola applicazione, falso se e' tutto tranne noi. */
  soloQuestaApplicazione: boolean
  /**
   * Quello che l'eseguibile ha trovato prima di partire e che puo' rimettere il
   * microfono dentro alla condivisione, una voce per riga: `ascolto <nome del
   * microfono>` oppure `mixer <eseguibile>`. Vuoto quasi sempre.
   */
  avvisi: string[]
  chiudi(): Promise<void>
  /**
   * Chiamata quando l'eseguibile muore per conto suo — il servizio audio
   * riavviato, l'applicazione catturata chiusa, un crash — e non perche'
   * qualcuno ha chiuso la cattura. Torna la funzione per smettere di ascoltare.
   *
   * La traccia a quel punto e' gia' finita davvero, con tanto di evento
   * 'ended': chi la guarda con quello non ha bisogno anche di questo, che
   * serve a chi deve dire *perche'* il suono se n'e' andato.
   */
  onFinita(fn: () => void): () => void
}

/**
 * Quante catture di tutto il sistema sono vive in questa pagina.
 *
 * La regola vera sta nel processo principale, che rifiuta la seconda. Saperlo
 * anche qui serve a `pubblica.ts` per non chiederla nemmeno quando e' chiaro
 * che verrebbe rifiutata — e per capire, cambiando schermo a una condivisione
 * che l'audio di sistema lo ha gia', che la cattura vecchia va spenta prima di
 * chiedere quella nuova.
 */
let catturediSistemaVive = 0

export function audioDiSistemaInUso(): boolean {
  return catturediSistemaVive > 0
}

/** Il nodo che suona la coda, e come spegnerlo. */
interface Consegna {
  nodo: AudioNode
  spegni(): void
}

async function consegnaWorklet(contesto: AudioContext, porta: MessagePort): Promise<Consegna> {
  await contesto.audioWorklet.addModule(indirizzoCodaPcm)
  const nodo = new AudioWorkletNode(contesto, 'pulsetalk-coda-pcm', {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    processorOptions: { cuscino: CUSCINO_WORKLET, massimo: CODA_MASSIMA }
  })
  // La porta si trasferisce: da qui in poi e' del thread dell'audio, e la
  // pagina non la puo' piu' nemmeno leggere.
  nodo.port.postMessage({ porta }, [porta])
  return {
    nodo,
    spegni: () => {
      nodo.port.postMessage('chiudi')
      nodo.port.close()
    }
  }
}

/**
 * Lo ScriptProcessor di prima, per le pagine che un worklet non lo caricano.
 *
 * Deprecato, e gira sul thread della pagina: lo si usa solo quando l'altra
 * strada e' chiusa. La coda e' la stessa del worklet, scritta per esteso.
 */
function consegnaRipiego(contesto: AudioContext, porta: MessagePort): Consegna {
  let coda: Int16Array[] = []
  let quadriInCoda = 0
  let lettiDalPrimo = 0
  let resto = new Uint8Array(0)
  let scorre = false

  porta.onmessage = (evento: MessageEvent<Uint8Array>): void => {
    let dati = evento.data
    if (!(dati instanceof Uint8Array)) return
    if (resto.length) {
      const unito = new Uint8Array(resto.length + dati.length)
      unito.set(resto, 0)
      unito.set(dati, resto.length)
      dati = unito
    }
    const quadri = Math.floor(dati.length / 4)
    resto = dati.slice(quadri * 4)
    if (!quadri) return
    coda.push(new Int16Array(dati.slice(0, quadri * 4).buffer))
    quadriInCoda += quadri
    let daButtare = quadriInCoda > CODA_MASSIMA ? quadriInCoda - CUSCINO_RIPIEGO : 0
    while (daButtare > 0 && coda.length) {
      const disponibili = coda[0].length / 2 - lettiDalPrimo
      if (disponibili > daButtare) {
        lettiDalPrimo += daButtare
        quadriInCoda -= daButtare
        daButtare = 0
      } else {
        coda.shift()
        lettiDalPrimo = 0
        quadriInCoda -= disponibili
        daButtare -= disponibili
      }
    }
  }

  const nodo = contesto.createScriptProcessor(1024, 1, 2)
  // Uno ScriptProcessor viene chiamato solo se qualcosa lo tira: una sorgente
  // costante a zero in ingresso e' il gancio che lo tiene vivo.
  const zero = contesto.createConstantSource()
  zero.offset.value = 0
  zero.connect(nodo)
  zero.start()

  nodo.onaudioprocess = (evento): void => {
    const sinistro = evento.outputBuffer.getChannelData(0)
    const destro = evento.outputBuffer.getChannelData(1)
    if (!scorre && quadriInCoda >= CUSCINO_RIPIEGO) scorre = true
    for (let i = 0; i < sinistro.length; i++) {
      if (!scorre || quadriInCoda === 0) {
        if (scorre) scorre = false
        sinistro[i] = 0
        destro[i] = 0
        continue
      }
      const primo = coda[0]
      sinistro[i] = primo[lettiDalPrimo * 2] / 32768
      destro[i] = primo[lettiDalPrimo * 2 + 1] / 32768
      lettiDalPrimo++
      quadriInCoda--
      if (lettiDalPrimo * 2 >= primo.length) {
        coda.shift()
        lettiDalPrimo = 0
      }
    }
  }

  return {
    nodo,
    spegni: () => {
      nodo.onaudioprocess = null
      porta.onmessage = null
      porta.close()
      zero.stop()
      zero.disconnect()
      coda = []
      quadriInCoda = 0
    }
  }
}

/**
 * Accende la cattura per una sorgente e restituisce la traccia.
 *
 * Torna un errore quando non si puo': nel browser, su una macchina senza
 * l'eseguibile, o se il servizio audio rifiuta. Chi chiama lo deve sapere,
 * perche' cambia cosa sentiranno gli altri.
 */
export async function catturaAudioDiProcesso(
  sorgenteId: string
): Promise<{ audio: AudioDiProcesso } | { errore: string }> {
  const esito = await ponte.avviaAudioProcesso(sorgenteId)
  if ('errore' in esito) return { errore: esito.errore }

  const id = esito.id
  const porta = await ponte.portaAudioProcesso(id)
  if (!porta) {
    ponte.fermaAudioProcesso(id)
    return { errore: frase('I could not prepare the audio for the share.') }
  }

  const contesto = new AudioContext({ latencyHint: 'interactive', sampleRate: FREQUENZA })
  let consegna: Consegna
  try {
    consegna = await consegnaWorklet(contesto, porta)
  } catch {
    consegna = consegnaRipiego(contesto, porta)
  }

  let finita = false
  const smettiDiAspettare = ponte.onAudioProcessoFinito((quale) => {
    if (quale === id) finita = true
  })

  const destinazione = contesto.createMediaStreamDestination()
  consegna.nodo.connect(destinazione)
  await contesto.resume().catch(() => {})

  const traccia = destinazione.stream.getAudioTracks()[0]
  const spegniTutto = async (): Promise<void> => {
    smettiDiAspettare()
    if (!finita) ponte.fermaAudioProcesso(id)
    consegna.spegni()
    consegna.nodo.disconnect()
    await contesto.close().catch(() => {})
  }

  if (!traccia) {
    await spegniTutto()
    return { errore: frase('I could not prepare the audio for the share.') }
  }

  /**
   * Fermare la traccia spegne anche l'eseguibile.
   *
   * Da qui in poi questa traccia gira per l'applicazione come una qualunque:
   * finisce dentro a LiveKit, viene scambiata da `replaceTrack`, fermata dai
   * cleanup di `pubblica.ts`. Tutti quei punti sanno fare una cosa sola —
   * `stop()` — e nessuno di loro ha motivo di sapere che dietro c'e' un
   * processo separato che sta registrando l'audio di qualcuno.
   */
  const fermaDavvero = traccia.stop.bind(traccia)
  traccia.stop = (): void => {
    fermaDavvero()
    void chiudi()
  }

  const soloQuestaApplicazione = sorgenteId.startsWith('window:')
  let postoTenuto = !soloQuestaApplicazione
  if (postoTenuto) catturediSistemaVive++
  const liberaPosto = (): void => {
    if (!postoTenuto) return
    postoTenuto = false
    catturediSistemaVive--
  }
  // L'eseguibile puo' anche morire da solo: in quel caso il processo
  // principale ha gia' liberato il posto, e qui deve succedere lo stesso.
  //
  // E la traccia deve finire davvero. Prima restava viva e muta: il worklet
  // continuava a mandare silenzio, la condivisione risultava "con audio" e
  // nessuno sapeva che non arrivava piu' niente. `stop()` da solo non manda
  // 'ended' — per le specifiche lo manda solo una fine che non viene da chi
  // usa la traccia — e allora lo si manda a mano: e' l'evento su cui
  // `pubblica.ts` toglie l'audio o chiude la condivisione.
  const aspettanoLaFine = new Set<() => void>()
  const smettiDiGuardareLaFine = ponte.onAudioProcessoFinito((quale) => {
    if (quale !== id) return
    liberaPosto()
    if (chiusa) return
    void chiudi()
    traccia.dispatchEvent(new Event('ended'))
    for (const fn of [...aspettanoLaFine]) {
      try {
        fn()
      } catch {
        // Uno che non sa gestirla non deve impedire agli altri di saperlo.
      }
    }
    aspettanoLaFine.clear()
  })

  let chiusa = false
  const chiudi = async (): Promise<void> => {
    if (chiusa) return
    chiusa = true
    // Subito, prima di qualunque attesa: chi chiude per poi chiedere una
    // cattura nuova deve trovare il posto gia' libero.
    liberaPosto()
    smettiDiGuardareLaFine()
    fermaDavvero()
    await spegniTutto()
  }

  // I campi in piu' non passano dal tipo del ponte, che resta quello di prima
  // per non toccare chi non li usa: si leggono qui, dove servono.
  const avvisi = (esito as { avvisi?: unknown }).avvisi
  return {
    audio: {
      traccia,
      soloQuestaApplicazione,
      avvisi: Array.isArray(avvisi) ? avvisi.filter((a): a is string => typeof a === 'string') : [],
      chiudi,
      onFinita: (fn) => {
        aspettanoLaFine.add(fn)
        return () => {
          aspettanoLaFine.delete(fn)
        }
      }
    }
  }
}
