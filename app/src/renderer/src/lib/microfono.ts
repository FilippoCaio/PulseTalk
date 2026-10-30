import { configuraAnalizzatoreVoce } from './spettroVoce'
import {
  LocalAudioTrack,
  Track,
  type AudioCaptureOptions,
  type Room,
  type TrackPublishOptions
} from 'livekit-client'
// La forma delle labbra si calcola con lo stesso conto per tutti: quello di
// la' e' l'unico posto in cui e' scritto, e questa e' la sola voce che non ci
// passa mai attraverso — la propria.
import { PASSO_BOCCA_MS, SOGLIA_BOCCA, boccaDaSpettro } from './vociAttive'
import { BOCCA_ZITTA, type Bocca } from './bocche'
import { entroILimitiAudio, PROFILI_AUDIO, type Limiti, type ModoAudio } from '@shared/qualita'
import { ponte } from '../ponte'
import { apriMicrofonoScelto } from './usaDispositivi'
import { frase } from './usaLingua'

/**
 * Il microfono, e nient'altro.
 *
 * Stava in `pubblica.ts` accanto all'audio delle applicazioni, e la vicinanza
 * era una trappola: sono due cose che non si devono toccare mai. Qui entra la
 * voce di chi parla, da un dispositivo di ingresso, e passa da cancellazione
 * dell'eco, cancello e guadagno. L'audio delle applicazioni entra da
 * `audioProcesso.ts`, prende la strada di `pubblica.ts` e di queste lavorazioni
 * non ne subisce nessuna. Sono due tracce LiveKit con due sorgenti diverse
 * (`Microphone` e `ScreenShareAudio`) fino alle orecchie di chi ascolta:
 * spegnere l'uno non spegne l'altro, e regolare l'uno non cambia l'altro.
 *
 * Questo file non importa niente della condivisione, e `pubblica.ts` niente di
 * questo. Se un giorno servisse, e' il segno che qualcosa sta per mescolarsi.
 */

/**
 * La catena del microfono, tenuta qui fuori da React.
 *
 * Fra il dispositivo e cio' che si pubblica c'e' un GainNode, sempre — anche
 * quando il guadagno e' 1 e non fa niente. Averlo sempre e' cio' che permette
 * di girare la manopola durante una chiamata e sentire l'effetto subito: se la
 * catena si costruisse solo quando serve, il primo movimento del cursore
 * costerebbe una ripubblicazione della traccia, cioe' un buco di suono per
 * tutti gli altri.
 *
 * La cancellazione dell'eco non ne soffre: quella la fa Chrome dentro
 * `getUserMedia`, prima di qui.
 */
interface CatenaMicrofono {
  contesto: AudioContext
  guadagno: GainNode
  /** Legge il livello PRIMA del guadagno: serve al misuratore e al cancello. */
  analizzatore: AnalyserNode
  /** Lo stream vero del dispositivo: va fermato a mano, o resta la spia accesa. */
  grezzo: MediaStream
  /** Il campionamento periodico del livello, da fermare smontando. */
  battito: number
}

let catena: CatenaMicrofono | null = null

/** Quanto vuole l'utente, prima che il cancello ci metta bocca. */
let guadagnoVoluto = 1

/** Sotto questo livello non esce niente. Zero tiene il cancello sempre aperto. */
let soglia = 0

/**
 * L'ultimo livello misurato PRIMA del guadagno, da 0 a 1.
 *
 * Grezzo apposta, e non si legge direttamente da nessuna parte: quello che
 * conta - per il cancello, per il misuratore, per il bordo verde - e'
 * `livelloMicrofono()`, che ci moltiplica sopra il guadagno voluto.
 */
let livello = 0

/**
 * Che forma hanno le proprie labbra: 0 tonde come una «u», 1 larghe come una «i».
 *
 * Si misura qui perche' la catena del microfono e' una
 * sola: e' l'unico posto in cui la propria voce esiste come suono invece che
 * come traccia gia' spedita.
 */
let boccaVoce: Bocca = BOCCA_ZITTA

/** Fino a quando tenere aperto dopo l'ultimo suono sopra soglia. */
let apertoFino = 0

/**
 * Quanto il cancello resta aperto dopo che si e' scesi sotto la soglia.
 *
 * Senza questa coda il cancello taglia la fine delle parole: le consonanti
 * finali stanno sotto soglia quasi sempre, e chiudere di netto da' un parlato
 * mozzato che si sente peggio del rumore che si voleva togliere.
 */
const CODA_MS = 350

/** Gira la manopola dell'entrata, senza toccare la traccia pubblicata. */
export function impostaGuadagnoMicrofono(valore: number): void {
  guadagnoVoluto = valore
  applicaGuadagno()
}

