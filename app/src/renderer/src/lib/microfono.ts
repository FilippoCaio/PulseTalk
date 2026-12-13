import { configuraAnalizzatoreVoce } from './spettroVoce'
import {
  LocalAudioTrack,
  Track,
  type LocalTrackPublication,
  type Room,
  type TrackPublishOptions
} from 'livekit-client'
// La forma delle labbra si calcola con lo stesso conto per tutti: quello di
// la' e' l'unico posto in cui e' scritto, e questa e' la sola voce che non ci
// passa mai attraverso — la propria.
import { PASSO_BOCCA_MS, SOGLIA_BOCCA, boccaDaSpettro } from './vociAttive'
import { BOCCA_ZITTA, type Bocca } from './bocche'
import { entroILimitiAudio, PROFILI_AUDIO, type Limiti, type ModoAudio } from '@shared/qualita'
import type { SoppressioneRumore } from '@shared/tipi'
import { ponte } from '../ponte'
import { apriMicrofonoScelto } from './usaDispositivi'
import { frase } from './usaLingua'
import { creaDenoiser, type Denoiser } from './denoiser'
import { creaTimbro, type Timbro } from './timbro'
import type { TimbroMixer } from '@shared/pulseMixer'
import indirizzoCancello from './cancello.worklet.js?url&no-inline'

/**
 * Il microfono, e nient'altro.
 *
 * Stava in `pubblica.ts` accanto all'audio delle applicazioni, e la vicinanza
 * era una trappola: sono due cose che non si devono toccare mai. Qui entra la
 * voce di chi parla, da un dispositivo di ingresso, e passa da cancellazione
 * dell'eco, soppressione del rumore, cancello, guadagno e limitatore. L'audio
 * delle applicazioni entra da `audioProcesso.ts`, prende la strada di
 * `pubblica.ts` e di queste lavorazioni non ne subisce nessuna. Sono due tracce
 * LiveKit con due sorgenti diverse (`Microphone` e `ScreenShareAudio`) fino
 * alle orecchie di chi ascolta: spegnere l'uno non spegne l'altro, e regolare
 * l'uno non cambia l'altro.
 *
 * Questo file non importa niente della condivisione, e `pubblica.ts` niente di
 * questo. Se un giorno servisse, e' il segno che qualcosa sta per mescolarsi.
 *
 * ## Una porta sola, e una alla volta
 *
 * Tutto cio' che accende, spegne, zittisce o riapre il microfono passa da una
 * coda sola (`inCoda`), e la ragione e' un guasto vero. Prima c'erano piu'
 * strade - l'ingresso in stanza, il premi-per-parlare, il ritorno da un
 * sussurro, l'effetto delle impostazioni - e ognuna apriva il microfono per
 * conto suo. Due che partivano insieme pubblicavano due tracce `Microphone`;
 * il pulsante di silenzio zittiva la prima, e la seconda continuava a parlare.
 * Dall'altra parte si sentiva la voce due volte, o una volta anche da muti.
 *
 * Con la coda, chi arriva secondo trova il lavoro del primo gia' fatto. E
 * `avviaMicrofono` toglie comunque ogni pubblicazione `Microphone` che trova
 * prima di metterne una: anche quella che qualcun altro avesse aperto con
 * `setMicrophoneEnabled` di LiveKit, che e' un microfono grezzo, fuori dalla
 * catena, senza cancello e senza guadagno.
 *
 * ## Cambiare senza smettere di parlare
 *
 * Un cambio di impostazioni non toglie la traccia: si costruisce la catena
 * nuova accanto a quella vecchia, e la si infila nella stessa traccia LiveKit
 * con `replaceTrack`. Chi ascolta non sente il buco, e la cancellazione
 * dell'eco della catena vecchia lavora finche' la nuova non e' pronta. Prima
 * ogni riconnessione - bastava un Wi-Fi che perdeva un colpo - spegneva e
 * riapriva il microfono: la cancellazione dell'eco ripartiva da zero e per
 * qualche secondo gli altri si sentivano tornare indietro dalle casse.
 */

/** L'interruttore dell'eco nelle impostazioni: `auto` lascia decidere al modo. */
export type SceltaEco = 'auto' | 'accesa' | 'spenta'

/** Tutto cio' che serve per aprire il microfono, in un posto solo. */
export interface ImpostazioniMicrofono {
  modo: ModoAudio
  limiti: Limiti
  dispositivoId: string | null
  dispositivoNome: string | null
  /** L'ingresso da ascoltare da solo, 1 o 2. Vedi `unCanale`. */
  canale: 1 | 2 | null
  guadagno: number
  eco: SceltaEco
  rumore: SoppressioneRumore
}

/**
 * La catena del microfono, tenuta qui fuori da React.
 *
 *   dispositivo -> [RNNoise] -> cancello -> manopola -> limitatore -> uscita
 *                           \-> analizzatore
 *
 * L'analizzatore guarda dopo RNNoise e prima del cancello. Dopo RNNoise perche'
 * il misuratore, la soglia e il bordo verde devono vedere la voce che arriva
 * agli altri, non la tastiera che RNNoise ha gia' tolto: tarata sul segnale
 * sporco, la soglia andava alzata fino a tagliare le parole. Prima del
 * cancello perche' un cancello chiuso porta a zero cio' che c'e' dopo, e un
 * rilevatore messo li' misurerebbe il proprio silenzio e non riaprirebbe piu'.
 *
 * Fra il dispositivo e cio' che si pubblica c'e' una manopola sempre - anche
 * quando il guadagno e' 1 e non fa niente. Averla sempre e' cio' che permette
 * di girarla durante una chiamata e sentire l'effetto subito: se la catena si
 * costruisse solo quando serve, il primo movimento del cursore costerebbe una
 * ripubblicazione, cioe' un buco di suono per tutti gli altri.
 *
 * La cancellazione dell'eco non ne soffre: quella la fa Chrome dentro
 * `getUserMedia`, prima di qui.
 */
interface CatenaMicrofono {
  contesto: AudioContext
  /** Lo stream vero del dispositivo: va fermato a mano, o resta la spia accesa. */
  grezzo: MediaStream
  denoiser: Denoiser | null
  /** Legge il livello dopo RNNoise e prima del cancello. */
  analizzatore: AnalyserNode
  /** Il cancello sul thread dell'audio, se il worklet si e' caricato. */
  cancello: AudioWorkletNode | null
  /** Il cancello di ripiego, un guadagno mosso dal battito. */
  porta: GainNode | null
  /** La manopola del volume d'entrata. */
  manopola: GainNode
  /** Il muro in fondo. Fra la manopola e lui si infila il timbro, se c'e'. */
  limitatore: DynamicsCompressorNode
  timbro: Timbro | null
  /** L'ultimo nodo prima delle uscite: da qui si attaccano tutte. */
  fine: AudioNode
  /** L'uscita data a LiveKit adesso. */
  uscita: MediaStreamAudioDestinationNode
  /** Le uscite date ai sussurri, da spegnere con la catena. */
  sussurri: MediaStreamAudioDestinationNode[]
  /** Il campionamento periodico del livello, da fermare smontando. */
  battito: number
  /** Cio' che, se cambia, vuole un dispositivo riaperto. Vedi `firmaDi`. */
  firma: string
  /**
   * Vero se Chrome ha consegnato un'elaborazione diversa da quella chiesta.
   *
   * Succede riaprendo lo stesso dispositivo mentre la catena vecchia lo tiene
   * ancora aperto: certe versioni riusano la cattura che c'e', con le sue
   * impostazioni, e ignorano le nuove. Vedi `aggiornaDentro`.
   */
  incoerente: boolean
  /**
   * L'ultimo stato che ha detto il worklet del cancello di QUESTA catena.
   *
   * Sta sulla catena e non in una variabile sola: la vecchia e la nuova
   * convivono per qualche istante, e un messaggio della vecchia arrivato dopo
   * lo scambio scriveva sullo stato della nuova. Si scrive sempre, qualunque
   * catena sia in onda; `microfonoPassa` legge quello della catena in onda.
   */
  cancelloAperto: boolean
  /** Chi toglie il rumore davvero, per la riga «adesso:» delle impostazioni. */
  soppressore: SoppressoreAttivo
}

/** Il soppressore che la catena in onda sta usando davvero. */
export type SoppressoreAttivo = 'rnnoise' | 'chromium' | 'nessuno'

let catena: CatenaMicrofono | null = null

