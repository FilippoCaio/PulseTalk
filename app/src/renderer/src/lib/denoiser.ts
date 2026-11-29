import { RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor'
import indirizzoWorklet from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url&no-inline'
import indirizzoWasm from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url&no-inline'
import indirizzoWasmSimd from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url&no-inline'

/**
 * Il soppressore del rumore «forte»: RNNoise, in WebAssembly, dentro a un
 * AudioWorklet.
 *
 * ## Perche' non basta quello di Chromium
 *
 * La soppressione che Chromium fa dentro a `getUserMedia` e' quella classica
 * di WebRTC: stima lo spettro del rumore nei silenzi e lo sottrae. Funziona
 * benissimo su cio' che non cambia - la ventola, il ronzio, il soffio del
 * preamplificatore - e non vede niente di cio' che cambia: la tastiera, il
 * mouse, un cane, una tazza sul tavolo. Sono proprio i rumori di cui la gente
 * si lamenta in chiamata. RNNoise e' una rete neurale piccola (qualche decina
 * di migliaia di pesi) addestrata a riconoscere la voce, e toglie anche quelli.
 *
 * ## Il prezzo
 *
 * Una decina di millesimi di ritardo (lavora a blocchi di 480 campioni) e un
 * po' di processore: su qualunque macchina di questo decennio, meno dell'uno
 * per cento di un core. Lavora a 48 kHz e solo a 48 kHz: la catena del
 * microfono apre il suo AudioContext a quella frequenza apposta.
 *
 * ## Da dove arriva
 *
 * Tre file della libreria, presi per indirizzo e non impacchettati: il worklet
 * (che il thread dell'audio vuole caricare da un URL suo) e i due binari,
 * normale e SIMD. Vite li copia cosi' come sono (`?url&no-inline`, come
 * `codaPcm.worklet.js`) e li serve dalla stessa origine della pagina, cioe'
 * dentro alla CSP. Per compilarli la CSP ha bisogno di `'wasm-unsafe-eval'`
 * (vedi `main/index.ts`), e il servitore di loopback del tipo giusto per i
 * `.wasm` (vedi `main/sito.ts`).
 *
 * Se qualcosa di tutto cio' manca - la pagina servita da `file://`, una CSP
 * piu' stretta su un server web, un browser senza AudioWorklet - questa
 * funzione lancia, e la catena del microfono ripiega sul filtro di Chromium.
 * Il microfono non deve mai restare muto perche' il filtro non si e' caricato.
 *
 * ## Perche' tanti controlli
 *
 * Il worklet della libreria, se il binario non gli va, non lo dice a nessuno:
 * il suo `process` resta senza elaborazione e restituisce silenzio, per sempre.
 * Era il caso peggiore possibile - il microfono «acceso», la barra ferma, e
 * dall'altra parte niente. Per questo il binario si scarica e si compila qui,
 * sul thread della pagina, dove un errore si vede (una 404 servita come HTML,
 * una CSP senza `'wasm-unsafe-eval'`, un file troncato); e per questo, a nodo
 * creato, si aspetta di vederlo restituire suono prima di consegnarlo.
 */

/**
 * Il binario, scaricato una volta per tutta la vita della pagina.
 *
 * Un AudioContext nuovo vuole il suo `addModule`, ma il binario e' sempre lo
 * stesso: riscaricarlo a ogni riapertura del microfono - che succede a ogni
 * cambio di dispositivo - sarebbe un ritardo in piu' proprio quando si
 * aspetta di sentire la propria voce tornare.
 */
let binario: Promise<ArrayBuffer> | null = null

/** Scarica un binario e lo controlla. `null` se questo browser non lo regge. */
async function scaricaWasm(indirizzo: string): Promise<ArrayBuffer | null> {
  const risposta = await fetch(indirizzo)
  if (!risposta.ok) throw new Error(`RNNoise: ${indirizzo} ha risposto ${risposta.status}`)
  const dati = await risposta.arrayBuffer()
  // `validate` dice no anche a un binario sano che usa istruzioni che questo
  // motore non ha - le SIMD - ed e' cosi' che si sceglie fra i due.
  return WebAssembly.validate(dati) ? dati : null
}

function caricaBinario(): Promise<ArrayBuffer> {
  if (!binario) {
    binario = (async () => {
      const dati = (await scaricaWasm(indirizzoWasmSimd)) ?? (await scaricaWasm(indirizzoWasm))
      if (!dati) throw new Error('RNNoise: binario non valido per questo browser')
      // Compilarlo qui serve solo a vedere se si puo': una CSP senza
      // `'wasm-unsafe-eval'` lo vieta, e la stessa CSP vale nel worklet, che
      // pero' fallirebbe in silenzio.
      await WebAssembly.compile(dati)
      return dati
    })().catch((errore) => {
      // Un fallimento non si tiene in memoria: un buco di rete al primo
      // tentativo non deve condannare il filtro per tutta la sessione.
      binario = null
      throw errore
    })
  }
  return binario
}

/** Quanto si aspetta che il worklet cominci a restituire suono. */
const ATTESA_AVVIO_MS = 1500

/**
 * Aspetta che il nodo restituisca suono, cioe' che il worklet abbia davvero
 * caricato RNNoise.
 *
 * Gli si fa entrare un tono basso - un la a meno quaranta decibel - e si
 * guarda se dall'altra parte esce qualcosa diverso da zero. Finche' il modulo
 * non e' pronto il worklet restituisce zeri esatti; RNNoise un tono lo
 * attenua, ma non lo porta mai a zero esatto. Il tono non va da nessuna
 * parte: il nodo non e' ancora attaccato a niente, e l'analizzatore della
 * prova si stacca appena finita.
 *
 * Con un contesto fermo (`suspended`) non si puo' sentire niente, e la prova
 * non si fa: ci si fida della compilazione riuscita in `caricaBinario`.
 */
async function aspettaAvvio(contesto: AudioContext, nodo: AudioWorkletNode): Promise<void> {
  if (contesto.state !== 'running') return
  let rotto: string | null = null
  const suErrore = (): void => {
    rotto = 'il processore del worklet si e\' fermato con un errore'
  }
  nodo.addEventListener('processorerror', suErrore)
  const tono = contesto.createOscillator()
  tono.frequency.value = 440
  const piano = contesto.createGain()
  piano.gain.value = 0.01
  const orecchio = contesto.createAnalyser()
  orecchio.fftSize = 2048
  tono.connect(piano).connect(nodo)
  nodo.connect(orecchio)
  tono.start()
  const campioni = new Float32Array(orecchio.fftSize)
  try {
    const limite = performance.now() + ATTESA_AVVIO_MS
    while (performance.now() < limite) {
      if (rotto) throw new Error(rotto)
      await new Promise((fatto) => setTimeout(fatto, 40))
      orecchio.getFloatTimeDomainData(campioni)
      if (campioni.some((v) => v !== 0)) return
    }
    throw new Error(`RNNoise: il worklet non ha restituito suono entro ${ATTESA_AVVIO_MS} ms`)
  } finally {
    nodo.removeEventListener('processorerror', suErrore)
    try {
      tono.stop()
    } catch {
      // gia' fermo
    }
    try {
      tono.disconnect()
      piano.disconnect()
      nodo.disconnect(orecchio)
    } catch {
      // gia' staccati
    }
  }
}

export interface Denoiser {
  /** Il nodo da mettere in fila: entra il microfono, esce la voce pulita. */
  nodo: AudioNode
  /** Libera la memoria del modulo nel thread dell'audio. */
  distruggi(): void
}

/**
 * Prepara RNNoise dentro a un contesto gia' aperto.
 *
 * `canali` e' quanti ne deve pulire: uno per la voce, due per la musica (dove
 * pero' di serie e' spento - vedi `SoppressioneRumore`).
 *
 * Lancia se RNNoise non e' davvero partito: chi chiama ripiega sul filtro di
 * Chromium, e un nodo che restituisce silenzio non esce mai di qui.
 */
export async function creaDenoiser(contesto: AudioContext, canali: number): Promise<Denoiser> {
  if (!contesto.audioWorklet) throw new Error('AudioWorklet non disponibile')
  if (contesto.sampleRate !== 48000) {
    // RNNoise e' addestrato a 48 kHz e non ricampiona: a un'altra frequenza
    // non sbaglia di poco, toglie la voce e lascia il rumore.
    throw new Error(`RNNoise vuole 48000 Hz, il contesto e' a ${contesto.sampleRate}`)
  }
  const [wasm] = await Promise.all([caricaBinario(), contesto.audioWorklet.addModule(indirizzoWorklet)])
  const nodo = new RnnoiseWorkletNode(contesto, {
    maxChannels: Math.max(1, Math.min(2, canali)),
    // Una copia per nodo: l'ArrayBuffer passa per clonazione strutturata, e
    // quello in memoria resta buono per la prossima catena.
    wasmBinary: wasm.slice(0)
  })
  const distruggi = (): void => {
    try {
      nodo.disconnect()
    } catch {
      // gia' staccato
    }
    nodo.destroy()
  }
  try {
    await aspettaAvvio(contesto, nodo)
  } catch (errore) {
    distruggi()
    throw errore
  }
  return { nodo, distruggi }
}