/**
 * La soglia sotto la quale il microfono non trasmette, da 0 a 1.
 *
 * E' l'automute alla Discord: si alza finche' il rumore di fondo — la ventola,
 * la tastiera, la strada — resta sotto e la voce sopra. Zero lo spegne del
 * tutto, ed e' il valore di partenza: un cancello tarato male taglia le parole,
 * e va acceso da chi ha davanti il misuratore per regolarlo.
 */
export function impostaSogliaMicrofono(valore: number): void {
  soglia = Math.max(0, Math.min(1, valore))
  applicaGuadagno()
}

/**
 * Il livello del microfono adesso, da 0 a 1: quello che ESCE, non quello che
 * entra.
 *
 * La differenza e' il guadagno, e non e' una sottigliezza. Il livello grezzo
 * lo misura un analizzatore piazzato prima del GainNode, e deve stare li': se
 * leggesse dopo, il cancello che chiude porterebbe il livello a zero, e a zero
 * il cancello non si riaprirebbe mai piu' - misurerebbe il proprio silenzio e
 * lo prenderebbe per silenzio della stanza.
 *
 * Ma un livello preso prima del guadagno risponde alla domanda sbagliata.
 * Dice quanto forte si sta parlando, mentre chi guarda il misuratore, chi ha
 * regolato la soglia e chi vede accendersi il bordo verde vogliono sapere
 * quanto forte arriva agli altri. Con il volume d'entrata al dieci per cento
 * erano due numeri lontanissimi: la barra saliva, il cancello si apriva, il
 * bordo si accendeva, e dall'altra parte non arrivava niente di udibile.
 *
 * Il guadagno si moltiplica qui, e si moltiplica quello VOLUTO - la manopola -
 * non quello applicato al nodo, che il cancello porta a zero: e' cosi' che si
 * ottiene il numero giusto senza chiudersi nel cerchio di sopra.
 */
export function livelloMicrofono(): number {
  if (!catena) return 0
  return Math.min(1, livello * guadagnoVoluto)
}

/**
 * C'e' un microfono gia' aperto?
 *
 * Serve al misuratore delle impostazioni per decidere da dove leggere. Con una
 * catena viva legge questa, e non apre un secondo getUserMedia sullo stesso
 * dispositivo — che su Windows puo' tornare con impostazioni diverse e mostrare
 * un livello che non e' quello che sta uscendo davvero.
 */

/** Che bocca sta facendo la propria voce adesso. */
export function boccaMicrofono(): Bocca {
  return catena ? boccaVoce : BOCCA_ZITTA
}

export function catenaViva(): boolean {
  return catena !== null
}

/**
 * Vero se il cancello e' cosi' chiuso da non potersi aprire, qualunque cosa si
 * dica.
 *
 * Il livello che conta e' quello dopo il guadagno, e non puo' superare il
 * guadagno stesso - un segnale vale al massimo 1, moltiplicato per la manopola
 * fa la manopola. Se la manopola sta sotto la soglia, quel massimo e' sotto la
 * soglia: il cancello non si aprira' mai, e gli altri non sentiranno mai
 * niente. Non e' una previsione, e' un conto.
 *
 * Serve a dirlo prima che uno passi dieci minuti a parlare nel vuoto: e' il
 * giallo sull'icona del microfono.
 */
export function microfonoStrozzato(): boolean {
  return soglia > 0 && guadagnoVoluto < soglia
}

/** Vero se il cancello sta lasciando passare: il misuratore lo mostra. */
export function microfonoPassa(): boolean {
  if (!catena) return false
  if (soglia <= 0) return true
  return performance.now() < apertoFino
}

function applicaGuadagno(): void {
  if (!catena) return
  const valore = soglia > 0 && !microfonoPassa() ? 0 : guadagnoVoluto
  // A rampa e non di scatto: un salto secco del guadagno fa un "click" udibile
  // dall'altra parte.
  catena.guadagno.gain.setTargetAtTime(valore, catena.contesto.currentTime, 0.05)
}

/**
 * Smonta la catena. Va chiamata uscendo dalla stanza.
 *
 * LiveKit, disconnettendosi, ferma la traccia che gli abbiamo dato — che e'
 * quella in uscita dal GainNode, non quella del microfono. Senza queste due
 * righe il dispositivo resterebbe aperto: su un portatile e' la spia della
 * webcam del microfono che non si spegne piu' finche' non si chiude l'app.
 */
export async function chiudiCatenaMicrofono(): Promise<void> {
  const vecchia = catena
  catena = null
  livello = 0
  boccaVoce = BOCCA_ZITTA
  if (!vecchia) return
  // Il battito continuerebbe a girare su un contesto chiuso: ogni ingresso in
  // stanza ne lascerebbe uno in piu' acceso per tutta la vita dell'app.
  window.clearInterval(vecchia.battito)
  for (const traccia of vecchia.grezzo.getTracks()) traccia.stop()
  await vecchia.contesto.close().catch(() => {})
}