/** La traccia che abbiamo pubblicato noi, e la sua pubblicazione. */
let traccia: LocalAudioTrack | null = null

/** Le opzioni con cui e' stata pubblicata: un cambio vuole una ripubblicazione. */
let chiavePubblicata: string | null = null

/** Le ultime impostazioni ricevute: servono a riaprire senza che le si ridica. */
let ultime: ImpostazioniMicrofono | null = null

/**
 * La coda in cui passano tutti, uno alla volta.
 *
 * Un lavoro che fallisce non la rompe: chi l'ha chiesto riceve l'errore, chi
 * viene dopo parte lo stesso.
 */
let coda: Promise<void> = Promise.resolve()

/**
 * Il numero della catena che si sta costruendo.
 *
 * `chiudiCatenaMicrofono` lo fa avanzare subito, senza aspettare il suo turno:
 * una costruzione in corso se ne accorge appena torna da un `await` e butta
 * via cio' che ha aperto, invece di pubblicare un microfono in una stanza da
 * cui si e' appena usciti.
 */
let generazione = 0

/** Chi vuole sapere quando la catena cambia: i sussurri, per riprendersi l'uscita. */
const ascoltatoriCatena = new Set<() => void>()

/** Quanto vuole l'utente, prima che il cancello ci metta bocca. */
let guadagnoVoluto = 1

/**
 * Vero da quando il cursore ha detto la sua con `impostaGuadagnoMicrofono`.
 *
 * Da li' in poi il guadagno e' suo, e i lavori in coda non lo toccano: si
 * portano dietro le impostazioni di quando sono stati chiesti, e un lavoro
 * partito tardi rimetteva il volume di qualche secondo prima, sotto il dito
 * di chi lo stava girando. Prima del cursore vale quello delle impostazioni.
 */
let guadagnoDalCursore = false

/**
 * Chi dice se il microfono della stanza deve restare zitto comunque.
 *
 * Lo mette chi ha bisogno del silenzio per un po' (il sussurro, per esempio):
 * finche' risponde vero, ogni lavoro in coda tiene la traccia zittita. Si
 * chiede al momento del lavoro, non a quello della richiesta.
 */
let silenzioForzato: (() => boolean) | null = null

/** La stanza in cui e' pubblicato il microfono: serve a riaprirlo da soli. */
let stanzaInOnda: Room | null = null

/**
 * Vero se il contesto a 48 kHz non ha saputo prendere il microfono.
 *
 * Certi browser non collegano un dispositivo a una frequenza diversa da quella
 * del contesto, e lanciano. Da li' in poi si apre alla frequenza di serie e
 * senza RNNoise, che a un'altra frequenza non lavora: il filtro di Chromium e'
 * meno bravo, ma un microfono che va batte un filtro migliore che non parte.
 */
let contestoNativo = false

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
 * Si misura qui perche' la catena del microfono e' una sola: e' l'unico posto
 * in cui la propria voce esiste come suono invece che come traccia gia'
 * spedita.
 */
let boccaVoce: Bocca = BOCCA_ZITTA

/** Il cancello di ripiego: fino a quando tenere aperto dopo l'ultimo suono. */
let apertoFino = 0

/**
 * Quanto il cancello resta aperto dopo che si e' scesi sotto la soglia.
 *
 * Senza questa coda il cancello taglia la fine delle parole: le consonanti
 * finali stanno sotto soglia quasi sempre, e chiudere di netto da' un parlato
 * mozzato che si sente peggio del rumore che si voleva togliere.
 */
const CODA_MS = 350

/**
 * Il limitatore in fondo alla catena.
 *
 * La manopola arriva al duecento per cento, e una voce normale raddoppiata
 * supera lo zero digitale a ogni risata: Opus riceve un'onda tagliata in cima
 * e la consegna com'e', con quel gracchiare che non si toglie piu'. Un
 * limitatore a -3 dB, con un rapporto cosi' alto da essere un muro, lascia
 * stare la voce e schiaccia solo i picchi.
 */
const LIMITE_DB = -3
const LIMITE_RAPPORTO = 20

/**
 * Il compressore di Web Audio aggiunge da solo un guadagno di compensazione
 * (lo prescrive la specifica: la potenza 0,6 dell'inverso del guadagno a
 * fondo scala). Con i valori qui sopra sono un paio di decibel in piu' su
 * tutto, e la voce uscirebbe piu' forte di prima senza che nessuno abbia
 * toccato la manopola. Si toglie dopo, con lo stesso conto.
 */
const RIENTRO = (() => {
  const fondoScalaDb = LIMITE_DB + -LIMITE_DB / LIMITE_RAPPORTO
  const compensazioneDb = -fondoScalaDb * 0.6
  return Math.pow(10, -compensazioneDb / 20)
})()

/**
 * La cancellazione dell'eco di tutto il sistema, se questo Chromium la offre.
 *
 * `echoCancellation: true` toglie dal microfono cio' che suona questa pagina.
 * Le versioni recenti accettano anche `'all'`, che toglie cio' che suona il
 * computer intero: il video in un'altra finestra, il gioco, la notifica. E'
 * l'eco che si sente quando uno ha le casse e guarda qualcosa mentre parla.
 * Non c'e' un modo di chiederlo senza aprire il microfono: lo si impara dalle
 * capacita' della prima traccia aperta, e vale dalla successiva.
 *
 * `null` finche' non si sa.
 */
let ecoDiSistema: boolean | null = null

// -- Le manopole, che non riaprono niente -------------------------------------

/** Gira la manopola dell'entrata, senza toccare la traccia pubblicata. */
export function impostaGuadagnoMicrofono(valore: number): void {
  guadagnoDalCursore = true
  guadagnoVoluto = valore
  applicaGuadagno()
}

/** Il timbro chiesto da Pulse Mixer. Vale anche per la prossima catena. */
let timbroVoluto: TimbroMixer | null = null

/** Cambia il timbro della voce dal vivo, senza riaprire il dispositivo. */
export function impostaTimbroMicrofono(timbro: TimbroMixer | null): void {
  if (JSON.stringify(timbro) === JSON.stringify(timbroVoluto)) return
  timbroVoluto = timbro
  applicaTimbro()
}

function applicaTimbro(): void {
  if (!catena || (!catena.timbro && !timbroVoluto) || catena.timbro?.gira(timbroVoluto)) return
  catena.timbro = collegaTimbro(catena.contesto, catena.manopola, catena.limitatore)
}

/**
 * Mette in fila manopola, timbro e limitatore. I nodi del timbro di prima,
 * staccati, spariscono da soli.
 */
function collegaTimbro(
  contesto: AudioContext,
  manopola: AudioNode,
  limitatore: AudioNode
): Timbro | null {
  const timbro = creaTimbro(contesto, timbroVoluto)
  manopola.disconnect()
  if (timbro) {
    timbro.uscita.connect(limitatore)
    manopola.connect(timbro.entrata)
  } else {
    manopola.connect(limitatore)
  }
  return timbro
}

/**
 * La soglia sotto la quale il microfono non trasmette, da 0 a 1.
 *
 * E' l'automute alla Discord: si alza finche' il rumore di fondo — la ventola,
 * la tastiera, la strada — resta sotto e la voce sopra. Zero lo spegne del
 * tutto, ed e' il valore di partenza: un cancello tarato male taglia le parole,
 * e va acceso da chi ha davanti il misuratore per regolarlo.
 *
 * Accenderlo o spegnerlo cambia anche il guadagno automatico di Chrome (vedi
 * `vincoliMicrofono`), che si decide solo aprendo il dispositivo: chi passa da
 * zero a un valore, o il contrario, chiama poi `aggiornaMicrofono`. Muovere la
 * soglia restando acceso non riapre niente.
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
 * lo misura un analizzatore piazzato prima della manopola, e deve stare li':
 * se leggesse dopo il cancello, il cancello che chiude porterebbe il livello a
 * zero, e a zero il cancello non si riaprirebbe mai piu'.
 *
 * Ma un livello preso prima del guadagno risponde alla domanda sbagliata.
 * Dice quanto forte si sta parlando, mentre chi guarda il misuratore, chi ha
 * regolato la soglia e chi vede accendersi il bordo verde vogliono sapere
 * quanto forte arriva agli altri. Con il volume d'entrata al dieci per cento
 * erano due numeri lontanissimi: la barra saliva, il cancello si apriva, il
 * bordo si accendeva, e dall'altra parte non arrivava niente di udibile.
 *
 * Il guadagno si moltiplica qui, e si moltiplica quello VOLUTO - la manopola.
 */
