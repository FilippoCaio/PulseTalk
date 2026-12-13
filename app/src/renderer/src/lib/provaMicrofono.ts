import { configuraAnalizzatoreVoce } from './spettroVoce'
import type { ModoAudio } from '@shared/qualita'
import type { SoppressioneRumore } from '@shared/tipi'
import { unCanale, vincoliMicrofono, type SceltaEco } from './microfono'
import { creaDenoiser, type Denoiser } from './denoiser'
import { seguiUscita } from './uscitaAudio'
/**
 * La prova del microfono, indipendente dalla chiamata.
 *
 * Serve proprio quando NON si e' in stanza: si aprono le impostazioni prima di
 * entrare, si parla, e si vede se il microfono giusto e' selezionato e a che
 * livello arriva la voce. Per questo apre un suo `getUserMedia` invece di
 * appoggiarsi alla catena della sessione, che fuori dalla stanza non esiste.
 *
 * Il ritorno all'orecchio ("sentiti") e' spento di partenza: senza cuffie
 * innesca un fischio in due secondi, ed e' il primo modo in cui una prova del
 * microfono fa scappare chi la stava provando. Quando e' acceso suona
 * sull'uscita scelta nelle impostazioni (`seguiUscita`), e non sul
 * predefinito di Windows: se la chiamata e la cancellazione dell'eco stanno su
 * un dispositivo e il ritorno su un altro, il ritorno rientra nel microfono
 * come un'eco che nessun filtro sa di dover togliere.
 */
import { apriMicrofonoScelto } from './usaDispositivi'
import { boccaDaSpettro, rapportiDaSpettro, type Rapporti } from './vociAttive'
import { BOCCA_ZITTA, type Bocca } from './bocche'

export interface Prova {
  /** Il livello adesso, da 0 a 1. Va letto a ogni fotogramma da chi disegna. */
  livello(): number
  /** I tre rapporti grezzi, quelli su cui si tara. */
  rapporti(): Rapporti
  /**
   * Che bocca farebbe adesso il personaggio, secondo lo spettro.
   *
   * Letta **qui**, dove il microfono e' aperto senza soppressione del rumore.
   * Serve al banco di prova: e' l'unico posto in cui si puo' vedere cosa
   * decide il rilevatore mentre si dice una vocale, invece di dedurlo da come
   * si muove un disegno.
   */
  labbra(): Bocca
  /** Manda il microfono in cuffia, per sentirsi. Con le casse: fischio. */
  sentiti(acceso: boolean): void
  chiudi(): Promise<void>
}

/**
 * Cosa fa Chrome all'audio prima di consegnarlo.
 *
 * Di serie: **niente**, e per una ragione buona — provando un microfono si
 * vuole sentire il microfono, e con la soppressione del rumore accesa uno che
 * prende male sembra perfetto finche' non si parla davvero.
 *
 * La taratura della faccia pero' vuole il contrario, e vuole il contrario per
 * una ragione altrettanto buona: li' non si prova il microfono, si registra
 * **com'e' fatto uno spettro in questa voce**. Se lo si registra pulito e poi
 * in chiamata il microfono gira con la soppressione del rumore accesa, i due
 * spettri non sono lo stesso spettro: la soppressione lima il soffio, che e'
 * esattamente cio' su cui poggiano la «s» e la «f», e il guadagno automatico
 * muove il livello. Si tara una cosa e se ne riconosce un'altra.
 */
export interface Elaborazione {
  echoCancellation: boolean
  noiseSuppression: boolean
  autoGainControl: boolean
}

const SENZA_ELABORAZIONE: Elaborazione = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false
}

/**
 * Aprire il microfono esattamente come lo apre la chiamata.
 *
 * E' la strada giusta per tutto cio' che si tara: la soglia dell'automute e
 * la faccia. Gli stessi vincoli (`vincoliMicrofono`, lo stesso conto della
 * catena vera, guadagno automatico compreso) e, se la soppressione e' quella
 * forte, lo stesso RNNoise davanti all'analizzatore. Una soglia messa su un
 * segnale che in chiamata non esiste e' una soglia sbagliata.
 */
export interface ComeLaChiamata {
  modo: ModoAudio
  eco: SceltaEco
  rumore: SoppressioneRumore
  /** La soglia dell'automute: decide se il guadagno automatico e' acceso. */
  soglia: number
  /** L'ingresso da ascoltare da solo, se Pulse Mixer ne ha scelto uno. */
  canale?: 1 | 2 | null
}

function comeLaChiamata(x: Elaborazione | ComeLaChiamata): x is ComeLaChiamata {
  return 'modo' in x
}