/**
 * Il microfono, e la differenza fra parlare e suonare.
 *
 * In `voce` e' quello che fanno tutti: mono, eco cancellata, rumore soppresso.
 * In `musica` e' spento tutto e si apre a 510 kbit/s stereo — che e' il massimo
 * che Opus accetta, e a quel punto il codec smette di essere il collo di
 * bottiglia. Discord si ferma a 96, e non e' un limite tecnico: e' banda che
 * costa a chi la paga.
 */
export async function accendiMicrofono(
  stanza: Room,
  modo: ModoAudio,
  limiti: Limiti,
  dispositivoId: string | null,
  partiMuto = false,
  guadagno = 1,
  dispositivoNome: string | null = null,
  /** L'interruttore delle impostazioni: `auto` lascia decidere al modo. */
  eco: 'auto' | 'accesa' | 'spenta' = 'auto'
): Promise<void> {
  const profilo = entroILimitiAudio(PROFILI_AUDIO[modo], limiti)

  // La scelta a mano vince sul modo, e non e' un capriccio: il modo indovina
  // per la maggioranza — cuffie chiuse in riunione, casse spente mentre si
  // suona — e le due minoranze non avevano nessun'altra strada.
  const cancellaEco = eco === 'auto' ? profilo.cancellazioneEco : eco === 'accesa'

  // Con l'automute acceso il guadagno automatico si spegne, e non e' un
  // dettaglio: i due si contraddicono. La soglia e' un numero messo guardando
  // il misuratore, e il guadagno automatico sposta la scala sotto quel numero.
  // Peggio ancora, scambia per una voce lontana l'eco che le casse rimandano
  // nel microfono — e' una voce davvero, quella di chi parla dall'altra parte
  // — e dopo qualche secondo di silenzio la alza finche' passa la soglia.
  // Appena si riparla la riabbassa: e' l'eco che si sente solo nelle pause.
  const guadagnoAutomatico = profilo.guadagnoAutomatico && soglia <= 0

  const cattura: AudioCaptureOptions = {
    echoCancellation: cancellaEco,
    noiseSuppression: profilo.soppressioneRumore,
    autoGainControl: guadagnoAutomatico,
    channelCount: profilo.stereo ? 2 : 1
  }

  const pubblicazione: TrackPublishOptions = {
    source: Track.Source.Microphone,
    audioPreset: { maxBitrate: profilo.bitrate },
    // `forceStereo` non e' solo il numero di canali: scrive `stereo=1` nella
    // negoziazione, senza cui l'altro capo riceve due canali identici.
    forceStereo: profilo.stereo,
    dtx: profilo.silenzioCompresso,
    // RED raddoppia i pacchetti per sopravvivere alle perdite. Sulla voce
    // vale la pena; sulla musica raddoppierebbe mezzo megabit al secondo.
    red: profilo.silenzioCompresso
  }

  await chiudiCatenaMicrofono()

  // Il dispositivo si risolve e si apre qui, non si passa l'id com'e' stato
  // salvato: vedi `apriMicrofonoScelto`, che e' anche la stessa porta da cui
  // passa la prova nelle impostazioni.
  const { flusso: grezzo, ripiegato } = await apriMicrofonoScelto(
    cattura,
    dispositivoId,
    dispositivoNome
  )
  if (ripiegato) {
    ponte.diagnosticaAudio(
      frase('chosen microphone could not be opened: fell back on the system default')
    )
  }

  const contesto = new AudioContext()
  if (contesto.state === 'suspended') await contesto.resume().catch(() => {})

  const sorgente = contesto.createMediaStreamSource(grezzo)
  const nodo = contesto.createGain()
  nodo.gain.value = guadagno
  const uscita = contesto.createMediaStreamDestination()

  // L'analizzatore sta PRIMA del guadagno, e non e' un dettaglio: deve
  // misurare quanto forte parli, non quanto forte esce. Messo dopo il cancello
  // leggerebbe zero appena il cancello chiude, e non riaprirebbe mai piu'.
  const analizzatore = contesto.createAnalyser()
  // Duemilaquarantotto come per le voci degli altri, e per la stessa ragione:
  // una finestra lunga un periodo glottidale misura dove e' capitata invece del
  // timbro. Il perche' per esteso sta in `vociAttive.ts`, accanto all'altro
  // `fftSize` — e i due devono restare uguali, o la faccia tarata qui non
  // sarebbe la faccia che si vede in chiamata.
  configuraAnalizzatoreVoce(analizzatore)
  // Come di la' in `vociAttive`: lo smorzamento di serie di questo nodo e' un
  // ritardo da cento millisecondi appeso allo spettro, e lo spettro qui serve
  // a capire che vocale si sta dicendo. Quello che serve lo mette `passoForma`.
  analizzatore.smoothingTimeConstant = 0
  sorgente.connect(analizzatore)

  sorgente.connect(nodo).connect(uscita)

  guadagnoVoluto = guadagno
  livello = 0
  apertoFino = 0

  const campioni = new Float32Array(analizzatore.fftSize)
  // Lo spettro serve solo alla forma della bocca. La finestra e' quella che
  // c'era gia': a 1024 punti una banda vale una quarantina di hertz, che basta
  // e avanza a distinguere una vocale anteriore da una posteriore.
  const spettro = new Uint8Array(analizzatore.frequencyBinCount)
  const hzPerBanda = contesto.sampleRate / analizzatore.fftSize
  const battito = window.setInterval(() => {
    const viva = catena
    if (!viva) return
    viva.analizzatore.getFloatTimeDomainData(campioni)

    // Valore efficace, non il picco: il picco salta a un colpo sul tavolo,
    // l'efficace segue la voce, ed e' la voce che deve aprire il cancello.
    //
    let somma = 0
    for (let i = 0; i < campioni.length; i++) somma += campioni[i] * campioni[i]
    livello = Math.sqrt(somma / campioni.length)

    // La FFT si chiede solo mentre si parla: nei silenzi non c'e' nessuna
    // vocale da riconoscere, e la forma resta l'ultima buona invece di
    // inseguire il fruscio della stanza.
    // La bocca grezza: lo smorzamento lo mette il rilevatore, che e' l'unico
    // posto in cui si smorza sia la propria voce sia quella degli altri.
    if (livello >= SOGLIA_BOCCA) {
      viva.analizzatore.getByteFrequencyData(spettro)
      boccaVoce = boccaDaSpettro(spettro, hzPerBanda, livello)
    } else {
      boccaVoce = BOCCA_ZITTA
    }

    if (soglia > 0) {
      // Con il livello che esce, non con quello che entra: e' la stessa scala
      // su cui l'utente ha messo la soglia guardando il misuratore.
      if (livelloMicrofono() >= soglia) apertoFino = performance.now() + CODA_MS
      applicaGuadagno()
    }
    // Lo stesso passo del rilevatore delle voci, e non e' una coincidenza da
    // lasciare al caso: la propria bocca passa da tutti e due i battiti in
    // fila, e il piu' lento dei due decide quanto e' pronta. Ne guadagna anche
    // il cancello dell'automute, che adesso decide il doppio delle volte.
  }, PASSO_BOCCA_MS)

  catena = { contesto, guadagno: nodo, analizzatore, grezzo, battito }

  const tracciaUscita = uscita.stream.getAudioTracks()[0]
  const ingressoReale = grezzo.getAudioTracks()[0].getSettings()
  const uscitaReale = tracciaUscita.getSettings()
  ponte.diagnosticaAudio(
    `catena microfono modo=${modo} ingresso=${ingressoReale.sampleRate ?? '?'}Hz/` +
      `${ingressoReale.channelCount ?? '?'}ch contesto=${contesto.sampleRate}Hz ` +
      `uscita=${uscitaReale.sampleRate ?? '?'}Hz/${uscitaReale.channelCount ?? '?'}ch ` +
      `eco=${cancellaEco} rumore=${profilo.soppressioneRumore} ` +
      `agc=${guadagnoAutomatico} soglia=${soglia}`
  )

  // «Fornita dall'utente», ed e' la verita': questa traccia l'abbiamo fatta
  // noi, ed e' l'uscita della catena. Detta di livekit invece, livekit si
  // sente libero di riprendersela: a una riconnessione completa — basta un
  // buco del Wi-Fi — la «riavvia» con un getUserMedia suo, senza vincoli,
  // sul microfono predefinito di Windows. Da li' in poi agli altri arrivava il
  // microfono grezzo, senza cancello e senza guadagno, mentre qui il
  // misuratore continuava a leggere la catena vecchia e diceva che andava
  // tutto bene. E' la soglia che ogni tanto smetteva di tagliare.
  const traccia = new LocalAudioTrack(tracciaUscita, undefined, true)

  // Entrare in una stanza non deve far sentire niente.
  //
  // La strada ovvia — pubblicare e poi zittire — lascia aperta una finestra di
  // qualche decina di millisecondi in cui l'audio parte davvero. E' poco, ed e'
  // abbastanza per far arrivare agli altri il respiro di chi si e' appena
  // seduto. Qui la traccia viene zittita prima di essere pubblicata: fuori non
  // esce niente, mai.
  if (partiMuto) await traccia.mute()

  await stanza.localParticipant.publishTrack(traccia, pubblicazione)
}