export function livelloMicrofono(): number {
  if (!catena) return 0
  return Math.min(1, livello * guadagnoVoluto)
}

/** Che bocca sta facendo la propria voce adesso. */
export function boccaMicrofono(): Bocca {
  return catena ? boccaVoce : BOCCA_ZITTA
}

/**
 * C'e' un microfono gia' aperto?
 *
 * Serve al misuratore delle impostazioni per decidere da dove leggere. Con una
 * catena viva legge questa, e non apre un secondo getUserMedia sullo stesso
 * dispositivo — che su Windows puo' tornare con impostazioni diverse e mostrare
 * un livello che non e' quello che sta uscendo davvero.
 */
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
  if (catena.cancello) return catena.cancelloAperto
  return performance.now() < apertoFino
}

/**
 * Chi sta togliendo il rumore adesso, nella catena in onda: non cio' che si e'
 * chiesto, cio' che e' partito. RNNoise puo' non caricarsi, e Chrome puo'
 * consegnare un filtro diverso da quello chiesto. `null` senza microfono.
 */
export function soppressoreAttivo(): SoppressoreAttivo | null {
  return catena ? catena.soppressore : null
}

/**
 * Tiene zittito il microfono della stanza finche' `fn` risponde vero.
 *
 * Vale per ogni lavoro in coda, e si chiede quando il lavoro parte: `avvia`
 * pubblica zittito, `aggiorna` e la ripubblicazione restano zittiti, e una
 * richiesta di riaprire si ignora. `null` toglie il vincolo.
 */
export function impostaSilenzioForzato(fn: (() => boolean) | null): void {
  silenzioForzato = fn
}

function zittoPerForza(): boolean {
  try {
    return silenzioForzato?.() ?? false
  } catch {
    // Un controllo rotto non deve tenere muto nessuno per sempre.
    return false
  }
}

/** Il guadagno delle impostazioni vale solo finche' il cursore non ha parlato. */
function seguiGuadagno(imp: ImpostazioniMicrofono): void {
  if (!guadagnoDalCursore) guadagnoVoluto = imp.guadagno
}

/**
 * La soglia sulla scala di cio' che entra nel cancello.
 *
 * Il cancello sta prima della manopola e misura il segnale senza guadagno;
 * la soglia l'utente l'ha messa sulla scala di cio' che esce. Si confronta
 * `livello * guadagno >= soglia`, cioe' `livello >= soglia / guadagno`. Con la
 * manopola a zero non si apre mai, ed e' giusto: non uscirebbe niente comunque.
 */
function sogliaGrezza(): number {
  if (soglia <= 0) return 0
  return guadagnoVoluto > 0 ? soglia / guadagnoVoluto : Number.POSITIVE_INFINITY
}

function applicaGuadagno(): void {
  if (!catena) return
  const adesso = catena.contesto.currentTime
  // A rampa e non di scatto: un salto secco del guadagno fa un "click" udibile
  // dall'altra parte.
  catena.manopola.gain.setTargetAtTime(guadagnoVoluto, adesso, 0.05)
  if (catena.cancello) {
    catena.cancello.port.postMessage({ soglia: sogliaGrezza() })
  } else if (catena.porta) {
    const aperta = soglia <= 0 || performance.now() < apertoFino
    catena.porta.gain.setTargetAtTime(aperta ? 1 : 0, adesso, aperta ? 0.005 : 0.05)
  }
}

// -- I vincoli, uguali per la chiamata e per le prove -------------------------

/**
 * Cosa chiedere a `getUserMedia`, e se mettere RNNoise in fila.
 *
 * E' l'unico posto in cui si decide, ed e' usato da tre parti: la chiamata, la
 * prova nelle impostazioni (`provaMicrofono.ts`) e il banco di prova. Prima la
 * prova apriva il microfono senza nessuna lavorazione: la soglia si tarava su
 * un segnale con dentro il rumore che in chiamata sparisce, e in chiamata
 * tagliava le parole. Adesso la barra che si guarda e' la stessa voce che
 * arriva agli altri.
 *
 * In `voce` e' quello che fanno tutti: mono, eco cancellata, rumore soppresso.
 * In `musica` e' spento tutto e si apre stereo: la soppressione del rumore
 * scambia una chitarra per rumore, e la cancella a meta' frase.
 */
export function vincoliMicrofono(
  modo: ModoAudio,
  eco: SceltaEco,
  rumore: SoppressioneRumore,
  sogliaCancello: number,
  canale: 1 | 2 | null = null
): { cattura: MediaTrackConstraints & Record<string, unknown>; denoiser: boolean; descrizione: string } {
  const profilo = PROFILI_AUDIO[modo]

  // La scelta a mano vince sul modo, e non e' un capriccio: il modo indovina
  // per la maggioranza — cuffie chiuse in riunione, casse spente mentre si
  // suona — e le due minoranze non avevano nessun'altra strada.
  // Con un ingresso solo da tenere non si puo' affatto: eco, rumore e guadagno
  // automatico di Chromium lavorano in mono, e mescolano i due ingressi prima
  // di consegnarli, anche a due canali chiesti. Misurato, non supposto.
  const chromium = canale === null
  const cancellaEco = chromium && (eco === 'auto' ? profilo.cancellazioneEco : eco === 'accesa')

  // `auto` segue il modo: il filtro forte per la voce, niente per la musica.
  const quale: Exclude<SoppressioneRumore, 'auto'> =
    rumore === 'auto' ? (profilo.soppressioneRumore ? 'forte' : 'spenta') : rumore

  // Con l'automute acceso il guadagno automatico si spegne, e non e' un
  // dettaglio: i due si contraddicono. La soglia e' un numero messo guardando
  // il misuratore, e il guadagno automatico sposta la scala sotto quel numero.
  // Peggio ancora, scambia per una voce lontana l'eco che le casse rimandano
  // nel microfono — e' una voce davvero, quella di chi parla dall'altra parte
  // — e dopo qualche secondo di silenzio la alza finche' passa la soglia.
  // Appena si riparla la riabbassa: e' l'eco che si sente solo nelle pause.
  const guadagnoAutomatico = chromium && profilo.guadagnoAutomatico && sogliaCancello <= 0

  const cattura = {
    // Il valore stringa lo capisce solo un Chromium che lo offre: altrove
    // non lo si chiede nemmeno. Vedi `ecoDiSistema`.
    echoCancellation: cancellaEco ? (ecoDiSistema ? 'all' : true) : false,
    // Con RNNoise il filtro di Chromium si spegne: due soppressori in fila si
    // contraddicono, e la voce esce metallica. Vedi `SoppressioneRumore`.
    noiseSuppression: chromium && quale === 'standard',
    autoGainControl: guadagnoAutomatico,
    // Per tenerne uno solo servono tutti e due: chiesto mono, Chromium li
    // consegna gia' mescolati.
    channelCount: profilo.stereo || canale ? 2 : 1
  } as unknown as MediaTrackConstraints & Record<string, unknown>

  const descrizione =
    `eco=${cancellaEco ? (ecoDiSistema ? 'all' : 'on') : 'off'} ` +
    `rumore=${quale} agc=${guadagnoAutomatico} canali=${canale ? `solo ${canale}` : profilo.stereo ? 2 : 1}`

  // Chi voleva il filtro di Chromium e non puo' averlo riceve RNNoise, che sta
  // dopo la scelta dell'ingresso.
  return { cattura, denoiser: quale === 'forte' || (!chromium && quale === 'standard'), descrizione }
}

/**
 * Cio' che, se cambia, vuole il dispositivo riaperto.
 *
 * Il guadagno e la soglia non ci sono, e di proposito: si girano dal vivo. C'e'
 * pero' se il cancello e' acceso o spento, perche' decide il guadagno
 * automatico di Chrome, che si sceglie solo aprendo.
 */
function firmaDi(imp: ImpostazioniMicrofono): string {
  return JSON.stringify([
    imp.dispositivoId,
    imp.dispositivoNome,
    imp.canale,
    imp.modo,
    imp.eco,
    imp.rumore,
    soglia > 0
  ])
}

