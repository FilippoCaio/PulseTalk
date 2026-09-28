import { configuraAnalizzatoreVoce } from './spettroVoce'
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
 * microfono fa scappare chi la stava provando.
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

export async function avviaProva(
  dispositivoId: string | null,
  dispositivoNome: string | null = null,
  elaborazione: Elaborazione = SENZA_ELABORAZIONE
): Promise<Prova> {
  // Dalla stessa porta da cui passa la chiamata, e non e' un dettaglio: qui si
  // regola la soglia guardando una barra, e se questa apre un dispositivo
  // diverso da quello che poi parlera' si sta tarando la cosa sbagliata.
  const { flusso: grezzo } = await apriMicrofonoScelto(
    elaborazione,
    dispositivoId,
    dispositivoNome
  )

  const contesto = new AudioContext()
  if (contesto.state === 'suspended') await contesto.resume().catch(() => {})

  const sorgente = contesto.createMediaStreamSource(grezzo)
  const analizzatore = contesto.createAnalyser()
  // Duemilaquarantotto come per le voci degli altri, e per la stessa ragione:
  // una finestra lunga un periodo glottidale misura dove e' capitata invece del
  // timbro. Il perche' per esteso sta in `vociAttive.ts`, accanto all'altro
  // `fftSize` — e i due devono restare uguali, o la faccia tarata qui non
  // sarebbe la faccia che si vede in chiamata.
  configuraAnalizzatoreVoce(analizzatore)
  sorgente.connect(analizzatore)

  // Il ritorno passa da un guadagno a zero invece che da un collegamento da
  // fare e disfare: attaccare e staccare nodi mentre il contesto gira produce
  // uno scoppio, e su un ritorno in cuffia lo scoppio arriva dritto in testa.
  const ritorno = contesto.createGain()
  ritorno.gain.value = 0
  sorgente.connect(ritorno).connect(contesto.destination)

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
      // Fermare le tracce e' cio' che spegne la spia del microfono: chiudere
      // il solo contesto la lascerebbe accesa finche' non si chiude l'app.
      for (const traccia of grezzo.getTracks()) traccia.stop()
      await contesto.close().catch(() => {})
    }
  }
}
