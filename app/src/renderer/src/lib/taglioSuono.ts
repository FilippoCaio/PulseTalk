import type { LimitiSuoni } from '@shared/tipi'
import { traduciOra } from './usaLingua'

/**
 * Il taglierino dei suoni: un file lungo entra, i primi secondi restano.
 *
 * ## Perche' tagliare invece che rifiutare
 *
 * Un effetto sonoro lo si trova dentro a un video di dieci minuti, dentro a una
 * canzone, dentro a una raccolta di quaranta minuti. Prima questa app diceva
 * «piu' di 6 secondi» e finiva li': la cosa da fare era aprire un editor audio,
 * tagliare, esportare, tornare qui. Quattro passaggi fuori dall'app per una
 * cosa che l'app sa fare da sola in mezzo secondo — perche' il file lo ha gia'
 * decodificato per misurarne la durata.
 *
 * Quindi adesso lo taglia: prende i primi secondi che il server accetta, butta
 * il resto, ricodifica in MP3 e carica quello. Chi ha caricato lo viene a
 * sapere — non e' una cosa da fare di nascosto — ma non deve fare niente.
 *
 * ## Perche' MP3 e non WAV
 *
 * Perche' il tetto non e' solo di secondi, e' anche di byte: un MB di serie.
 * Sei secondi di WAV stereo a 48 kHz sono 1,1 MB e non ci starebbero, mentre
 * gli stessi sei secondi in MP3 a 128 kbps sono 96 KB. Un WAV avrebbe voluto
 * dire scendere a mono e dimezzare la frequenza per stare dentro al tetto,
 * cioe' peggiorare il suono per risparmiare un encoder da 90 KB.
 *
 * ## Chi non viene toccato
 *
 * Un file gia' corto e gia' leggero **non passa di qui**: si carica com'e',
 * byte per byte. Ricodificare per abitudine vorrebbe dire far perdere qualita'
 * al 90% dei file per il bene del 10% — e un MP3 gia' compresso ricompresso
 * suona peggio, sempre.
 */

/** Quanto puo' pesare il file che arriva, prima ancora di guardarci dentro. */
const INGRESSO_MAX = 64 * 1024 * 1024

/**
 * A che frequenza si ricodifica.
 *
 * 44,1 kHz e non i 48 del contesto audio, perche' e' la frequenza che lame
 * conosce meglio ed e' quella di tutti gli MP3 che si trovano in giro. La
 * conversione la fa l'`OfflineAudioContext` mentre taglia, in un giro solo.
 */
const RESA = 44100

/** I bitrate da provare, dal migliore in giu'. Vince il primo che ci sta. */
const BITRATE = [128, 96, 64, 48, 32]

/**
 * Quanto spazio lasciare libero sotto al tetto del server.
 *
 * Un MP3 a bitrate costante e' prevedibile al byte, ma l'intestazione e
 * l'ultimo blocco incompleto aggiungono qualche centinaio di byte: arrivare al
 * 99,9% del tetto per poi prendersi un 413 sarebbe stupido.
 */
const MARGINE = 0.92

/** La dissolvenza in coda, in secondi: un taglio netto fa «tac». */
const DISSOLVENZA = 0.02

/** Un blocco di campioni per canale, la misura che vuole lame. */
const BLOCCO = 1152

/** Ogni quanti blocchi restituire il thread a chi disegna. */
const RESPIRO = 200

/** Il file pronto per il caricamento, e cosa gli e' successo per arrivarci. */
export interface SuonoPronto {
  file: File
  /** Quanti secondi di audio ci sono dentro, davvero. */
  secondi: number
  /** Vero se e' stato accorciato: il pannello lo dice a chi ha caricato. */
  accorciato: boolean
}

/** Quando il file non si puo' proprio prendere: il motivo, in tre parole. */
export class TroppoGrosso extends Error {
  constructor() {
    super(traduciOra('more than {mb} MB: too much to read', { mb: INGRESSO_MAX / (1024 * 1024) }))
  }
}

/** Il file e' oltre a cio' che si riesce a leggere in memoria? */
export function illeggibile(file: File): boolean {
  return file.size > INGRESSO_MAX
}

/** Restituisce il thread a chi disegna, per un giro di schermo. */
function respira(): Promise<void> {
  return new Promise((fatto) => setTimeout(fatto, 0))
}

/**
 * Da campioni in virgola mobile a interi a 16 bit, che e' cio' che lame vuole.
 *
 * Il positivo e il negativo hanno due fondiscala diversi — 32767 e -32768 — e
 * usare lo stesso per tutti e due significa o troncare il picco negativo o
 * far sballare di un bit quello positivo. Costa un `if` per campione.
 */
function a16(dati: Float32Array): Int16Array {
  const fuori = new Int16Array(dati.length)
  for (let i = 0; i < dati.length; i += 1) {
    const v = dati[i] < -1 ? -1 : dati[i] > 1 ? 1 : dati[i]
    fuori[i] = v < 0 ? v * 0x8000 : v * 0x7fff
  }
  return fuori
}

/**
 * Il primo pezzo del suono, tagliato e riportato a 44,1 kHz.
 *
 * L'`OfflineAudioContext` fa tre cose insieme e nessuna a mano: taglia — perche'
 * `start(0, 0, secondi)` legge solo quel tratto —, riporta alla frequenza
 * giusta, e sfuma la coda. Renderizza piu' veloce del tempo reale: sei secondi
 * di audio si preparano in qualche decina di millisecondi.
 */