function opzioniPubblicazione(imp: ImpostazioniMicrofono): TrackPublishOptions {
  // In `musica` si apre a 510 kbit/s stereo — che e' il massimo che Opus
  // accetta, e a quel punto il codec smette di essere il collo di bottiglia.
  // Discord si ferma a 96, e non e' un limite tecnico: e' banda che costa a
  // chi la paga.
  const profilo = entroILimitiAudio(PROFILI_AUDIO[imp.modo], imp.limiti)
  return {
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
}

/**
 * Le opzioni che si decidono nella negoziazione e non si cambiano dal vivo.
 *
 * Stereo, DTX e RED stanno nella descrizione della sessione: per cambiarli la
 * traccia va ripubblicata, e `replaceTrack` non basta.
 */
function chiaveDi(opzioni: TrackPublishOptions): string {
  return JSON.stringify([
    opzioni.audioPreset?.maxBitrate,
    opzioni.forceStereo,
    opzioni.dtx,
    opzioni.red
  ])
}

// -- La coda --------------------------------------------------------------------

function inCoda<T>(lavoro: () => Promise<T>): Promise<T> {
  const risultato = coda.then(lavoro)
  coda = risultato.then(
    () => undefined,
    () => undefined
  )
  return risultato
}

function avvisaCambioCatena(): void {
  for (const ascoltatore of [...ascoltatoriCatena]) {
    try {
      ascoltatore()
    } catch {
      // Un ascoltatore rotto non deve fermare gli altri ne' la catena.
    }
  }
}

/** Le pubblicazioni `Microphone` di questa stanza, nostre o no. */
function pubblicazioniMicrofono(stanza: Room): LocalTrackPublication[] {
  return [...stanza.localParticipant.trackPublications.values()].filter(
    (p) => p.source === Track.Source.Microphone
  )
}

// -- La costruzione ---------------------------------------------------------

function apriContesto(): AudioContext {
  // A 48 kHz perche' e' la frequenza di Opus e l'unica a cui RNNoise lavora:
  // un contesto alla frequenza della scheda (spesso 44,1) ricampionerebbe due
  // volte, e RNNoise rifiuterebbe di partire. «Interattivo» chiede il
  // buffer piu' corto che la scheda regge: e' una chiamata, non un lettore.
  // Vedi `contestoNativo` per quando i 48 kHz non si chiedono piu'.
  if (contestoNativo) return new AudioContext({ latencyHint: 'interactive' })
  try {
    return new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' })
  } catch {
    return new AudioContext()
  }
}

/** Butta via cio' che una costruzione abbandonata aveva aperto. */
function smonta(parti: {
  contesto: AudioContext
  grezzo?: MediaStream | null
  denoiser?: Denoiser | null
  cancello?: AudioWorkletNode | null
  uscite?: MediaStreamAudioDestinationNode[]
  battito?: number
}): Promise<void> {
  if (parti.battito !== undefined) window.clearInterval(parti.battito)
  try {
    parti.cancello?.port.postMessage('chiudi')
  } catch {
    // il worklet e' gia' andato
  }
  try {
    parti.denoiser?.distruggi()
  } catch {
    // idem
  }
  for (const uscita of parti.uscite ?? []) {
    for (const t of uscita.stream.getTracks()) t.stop()
  }
  // Fermare le tracce del dispositivo e' cio' che spegne la spia del
  // microfono: chiudere il solo contesto la lascerebbe accesa finche' non si
  // chiude l'app.
  for (const t of parti.grezzo?.getTracks() ?? []) t.stop()
  return parti.contesto.close().catch(() => {})
}

/** Smonta una catena intera, uscite dei sussurri comprese. */
function smontaCatena(c: CatenaMicrofono): Promise<void> {
  return smonta({
    contesto: c.contesto,
    grezzo: c.grezzo,
    denoiser: c.denoiser,
    cancello: c.cancello,
    uscite: [c.uscita, ...c.sussurri],
    battito: c.battito
  })
}

/**
 * La voce portata a un canale solo, subito dopo il dispositivo.
 *
 * `channelCount: 1` e' una richiesta, non una promessa. Un'interfaccia come la
 * Focusrite ("Analogue 1 + 2") e' un dispositivo a due canali con il microfono
 * su uno solo, e Chromium puo' consegnarla com'e' — con l'eco di sistema
 * (`'all'`) passa dal driver e non dal suo filtro — anche quando
 * `getSettings()` dice 1. A valle due nodi lavorano sul primo canale e
 * lasciano l'altro zitto: RNNoise aperto per un canale (`maxChannels: 1`) e il
 * cancello. La traccia usciva con la voce a sinistra e il silenzio a destra, e
 * dall'altra parte si sentiva da un orecchio solo.
 *
 * Qui il segnale diventa mono davvero, mescolando i canali (`speakers`: la
 * media). Il resto della catena vede un canale, e `MediaStreamDestination` lo
 * rimette uguale sui due lati. Un microfono che arriva gia' mono passa intatto.
 *
 * Con `canale` se ne tiene uno solo, invece della media: sull'altro ingresso
 * puo' esserci una chitarra. Il passaggio a due canali prima di separarli non
 * e' un giro inutile: se il dispositivo ne ha consegnato uno solo, lo porta su
 * entrambi, e chiedere il secondo non vuol dire restare muti.
 */
export function unCanale(
  contesto: BaseAudioContext,
  sorgente: AudioNode,
  canale: 1 | 2 | null = null
): AudioNode {
  if (canale) {
    const due = contesto.createGain()
    due.channelCount = 2
    due.channelCountMode = 'explicit'
    due.channelInterpretation = 'speakers'
    const separati = contesto.createChannelSplitter(2)
    const solo = contesto.createGain()
    sorgente.connect(due).connect(separati)
    separati.connect(solo, canale - 1)
    return solo
  }
  const mono = contesto.createGain()
  mono.channelCount = 1
  mono.channelCountMode = 'explicit'
  mono.channelInterpretation = 'speakers'
  sorgente.connect(mono)
  return mono
}

/**
 * Impara dalle capacita' della traccia se l'eco di sistema esiste, e se esiste
 * prova a chiederla subito.
 *
 * Risponde `true` quando la traccia va riaperta: l'eco di sistema c'e', e'
 * stata chiesta `true` perche' non lo si sapeva ancora, e la traccia aperta
 * non ha accettato di cambiare al volo. Su Electron 43 succede sempre — il log
 * lo mostra a ogni primo avvio, `chiesto[eco=on] ottenuto[eco=true]` — e
 * aspettare «la prossima apertura» voleva dire tutta la prima chiamata con
 * l'eco della sola pagina: il video o il gioco che esce dalle casse rientrava
 * nel microfono, e dall'altra parte si sentiva tutto due volte.
 */
async function imparaEcoDiSistema(grezza: MediaStreamTrack, ecoChiesta: unknown): Promise<boolean> {
  if (ecoDiSistema !== null) return false
  const capacita = (grezza.getCapabilities?.() ?? {}) as { echoCancellation?: unknown }
  const valori = capacita.echoCancellation
  ecoDiSistema = Array.isArray(valori) && valori.includes('all')
  if (!ecoDiSistema || ecoChiesta !== true) return false
  try {
    await grezza.applyConstraints({
      ...grezza.getConstraints(),
      echoCancellation: 'all'
    } as unknown as MediaTrackConstraints)
  } catch {
    // si riapre, sotto
  }
  return (grezza.getSettings() as { echoCancellation?: unknown }).echoCancellation !== 'all'
}

/** Le tre lavorazioni di Chrome: chieste e ottenute sono la stessa cosa? */
function elaborazioneIncoerente(
  chiesto: Record<string, unknown>,
  ottenuto: MediaTrackSettings | undefined
): boolean {
  if (!ottenuto) return false
  const reale = ottenuto as unknown as Record<string, unknown>
  return ['echoCancellation', 'noiseSuppression', 'autoGainControl'].some((chiave) => {
    // Un valore che Chrome non dice non e' una smentita.
    if (reale[chiave] === undefined) return false
    // `'all'` e `true` sono tutti e due «accesa».
    return Boolean(chiesto[chiave]) !== Boolean(reale[chiave])
  })
}

/** Costruisce una catena nuova. `null` se nel frattempo qualcuno ha chiuso. */
async function costruisciCatena(
  imp: ImpostazioniMicrofono,
  mia: number
): Promise<CatenaMicrofono | null> {
  const superata = (): boolean => mia !== generazione
  const profilo = PROFILI_AUDIO[imp.modo]
  let vincoli = vincoliMicrofono(imp.modo, imp.eco, imp.rumore, soglia, imp.canale)
  // Fuori dai 48 kHz RNNoise non lavora: si chiede subito il filtro di Chrome.
  if (vincoli.denoiser && contestoNativo) {
    vincoli = vincoliMicrofono(imp.modo, imp.eco, 'standard', soglia, imp.canale)
  }

  const contesto = apriContesto()
  if (contesto.state === 'suspended') await contesto.resume().catch(() => {})

  // RNNoise si prepara PRIMA di aprire il dispositivo, e non per ordine: se
  // non parte, si deve chiedere a Chrome il suo filtro, e il filtro di Chrome
  // si chiede solo aprendo. Al contrario, si aprirebbe il microfono senza
  // nessun filtro e ci si accorgerebbe dopo di essere rimasti scoperti.
  let denoiser: Denoiser | null = null
  if (vincoli.denoiser) {
    try {
      denoiser = await creaDenoiser(contesto, profilo.stereo ? 2 : 1)
    } catch (errore) {
      ponte.diagnosticaAudio(
        `${frase('noise suppressor (RNNoise) could not start: using the standard filter')}: ` +
          `${(errore as Error)?.message ?? errore}`
      )
      vincoli = vincoliMicrofono(imp.modo, imp.eco, 'standard', soglia, imp.canale)
    }
  }
  if (superata()) {
    await smonta({ contesto, denoiser })
    return null
  }

  let grezzo: MediaStream
  try {
    // Il dispositivo si risolve e si apre qui, non si passa l'id com'e' stato
    // salvato: vedi `apriMicrofonoScelto`, che e' anche la stessa porta da cui
    // passa la prova nelle impostazioni.
    const aperto = await apriMicrofonoScelto(vincoli.cattura, imp.dispositivoId, imp.dispositivoNome)
    grezzo = aperto.flusso
    if (aperto.ripiegato) {
      ponte.diagnosticaAudio(
        frase('chosen microphone could not be opened: fell back on the system default')
      )
    }
  } catch (errore) {
    await smonta({ contesto, denoiser })
    throw errore
  }
  if (superata()) {
    await smonta({ contesto, grezzo, denoiser })
    return null
  }

  let tracciaGrezza = grezzo.getAudioTracks()[0]
  if (tracciaGrezza && (await imparaEcoDiSistema(tracciaGrezza, vincoli.cattura.echoCancellation))) {
    // Si chiude e si riapre con `'all'` prima che la catena vada in onda.
    // Se la riapertura fallisce si torna a quella di prima: meglio l'eco della
    // pagina che niente microfono.
    const conEcoDiSistema = {
      ...vincoli,
      cattura: { ...vincoli.cattura, echoCancellation: 'all' } as typeof vincoli.cattura,
      descrizione: vincoli.descrizione.replace('eco=on', 'eco=all')
    }
    for (const t of grezzo.getTracks()) t.stop()
    try {
      const riaperto = await apriMicrofonoScelto(
        conEcoDiSistema.cattura,
        imp.dispositivoId,
        imp.dispositivoNome
      )
      grezzo = riaperto.flusso
      vincoli = conEcoDiSistema
    } catch {
      try {
        grezzo = (
          await apriMicrofonoScelto(vincoli.cattura, imp.dispositivoId, imp.dispositivoNome)
        ).flusso
      } catch (errore) {
        await smonta({ contesto, denoiser })
        throw errore
      }
    }
    if (superata()) {
      await smonta({ contesto, grezzo, denoiser })
      return null
    }
    tracciaGrezza = grezzo.getAudioTracks()[0]
  }

  let sorgente: MediaStreamAudioSourceNode
  try {
    sorgente = contesto.createMediaStreamSource(grezzo)
  } catch (errore) {
    // Il contesto a 48 kHz non prende un dispositivo a un'altra frequenza, in
    // qualche browser. Si richiude tutto e si riapre alla frequenza di serie,
    // senza RNNoise: vedi `contestoNativo`. Una volta sola - se lancia anche
    // cosi', il guasto e' un altro, e lo si dice.
    await smonta({ contesto, grezzo, denoiser })
    if (contestoNativo) throw errore
    contestoNativo = true
    ponte.diagnosticaAudio(
      `${frase('microphone could not be connected at 48 kHz: reopening at the native rate with the standard filter')}: ` +
        `${(errore as Error)?.message ?? errore}`
    )
    if (superata()) return null
    return costruisciCatena(imp, mia)
  }
  // In `musica` si resta a due canali: e' l'unico modo che li vuole.
  const ingressoCatena: AudioNode =
    profilo.stereo && !imp.canale ? sorgente : unCanale(contesto, sorgente, imp.canale)
  let pulito: AudioNode = ingressoCatena
  if (denoiser) {
    ingressoCatena.connect(denoiser.nodo)
    pulito = denoiser.nodo
  }

  const analizzatore = contesto.createAnalyser()
  // Duemilaquarantotto come per le voci degli altri, e per la stessa ragione:
  // una finestra lunga un periodo glottidale misura dove e' capitata invece del
  // timbro. Il perche' per esteso sta in `vociAttive.ts`, accanto all'altro
  // `fftSize` — e i due devono restare uguali, o la faccia tarata qui non
  // sarebbe la faccia che si vede in chiamata.
  configuraAnalizzatoreVoce(analizzatore)
  // Come di la' in `vociAttive`: lo smorzamento di serie di questo nodo e' un
  // ritardo da cento millisecondi appeso allo spettro, e lo spettro qui serve
  // a capire che vocale si sta dicendo.
  analizzatore.smoothingTimeConstant = 0
  pulito.connect(analizzatore)

  // Il cancello vero vive sul thread dell'audio (vedi `cancello.worklet.js`).
  // Servito da `file://` il worklet non si carica: si torna al guadagno mosso
  // dal battito, che taglia l'inizio delle parole ma funziona.
  let cancello: AudioWorkletNode | null = null
  let porta: GainNode | null = null
  try {
    await contesto.audioWorklet.addModule(indirizzoCancello)
    cancello = new AudioWorkletNode(contesto, 'pulsetalk-cancello', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      processorOptions: { soglia: sogliaGrezza(), codaMs: CODA_MS }
    })
  } catch (errore) {
    ponte.diagnosticaAudio(`cancello worklet non disponibile, ripiego: ${(errore as Error)?.message}`)
    cancello = null
    porta = contesto.createGain()
    porta.gain.value = soglia > 0 ? 0 : 1
  }
  if (superata()) {
    await smonta({ contesto, grezzo, denoiser, cancello })
    return null
  }

  const manopola = contesto.createGain()
  // Quello del cursore adesso, non quello scritto nelle impostazioni del
  // lavoro: vedi `guadagnoDalCursore`.
  seguiGuadagno(imp)
  manopola.gain.value = guadagnoVoluto

  const limitatore = contesto.createDynamicsCompressor()
  limitatore.threshold.value = LIMITE_DB
  limitatore.knee.value = 0
  limitatore.ratio.value = LIMITE_RAPPORTO
  limitatore.attack.value = 0.002
  limitatore.release.value = 0.1

  const rientro = contesto.createGain()
  rientro.gain.value = RIENTRO

  const uscita = contesto.createMediaStreamDestination()

  const nodoCancello: AudioNode = cancello ?? (porta as GainNode)
  pulito.connect(nodoCancello)
  nodoCancello.connect(manopola)
  const timbro = collegaTimbro(contesto, manopola, limitatore)
  limitatore.connect(rientro).connect(uscita)

  const campioni = new Float32Array(analizzatore.fftSize)
  // Lo spettro serve solo alla forma della bocca. La finestra e' quella che
  // c'era gia': a 1024 punti una banda vale una quarantina di hertz, che basta
  // e avanza a distinguere una vocale anteriore da una posteriore.
  const spettro = new Uint8Array(analizzatore.frequencyBinCount)
  const hzPerBanda = contesto.sampleRate / analizzatore.fftSize

  // Il filtro di Chrome si legge da cio' che ha consegnato; se non lo dice,
  // vale cio' che si e' chiesto.
  const ottenuto = tracciaGrezza?.getSettings() as (MediaTrackSettings & Record<string, unknown>) | undefined
  const filtroChrome = Boolean(ottenuto?.noiseSuppression ?? vincoli.cattura.noiseSuppression)

  const nuova: CatenaMicrofono = {
    contesto,
    grezzo,
    denoiser,
    analizzatore,
    cancello,
    porta,
    manopola,
    limitatore,
    timbro,
    fine: rientro,
    uscita,
    sussurri: [],
    battito: 0,
    firma: firmaDi(imp),
    incoerente: elaborazioneIncoerente(vincoli.cattura, ottenuto),
    cancelloAperto: soglia <= 0,
    soppressore: denoiser ? 'rnnoise' : filtroChrome ? 'chromium' : 'nessuno'
  }

  if (cancello) {
    cancello.port.onmessage = (evento: MessageEvent) => {
      // Ognuna scrive sul suo stato, anche prima di andare in onda: cosi' la
      // nuova arriva con lo stato giusto, e una vecchia che sta morendo non
      // tocca quello della nuova.
      const dato = evento.data as { aperto?: unknown }
      if (typeof dato?.aperto === 'boolean') nuova.cancelloAperto = dato.aperto
    }
  }

  // La cuffia staccata, il microfono USB tolto: Chrome chiude la traccia da
  // se' (`ended` non arriva quando la si ferma noi). Si riapre da soli, con
  // le ultime impostazioni e il dispositivo di sistema.
  tracciaGrezza?.addEventListener('ended', () => {
    if (catena === nuova) dispositivoPerso()
  })

  nuova.battito = window.setInterval(() => {
    // Il battito misura solo la catena in onda: quella vecchia, nei pochi
    // istanti in cui convive con la nuova, non deve scrivere il livello.
    if (catena !== nuova) return
    analizzatore.getFloatTimeDomainData(campioni)

    // Valore efficace, non il picco: il picco salta a un colpo sul tavolo,
    // l'efficace segue la voce, ed e' la voce che deve aprire il cancello.
    let somma = 0
    for (let i = 0; i < campioni.length; i++) somma += campioni[i] * campioni[i]
    livello = Math.sqrt(somma / campioni.length)

    // La FFT si chiede solo mentre si parla: nei silenzi non c'e' nessuna
    // vocale da riconoscere. La bocca grezza: lo smorzamento lo mette il
    // rilevatore, che e' l'unico posto in cui si smorza sia la propria voce
    // sia quella degli altri.
    if (livello >= SOGLIA_BOCCA) {
      analizzatore.getByteFrequencyData(spettro)
      boccaVoce = boccaDaSpettro(spettro, hzPerBanda, livello)
    } else {
      boccaVoce = BOCCA_ZITTA
    }

    // Il cancello di ripiego, solo se quello vero non c'e'. Con il livello
    // che esce, non con quello che entra: e' la stessa scala su cui l'utente
    // ha messo la soglia guardando il misuratore.
    if (porta && soglia > 0) {
      if (livelloMicrofono() >= soglia) apertoFino = performance.now() + CODA_MS
      applicaGuadagno()
    }
    // Lo stesso passo del rilevatore delle voci, e non e' una coincidenza da
    // lasciare al caso: la propria bocca passa da tutti e due i battiti in
    // fila, e il piu' lento dei due decide quanto e' pronta.
  }, PASSO_BOCCA_MS)

  const ingressoReale = tracciaGrezza?.getSettings() ?? {}
  const uscitaReale = uscita.stream.getAudioTracks()[0]?.getSettings() ?? {}
  const reale = ingressoReale as MediaTrackSettings & Record<string, unknown>
  ponte.diagnosticaAudio(
    `catena microfono modo=${imp.modo} ingresso=${ingressoReale.sampleRate ?? '?'}Hz/` +
      `${ingressoReale.channelCount ?? '?'}ch contesto=${contesto.sampleRate}Hz ` +
      `uscita=${uscitaReale.sampleRate ?? '?'}Hz/${uscitaReale.channelCount ?? '?'}ch ` +
      `chiesto[${vincoli.descrizione}] ` +
      `ottenuto[eco=${String(reale.echoCancellation ?? '?')} ` +
      `rumore=${String(reale.noiseSuppression ?? '?')} ` +
      `agc=${String(reale.autoGainControl ?? '?')}] ` +
      `rnnoise=${denoiser ? 'si' : 'no'} cancello=${cancello ? 'worklet' : 'ripiego'} ` +
      `soglia=${soglia}`
  )

  return nuova
}