export async function avviaProva(
  dispositivoId: string | null,
  dispositivoNome: string | null = null,
  elaborazione: Elaborazione | ComeLaChiamata = SENZA_ELABORAZIONE
): Promise<Prova> {
  // A 48 kHz come la catena della chiamata: e' la frequenza a cui lavora
  // RNNoise, e lo spettro letto qui deve avere le bande dove le ha di la'.
  let contesto: AudioContext
  try {
    contesto = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' })
  } catch {
    contesto = new AudioContext()
  }
  if (contesto.state === 'suspended') await contesto.resume().catch(() => {})

  let vincoli: MediaTrackConstraints = elaborazione as Elaborazione
  let denoiser: Denoiser | null = null
  let canale: 1 | 2 | null = null
  if (comeLaChiamata(elaborazione)) {
    const { modo, eco, rumore, soglia } = elaborazione
    canale = elaborazione.canale ?? null
    const scelta = vincoliMicrofono(modo, eco, rumore, soglia, canale)
    vincoli = scelta.cattura
    if (scelta.denoiser) {
      try {
        denoiser = await creaDenoiser(contesto, modo === 'musica' ? 2 : 1)
      } catch {
        // Come in chiamata: senza RNNoise si ripiega sul filtro di Chromium.
        vincoli = vincoliMicrofono(modo, eco, 'standard', soglia, canale).cattura
      }
    }
  }

  // Dalla stessa porta da cui passa la chiamata, e non e' un dettaglio: qui si
  // regola la soglia guardando una barra, e se questa apre un dispositivo
  // diverso da quello che poi parlera' si sta tarando la cosa sbagliata.
  let grezzo: MediaStream
  try {
    grezzo = (await apriMicrofonoScelto(vincoli, dispositivoId, dispositivoNome)).flusso
  } catch (errore) {
    denoiser?.distruggi()
    await contesto.close().catch(() => {})
    throw errore
  }

  const sorgente = contesto.createMediaStreamSource(grezzo)
  // Come la chiamata: la voce a un canale solo. Vedi `unCanale`.
  const ingresso: AudioNode =
    (vincoli as { channelCount?: unknown }).channelCount === 2 && !canale
      ? sorgente
      : unCanale(contesto, sorgente, canale)
  let pulito: AudioNode = ingresso
  if (denoiser) {
    ingresso.connect(denoiser.nodo)
    pulito = denoiser.nodo
  }
  const analizzatore = contesto.createAnalyser()
  // Duemilaquarantotto come per le voci degli altri, e per la stessa ragione:
  // una finestra lunga un periodo glottidale misura dove e' capitata invece del
  // timbro. Il perche' per esteso sta in `vociAttive.ts`, accanto all'altro
  // `fftSize` — e i due devono restare uguali, o la faccia tarata qui non
  // sarebbe la faccia che si vede in chiamata.
  configuraAnalizzatoreVoce(analizzatore)
  pulito.connect(analizzatore)

  // Il ritorno passa da un guadagno a zero invece che da un collegamento da
  // fare e disfare: attaccare e staccare nodi mentre il contesto gira produce
  // uno scoppio, e su un ritorno in cuffia lo scoppio arriva dritto in testa.
  const ritorno = contesto.createGain()
  ritorno.gain.value = 0
  pulito.connect(ritorno).connect(contesto.destination)
  const smettiDiSeguire = seguiUscita(contesto)

  // Come nella catena della chiamata: lo smorzamento di serie di questo nodo
  // e' un ritardo da cento millisecondi appeso allo spettro.
  analizzatore.smoothingTimeConstant = 0

  const campioni = new Float32Array(analizzatore.fftSize)
  const spettro = new Uint8Array(analizzatore.frequencyBinCount)
  const hzPerBanda = contesto.sampleRate / analizzatore.fftSize
  let chiusa = false

  return {
    livello() {
      if (chiusa) return 0
      analizzatore.getFloatTimeDomainData(campioni)
      let somma = 0
      for (let i = 0; i < campioni.length; i++) somma += campioni[i] * campioni[i]
      return Math.sqrt(somma / campioni.length)
    },

    labbra() {
      if (chiusa) return BOCCA_ZITTA
      analizzatore.getByteFrequencyData(spettro)
      return boccaDaSpettro(spettro, hzPerBanda)
    },

    rapporti() {
      if (chiusa) return { forma: 0, apertura: 0, sibilanza: 0, nasalita: 0 }
      analizzatore.getByteFrequencyData(spettro)
      return rapportiDaSpettro(spettro, hzPerBanda)
    },

    sentiti(acceso) {
      if (chiusa) return
      ritorno.gain.setTargetAtTime(acceso ? 1 : 0, contesto.currentTime, 0.02)
    },

    async chiudi() {
      if (chiusa) return
      chiusa = true
      smettiDiSeguire()
      denoiser?.distruggi()
      // Fermare le tracce e' cio' che spegne la spia del microfono: chiudere
      // il solo contesto la lascerebbe accesa finche' non si chiude l'app.
      for (const traccia of grezzo.getTracks()) traccia.stop()
      await contesto.close().catch(() => {})
    }
  }
}