async function primoPezzo(
  suono: AudioBuffer,
  secondi: number,
  canali: number,
  sfuma: boolean
): Promise<AudioBuffer> {
  const fuori = new OfflineAudioContext(canali, Math.ceil(secondi * RESA), RESA)

  const sorgente = fuori.createBufferSource()
  sorgente.buffer = suono

  const manopola = fuori.createGain()
  if (sfuma && secondi > DISSOLVENZA * 2) {
    // Solo se e' stato tagliato: un suono finito per conto suo finisce gia'
    // dove voleva, e sfumargli gli ultimi 20 ms sarebbe rovinarne la coda.
    manopola.gain.setValueAtTime(1, secondi - DISSOLVENZA)
    manopola.gain.linearRampToValueAtTime(0, secondi)
  }

  sorgente.connect(manopola).connect(fuori.destination)
  sorgente.start(0, 0, secondi)
  return fuori.startRendering()
}

/**
 * Da AudioBuffer a MP3, un blocco alla volta.
 *
 * A blocchi e non tutto insieme perche' lame e' JavaScript e gira sul thread
 * che disegna: sei secondi costano un paio di decimi, sessanta ne costerebbero
 * due pieni, e due secondi di finestra congelata si vedono. Ogni duecento
 * blocchi — poco meno di cinque secondi di audio — si lascia respirare.
 */
async function inMp3(suono: AudioBuffer, kbps: number): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs')

  const canali = suono.numberOfChannels
  const sinistra = a16(suono.getChannelData(0))
  const destra = canali > 1 ? a16(suono.getChannelData(1)) : null

  const encoder = new Mp3Encoder(canali, suono.sampleRate, kbps)
  const pezzi: Uint8Array[] = []

  for (let dove = 0, giri = 0; dove < sinistra.length; dove += BLOCCO, giri += 1) {
    const fine = Math.min(dove + BLOCCO, sinistra.length)
    const dati = destra
      ? encoder.encodeBuffer(sinistra.subarray(dove, fine), destra.subarray(dove, fine))
      : encoder.encodeBuffer(sinistra.subarray(dove, fine))
    if (dati.length > 0) pezzi.push(dati)
    if (giri % RESPIRO === RESPIRO - 1) await respira()
  }

  const coda = encoder.flush()
  if (coda.length > 0) pezzi.push(coda)

  return new Blob(pezzi as BlobPart[], { type: 'audio/mpeg' })
}

/** Il nome del file con l'estensione cambiata in `.mp3`. */
function conEstensioneMp3(nome: string): string {
  return `${nome.replace(/\.[^.]+$/, '') || 'suono'}.mp3`
}

/**
 * Prepara un file per la pulsantiera: com'e', o tagliato e ricodificato.
 *
 * `suono` e' il file gia' decodificato — chi chiama lo ha decodificato comunque
 * per misurarne la durata, e decodificarlo due volte sarebbe pagare due volte
 * la stessa cosa. Se non si e' riusciti a decodificarlo (`null`), il file passa
 * com'e' ed e' il server a dire di si' o di no: un formato che il browser non
 * conosce non e' per forza un formato rotto.
 */
export async function preparaSuono(
  file: File,
  suono: AudioBuffer | null,
  limiti: LimitiSuoni | null
): Promise<SuonoPronto> {
  if (illeggibile(file)) throw new TroppoGrosso()

  const durata = suono?.duration ?? 0
  if (!suono || !limiti) return { file, secondi: durata, accorciato: false }

  const lungo = durata > limiti.secondiMax + 0.2
  const pesante = file.size > limiti.dimensioneMax
  if (!lungo && !pesante) return { file, secondi: durata, accorciato: false }

  // I secondi che si tengono, e il bitrate con cui ci stanno. Un MP3 a bitrate
  // costante pesa `kbps/8` KB al secondo e basta, quindi la scelta si fa con
  // una moltiplicazione invece che provando a codificare e ricominciando.
  const secondi = Math.min(durata, limiti.secondiMax)
  const tetto = limiti.dimensioneMax * MARGINE
  const kbps = BITRATE.find((b) => (b * 1000 * secondi) / 8 <= tetto) ?? BITRATE[BITRATE.length - 1]

  // Il caso storto: un tetto di byte cosi' basso che nemmeno il bitrate piu'
  // magro ci sta nei secondi concessi. Allora si accorcia ancora — meglio tre
  // secondi che si sentono di sei che non si caricano.
  const possibili = Math.min(secondi, tetto / ((kbps * 1000) / 8))

  // Sotto ai 64 kbps lo stereo e' un lusso che si paga in scalini e fruscio:
  // gli stessi byte spesi su un canale solo suonano meglio.
  const canali = kbps <= 64 ? 1 : Math.min(2, suono.numberOfChannels)

  const pezzo = await primoPezzo(suono, possibili, canali, lungo)
  const blob = await inMp3(pezzo, kbps)

  return {
    file: new File([blob], conEstensioneMp3(file.name), { type: 'audio/mpeg' }),
    secondi: possibili,
    accorciato: lungo || possibili < durata
  }
}