/**
 * Mette in onda una catena appena costruita, e smonta quella che c'era.
 *
 * L'ordine conta: prima la nuova diventa quella vera, poi si smonta la
 * vecchia. Al contrario, per un istante il misuratore leggerebbe zero e il
 * bordo verde si spegnerebbe in faccia a chi sta parlando.
 *
 * Si chiama solo DOPO che `publishTrack` o `replaceTrack` sono riusciti: e'
 * qui che parte l'avviso ai sussurri, e chi lo riceve deve trovare la catena
 * nuova gia' in onda, non una che potrebbe ancora essere buttata.
 */
async function sostituisciCatena(nuova: CatenaMicrofono | null): Promise<void> {
  const vecchia = catena
  catena = nuova
  livello = 0
  boccaVoce = BOCCA_ZITTA
  apertoFino = 0
  if (nuova) {
    applicaGuadagno()
    // Puo' essere cambiato mentre la catena si costruiva.
    applicaTimbro()
  }
  if (vecchia && vecchia !== nuova) await smontaCatena(vecchia)
  if (vecchia !== nuova) avvisaCambioCatena()
}

/** Una catena viva e uguale a quella voluta si tiene: l'eco gia' tarata vale oro. */
function catenaRiusabile(imp: ImpostazioniMicrofono): boolean {
  if (!catena || catena.firma !== firmaDi(imp)) return false
  if (catena.contesto.state === 'closed') return false
  return catena.grezzo.getAudioTracks().some((t) => t.readyState === 'live')
}

/** Un'uscita nuova dalla stessa catena, per una pubblicazione nuova. */
function nuovaUscitaPrincipale(viva: CatenaMicrofono): MediaStreamTrack {
  try {
    viva.fine.disconnect(viva.uscita)
  } catch {
    // gia' staccata
  }
  for (const t of viva.uscita.stream.getTracks()) t.stop()
  viva.uscita = viva.contesto.createMediaStreamDestination()
  viva.fine.connect(viva.uscita)
  return viva.uscita.stream.getAudioTracks()[0]
}

/** Il dispositivo da cui legge una catena, come lo dice Chrome. */
function dispositivoDi(c: CatenaMicrofono): string | undefined {
  return c.grezzo.getAudioTracks()[0]?.getSettings().deviceId || undefined
}

/** Vero se nessuna traccia del dispositivo e' piu' viva. */
function catenaMorta(c: CatenaMicrofono): boolean {
  return !c.grezzo.getAudioTracks().some((t) => t.readyState === 'live')
}

/**
 * Quando non resta niente di usabile: via la traccia, via la catena.
 *
 * Meglio nessun microfono, con l'errore davanti, che una pubblicazione che
 * manda silenzio e un pulsante che dice «acceso».
 */
async function abbandonaMicrofono(stanza: Room): Promise<void> {
  const vecchia = traccia
  traccia = null
  chiavePubblicata = null
  if (vecchia) {
    try {
      await stanza.localParticipant.unpublishTrack(vecchia, true)
    } catch {
      // gia' tolta, o stanza gia' chiusa
    }
  }
  await sostituisciCatena(null)
}

/**
 * Costruisce la catena nuova accanto a quella vecchia, e controlla che Chrome
 * abbia dato cio' che si e' chiesto.
 *
 * Se ha riusato la cattura della catena vecchia e ignorato i vincoli nuovi
 * (lo stesso dispositivo, aperto due volte con due elaborazioni diverse),
 * l'unica strada e' lasciarlo andare e riaprirlo. Costa un buco breve, ed e'
 * l'unico caso in cui un cambio d'impostazioni lo costa; senza, l'interruttore
 * dell'eco o del rumore sembrerebbe girato e non lo sarebbe.
 *
 * Il riuso puo' capitare solo sullo stesso dispositivo: se la catena nuova
 * legge da un altro, l'incoerenza e' di Chrome e non nostra, e riaprire non la
 * cambierebbe - si toglierebbe la voce per niente. E il dispositivo della
 * catena in onda si ferma solo quando la nuova ha gia' dimostrato di aprirsi.
 *
 * Se il secondo tentativo torna incoerente uguale, la si tiene: funziona, solo
 * con l'elaborazione vecchia. Se il secondo tentativo non apre niente, la
 * catena in onda ha perso il suo dispositivo e non c'e' piu' nulla da mandare:
 * si toglie tutto (`abbandonaMicrofono`) e l'errore sale fino a chi l'ha
 * chiesto, che lo mostra.
 *
 * `null` se superata: cio' che aveva aperto e' gia' stato buttato.
 */
async function costruisciCoerente(
  stanza: Room,
  imp: ImpostazioniMicrofono,
  mia: number
): Promise<CatenaMicrofono | null> {
  let nuova = await costruisciCatena(imp, mia)
  const viva = catena
  if (nuova && nuova.incoerente && viva && viva !== nuova) {
    const dispositivo = dispositivoDi(nuova)
    if (dispositivo !== undefined && dispositivo === dispositivoDi(viva)) {
      ponte.diagnosticaAudio('catena microfono: elaborazione ignorata, si riapre il dispositivo')
      await smontaCatena(nuova)
      for (const t of viva.grezzo.getTracks()) t.stop()
      try {
        nuova = await costruisciCatena(imp, mia)
      } catch (errore) {
        await abbandonaMicrofono(stanza)
        throw errore
      }
      if (nuova?.incoerente) {
        ponte.diagnosticaAudio(
          'catena microfono: elaborazione ancora ignorata dopo la riapertura, si tiene cosi\''
        )
      }
    }
  }
  if (nuova && mia !== generazione) {
    await smontaCatena(nuova)
    return null
  }
  return nuova
}

// -- I lavori, uno alla volta -----------------------------------------------
//
// Ognuno riceve `mia`, la generazione di QUANDO e' stato chiesto, non di quando
// parte. Letta alla partenza, un'accensione chiesta prima di uscire dalla
// stanza e arrivata in fondo alla coda dopo `chiudiCatenaMicrofono` si
// trovava la generazione nuova, la prendeva per sua, e pubblicava un
// microfono in una stanza gia' chiusa.

async function avviaDentro(
  stanza: Room,
  imp: ImpostazioniMicrofono,
  partiMuto: boolean,
  mia: number
): Promise<void> {
  if (mia !== generazione) return
  ultime = imp
  stanzaInOnda = stanza
  seguiGuadagno(imp)

  // Prima la catena, poi si toglie cio' che c'era: chi parla perde il meno
  // possibile, e se il dispositivo non si apre la traccia vecchia resta.
  // La catena nuova pero' va in onda solo a pubblicazione riuscita: fino a li'
  // e' di nessuno, e se qualcosa va storto si butta.
  let nuova: CatenaMicrofono | null = null
  let tracciaUscita: MediaStreamTrack
  if (catena && catenaRiusabile(imp)) {
    tracciaUscita = nuovaUscitaPrincipale(catena)
  } else {
    nuova = await costruisciCoerente(stanza, imp, mia)
    if (!nuova) return
    tracciaUscita = nuova.uscita.stream.getAudioTracks()[0]
  }
  const butta = async (): Promise<void> => {
    if (nuova) await smontaCatena(nuova)
    // Se la catena in onda ha perso il dispositivo per far posto a questa
    // (vedi `costruisciCoerente`), tenerla accesa non serve a nessuno.
    if (catena && catenaMorta(catena)) await sostituisciCatena(null)
  }
  if (mia !== generazione) {
    await butta()
    return
  }

  // Ogni microfono pubblicato se ne va, nostro o no. E' la regola che tiene
  // fuori il microfono grezzo che LiveKit apre da se' con
  // `setMicrophoneEnabled(true)`: anche se qualcuno lo chiamasse, alla
  // prossima accensione sparisce.
  for (const pub of pubblicazioniMicrofono(stanza)) {
    if (!pub.track) continue
    try {
      await stanza.localParticipant.unpublishTrack(pub.track, true)
    } catch {
      // gia' tolta, o stanza gia' chiusa: in tutti e due i casi non c'e' piu'
    }
  }
  traccia = null
  chiavePubblicata = null

  // «Fornita dall'utente», ed e' la verita': questa traccia l'abbiamo fatta
  // noi, ed e' l'uscita della catena. Detta di livekit invece, livekit si
  // sente libero di riprendersela: a una riconnessione completa la «riavvia»
  // con un getUserMedia suo, senza vincoli, sul microfono predefinito di
  // Windows. Da li' in poi agli altri arrivava il microfono grezzo, senza
  // cancello e senza guadagno.
  const nuovaTraccia = new LocalAudioTrack(tracciaUscita, undefined, true)

  // Entrare in una stanza non deve far sentire niente.
  //
  // La strada ovvia — pubblicare e poi zittire — lascia aperta una finestra di
  // qualche decina di millisecondi in cui l'audio parte davvero. Qui la
  // traccia viene zittita prima di essere pubblicata: fuori non esce niente.
  if (partiMuto || zittoPerForza()) await nuovaTraccia.mute()

  // L'ultimo controllo prima di farsi sentire: fra la costruzione e qui ci
  // sono stati degli `await`, e la stanza puo' essersi chiusa nel frattempo.
  if (mia !== generazione) {
    await butta()
    return
  }
  const opzioni = opzioniPubblicazione(imp)
  try {
    await stanza.localParticipant.publishTrack(nuovaTraccia, opzioni)
  } catch (errore) {
    await butta()
    throw errore
  }
  traccia = nuovaTraccia
  chiavePubblicata = chiaveDi(opzioni)
  // Il silenzio forzato puo' essere arrivato mentre si pubblicava.
  if (zittoPerForza() && !nuovaTraccia.isMuted) await nuovaTraccia.mute()

  // Solo adesso la catena nuova e' quella vera, e chi aspetta l'avviso lo
  // riceve: anche quando la catena e' la stessa, con un'uscita nuova.
  if (nuova) await sostituisciCatena(nuova)
  else avvisaCambioCatena()
}

async function aggiornaDentro(
  stanza: Room,
  imp: ImpostazioniMicrofono,
  mia: number
): Promise<void> {
  if (mia !== generazione) return
  ultime = imp
  seguiGuadagno(imp)
  applicaGuadagno()

  // Niente in onda: la prossima accensione leggera' queste impostazioni.
  const nostra = traccia
  const pub = pubblicazioniMicrofono(stanza).find((p) => p.track && p.track === nostra)
  if (!catena || !pub || !nostra) return

  if (zittoPerForza() && !nostra.isMuted) await nostra.mute()

  const opzioni = opzioniPubblicazione(imp)
  const stessaCatena = catenaRiusabile(imp)
  const stessaPubblicazione = chiaveDi(opzioni) === chiavePubblicata
  if (stessaCatena && stessaPubblicazione) return

  if (!stessaPubblicazione) {
    // Stereo, DTX e banda si negoziano: serve una pubblicazione nuova. Si
    // passa da `avviaDentro` tenendo lo stato del silenzio, ed e' il solo
    // caso in cui un cambio d'impostazioni costa un attimo di buco.
    await avviaDentro(stanza, imp, nostra.isMuted || zittoPerForza(), mia)
    return
  }

  const nuova = await costruisciCoerente(stanza, imp, mia)
  if (!nuova) return
  // `costruisciCoerente` puo' aver tolto tutto, se il dispositivo e' sparito
  // a meta': in quel caso lancia, e qui non si arriva. Ma la traccia nostra
  // deve essere ancora quella.
  if (traccia !== nostra) {
    await smontaCatena(nuova)
    return
  }

  // La traccia nuova entra con lo stesso silenzio di quella che sostituisce:
  // `replaceTrack` di LiveKit non lo ricopia, e una traccia appena nata e'
  // accesa. Da muti, per qualche istante, si sarebbe parlato.
  const destino = nuova.uscita.stream.getAudioTracks()[0]
  destino.enabled = !(nostra.isMuted || zittoPerForza())

  if (mia !== generazione) {
    await smontaCatena(nuova)
    return
  }

  // La stessa traccia, lo stesso silenzio, un'altra catena dentro: chi ascolta
  // non vede sparire e ricomparire nessuno, e nessun buco nella voce.
  try {
    await nostra.replaceTrack(destino, { userProvidedTrack: true })
  } catch (errore) {
    // La sostituzione non e' riuscita - la stanza si e' chiusa, il mittente
    // non c'e' piu': la catena nuova non e' di nessuno, e si butta.
    await smontaCatena(nuova)
    if (catena && catenaMorta(catena)) await abbandonaMicrofono(stanza)
    throw errore
  }
  await sostituisciCatena(nuova)
  if (zittoPerForza() && !nostra.isMuted) await nostra.mute()
}

async function impostaMutoDentro(
  stanza: Room,
  muto: boolean,
  imp: ImpostazioniMicrofono | undefined,
  mia: number
): Promise<void> {
  if (mia !== generazione) return
  if (imp) ultime = imp
  // Col silenzio forzato riaprire non si puo': la richiesta diventa un
  // «resta zitto», che e' idempotente e non fa danni.
  if (!muto && zittoPerForza()) muto = true
  const pubblicazioni = pubblicazioniMicrofono(stanza).filter((p) => p.track)

  if (muto) {
    // Tutte, non solo la nostra: se ne esistesse una seconda, zittire la
    // prima e lasciar parlare l'altra e' esattamente il guasto da evitare.
    for (const pub of pubblicazioni) await pub.track!.mute()
    return
  }

  // Una sola, ed e' la nostra: basta riaprirla. Prima pero' le impostazioni,
  // se sono cambiate: chi preme il tasto dopo aver cambiato microfono deve
  // parlare da quello nuovo.
  const nostra = pubblicazioni.length === 1 && pubblicazioni[0].track === traccia
  if (nostra && traccia) {
    if (imp) await aggiornaDentro(stanza, imp, mia)
    if (mia !== generazione || zittoPerForza()) return
    if (traccia) await traccia.unmute()
    return
  }

  // Nessuna, o una che non e' nostra, o piu' d'una: si riparte da capo con la
  // catena. Mai `setMicrophoneEnabled(true)`: quello apre un microfono grezzo
  // con i vincoli di LiveKit, fuori da tutto cio' che c'e' qui.
  const daUsare = imp ?? ultime
  if (!daUsare) throw new Error('impostaMutoMicrofono: nessuna impostazione del microfono')
  await avviaDentro(stanza, daUsare, false, mia)
}

/**
 * Il dispositivo e' sparito sotto la catena in onda: la cuffia staccata.
 *
 * Si mette in coda una ricostruzione con le ultime impostazioni, ma sul
 * dispositivo di sistema: quello scelto non c'e' piu', e aspettarlo vorrebbe
 * dire restare muti senza saperlo. Il silenzio resta com'era - `aggiornaDentro`
 * lo ricopia sulla traccia nuova.
 */
function dispositivoPerso(): void {
  const stanza = stanzaInOnda
  const imp = ultime
  ponte.diagnosticaAudio(
    frase('microphone disconnected: switching to the system default')
  )
  if (!stanza || !imp) return
  const mia = generazione
  const ripiego: ImpostazioniMicrofono = { ...imp, dispositivoId: null, dispositivoNome: null }
  void inCoda(async () => {
    if (mia !== generazione) return
    if (traccia) {
      await aggiornaDentro(stanza, ripiego, mia)
    } else if (catena && catenaMorta(catena)) {
      // Nessuna pubblicazione da rifare: si toglie solo la catena morta.
      await sostituisciCatena(null)
    }
  }).catch((errore) => {
    ponte.diagnosticaAudio(
      `${frase('the system default microphone could not be opened either')}: ` +
        `${(errore as Error)?.message ?? errore}`
    )
  })
}

async function chiudiDentro(): Promise<void> {
  traccia = null
  chiavePubblicata = null
  stanzaInOnda = null
  await sostituisciCatena(null)
}

// -- Le porte pubbliche -------------------------------------------------------

/**
 * Accende il microfono e lo pubblica, togliendo ogni altro microfono
 * pubblicato.
 *
 * Una catena viva con le stesse impostazioni si riusa: la cancellazione
 * dell'eco gia' adattata alla stanza e' cio' che si perde riaprendo.
 */
export function avviaMicrofono(
  stanza: Room,
  imp: ImpostazioniMicrofono,
  partiMuto: boolean
): Promise<void> {
  const mia = generazione
  return inCoda(() => avviaDentro(stanza, imp, partiMuto, mia))
}

/**
 * Porta il microfono in onda alle impostazioni nuove, se serve.
 *
 * Se non e' cambiato niente che richieda di riaprire, torna subito: e' fatta
 * per essere chiamata a ogni cambio d'impostazioni e a ogni riconnessione
 * senza fare danni. Se serve, costruisce prima la catena nuova e la infila
 * nella stessa traccia (`replaceTrack`), senza togliere la pubblicazione.
 */
export function aggiornaMicrofono(stanza: Room, imp: ImpostazioniMicrofono): Promise<void> {
  const mia = generazione
  return inCoda(() => aggiornaDentro(stanza, imp, mia))
}

/**
 * Zittisce o riapre il microfono.
 *
 * Riaprire senza nessuna pubblicazione accende la catena con le ultime
 * impostazioni ricevute (o con `imp`, se c'e').
 */
export function impostaMutoMicrofono(
  stanza: Room,
  muto: boolean,
  imp?: ImpostazioniMicrofono
): Promise<void> {
  const mia = generazione
  return inCoda(() => impostaMutoDentro(stanza, muto, imp, mia))
}

/** Vero se c'e' un microfono pubblicato e non zittito. */
export function microfonoInOnda(stanza: Room): boolean {
  return pubblicazioniMicrofono(stanza).some((p) => p.track && !p.isMuted && !p.track.isMuted)
}

/**
 * Smonta la catena. Va chiamata uscendo dalla stanza.
 *
 * LiveKit, disconnettendosi, ferma la traccia che gli abbiamo dato — che e'
 * quella in uscita dalla catena, non quella del microfono. Senza questa
 * chiamata il dispositivo resterebbe aperto: su un portatile e' la spia del
 * microfono che non si spegne piu' finche' non si chiude l'app.
 *
 * Fa avanzare la generazione subito, prima del suo turno: una costruzione in
 * corso butta via cio' che sta aprendo invece di pubblicarlo.
 */
export function chiudiCatenaMicrofono(): Promise<void> {
  generazione++
  return inCoda(chiudiDentro)
}

/**
 * Un'uscita in piu' dalla stessa catena, per la stanza del sussurro.
 *
 * Prima il sussurro apriva il microfono per conto suo, con i vincoli di serie
 * di LiveKit: niente cancello, niente guadagno, niente RNNoise, e un secondo
 * getUserMedia sullo stesso dispositivo. Chi sussurrava arrivava all'altro con
 * un'altra voce, e con dentro tutto il rumore che in stanza non si sentiva.
 *
 * Dopo il limitatore, come l'uscita principale: e' la stessa voce. Chi la
 * prende la ferma quando ha finito; muore comunque con la catena, e allora
 * `suCambioCatena` avvisa di prenderne un'altra.
 */
export function uscitaPerSussurro(): MediaStreamTrack | null {
  if (!catena) return null
  // Quelle gia' fermate da chi le aveva prese si staccano: un sussurro dopo
  // l'altro non deve lasciare nodi appesi alla catena.
  catena.sussurri = catena.sussurri.filter((d) => {
    const viva = d.stream.getAudioTracks().some((t) => t.readyState === 'live')
    if (!viva) {
      try {
        catena!.fine.disconnect(d)
      } catch {
        // gia' staccata
      }
    }
    return viva
  })
  const destinazione = catena.contesto.createMediaStreamDestination()
  catena.fine.connect(destinazione)
  catena.sussurri.push(destinazione)
  return destinazione.stream.getAudioTracks()[0] ?? null
}

/** Avvisa quando la catena cambia o si chiude. Restituisce come smettere. */
export function suCambioCatena(cb: () => void): () => void {
  ascoltatoriCatena.add(cb)
  return () => {
    ascoltatoriCatena.delete(cb)
  }
}

/**
 * La vecchia porta, tenuta solo per chi non e' ancora passato ad
 * `avviaMicrofono`.
 *
 * @deprecated usare `avviaMicrofono` / `aggiornaMicrofono` / `impostaMutoMicrofono`.
 */
export function accendiMicrofono(
  stanza: Room,
  modo: ModoAudio,
  limiti: Limiti,
  dispositivoId: string | null,
  partiMuto = false,
  guadagno = 1,
  dispositivoNome: string | null = null,
  eco: SceltaEco = 'auto',
  rumore: SoppressioneRumore = 'auto'
): Promise<void> {
  return avviaMicrofono(
    stanza,
    { modo, limiti, dispositivoId, dispositivoNome, canale: null, guadagno, eco, rumore },
    partiMuto
  )
}
