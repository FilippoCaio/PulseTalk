import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ConnectionQuality,
  ConnectionState,
  DisconnectReason,
  Room,
  RoomEvent,
  Track,
  VideoQuality,
  type LocalTrack,
  type Participant,
  type RemoteTrack,
  type RemoteParticipant,
  type RemoteAudioTrack,
  type RemoteTrackPublication,
  type TrackPublication,
  type VideoTrack
} from 'livekit-client'
import type { Impostazioni, Ingresso, ModoAudioSistema, Sorgente, Stereo } from '@shared/tipi'
import { PRESET_CAMERA, PRESET_SCHERMO, type Limiti, type PresetSchermo } from '@shared/qualita'
import {
  accendiCamera,
  cambiaQualitaSchermo,
  catturaSchermo,
  etichettaSoloAudio,
  nomeAudioDi,
  nomeDelVideoDi,
  pubblicaSchermo,
  pubblicaSoloAudio,
  type SchermoPubblicato
} from './pubblica'
import {
  aggiornaMicrofono,
  avviaMicrofono,
  boccaMicrofono,
  chiudiCatenaMicrofono,
  impostaGuadagnoMicrofono,
  impostaMutoMicrofono,
  impostaSilenzioForzato,
  impostaSogliaMicrofono,
  livelloMicrofono,
  microfonoInOnda,
  microfonoPassa,
  suCambioCatena,
  type ImpostazioniMicrofono
} from './microfono'
import { impostaUscitaAudio } from './uscitaAudio'
import { usaAvvisoEffimero } from './usaAvvisoEffimero'
import { configuraSuoni, suona } from './suoni'
import { coloreDi } from './avatar'
import { ponte } from '../ponte'
import { idDaAprire } from './usaDispositivi'
import { mutoDalMixer } from './usaPulseMixer'
import { creaRilevatoreVoci, impostaSuoni, type RilevatoreVoci } from './vociAttive'
import { BOCCA_ZITTA, type Bocca } from './bocche'
import { creaRiascolto, type Riascolto } from './riascolto'
import { audioCoperti, type AudioInAscolto } from './audioCoperto'
import { osservaDiagnosticaAudio } from './diagnosticaAudio'
import { segnalaChiamata } from './banda'
import { MAC } from './sistema'
import { traduciOra } from './usaLingua'

/**
 * La chiamata, vista da React.
 *
 * La verita' su chi c'e' e cosa sta trasmettendo ce l'ha l'oggetto `Room` di
 * livekit-client, e copiarla dentro allo stato di React sarebbe il modo piu'
 * rapido per avere due versioni che divergono. Quindi non si copia: si tiene la
 * stanza in un ref, si conta quante volte e' cambiata, e le liste si ricavano
 * a ogni disegno da quello che la stanza dice adesso.
 */

export interface Riquadro {
  id: string
  identita: string
  nome: string
  /**
   * `persona` c'e' sempre, uno per partecipante: mostra la camera se e'
   * accesa, altrimenti l'avatar. `schermo` compare solo quando qualcuno
   * condivide, e ce ne possono essere piu' d'uno a testa.
   *
   * Tenere la casella della persona anche senza video e' cio' che rende la
   * stanza una stanza invece di una griglia di finestre: si vede chi c'e'
   * mentre parla, non solo chi ha acceso qualcosa.
   */
  tipo: 'persona' | 'schermo'
  etichetta: string
  traccia: VideoTrack | null
  locale: boolean
  moderatore: boolean
  /** La traccia c'e' ma non e' ancora arrivato niente da mostrare. */
  inArrivo: boolean
  /**
   * Condivisione altrui che non stiamo ricevendo: c'e', ma nessuno la scarica.
   *
   * Il riquadro esiste lo stesso — si sa chi condivide e quante ne ha aperte —
   * ma al posto del video c'e' il pulsante per aprirla. Vedi
   * `MAX_CONDIVISIONI_GUARDATE`.
   */
  bloccato: boolean
  /** Sta parlando adesso: e' il bordo verde. */
  parla: boolean
  microfonoAcceso: boolean
  /** Ha spento tutto: non sente e non parla. Vedi `Persona.sordina`. */
  sordina: boolean
  /**
   * Cosa disegnare al posto della camera spenta, come l'ha scelto chi si vede.
   *
   * Di chi non lo dice vale `immagine`: e' cio' che facevano tutti prima che
   * questa scelta esistesse, e un client piu' vecchio non deve diventare un
   * personaggio a sua insaputa.
   */
  aspetto: 'immagine' | 'personaggio'
  /**
   * Se questa condivisione porta due occhi dentro allo stesso fotogramma.
   *
   * Lo dichiara chi condivide (vedi `ATTRIBUTO_STEREO`), perche' guardando il
   * video non si puo' sapere: due finestre affiancate e un fotogramma
   * side-by-side hanno la stessa forma. Vale solo per i riquadri `schermo`; su
   * una persona e' sempre `no`.
   */
  stereo: Stereo
}

/**
 * Quante condivisioni altrui si possono ricevere insieme.
 *
 * Non e' un limite di quante ne possono esistere: in una stanza da dieci
 * persone con tre monitor a testa i riquadri restano trenta. E' un limite a
 * quante se ne **scaricano**, perche' quelle sono trenta flussi video che
 * arrivano tutti insieme sulla stessa linea, e a quel punto non si vede bene
 * nessuna delle trenta — ne' si sente piu' nessuno parlare.
 *
 * Due, e non uno, perche' guardare il codice di qualcuno accanto al suo
 * terminale e' il caso che capita davvero. L'audio delle condivisioni non
 * conta qui: pesa poco e non ha senso doverlo sbloccare per sentirlo.
 */
export const MAX_CONDIVISIONI_GUARDATE = 2

/**
 * L'attributo con cui si dice agli altri di avere la sordina.
 *
 * Sta scritto qui una volta sola perche' e' un accordo fra due lati che non si
 * parlano: chi lo scrive e chi lo legge sono lo stesso file oggi, ma la
 * stringa e' un protocollo, e i protocolli scritti a mano in due punti
 * divergono.
 */
const ATTRIBUTO_SORDINA = 'sordina'

/**
 * L'attributo con cui si dice quali condivisioni sono stereoscopiche.
 *
 * Dentro c'e' un oggetto JSON, non un valore solo: `{"Schermo 1":"sbs"}`. Una
 * persona puo' avere aperte piu' condivisioni insieme, e solo una di quelle
 * puo' essere in 3D — quella del visore accanto a quella del desktop.
 *
 * La chiave e' il **nome della traccia**, che e' l'unica cosa che chi guarda e
 * chi condivide chiamano allo stesso modo: il `trackSid` lo assegna la SFU e
 * chi pubblica lo scopre dopo, quindi scriverlo qui vorrebbe dire un attributo
 * che arriva sempre un istante in ritardo sulla traccia che descrive.
 *
 * Chi non lo scrive non e' in 3D, ed e' la risposta giusta per ogni client piu'
 * vecchio di questa funzione.
 */
const ATTRIBUTO_STEREO = 'stereo'

/**
 * L'attributo con cui si dice quale propria traccia porta l'audio di tutto il
 * computer. Dentro c'e' il suo trackSid, o niente.
 *
 * Serve a chi ascolta per non sentire due volte la finestra condivisa accanto a
 * uno schermo intero: vedi `audioCoperto.ts`. Il trackSid e non il nome, al
 * contrario dello stereo: cambiando sorgente il nome resta quello di prima, e
 * due condivisioni possono chiamarsi uguali.
 */
const ATTRIBUTO_AUDIO_SISTEMA = 'audioSistema'

/** Come legge quell'attributo chi guarda: nome della traccia -> disposizione. */
function stereoDi(partecipante: Participant, nomeTraccia: string): Stereo {
  const grezzo = partecipante.attributes?.[ATTRIBUTO_STEREO]
  if (!grezzo) return 'no'
  try {
    const mappa = JSON.parse(grezzo) as Record<string, string>
    const valore = mappa?.[nomeTraccia]
    return valore === 'sbs' || valore === 'ou' ? valore : 'no'
  } catch {
    return 'no'
  }
}

/**
 * L'attributo con cui si dice che dal proprio microfono non sta uscendo nulla.
 *
 * Lo legge il registro delle ore sul server, che senza di questo saprebbe solo
 * se una traccia c'e' o e' zittita — e una traccia viva e silenziosa e' il caso
 * che conta: il microfono staccato, la cuffia sbagliata, il cancello
 * dell'automute chiuso troppo. Dall'altra parte, in tutti e tre i casi, non
 * arriva niente, e chi parla non se ne accorge.
 *
 * Si manda sempre, anche dove il registro delle ore e' spento. Costa un
 * attributo ogni quarto d'ora e solo quando cambia, e dice agli altri una cosa
 * che gli altri hanno gia' nelle orecchie: che da li' non esce voce. E' la
 * stessa famiglia della sordina, che si annuncia per la stessa ragione.
 */
const ATTRIBUTO_VOCE = 'voce'

/**
 * Come ci si fa vedere a camera spenta: la foto ferma, o il personaggio.
 *
 * Viaggia di qua e non nel profilo sul server perche' e' una scelta su come
 * stare *in questa stanza*, non un dato dell'account - e perche' un attributo
 * arriva da solo anche a chi entra dopo, senza che nessuno debba chiedere
 * niente a nessuno.
 */
const ATTRIBUTO_ASPETTO = 'aspetto'

/**
 * L'attributo con cui si dice agli altri «sto applaudendo adesso».
 *
 * Dentro c'e' un **contatore**, non un orologio, e la differenza conta. Un
 * istante scritto da chi manda va confrontato con l'orologio di chi riceve, e
 * i due orologi non sono lo stesso: bastano tre secondi di sfasamento fra due
 * computer perche' le mani non compaiano mai o non se ne vadano piu'. Un
 * numero che cambia e basta non ha questo problema — chi lo vede cambiare fa
 * partire il **suo** cronometro, che e' l'unico di cui puo' fidarsi.
 */
const ATTRIBUTO_APPLAUSO = 'applauso'

/**
 * Un battimano, dal colpo alla riapertura.
 *
 * Il numero che esce di qui non e' «le mani sono su», e' **quanto sono
 * chiuse**: sale di scatto in cinquanta millisecondi e si riapre nei trecento
 * e cinquanta dopo. Un colpo per premuta, secco.
 *
 * Prima era un interruttore da nove decimi di secondo e le mani sbattevano da
 * sole a ritmo fisso finche' durava. Ma un applauso non e' uno stato, e' una
 * **serie di colpi**: chi lo fa decide il ritmo pestando il tasto, e un ritmo
 * finto sotto a premute vere si sfasa dopo mezzo secondo.
 *
 * Quattrocento in tutto, cioe' esattamente `APPLAUSO_MINIMO_MS`: tenendo
 * premuto i colpi si attaccano l'uno all'altro senza buchi e senza
 * accavallarsi.
 */
const APPLAUSO_COLPO_MS = 50
const APPLAUSO_RIAPRE_MS = 350

/**
 * Ogni quanto si puo' applaudire a mano: dieci volte al secondo.
 *
 * Non e' un freno alla foga: e' il passo minimo fra due scritture di un
 * attributo, che viaggia verso tutti quelli in stanza. Serve a tenere il
 * traffico a una cosa ogni tanto invece che a sessanta al secondo, e a un
 * decimo di secondo quel conto sta ancora largo.
 *
 * Erano quattro decimi, ed erano **esattamente** la durata di un battimano:
 * tenendo premuto i colpi si attaccavano l'uno all'altro senza buchi e senza
 * accavallarsi. Adesso si accavallano, e va detto: una battuta nuova taglia
 * quella prima che si sia riaperta, quindi le mani non tornano mai del tutto
 * su. Che poi e' cio' che fa un applauso vero quando diventa fitto — le mani
 * non si riaprono, vibrano — e sotto il decimo di secondo nessuno preme
 * comunque.
 */
const APPLAUSO_MINIMO_MS = 100

/**
 * E ogni quanto se ne **sente** uno, contando tutti insieme.
 *
 * Un applauso adesso si sente anche a chi non l'ha dato, ed e' giusto: un
 * pubblico che batte le mani in silenzio non e' un pubblico. Ma dieci battute
 * al secondo per dieci persone fanno cento suoni al secondo, e cento
 * oscillatori sovrapposti non sono un applauso — sono un fruscio bianco che
 * copre le voci.
 *
 * Quindi la briglia sta qui e non alla partenza: si continua a **vedere** ogni
 * singola battuta di ognuno, e a sentirne una ogni novanta millisecondi. Con
 * uno che applaude si sentono tutte le sue; con dieci si sente una folla che
 * batte le mani, che e' esattamente cio' che dovrebbe sembrare.
 */
const APPLAUSO_SENTITO_MS = 90

/**
 * A che punto e' il battimano: 0 mani aperte, 1 mani unite.
 *
 * Il tempo e' sempre quello di chi guarda: `visto` e' l'istante in cui **questo
 * computer** si e' accorto della battuta, non quello in cui e' partita.
 */
function maniSu(visto: number, adesso: number): number {
  const passato = adesso - visto
  if (passato < 0) return 0
  if (passato < APPLAUSO_COLPO_MS) return passato / APPLAUSO_COLPO_MS
  const dopo = passato - APPLAUSO_COLPO_MS
  if (dopo >= APPLAUSO_RIAPRE_MS) return 0
  return 1 - dopo / APPLAUSO_RIAPRE_MS
}

/**
 * Sotto a quanto si considera che non stia entrando niente.
 *
 * Il valore e' quello efficace del microfono dopo il guadagno, la stessa scala
 * su cui si regola la soglia dell'automute guardando il misuratore. Una voce
 * normale ci passa sopra di parecchio; il fruscio di una stanza vuota no.
 *
 * Non distingue fra «il microfono non funziona» e «non ho parlato», ed e'
 * voluto: per un registro delle ore sono la stessa cosa — tempo passato in
 * stanza senza esserci — e l'unica persona che sa quale dei due sia e' quella
 * che legge il proprio cartellino.
 */
const VOCE_BASSA = 0.02

/** Ogni quanto si guarda il livello, e ogni quanto si dice com'e' andata. */
const PASSO_VOCE_MS = 500
const DILLO_VOCE_MS = 15_000

export interface Persona {
  identita: string
  nome: string
  locale: boolean
  moderatore: boolean
  parla: boolean
  microfonoAcceso: boolean
  /**
   * Ha spento tutto: non sente e non parla.
   *
   * Diversa da `microfonoAcceso: false`, e la differenza si vede solo
   * dicendola. Un microfono spento e' qualcuno che sta ascoltando e in questo
   * momento non parla; la sordina e' qualcuno che non c'e': gli si puo'
   * scrivere, ma parlargli e' fiato sprecato.
   */
  sordina: boolean
  camera: boolean
  schermi: number
  qualita: ConnectionQuality
}

/** Una propria traccia solo-audio, separata dai riquadri video. */
export interface AudioCondiviso {
  id: string
  etichetta: string
  volume: number
  muto: boolean
  /** Basta per decidere se animare l'icona a onde. */
  attivo: boolean
}

/**
 * Audio di schermo ricevuto da un altro partecipante.
 *
 * Il volume e' per trackSid e non per persona: due tracce contemporanee della
 * stessa persona possono quindi avere regolazioni diverse.
 */
export interface AudioRemoto {
  id: string
  identita: string
  nome: string
  etichetta: string
  volume: number
  muto: boolean
  /**
   * Se la traccia sta davvero arrivando.
   *
   * Diverso da `muto`, e la differenza si paga in banda: zittita continua a
   * scaricarsi e a costare, e si riaccende nell'istante in cui si rialza il
   * cursore. Non ascoltata non arriva proprio — e' `nonGuardare` applicato a
   * una condivisione senza immagine — e per riaverla bisogna richiederla, cosa
   * che costa il tempo di una sottoscrizione.
   */
  ascoltato: boolean
}

/**
 * Quanto forte si sente qualcuno, e da quale delle sue due bocche.
 *
 * Una persona che condivide lo schermo manda due suoni diversi sotto lo stesso
 * nome: la sua voce, e cio' che esce dal suo computer. Sono due cose che si
 * vogliono regolare separatamente — il gioco troppo alto sopra la voce di chi
 * lo commenta e' il caso di tutti i giorni — e LiveKit lo consente, perche'
 * `setVolume` accetta la sorgente.
 *
 * Il muto e' un interruttore a parte e non il cursore a zero: chi zittisce
 * qualcuno per due minuti vuole ritrovare il suo volume di prima, non doverlo
 * indovinare di nuovo.
 */
export interface Volumi {
  /** Il microfono di quella persona. */
  voce: number
  /** L'audio della sua condivisione. */
  schermo: number
  mutoVoce: boolean
  mutoSchermo: boolean
}

/** Quale dei due suoni di una persona. */
export type SorgenteAudio = 'voce' | 'schermo'

export const VOLUMI_INIZIALI: Volumi = {
  voce: 1,
  schermo: 1,
  mutoVoce: false,
  mutoSchermo: false
}

/**
 * Un "guarda qui" arrivato adesso.
 *
 * Le coordinate sono frazioni del video, da 0 a 1: chi indica ha il riquadro
 * grande e chi guarda ce l'ha nella striscia, e dei pixel non vorrebbero dire
 * niente per l'altro. Scadono da sole: un puntatore che resta e' un puntatore
 * che dopo due minuti indica una cosa che non c'e' piu'.
 */
export interface Puntatore {
  id: string
  /** Il `trackSid` del riquadro indicato. */
  schermo: string
  x: number
  y: number
  colore: string
  nome: string
  /**
   * Tenuto premuto: niente onde, e non svanisce da solo.
   *
   * Sono due gesti con due significati. Il tocco dice "guarda qui adesso" e si
   * spegne da solo; il tenuto e' un dito appoggiato che segue quello di cui si
   * sta parlando, e resta finche' serve.
   */
  tenuto?: boolean
}

export interface Messaggio {
  id: string
  da: string
  testo: string
  istante: number
  mio: boolean
}

/**
 * Il video a cui appartiene questa traccia audio, se ce n'e' uno.
 *
 * La convenzione dei nomi sta tutta in `pubblica.ts` — "Finestra" e
 * "Finestra (audio)" — e qui la si legge invece di riscriverla: due copie
 * della stessa regola diventano due regole appena qualcuno cambia il suffisso.
 *
 * Nullo per le condivisioni di solo audio, che un video non ce l'hanno.
 */
function videoDellAudio(
  partecipante: Participant,
  pubblicazione: TrackPublication
): TrackPublication | null {
  const suo = nomeDelVideoDi(pubblicazione.trackName || '')
  if (suo === null) return null
  for (const altra of partecipante.trackPublications.values()) {
    if (altra.source === Track.Source.ScreenShare && (altra.trackName ?? '') === suo) return altra
  }
  return null
}

/**
 * Attacca il proprio microfono all'anello del riascolto.
 *
 * Sta a parte perche' serve in tre momenti diversi - quando la traccia viene
 * pubblicata, e nei due punti in cui l'anello si ricostruisce da zero perche'
 * e' appena nato o perche' e' cambiata la sua durata - e in tutti e tre e' la
 * stessa riga dimenticata allo stesso modo: si scorrono i partecipanti
 * remoti, e il locale non e' fra quelli.
 */
function aggiungiLaMiaVoce(stanza: Room, anello: Riascolto | null): void {
  if (!anello) return
  const mia = stanza.localParticipant.getTrackPublication(Track.Source.Microphone)?.track
    ?.mediaStreamTrack
  if (!mia) return
  anello.togli(stanza.localParticipant.identity)
  anello.aggiungi(stanza.localParticipant.identity, mia)
}

/**
 * Se una cattura porta l'audio di tutto il sistema, e non di una finestra.
 *
 * In Electron lo si sa prima di catturare: uno schermo intero si prende col
 * loopback di processo in modo «tutto tranne PulseTalk», una finestra in modo
 * «solo quel programma». Dal browser (`sorgente` nulla) lo si sa solo dopo,
 * dalla superficie che la persona ha scelto nel selettore: `monitor` e' lo
 * schermo intero. Senza flusso e senza sorgente non lo si sa: si risponde di
 * si', che e' la risposta prudente.
 */
function portaAudioDiSistema(sorgente: Sorgente | null, flusso?: MediaStream): boolean {
  if (sorgente) return sorgente.tipo === 'schermo'
  if (!flusso) return true
  const impostazioni = flusso.getVideoTracks()[0]?.getSettings() as
    | (MediaTrackSettings & { displaySurface?: string })
    | undefined
  return impostazioni?.displaySurface === undefined || impostazioni.displaySurface === 'monitor'
}

/** Se questo id e' una condivisione di solo audio di qualcun altro. */
function soloAudioRemoto(stanza: Room, id: string): boolean {
  for (const partecipante of stanza.remoteParticipants.values()) {
    const pubblicazione = partecipante.trackPublications.get(id)
    if (!pubblicazione) continue
    return (
      pubblicazione.source === Track.Source.ScreenShareAudio &&
      videoDellAudio(partecipante, pubblicazione) === null
    )
  }
  return false
}

function moderatoreDi(partecipante: Participant): boolean {
  // I metadati arrivano dentro al gettone firmato dal server: il client non
  // puo' fabbricarseli, ed e' per questo che ci si puo' disegnare sopra una
  // coroncina senza chiedere niente a nessuno.
  try {
    return !!JSON.parse(partecipante.metadata || '{}').moderatore
  } catch {
    return false
  }
}

function riquadriDi(
  partecipante: Participant,
  locale: boolean,
  cheParla: Set<string>,
  /**
   * La propria sordina, che non passa dal server.
   *
   * L'attributo ci mette un giro di rete ad andare e tornare, e in quel giro
   * chi ha appena premuto le cuffie non si vedrebbe cambiare niente addosso.
   * Per se stessi lo stato vero e' gia' qui.
   */
  sordinaPropria = false,
  /** Il proprio aspetto, per la stessa ragione della sordina: e' gia' qui. */
  aspettoProprio: 'immagine' | 'personaggio' = 'immagine',
  /**
   * Quali delle **proprie** condivisioni sono stereoscopiche, per nome della
   * traccia. Per gli altri la stessa cosa si legge dal loro attributo: qui
   * l'attributo ci metterebbe un giro di rete a tornare indietro, e chi ha
   * appena aperto una condivisione 3D si vedrebbe il doppione per un istante.
   */
  stereoPropri: Map<string, Stereo> = new Map()
): Riquadro[] {
  const moderatore = moderatoreDi(partecipante)
  const nome = partecipante.name || partecipante.identity
  const parla = cheParla.has(partecipante.identity)
  const microfonoAcceso = partecipante.isMicrophoneEnabled
  const sordina = locale ? sordinaPropria : partecipante.attributes?.[ATTRIBUTO_SORDINA] === '1'
  const aspetto: 'immagine' | 'personaggio' = locale
    ? aspettoProprio
    : partecipante.attributes?.[ATTRIBUTO_ASPETTO] === 'personaggio'
      ? 'personaggio'
      : 'immagine'

  const fuori: Riquadro[] = []
  let camera: TrackPublication | null = null
  let contatoreSchermi = 0

  partecipante.trackPublications.forEach((pubblicazione: TrackPublication) => {
    if (pubblicazione.kind !== Track.Kind.Video) return

    if (pubblicazione.source === Track.Source.Camera) {
      if (!pubblicazione.isMuted) camera = pubblicazione
      return
    }
    if (pubblicazione.source !== Track.Source.ScreenShare) return

    contatoreSchermi += 1
    // La propria condivisione non si sblocca: e' gia' qui, mostrarla non
    // costa banda in entrata, e chiedere di aprire il proprio schermo sarebbe
    // una domanda senza senso.
    const bloccato = !locale && !(pubblicazione as RemoteTrackPublication).isSubscribed
    fuori.push({
      id: pubblicazione.trackSid,
      identita: partecipante.identity,
      nome,
      tipo: 'schermo',
      etichetta: pubblicazione.trackName || traduciOra('Screen {numero}', { numero: contatoreSchermi }),
      traccia: (pubblicazione.track as VideoTrack | undefined) ?? null,
      locale,
      moderatore,
      bloccato,
      // Bloccato non e' "sta arrivando": non arriva niente, ed e' voluto. La
      // rotellina dell'attesa qui direbbe una bugia.
      inArrivo: !bloccato && !pubblicazione.track,
      // Uno schermo non parla mai.
      //
      // Il bordo verde risponde a una domanda sola — "chi sta parlando?" — e la
      // risposta e' sempre una persona. Acceso anche sulle condivisioni, chi
      // condivide due monitor si accendeva a tre riquadri per volta: la stanza
      // lampeggiava tutta insieme e l'unica informazione che quel colore
      // portava, cioe' dove guardare, si perdeva.
      parla: false,
      microfonoAcceso,
      sordina,
      // Uno schermo non ha una faccia: il campo c'e' perche' la forma e' una
      // sola, ma qui non lo guarda nessuno.
      aspetto,
      // Sul proprio si legge la mappa locale, su quello altrui l'attributo:
      // sono la stessa cosa scritta dalle due parti del filo. La chiave e' il
      // nome della traccia, che e' l'unico nome che i due lati condividono.
      stereo: locale
        ? (stereoPropri.get(pubblicazione.trackName || '') ?? 'no')
        : stereoDi(partecipante, pubblicazione.trackName || '')
    })
  })

  // La casella della persona, sempre, anche a camera spenta: dentro ci finisce
  // il video se c'e', l'avatar se non c'e'. L'id non e' quello della traccia —
  // che va e viene accendendo la camera — ma l'identita', cosi' React non
  // smonta e rimonta il riquadro a ogni accensione.
  fuori.unshift({
    id: `persona:${partecipante.identity}`,
    identita: partecipante.identity,
    nome,
    tipo: 'persona',
    etichetta: camera ? 'Camera' : '',
    traccia: (camera as TrackPublication | null)?.track as VideoTrack | undefined ?? null,
    locale,
    moderatore,
    bloccato: false,
    inArrivo: !!camera && !(camera as TrackPublication).track,
    parla,
    microfonoAcceso,
    sordina,
    stereo: 'no',
    aspetto
  })

  return fuori
}

function personaDa(
  partecipante: Participant,
  locale: boolean,
  cheParla: Set<string>,
  /** Vedi `riquadriDi`: per se stessi la sordina non passa dal server. */
  sordinaPropria = false
): Persona {
  let schermi = 0
  let camera = false
  partecipante.trackPublications.forEach((p) => {
    if (p.kind !== Track.Kind.Video) return
    if (p.source === Track.Source.ScreenShare) schermi += 1
    if (p.source === Track.Source.Camera && !p.isMuted) camera = true
  })

  return {
    identita: partecipante.identity,
    nome: partecipante.name || partecipante.identity,
    locale,
    moderatore: moderatoreDi(partecipante),
    parla: cheParla.has(partecipante.identity),
    microfonoAcceso: partecipante.isMicrophoneEnabled,
    sordina: locale ? sordinaPropria : partecipante.attributes?.[ATTRIBUTO_SORDINA] === '1',
    camera,
    schermi,
    qualita: partecipante.connectionQuality
  }
}

export interface Sessione {
  stanza: Room | null
  stato: ConnectionState
  errore: string | null
  motivoUscita: string | null

  riquadri: Riquadro[]
  persone: Persona[]
  messaggi: Messaggio[]
  /**
   * Le identita' di chi sta parlando adesso.
   *
   * Esce di qui perche' serve anche fuori dalla stanza: nella colonna dei
   * canali, sotto al vocale, il pallino verde su chi parla e' l'unica cosa che
   * dice cosa sta succedendo mentre si sta leggendo una chat.
   */
  parlanti: Set<string>
  /**
   * Quanto forte sta parlando qualcuno adesso, da 0 a 1.
   *
   * Una funzione da chiamare dentro a un `requestAnimationFrame`, non un
   * valore che passa da React: la muove il personaggio a camera spenta, e
   * sessanta ridisegni al secondo per ogni persona in stanza sarebbero
   * sessanta ridisegni della sala intera. Vedi `lib/vociAttive.ts`.
   *
   * Stabile: si puo' passare giu' per i riquadri senza rifarli a ogni giro.
   */
  livelloVoce: (identita: string) => number

  /**
   * Che bocca sta facendo qualcuno adesso: larghezza, altezza e verso.
   *
   * Non piu' tre assi da cui ricavare una forma, ma la forma stessa — fusa fra
   * le bocche dei suoni tarati piu' vicini a cio' che si sente. Vedi
   * `lib/bocche.ts` per il perche' le formule sono state buttate.
   */
  boccaVoce: (identita: string) => Bocca


  /**
   * Quanto qualcuno sembra stare applaudendo, da 0 a 1.
   *
   * Riconosciuto dal suono e non dichiarato da nessuno: vedi `vociAttive.ts`.
   * Come `livelloVoce`, e' una funzione da leggere a ogni fotogramma.
   */
  applausoVoce: (identita: string) => number
  /**
   * Fai applaudire il proprio personaggio, e falle vedere anche agli altri.
   *
   * Premuta piu' spesso di `APPLAUSO_MINIMO_MS` non fa niente, e non e' un
   * errore da segnalare: e' il passo con cui si applaude.
   */
  applaudi: () => void

  microfonoAcceso: boolean
  /**
   * Il microfono come lo si vuole, sordina a parte.
   *
   * `microfonoAcceso` e' cio' che sta uscendo, e in certi momenti resta
   * indietro per un attimo: entrando in stanza, togliendo la sordina,
   * chiudendo un sussurro la traccia si apre dopo. A schermo non si nota; a
   * Pulse Mixer, che di quel muto fa il suo, quell'attimo sembrerebbe una
   * persona che si e' zittita — e glielo renderebbe vero.
   */
  microfonoVoluto: boolean
  /** Se si sta mandando l'audio di tutto il computer, e non di un programma. */
  condivideAudioDiSistema: boolean
  cameraAccesa: boolean
  /** Non sento piu' nessuno: il volume di tutti a zero, senza disiscriversi. */
  sordina: boolean
  /** Il volume di tutta la stanza, che moltiplica quelli delle singole persone. */
  volumeGenerale: number
  /** Solo le condivisioni con video, mostrate nel menu degli schermi. */
  schermiAttivi: { id: string; etichetta: string }[]
  /** Le proprie condivisioni solo-audio, mostrate nel popup a onde. */
  audioCondivisi: AudioCondiviso[]
  /** Le tracce audio di schermo ricevute, regolabili una per una. */
  audioRemoti: AudioRemoto[]
  /** Chi ha il microfono spento, dal vivo. Vale solo per il canale in cui si e'. */
  microfoniSpenti: Set<string>
  /** Chi ha spento tutto: non sente e non parla. */
  sordine: Set<string>
  /** Andata e ritorno verso la SFU in millisecondi. Null: non ancora misurabile. */
  latenza: number | null
  /** Dice quale schermo si sta guardando: gli altri scendono di qualita'. */
  applicaQualita: (idAFuoco: string | null) => void
  /** Cambia la qualita' di una propria condivisione senza interromperla. */
  cambiaQualitaCondivisione: (idTraccia: string, presetId: string) => Promise<void>
  /** Con quale preset sta andando una propria condivisione. */
  presetDiCondivisione: (idTraccia: string) => string | null
  /** Scambia finestra/schermo conservando la publication e il trackSid. */
  cambiaSorgenteCondivisione(
    idTraccia: string,
    sorgente: Sorgente | null,
    preset?: PresetSchermo,
    audioSistema?: ModoAudioSistema
  ): Promise<void>
  /** Il browser non lascia partire il suono finche' non si clicca. */
  audioBloccato: boolean
  sbloccaAudio(): Promise<void>

  /**
   * Il riascolto: quanti secondi ci sono in memoria adesso, e come suonarli.
   *
   * `riascoltoAttivo` dice che l'anello sta girando — serve alla stanza per
   * dirlo a chi c'e' dentro. `riascoltoInCorso` c'e' solo mentre sta
   * risuonando, e porta con se' quando finira': e' quello che disegna la
   * barretta che avanza.
   */
  riascoltoAttivo: boolean
  riascoltoInCorso: { fino: number; durata: number } | null
  riascolta(): void
  fermaRiascolto(): void

  /** I "guarda qui" ancora vivi, da disegnare sopra ai riquadri. */
  puntatori: Puntatore[]
  /** Indica un punto dello schermo di qualcuno: lo vedono tutti, lui sul monitor. */
  /** Un tocco, oppure — con `tenuto` — un puntatore che resta finche' non si lascia. */
  punta(schermo: string, x: number, y: number, tenuto?: boolean): void
  /** Lascia la presa sul puntatore tenuto: sparisce per tutti. */
  lascia(schermo: string): void

  /**
   * Le condivisioni altrui si aprono a mano, due alla volta.
   *
   * Vedi `MAX_CONDIVISIONI_GUARDATE`. `guarda` non fa niente se i posti sono
   * pieni: e' l'interfaccia a spegnere il pulsante e a dire perche', invece di
   * lasciar premere qualcosa che non succede.
   */
  guarda(idTraccia: string): void
  nonGuardare(idTraccia: string): void
  quanteGuardate: number

  entra(ingresso: Ingresso, impostazioni: Impostazioni): Promise<void>
  esci(): Promise<void>

  alternaMicrofono(): Promise<void>
  /**
   * Apri o chiudi il microfono, detto e non chiesto.
   *
   * Esiste per il push-to-talk, che non alterna: sa gia' cosa vuole — aperto
   * mentre il tasto e' giu', chiuso quando risale — e con `alternaMicrofono`
   * un evento perso (la finestra che passa dietro mentre il tasto e' premuto,
   * e il `keyup` che non arriva mai) invertirebbe tutto da li' in avanti.
   *
   * Muta e senza suono di conferma: il click del microfono a ogni frase
   * sarebbe insopportabile.
   */
  impostaMicrofono(acceso: boolean): Promise<void>
  alternaCamera(): Promise<void>
  alternaSordina(): void
  /**
   * Il microfono della stanza grande, mentre si sussurra da un'altra parte.
   *
   * Passando `true` si spegne, passando `false` torna com'era. Vive qui e non
   * dentro a `usaSussurro` perche' la stanza grande e' roba di questo hook: due
   * posti che accendono e spengono lo stesso microfono sono due posti che prima
   * o poi non sono d'accordo, e a perdere e' sempre l'utente che si ritrova
   * muto senza sapere perche'.
   *
   * Spento e non «finto spento»: la traccia smette davvero di salire. Per gli
   * altri e' uno che ha chiuso il microfono, che e' la verita' — non li sta
   * ingannando nessuno, sta solo parlando altrove.
   *
   * `mutaSussurro` e' come si zittisce e si riaccende la traccia della
   * stanzetta, e serve perche' finche' si sussurra il microfono «vero» e'
   * quello: il pulsante del microfono e il push-to-talk agiscono li' invece
   * che nella stanza grande. La stanzetta pubblica la sua traccia zittita e la
   * accende da qui, **dopo** che la stanza grande e' stata spenta davvero:
   * vedi la promessa, che va aspettata. Al contrario, per qualche centinaio di
   * millisecondi la stessa voce usciva da due stanze.
   */
  sussurroInCorso(attivo: boolean, mutaSussurro?: (muto: boolean) => Promise<void>): Promise<void>
  /**
   * Da' in pasto al rilevatore una traccia che non viene dalla stanza grande.
   *
   * Serve al sussurro, e serve perche' altrimenti i due si vedrebbero **la
   * faccia ferma proprio mentre si stanno parlando**: la bocca dei personaggi
   * si muove sull'audio che questo client sta ricevendo, e l'audio del
   * sussurro arriva da un'altra stanza che il rilevatore non conosce.
   *
   * `null` la toglie. L'identita' e' quella vera della persona — `u12` — cosi'
   * il suo riquadro si accende come si accenderebbe se stesse parlando di la'.
   */
  ascoltaAnche(identita: string, traccia: MediaStreamTrack | null): void
  condividi(
    sorgente: Sorgente | null,
    preset: PresetSchermo,
    audioSistema?: ModoAudioSistema,
    soloAudio?: boolean,
    bitrateAudio?: number,
    permettiInterazione?: boolean,
    /** Due occhi in un fotogramma: lo dichiara chi condivide, non chi guarda. */
    stereo?: Stereo
  ): Promise<void>
  smettiDiCondividere(id?: string): Promise<void>
  impostaVolumeAudioCondiviso(id: string, volume: number): void
  alternaMutoAudioCondiviso(id: string): void
  impostaVolumeAudioRemoto(id: string, volume: number): void
  alternaMutoAudioRemoto(id: string): void
  manda(testo: string): void

  impostaVolumeGenerale(volume: number): void
  volumiDi(identita: string): Volumi
  impostaVolume(identita: string, sorgente: SorgenteAudio, volume: number): void
  alternaMuto(identita: string, sorgente: SorgenteAudio): void
}

export function usaSessione(impostazioni: Impostazioni): Sessione {
  const stanzaRef = useRef<Room | null>(null)
  const schermiRef = useRef<Map<string, SchermoPubblicato>>(new Map())
  const limitiRef = useRef<Limiti | null>(null)
  /**
   * Le impostazioni dell'ultimo disegno, lette dai gesti.
   *
   * Il pulsante del microfono, il push-to-talk e la fine di un sussurro sono
   * funzioni che altri si tengono in tasca a lungo — `usaPremiPerParlare` le
   * mette in un ref, gli ascoltatori della stanza le catturano all'ingresso —
   * e leggere `impostazioni` dalla chiusura voleva dire riaprire il microfono
   * con l'eco o il dispositivo di prima. Da qui si legge sempre l'ultimo.
   */
  const impostazioniRef = useRef(impostazioni)
  impostazioniRef.current = impostazioni

  /**
   * Come va aperto il microfono adesso, nel formato di `microfono.ts`.
   *
   * Una funzione sola e non quattro liste di argomenti copiate in quattro
   * posti: finche' erano copie, una delle quattro si dimenticava l'eco o il
   * nome del dispositivo, e quella era la strada da cui il microfono si
   * riapriva diverso da come lo si era scelto. Nulla fuori da una chiamata:
   * i limiti li da' l'ingresso, e senza non c'e' niente da aprire.
   */
  const impostazioniMicrofono = useCallback((): ImpostazioniMicrofono | null => {
    const limiti = limitiRef.current
    if (!limiti) return null
    const imp = impostazioniRef.current
    return {
      modo: imp.modoAudio,
      limiti,
      dispositivoId: imp.microfonoId ?? null,
      dispositivoNome: imp.microfonoNome ?? null,
      canale: imp.microfonoCanale ?? null,
      guadagno: imp.volumeMicrofono ?? 1,
      eco: imp.cancellazioneEco ?? 'auto',
      rumore: imp.soppressioneRumore ?? 'auto'
    }
  }, [])
  // Gli elementi <audio> di chi parla.
  //
  // Fuori da React di proposito: un <audio> che React rimonta perche' una lista
  // si e' riordinata riparte da zero, e chi lo stava ascoltando sente un buco.
  // Qui gli elementi nascono quando arriva la traccia e muoiono quando se ne
  // va, e nel mezzo React non li tocca.
  const audioRef = useRef<HTMLDivElement | null>(null)
  /**
   * Una sola riproduzione per pubblicazione audio.
   *
   * `TrackSubscribed` puo' tornare dopo una risottoscrizione/reconnect. Senza
   * una chiave, `track.attach()` crea un secondo elemento e la stessa voce
   * suona due volte con pochi millisecondi di scarto: all'orecchio e' proprio
   * un timbro metallico/elettrico.
   */
  const riproduzioniAudioRef = useRef<
    Map<
      string,
      {
        traccia: RemoteTrack
        elemento: HTMLMediaElement
        identita: string
        sorgente: Track.Source
      }
    >
  >(new Map())
  /** I cicli `getStats()`, locali e remoti, indicizzati dalla pubblicazione. */
  const diagnosticheAudioRef = useRef<Map<string, () => void>>(new Map())
  // Quando siamo entrati. Serve a distinguere un'uscita voluta da una caduta
  // subito dopo l'ingresso, che ha una causa sola e vale la pena nominare.
  const entratoRef = useRef(0)

  // Il contatore che fa ridisegnare. Non contiene niente: dice solo "la stanza
  // e' cambiata, riguardala".
  const [giro, avanza] = useState(0)
  const ridisegna = useCallback(() => avanza((n) => n + 1), [])

  /**
   * Le condivisioni altrui che si e' scelto di ricevere, per trackSid.
   *
   * Un ref e non uno stato: ci si legge dentro da dentro ai gestori degli
   * eventi della stanza, che sono agganciati una volta sola e vedrebbero per
   * sempre il primo valore. Il ridisegno lo chiediamo a mano.
   */
  const guardateRef = useRef<Set<string>>(new Set())
  const [quanteGuardate, setQuanteGuardate] = useState(0)

  /**
   * Le condivisioni di SOLO audio che si e' scelto di non ascoltare.
   *
   * Un insieme al contrario rispetto a quello qui sopra, e la differenza e'
   * voluta. Una condivisione con il video costa decine di megabit e si apre
   * chiedendola; una di solo mezzo megabit si sente e basta, come si sente chi
   * parla. Chi non la vuole la chiude, e finisce qui dentro.
   *
   * Non occupano nessuno dei due posti: quei posti contano il video, che e'
   * l'unica cosa che costa banda seria. Farle contare vorrebbe dire che
   * qualcuno che mette della musica impedisce a tutti di guardare due schermi.
   */
  const nonAscoltateRef = useRef<Set<string>>(new Set())


  const [stato, setStato] = useState<ConnectionState>(ConnectionState.Disconnected)
  // Cinque secondi e poi via da solo: qui dentro finiscono i rifiuti a un
  // gesto — il tetto delle condivisioni, una cattura che non parte — e non gli
  // stati in cui l'applicazione resta. Vedi `usaAvvisoEffimero`.
  const [errore, setErrore] = usaAvvisoEffimero()
  const [motivoUscita, setMotivoUscita] = useState<string | null>(null)
  const [messaggi, setMessaggi] = useState<Messaggio[]>([])
  const [cheParla, setCheParla] = useState<Set<string>>(new Set())

  /**
   * Chi parla, misurato qui invece che chiesto alla SFU.
   *
   * Il calcolo del server ha una finestra di 400 ms smorzata: fra l'apertura
   * di bocca e il bordo verde passa quasi un secondo. Le tracce pero' arrivano
   * qui gia' decodificate, e misurarle sul posto toglie di mezzo sia la
   * finestra sia il viaggio di ritorno.
   *
   * Il dato della SFU non si butta: resta valido per chi, per qualunque
   * motivo, qui non si riesce a misurare.
   */
  const rilevatore = useRef<RilevatoreVoci | null>(null)

  /**
   * Il livello di chi parla, letto a richiesta.
   *
   * `useCallback` senza dipendenze: l'identita' della funzione non cambia mai,
   * quindi i riquadri che se la passano non si rifanno per colpa sua. Il
   * rilevatore lo legge dal ref proprio per questo — mettendolo fra le
   * dipendenze si sarebbe portato dietro tutta la sala a ogni ingresso.
   */
  const livelloVoce = useCallback(
    (identita: string) => rilevatore.current?.livelloDi(identita) ?? 0,
    []
  )

  /** Che bocca sta facendo qualcuno: larghezza, altezza e verso, gia' fuse. */
  const boccaVoce = useCallback(
    (identita: string) => rilevatore.current?.boccaDi(identita) ?? BOCCA_ZITTA,
    []
  )

  /**
   * Quando questo computer ha visto l'ultima battuta di mani di ciascuno.
   *
   * Il segno e' il valore dell'attributo: quando cambia, la battuta e' nuova.
   * L'istante invece e' locale — `performance.now()` di qui — perche' e'
   * l'unico orologio con cui ha senso misurare quanto tenere su le mani.
   */
  const battute = useRef(new Map<string, { segno: string; visto: number }>())
  const ultimaMia = useRef(-Infinity)
  /** L'ultimo colpo **sentito**, di chiunque: vedi `APPLAUSO_SENTITO_MS`. */
  const ultimoSentito = useRef(-Infinity)

  /**
   * A che punto e' il battimano di qualcuno: 0 mani aperte, 1 mani unite.
   *
   * Solo quello che ha premuto, e non piu' quello che si sente: il
   * riconoscimento dall'audio e' stato tolto. Nel profilo «voce» il microfono
   * si apre con la soppressione del rumore, che e' fatta apposta per togliere i
   * suoni che non sono voce — e un applauso e' il caso da manuale. Cercavo un
   * segnale che il browser cancella un passo prima di me, e tenere in piedi un
   * rilevatore che quasi sempre non scatta e' peggio che non averlo.
   *
   * Legge gli attributi dal vivo invece di ascoltare l'evento che dice che
   * sono cambiati. Sono una lettura di una mappa e di una proprieta', a
   * sessanta fotogrammi al secondo: meno di quanto costerebbe tenere allineato
   * uno stato di React che cambia due volte al secondo per venti persone.
   */
  const applausoVoce = useCallback((identita: string) => {
    const stanza = stanzaRef.current
    if (!stanza) return 0

    const chi =
      stanza.localParticipant.identity === identita
        ? stanza.localParticipant
        : stanza.remoteParticipants.get(identita)
    const segno = chi?.attributes?.[ATTRIBUTO_APPLAUSO] ?? ''
    const adesso = performance.now()

    const prima = battute.current.get(identita)
    if (segno && segno !== prima?.segno) battute.current.set(identita, { segno, visto: adesso })

    const visto = battute.current.get(identita)?.visto
    return visto === undefined ? 0 : maniSu(visto, adesso)
  }, [])

  /**
   * Batti le mani.
   *
   * Le proprie si alzano subito, senza aspettare che l'attributo faccia il
   * giro: e' la stessa ragione per cui la sordina di se stessi non passa dal
   * server — chi ha appena premuto deve vedere qualcosa adesso, non fra due
   * decimi di secondo.
   */
  const applaudi = useCallback(() => {
    const stanza = stanzaRef.current
    if (!stanza) return
    const adesso = performance.now()
    if (adesso - ultimaMia.current < APPLAUSO_MINIMO_MS) return
    ultimaMia.current = adesso

    const segno = String(Math.round(adesso))
    battute.current.set(stanza.localParticipant.identity, { segno, visto: adesso })
    suona('applauso')
    void stanza.localParticipant
      .setAttributes({ [ATTRIBUTO_APPLAUSO]: segno })
      .catch(() => {
        // Senza il permesso di scrivere i propri attributi le mani le vedi
        // solo tu. Meglio di niente, e non c'e' niente da dire a nessuno.
      })
  }, [])
  const [vociLocali, setVociLocali] = useState<Set<string>>(new Set())
  const [vociSfu, setVociSfu] = useState<Set<string>>(new Set())
  const [sordina, setSordina] = useState(false)
  const [audioBloccato, setAudioBloccato] = useState(false)
  const [volumeGenerale, setVolumeGenerale] = useState(1)
  const [puntatori, setPuntatori] = useState<Puntatore[]>([])
  /** Il monitor dietro a ogni schermo che sto condividendo io. */
  const schermiSuMonitorRef = useRef<Map<string, string | null>>(new Map())
  /**
   * Le proprie condivisioni che portano l'audio di TUTTO il sistema.
   *
   * Sono quelle di uno schermo intero (o, dal browser, di un monitor): in
   * Electron l'audio arriva dal loopback di processo in modo «tutto tranne
   * PulseTalk», e due condivisioni cosi' mandano due volte la stessa cosa —
   * la musica, il gioco, e qualunque programma che rimette in uscita il
   * microfono (l'«Ascolta questo dispositivo» di Windows, il sidetone delle
   * cuffie, Voicemeeter, Sonar...). Per chi ascolta e' la voce due volte.
   * Una per persona, allora: la seconda parte senza audio, e lo si dice.
   */
  const audioDiSistemaRef = useRef<Set<string>>(new Set())

  /**
   * Dice agli altri quale propria traccia porta l'audio di tutto il computer.
   *
   * Si chiama ogni volta che puo' essere cambiato qualcosa, e scrive solo se e'
   * cambiato davvero. Il trackSid si cerca fra le pubblicazioni di adesso,
   * partendo dalla traccia: dopo una riconnessione completa LiveKit ripubblica
   * tutto, e quello salvato nella condivisione sarebbe di una traccia che non
   * c'e' piu'. A volume zero non si dichiara niente: un audio che non si sente
   * non ne copre un altro.
   *
   * Il confronto e' con l'ultimo valore chiesto e non con gli attributi, che si
   * aggiornano solo quando il server risponde: portando un cursore a zero e
   * subito su, la seconda scrittura sembrerebbe inutile e resterebbe la prima.
   */
  const audioDiSistemaDettoRef = useRef('')
  const annunciaAudioDiSistema = useCallback(() => {
    const stanza = stanzaRef.current
    if (!stanza || stanza.state !== ConnectionState.Connected) return
    let sid = ''
    for (const id of audioDiSistemaRef.current) {
      const condiviso = schermiRef.current.get(id)
      const traccia = condiviso?.audio?.track
      if (!condiviso || !traccia || condiviso.volume === 0) continue
      stanza.localParticipant.trackPublications.forEach((p) => {
        if (p.track === traccia) sid = p.trackSid
      })
    }
    if (audioDiSistemaDettoRef.current === sid) return
    audioDiSistemaDettoRef.current = sid
    void stanza.localParticipant.setAttributes({ [ATTRIBUTO_AUDIO_SISTEMA]: sid }).catch(() => {
      // Senza il permesso di scrivere i propri attributi si torna a com'era
      // prima: chi segue schermo e finestra insieme la sente doppia.
    })
  }, [])
  const [riascoltoAttivo, setRiascoltoAttivo] = useState(false)
  const [riascoltoInCorso, setRiascoltoInCorso] = useState<{ fino: number; durata: number } | null>(
    null
  )
  const riascoltoRef = useRef<Riascolto | null>(null)
  const fermaRef = useRef<(() => void) | null>(null)
  /**
   * Quanto abbassare il vivo mentre si riascolta.
   *
   * Non zero: chi continua a parlare mentre stai recuperando la frase di prima
   * deve restare sotto, non sparire — altrimenti si perde il pezzo nuovo per
   * sentire quello vecchio, e si e' punto e a capo.
   */
  const attenuazioneRef = useRef(1)
  const [volumi, setVolumi] = useState<Map<string, Volumi>>(new Map())
  /** Regolazioni che vincono sul volume "audio schermo" della persona. */
  const volumiAudioRemotiRef = useRef(new Map<string, { volume: number; muto: boolean }>())

  // Gli stessi tre valori anche in dei ref.
  //
  // `applicaAudio` la chiamano i gestori di eventi della stanza, agganciati
  // una volta sola all'ingresso: se leggessero lo stato di React leggerebbero
  // per sempre quello del primo disegno, e un volume messo dopo non
  // arriverebbe mai a chi entra dopo.
  const volumiRef = useRef(volumi)
  const generaleRef = useRef(1)
  const sordinaRef = useRef(false)

  /** Smonta l'anello e dimentica quello che c'era dentro. */
  const spegniRiascolto = useCallback(() => {
    fermaRef.current?.()
    fermaRef.current = null
    attenuazioneRef.current = 1
    riascoltoRef.current?.chiudi()
    riascoltoRef.current = null
    setRiascoltoAttivo(false)
    setRiascoltoInCorso(null)
  }, [])

  /**
   * Porta i volumi decisi qui sopra i partecipanti veri.
   *
   * Si chiama a ogni cambiamento e a ogni arrivo, ed e' volutamente stupida:
   * riscrive tutto per tutti invece di cercare cosa e' cambiato. Sono due
   * chiamate a testa in una stanza che ne ha dieci, e in cambio non esiste il
   * caso in cui qualcuno resta indietro.
   *
   * LiveKit si ricorda il valore anche per una traccia non ancora arrivata: chi
   * accende il microfono un minuto dopo lo fa gia' al volume giusto.
   */
  const applicaAudio = useCallback(() => {
    const stanza = stanzaRef.current
    if (!stanza) return
    const generale = (sordinaRef.current ? 0 : generaleRef.current) * attenuazioneRef.current

    stanza.remoteParticipants.forEach((partecipante) => {
      const suoi = volumiRef.current.get(partecipante.identity) ?? VOLUMI_INIZIALI
      partecipante.setVolume(suoi.mutoVoce ? 0 : generale * suoi.voce, Track.Source.Microphone)
      // `Participant.setVolume(ScreenShareAudio)` tocca soltanto la prima
      // publication trovata da LiveKit. Qui si passa invece per ogni
      // trackSid, cosi' due condivisioni audio della stessa persona non si
      // pestano i piedi e possono avere cursori diversi.
      // Il nome del video di ogni condivisione di questa persona. Serve a
      // capire quale audio appartiene a quale riquadro: l'audio di una
      // condivisione e' una traccia separata, e livekit non le lega fra loro.
      // Le lega il nome, che le assegniamo noi pubblicando: "Finestra" e
      // "Finestra (audio)".
      const nomeAFuoco = (() => {
        const id = aFuocoRef.current
        if (!id) return null
        const video = partecipante.trackPublications.get(id)
        return video?.source === Track.Source.ScreenShare ? (video.trackName ?? null) : null
      })()

      const daSuonare: (AudioInAscolto & { traccia?: RemoteAudioTrack; volume: number })[] = []
      partecipante.trackPublications.forEach((pubblicazione) => {
        if (pubblicazione.source !== Track.Source.ScreenShareAudio) return
        const sua = volumiAudioRemotiRef.current.get(pubblicazione.trackSid)
        const volume = sua?.volume ?? suoi.schermo
        let muto = sua?.muto ?? suoi.mutoSchermo

        // Con una condivisione in primo piano si sente solo quella.
        //
        // Due schermi che suonano insieme sono rumore, non stereofonia: uno
        // copre l'altro e non si capisce piu' niente di nessuno dei due. Chi
        // ne mette una in primo piano sta dicendo quale vuole seguire.
        //
        // Le condivisioni di solo audio restano fuori da questa regola: non
        // hanno un video da mettere a fuoco, e zittirle vorrebbe dire
        // spegnere la musica ogni volta che qualcuno ingrandisce uno schermo.
        const suoVideo = videoDellAudio(partecipante, pubblicazione) !== null
        //
        // Senza nessuna a fuoco, invece, suonano tutte quelle che si sono
        // aperte. Qui c'era una regola in piu' — della stessa persona si
        // sentiva solo l'ultimo schermo arrivato, contro l'eco di due audio di
        // sistema uguali — ma da questa parte non si puo' sapere se due audio
        // sono davvero tutto il sistema o due finestre diverse, e la regola
        // contava anche quelli che non si stavano ascoltando: uno schermo
        // nuovo, mai aperto, zittiva quello che si stava seguendo. Adesso chi
        // manda lo dichiara, e il conto si fa qui sotto su quelli che si
        // sentono davvero: vedi `audioCoperti`.
        if (nomeAFuoco !== null) {
          if (suoVideo && pubblicazione.trackName !== nomeAudioDi(nomeAFuoco)) muto = true
        }

        const traccia = pubblicazione.track as RemoteAudioTrack | undefined
        daSuonare.push({
          id: pubblicazione.trackSid,
          traccia,
          volume: muto ? 0 : volume,
          siSente:
            !!traccia &&
            !muto &&
            volume > 0 &&
            !pubblicazione.isMuted &&
            riproduzioniAudioRef.current.has(pubblicazione.trackSid)
        })
      })

      const coperti = audioCoperti(daSuonare, partecipante.attributes?.[ATTRIBUTO_AUDIO_SISTEMA])
      for (const { id, traccia, volume } of daSuonare) {
        traccia?.setVolume(coperti.has(id) ? 0 : generale * volume)
      }
    })
  }, [])

  const fermaDiagnosticaAudio = useCallback((chiave: string) => {
    diagnosticheAudioRef.current.get(chiave)?.()
    diagnosticheAudioRef.current.delete(chiave)
  }, [])

  const avviaDiagnosticaAudio = useCallback(
    (chiave: string, traccia: LocalTrack | RemoteTrack, fonte: string) => {
      fermaDiagnosticaAudio(chiave)
      diagnosticheAudioRef.current.set(
        chiave,
        osservaDiagnosticaAudio(traccia, fonte, ponte.diagnosticaAudio)
      )
    },
    [fermaDiagnosticaAudio]
  )

  const rimuoviRiproduzioneAudio = useCallback((sid: string) => {
    const riproduzione = riproduzioniAudioRef.current.get(sid)
    if (!riproduzione) return
    riproduzioniAudioRef.current.delete(sid)
    try {
      riproduzione.traccia.detach(riproduzione.elemento)
    } catch {
      // La traccia puo' essersi gia' chiusa durante un reconnect.
    }
    riproduzione.elemento.pause()
    riproduzione.elemento.srcObject = null
    riproduzione.elemento.remove()
  }, [])

  const fermaTuttoAudio = useCallback(() => {
    for (const sid of [...riproduzioniAudioRef.current.keys()]) rimuoviRiproduzioneAudio(sid)
    for (const ferma of diagnosticheAudioRef.current.values()) ferma()
    diagnosticheAudioRef.current.clear()
  }, [rimuoviRiproduzioneAudio])

  /**
   * Da' a una traccia audio l'elemento che la fa suonare.
   *
   * Sottoscrivere una traccia e sentirla sono due cose diverse, e questa e' la
   * seconda: senza un `<audio>` attaccato, una traccia sottoscritta arriva,
   * costa banda, e non si sente. Sta qui, in una funzione sola, perche' i
   * posti da cui serve sono due - la traccia che arriva adesso e quella gia'
   * arrivata che qualcuno decide di aprire - e finche' erano due pezzi di
   * codice diversi uno dei due mancava sempre.
   */
  const attaccaRiproduzioneAudio = useCallback(
    (traccia: RemoteTrack, pubblicazione: TrackPublication, identita: string) => {
      // Lo stesso SID due volte e' idempotente: il vecchio elemento se ne va
      // prima che ne nasca un altro, altrimenti la stessa voce suona doppia
      // con qualche millesimo di scarto - all'orecchio, un timbro metallico.
      rimuoviRiproduzioneAudio(pubblicazione.trackSid)
      fermaDiagnosticaAudio(`remoto:${pubblicazione.trackSid}`)

      const elemento = document.createElement('audio')
      elemento.autoplay = true
      traccia.attach(elemento)
      audioRef.current?.appendChild(elemento)
      riproduzioniAudioRef.current.set(pubblicazione.trackSid, {
        traccia,
        elemento,
        identita,
        sorgente: pubblicazione.source
      })

      avviaDiagnosticaAudio(
        `remoto:${pubblicazione.trackSid}`,
        traccia,
        pubblicazione.source === Track.Source.Microphone
          ? 'microfono-remoto'
          : 'condivisione-remota'
      )

      // Un elemento appena creato parte a volume pieno: se questa persona era
      // stata abbassata o zittita, senza questa riga il primo istante di suono
      // uscirebbe comunque a tutto volume.
      applicaAudio()
    },
    [applicaAudio, avviaDiagnosticaAudio, fermaDiagnosticaAudio, rimuoviRiproduzioneAudio]
  )

  /**
   * Taglia la ricezione di tutto cio' che non si sta guardando o ascoltando.
   *
   * Passa da qui ogni condivisione altrui: quelle appena pubblicate, quelle
   * gia' in corso di chi entra dopo di noi, e quelle che c'erano gia' quando
   * siamo entrati noi. `autoSubscribe` resta acceso — spegnerlo per tutti
   * vorrebbe dire gestire a mano anche le voci, che invece devono arrivare
   * sempre — e qui si disdice subito cio' che non serve.
   *
   * L'audio entra in questo conto e prima non ci entrava, ed e' il difetto per
   * cui «smetti di guardare» staccava l'immagine e lasciava il suono: la
   * traccia `ScreenShareAudio` non passava mai di qui, restava sottoscritta, e
   * si continuava a scaricarla e a sentirla. Da fuori sembrava che il pulsante
   * funzionasse a meta'.
   */
  /**
   * Se questo audio di condivisione va fatto sentire adesso.
   *
   * Una regola sola, e prima erano due che rispondevano alla stessa domanda in
   * due punti diversi: chi decide la sottoscrizione e chi attacca l'elemento
   * `<audio>`. Due copie della stessa regola divergono sempre, e qui non
   * divergevano nemmeno - erano proprio due momenti diversi nel tempo, ed e'
   * li' che passava il difetto.
   *
   * `autoSubscribe` resta acceso, quindi la SFU manda la traccia appena viene
   * pubblicata e `TrackSubscribed` scatta subito. `potaCondivisioni` la disdice
   * un istante dopo, ma la disdetta e' un giro di rete: in mezzo l'elemento era
   * gia' stato creato e stava gia' suonando. Da fuori voleva dire sentire la
   * condivisione di qualcuno senza aver premuto «guarda e ascolta» - poco, ma
   * abbastanza da sentirla.
   *
   * Chiedendolo anche a chi attacca, il momento non conta piu': la traccia puo'
   * arrivare quando vuole, non si sente finche' non la si e' aperta.
   */
  const vuoleQuestoAudio = useCallback(
    (partecipante: Participant, pubblicazione: TrackPublication): boolean => {
      if (pubblicazione.source !== Track.Source.ScreenShareAudio) return true
      const appartieneAUnVideo = nomeDelVideoDi(pubblicazione.trackName || '') !== null
      const video = videoDellAudio(partecipante, pubblicazione)
      return appartieneAUnVideo
        ? !!video && guardateRef.current.has(video.trackSid)
        : !nonAscoltateRef.current.has(pubblicazione.trackSid)
    },
    []
  )

  const potaCondivisioni = useCallback((stanza: Room) => {
    stanza.remoteParticipants.forEach((partecipante) => {
      partecipante.trackPublications.forEach((pubblicazione) => {
        if (pubblicazione.source === Track.Source.ScreenShare) {
          if (pubblicazione.kind !== Track.Kind.Video) return
          const voluta = guardateRef.current.has(pubblicazione.trackSid)
          if (pubblicazione.isSubscribed !== voluta) pubblicazione.setSubscribed(voluta)
          return
        }

        if (pubblicazione.source !== Track.Source.ScreenShareAudio) return

        // L'audio che accompagna un video segue il suo video: sono due tracce
        // per una cosa sola, e si aprono e si chiudono insieme.
        //
        // A decidere e' il NOME, non il fatto di aver trovato il video. Le due
        // tracce arrivano in due eventi distinti e in ordine non garantito: se
        // l'audio arriva per primo, il video non c'e' ancora fra le
        // pubblicazioni, `videoDellAudio` torna null, e prima si ricadeva nel
        // ramo delle condivisioni di solo audio — che sono sottoscritte di
        // serie. Da fuori voleva dire sentire lo schermo di qualcuno senza
        // aver premuto «guarda e ascolta», e a volte senza nemmeno vederlo.
        //
        // Il suffisso « (audio)» invece c'e' gia' nel nome della traccia al
        // primo evento, e dice con certezza che quell'audio appartiene a un
        // video. Senza il video sotto mano la risposta giusta e' no: non lo si
        // sta guardando, quindi non lo si ascolta. Quando il video arriva,
        // `TrackPublished` rifa' questo giro e la coppia si ricompone.
        const voluta = vuoleQuestoAudio(partecipante, pubblicazione)
        if (pubblicazione.isSubscribed !== voluta) pubblicazione.setSubscribed(voluta)

        // E l'elemento che la fa suonare, che e' l'altra meta' della stessa
        // decisione e va tenuta insieme a questa.
        //
        // Disdire e ridomandare sono giri di rete: in mezzo la traccia resta
        // dov'e'. Chi preme «guarda e ascolta» mentre la disdetta e' ancora in
        // volo trova `isSubscribed` gia' a vero, quindi non parte nessuna
        // richiesta, quindi `TrackSubscribed` non torna - e senza questa riga
        // quell'audio non si sarebbe sentito mai piu'. Nell'altro verso e'
        // anche piu' semplice: togliere l'elemento fa smettere il suono
        // *adesso*, invece che quando la disdetta arriva a destinazione.
        const suona = riproduzioniAudioRef.current.has(pubblicazione.trackSid)
        if (voluta && !suona && pubblicazione.track) {
          attaccaRiproduzioneAudio(pubblicazione.track, pubblicazione, partecipante.identity)
        } else if (!voluta && suona) {
          rimuoviRiproduzioneAudio(pubblicazione.trackSid)
          fermaDiagnosticaAudio(`remoto:${pubblicazione.trackSid}`)
        }
      })
    })
    // Aperto o chiuso qualcosa, i volumi si riscrivono: un elemento appena
    // attaccato li prende gia' da `attaccaRiproduzioneAudio`, ma quelli
    // rimasti devono sapere chi se n'e' andato.
    applicaAudio()
  }, [
    applicaAudio,
    attaccaRiproduzioneAudio,
    fermaDiagnosticaAudio,
    rimuoviRiproduzioneAudio,
    vuoleQuestoAudio
  ])

  /**
   * Apre una condivisione altrui — l'immagine e il suo suono insieme.
   *
   * L'id e' quello della condivisione, cioe' il trackSid del video, oppure
   * quello dell'audio quando video non ce n'e'. E' lo stesso id che porta il
   * riquadro e lo stesso che porta la riga nel pannello dell'audio: uno solo,
   * cosi' non esiste il caso in cui si riapre meta' di qualcosa.
   */
  const guarda = useCallback(
    (id: string) => {
      const stanza = stanzaRef.current
      if (!stanza) return

      if (soloAudioRemoto(stanza, id)) {
        if (!nonAscoltateRef.current.delete(id)) return
        potaCondivisioni(stanza)
        ridisegna()
        return
      }

      if (guardateRef.current.has(id)) return
      if (guardateRef.current.size >= MAX_CONDIVISIONI_GUARDATE) return

      guardateRef.current.add(id)
      setQuanteGuardate(guardateRef.current.size)
      potaCondivisioni(stanza)
      ridisegna()
    },
    [potaCondivisioni, ridisegna]
  )

  /**
   * Chiude una condivisione: smette di scaricarla, immagine e suono.
   *
   * Su una condivisione con il video libera anche uno dei due posti. Su una di
   * solo audio non c'e' nessun posto da liberare — non ne occupava — e l'unica
   * cosa che succede e' che quella traccia smette di arrivare.
   */
  const nonGuardare = useCallback(
    (id: string) => {
      const stanza = stanzaRef.current

      if (stanza && soloAudioRemoto(stanza, id)) {
        if (nonAscoltateRef.current.has(id)) return
        nonAscoltateRef.current.add(id)
        potaCondivisioni(stanza)
        ridisegna()
        return
      }

      if (!guardateRef.current.delete(id)) return

      setQuanteGuardate(guardateRef.current.size)
      if (stanza) potaCondivisioni(stanza)
      ridisegna()
    },
    [potaCondivisioni, ridisegna]
  )

  // Il contenitore nascosto dove vivono gli <audio>. Uno solo per tutta la
  // durata della pagina: crearlo e distruggerlo a ogni chiamata sarebbe un
  // altro modo di far ripartire le riproduzioni.
  useEffect(() => {
    const contenitore = document.createElement('div')
    contenitore.style.display = 'none'
    document.body.appendChild(contenitore)
    audioRef.current = contenitore
    return () => {
      fermaTuttoAudio()
      contenitore.remove()
      audioRef.current = null
    }
  }, [fermaTuttoAudio])

  // -- Il ciclo di vita della stanza -----------------------------------------

  /**
   * Aggiunge un puntatore e lo fa scadere da solo.
   *
   * Se il riquadro indicato e' uno dei miei, il cerchietto va anche sul
   * monitor vero: e' tutto il senso della cosa. Chi condivide sta guardando il
   * proprio schermo, non la finestra di PulseTalk, e un alone dentro all'app
   * sarebbe un alone che non vede nessuno.
   */
  // Il rilevatore vive quanto la pagina: aprirlo e chiuderlo a ogni ingresso
  // vorrebbe dire un AudioContext nuovo ogni volta, e Chromium ne concede un
  // numero limitato per pagina.
  useEffect(() => {
    rilevatore.current = creaRilevatoreVoci(setVociLocali)
    return () => {
      rilevatore.current?.chiudi()
      rilevatore.current = null
    }
  }, [])

  // La propria voce non arriva da una traccia ricevuta: si legge dalla catena
  // del microfono, che sta gia' misurando per il cancello e per il misuratore.
  useEffect(() => {
    const stanza = stanzaRef.current
    if (!stanza || stato !== ConnectionState.Connected) return

    const locale = stanza.localParticipant
    rilevatore.current?.livelloLocale(locale.identity, () => {
      // Due condizioni, e servono entrambe. A microfono spento la catena
      // continua a misurare il dispositivo, e senza il primo controllo il
      // proprio bordo si accenderebbe parlando da mutati. Con il cancello
      // chiuso il suono c'e' ma non esce, e accendere il bordo direbbe agli
      // altri una cosa che loro non stanno sentendo.
      //
      // Sussurrando pero' il microfono qui e' spento **apposta**, e la voce
      // sta uscendo davvero — da un'altra parte. Il proprio personaggio deve
      // muovere la bocca, altrimenti l'unico che vede una faccia morta mentre
      // parla e' proprio chi sta parlando. Agli altri non arriva niente lo
      // stesso: loro il livello se lo misurano sull'audio che ricevono, e da
      // qui non ne ricevono piu'.
      //
      // E nel sussurro conta la traccia della stanzetta: zittita quella, la
      // bocca si ferma come si fermerebbe qui.
      const inOnda = sussurroAttivo.current
        ? voceNelSussurro.current && !sordinaRef.current
        : microfonoInOnda(stanza)
      if (!inOnda) return 0
      if (!microfonoPassa()) return 0
      return livelloMicrofono()
    },
    // La bocca non passa dal cancello: e' com'e' fatto il suono, non se sta
    // uscendo.
    () => boccaMicrofono())
  }, [stato])

  useEffect(() => {
    const misurate = rilevatore.current?.misurate() ?? new Set<string>()
    const unione = new Set(vociLocali)
    // Della SFU si tiene solo chi non stiamo gia' misurando: sommare i due
    // farebbe restare acceso il bordo per gli 800 ms di coda del server,
    // buttando via il guadagno.
    for (const chi of vociSfu) if (!misurate.has(chi)) unione.add(chi)
    setCheParla(unione)
  }, [vociLocali, vociSfu])

  const accogliPuntatore = useCallback((arrivato: Puntatore) => {
    setPuntatori((prima) => [...prima.filter((p) => p.id !== arrivato.id), arrivato])

    // Solo il tocco scade da solo. Il tenuto se ne va quando arriva il
    // rilascio, e un timer qui lo farebbe sparire sotto al dito di chi lo
    // tiene ancora premuto.
    if (!arrivato.tenuto) {
      setTimeout(() => {
        setPuntatori((prima) => prima.filter((p) => p.id !== arrivato.id))
      }, 2600)
    }

    const monitor = schermiSuMonitorRef.current.get(arrivato.schermo)
    if (monitor) {
      ponte.puntatoreSulloSchermo({
        schermoId: monitor,
        x: arrivato.x,
        y: arrivato.y,
        colore: arrivato.colore,
        nome: arrivato.nome,
        tenuto: arrivato.tenuto ? arrivato.id : undefined
      })
    }
  }, [])

  /** Toglie un puntatore tenuto, qui e sul monitor di chi condivide. */
  const lasciaPuntatore = useCallback((id: string, schermo: string) => {
    setPuntatori((prima) => prima.filter((p) => p.id !== id))
    const monitor = schermiSuMonitorRef.current.get(schermo)
    if (monitor) {
      ponte.puntatoreSulloSchermo({
        schermoId: monitor,
        x: 0,
        y: 0,
        colore: '#000000',
        nome: '',
        lascia: id
      })
    }
  }, [])

  /**
   * Dimentica cio' che del microfono valeva per la stanza di adesso.
   *
   * Una funzione sola per le due uscite — quella chiesta (`esci`) e quella
   * subita (cacciati, linea caduta) — perche' finche' erano due elenchi a
   * mano uno dei due restava indietro: si veniva cacciati con un sussurro
   * aperto, e chiudendolo dopo si riapriva il microfono di una chiamata che
   * non c'era piu'. `stanzaRef` lo lascia a chi chiama, che sa se la stanza
   * da lasciare e' ancora quella.
   */
  const dimenticaLaStanza = useCallback((): Promise<void> => {
    limitiRef.current = null
    sussurroAttivo.current = false
    mutaSussurroRef.current = null
    voceNelSussurro.current = false
    microfonoVoluto.current = false
    pttGiu.current = false
    return chiudiCatenaMicrofono()
  }, [])

  const aggancia = useCallback(
    (stanza: Room) => {
      const eventi: RoomEvent[] = [
        RoomEvent.ParticipantConnected,
        RoomEvent.ParticipantDisconnected,
        RoomEvent.TrackPublished,
        RoomEvent.TrackUnpublished,
        RoomEvent.TrackSubscribed,
        RoomEvent.TrackUnsubscribed,
        RoomEvent.TrackMuted,
        RoomEvent.TrackUnmuted,
        RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished,
        RoomEvent.ParticipantMetadataChanged,
        // La sordina altrui viaggia negli attributi: senza questo evento il
        // simbolo delle cuffie barrate comparirebbe solo alla prossima cosa
        // che fa ridisegnare la stanza, cioe' quando capita.
        RoomEvent.ParticipantAttributesChanged,
        RoomEvent.ConnectionQualityChanged
      ]
      for (const evento of eventi) stanza.on(evento, ridisegna)

      /*
       * Il colpo di un altro si sente, e prima non si sentiva.
       *
       * Era una decisione, e adesso e' un'altra: si diceva che mandare il
       * suono a tutti volesse dire che chiunque tenga premuto lo spazio riempie
       * le cuffie degli altri. Vero, ma il rimedio costava troppo — un applauso
       * che non si sente e' un applauso a cui nessuno risponde, e in una stanza
       * dove qualcuno ha appena finito di dire una cosa e' proprio il momento
       * in cui deve arrivare qualcosa alle orecchie. La foga la tiene
       * `APPLAUSO_SENTITO_MS`, che e' il posto giusto: non impedisce di
       * applaudire, impedisce di assordare.
       *
       * Solo dai remoti: il proprio suona gia' dentro ad `applaudi`, subito,
       * senza aspettare che l'attributo faccia il giro del server.
       */
      stanza.on(RoomEvent.ParticipantAttributesChanged, (cambiati, chi) => {
        if (chi.identity === stanza.localParticipant.identity) return
        if (cambiati[ATTRIBUTO_AUDIO_SISTEMA] !== undefined) applicaAudio()
        if (!cambiati[ATTRIBUTO_APPLAUSO]) return
        const adesso = performance.now()
        if (adesso - ultimoSentito.current < APPLAUSO_SENTITO_MS) return
        ultimoSentito.current = adesso
        suona('applauso')
      })

      // Un audio di condivisione zittito o riacceso da chi lo manda cambia se
      // l'audio del suo computer ne sta coprendo un altro.
      const audioCondivisoCambiato = (pubblicazione: TrackPublication): void => {
        if (pubblicazione.source === Track.Source.ScreenShareAudio) applicaAudio()
      }
      stanza.on(RoomEvent.TrackMuted, audioCondivisoCambiato)
      stanza.on(RoomEvent.TrackUnmuted, audioCondivisoCambiato)

      // Le proprie: pubblicate di nuovo dopo una riconnessione, o finite perche'
      // la cattura e' morta da sola.
      stanza.on(RoomEvent.LocalTrackPublished, annunciaAudioDiSistema)
      stanza.on(RoomEvent.LocalTrackUnpublished, annunciaAudioDiSistema)

      // Chi entra adesso non sa niente di come lo avevamo regolato prima.
      stanza.on(RoomEvent.ParticipantConnected, () => {
        applicaAudio()
        potaCondivisioni(stanza)
        suona('altroEntrato')
      })
      stanza.on(RoomEvent.ParticipantDisconnected, () => suona('altroUscito'))

      // Una condivisione appena aperta da qualcun altro non si scarica finche'
      // non la si apre. Qui e' il primo momento in cui la si vede esistere, ed
      // e' anche il momento in cui `autoSubscribe` la prenderebbe.
      stanza.on(RoomEvent.TrackPublished, () => {
        potaCondivisioni(stanza)
      })

      // Chi smette di condividere libera il posto che teneva occupato: senza
      // questo, due condivisioni chiuse lasciavano il tetto pieno e nessuna da
      // guardare.
      stanza.on(RoomEvent.TrackUnpublished, (pubblicazione) => {
        if (guardateRef.current.delete(pubblicazione.trackSid)) {
          setQuanteGuardate(guardateRef.current.size)
        }
        // Una condivisione di solo audio che finisce si porta via anche il
        // "non voglio sentirla": se la stessa persona ne apre un'altra, quella
        // e' un'altra cosa e va sentita.
        nonAscoltateRef.current.delete(pubblicazione.trackSid)
        // Chiuso lo schermo a fuoco, gli altri tornano a sentirsi.
        applicaAudio()
      })

      stanza.on(RoomEvent.ConnectionStateChanged, (nuovo) => {
        setStato(nuovo)
        // Rientrando dopo una caduta la SFU rifa' le sottoscrizioni da capo,
        // e senza questo si tornerebbe dentro scaricando tutti gli schermi
        // della stanza — proprio nel momento in cui la linea ha gia' dato
        // segno di non farcela.
        if (nuovo === ConnectionState.Connected) {
          potaCondivisioni(stanza)
          // Di la' siamo un partecipante nuovo, e gli attributi sono vuoti.
          audioDiSistemaDettoRef.current = ''
          annunciaAudioDiSistema()
        }
        ridisegna()
      })

      stanza.on(RoomEvent.ActiveSpeakersChanged, (parlanti: Participant[]) => {
        setVociSfu(new Set(parlanti.map((p) => p.identity)))
      })

      stanza.on(RoomEvent.LocalTrackPublished, (pubblicazione) => {
        const traccia = pubblicazione.track
        if (!traccia || traccia.kind !== Track.Kind.Audio) return
        const fonte =
          pubblicazione.source === Track.Source.Microphone
            ? 'microfono-locale'
            : 'condivisione-locale'
        avviaDiagnosticaAudio(`locale:${pubblicazione.trackSid}`, traccia, fonte)

        // La propria voce entra nell'anello del riascolto come quella degli
        // altri, e prima non ci entrava.
        //
        // L'anello si riempiva da `TrackSubscribed`, che e' un evento sui
        // partecipanti remoti: alla propria traccia non ci si iscrive, si
        // pubblica. Il risultato era un riascolto che riproduceva la
        // conversazione senza chi la stava riascoltando - cioe' meta' di ogni
        // scambio, che e' il modo peggiore di ricostruire una frase persa:
        // sentire la risposta senza la domanda mente piu' del silenzio.
        if (pubblicazione.source === Track.Source.Microphone) {
          aggiungiLaMiaVoce(stanza, riascoltoRef.current)

          // Due microfoni pubblicati insieme sono il guasto del «mi sentite
          // doppio»: adesso `avviaMicrofono` toglie i vecchi prima di mettere
          // il nuovo, e qui non si dovrebbe arrivare mai. Se ci si arriva lo
          // si scrive nella diagnostica, che e' l'unico posto da cui lo si
          // puo' sapere senza che qualcuno lo racconti a voce.
          const microfoni = [...stanza.localParticipant.trackPublications.values()].filter(
            (p) => p.source === Track.Source.Microphone
          )
          if (microfoni.length > 1) {
            ponte.diagnosticaAudio(
              `microfono locale pubblicato ${microfoni.length} volte: ${microfoni
                .map((p) => p.trackSid)
                .join(', ')}`
            )
          }
        }
      })
      stanza.on(RoomEvent.LocalTrackUnpublished, (pubblicazione) => {
        fermaDiagnosticaAudio(`locale:${pubblicazione.trackSid}`)
        if (pubblicazione.source === Track.Source.Microphone) {
          riascoltoRef.current?.togli(stanza.localParticipant.identity)
        }
      })

      // L'audio degli altri, attaccato a mano.
      //
      // I video li mettiamo dentro ai riquadri che si vedono; l'audio no, e
      // se non gli si da' un elemento resta una traccia sottoscritta che non
      // suona. E' il primo modo in cui una chiamata sembra collegata e muta.
      stanza.on(RoomEvent.TrackSubscribed, (traccia, pubblicazione, partecipante) => {
        if (traccia.kind !== Track.Kind.Audio) return

        // Una voce sola per persona. Due pubblicazioni di microfono non sono
        // una funzione: sono una vecchia traccia rimasta viva durante una
        // ripubblicazione. Le condivisioni audio invece possono essere molte
        // e restano distinte tramite il loro SID.
        if (pubblicazione.source === Track.Source.Microphone) {
          // L'anello e il rilevatore sono indicizzati per identita': prima si
          // stacca l'eventuale vecchia MediaStreamTrack, poi il blocco sotto
          // aggancia quella appena sottoscritta.
          riascoltoRef.current?.togli(partecipante.identity)
          rilevatore.current?.togli(partecipante.identity)
          for (const [sid, esistente] of riproduzioniAudioRef.current) {
            if (
              sid !== pubblicazione.trackSid &&
              esistente.identita === partecipante.identity &&
              esistente.sorgente === Track.Source.Microphone
            ) {
              rimuoviRiproduzioneAudio(sid)
              fermaDiagnosticaAudio(`remoto:${sid}`)
              ponte.diagnosticaAudio('riproduzione microfono duplicata rimossa dopo risottoscrizione')
            }
          }
        }

        // Arrivata perche' `autoSubscribe` la prende sempre, ma non la si sta
        // guardando: non le si da' un elemento. `potaCondivisioni` la sta gia'
        // disdicendo, e senza questa riga si sentirebbe per tutto il tempo che
        // la disdetta ci mette ad andare e tornare.
        if (!vuoleQuestoAudio(partecipante, pubblicazione)) return

        attaccaRiproduzioneAudio(traccia, pubblicazione, partecipante.identity)

        // Nell'anello vanno solo le voci. L'audio di uno schermo condiviso no:
        // se qualcuno sta mostrando un video, coprirebbe esattamente la frase
        // che si sta cercando di recuperare.
        if (pubblicazione.source === Track.Source.Microphone && traccia.mediaStreamTrack) {
          riascoltoRef.current?.aggiungi(partecipante.identity, traccia.mediaStreamTrack)
          rilevatore.current?.aggiungi(partecipante.identity, traccia.mediaStreamTrack)
        }
      })
      stanza.on(RoomEvent.TrackUnsubscribed, (traccia, pubblicazione, partecipante) => {
        if (traccia.kind !== Track.Kind.Audio) return
        rimuoviRiproduzioneAudio(pubblicazione.trackSid)
        fermaDiagnosticaAudio(`remoto:${pubblicazione.trackSid}`)
        if (pubblicazione.source === Track.Source.ScreenShareAudio) {
          volumiAudioRemotiRef.current.delete(pubblicazione.trackSid)
          // Un audio di schermo in meno cambia chi deve suonare fra quelli
          // rimasti: i volumi si riscrivono per tutti.
          applicaAudio()
        }
        if (pubblicazione.source === Track.Source.Microphone) {
          const restaUnaVoce = [...riproduzioniAudioRef.current.values()].some(
            (riproduzione) =>
              riproduzione.identita === partecipante.identity &&
              riproduzione.sorgente === Track.Source.Microphone
          )
          if (!restaUnaVoce) {
            riascoltoRef.current?.togli(partecipante.identity)
            rilevatore.current?.togli(partecipante.identity)
          }
        }
      })

      // Nel browser il suono non parte finche' l'utente non ha toccato la
      // pagina. Non e' un guasto e non va nascosto: si mostra un pulsante, si
      // clicca, e da li' in poi non succede piu'.
      stanza.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        setAudioBloccato(!stanza.canPlaybackAudio)
      })

      stanza.on(RoomEvent.Disconnected, (motivo?: DisconnectReason) => {
        // Comunque sia finita — usciti, cacciati, linea caduta — la chiamata
        // non c'e' piu', e un allegato che stava salendo al rallentatore puo'
        // riprendere a pieno ritmo. Non basta dirlo in `esci`: da li' non
        // passa chi viene buttato fuori.
        segnalaChiamata(false)

        // Essere cacciati non e' come cadere la linea, e dirlo cambia cosa fa
        // l'utente dopo: uno riprova, l'altro no.
        if (motivo === DisconnectReason.CLIENT_INITIATED) {
          // Sei uscito tu. Non e' successo niente, e non va detto niente.
          //
          // Senza questo ramo si finiva dritti in quello dei venti secondi qui
          // sotto: chi entrava in un vocale, dava un'occhiata e usciva dopo
          // dieci secondi si prendeva un pistolotto su `use_external_ip` e la
          // porta 7882, per aver premuto Esci. La diagnosi era giusta come
          // testo e sbagliata come momento, che e' il modo piu' efficace per
          // far smettere di leggere gli avvisi.
          setMotivoUscita(null)
        } else if (motivo === DisconnectReason.PARTICIPANT_REMOVED) {
          setMotivoUscita(traduciOra('A moderator removed you from the room.'))
        } else if (motivo === DisconnectReason.ROOM_DELETED) {
          setMotivoUscita(traduciOra('The room was closed.'))
        } else if (motivo === DisconnectReason.DUPLICATE_IDENTITY) {
          setMotivoUscita(traduciOra('You joined the same room from another window.'))
        } else if (Date.now() - entratoRef.current < 20_000) {
          // Entrare e uscire subito, senza un motivo dichiarato, e' quasi
          // sempre una cosa sola: la segnalazione e' passata — quella va per
          // HTTP e non incontra ostacoli — ma i pacchetti non hanno trovato
          // una strada, e dopo qualche secondo la SFU rinuncia.
          //
          // Senza questo ramo l'app tornava nell'atrio in silenzio, e non
          // c'era modo di distinguerlo da un'uscita voluta.
          setMotivoUscita(
            traduciOra(
              'The call connected, but the audio and video packets did not get through. If you are trying from your home network, it is almost always `use_external_ip` in livekit.yaml: with `true` the SFU announces the public address, and the router cannot send back a packet that leaves and comes in on itself. From outside, port 7882/UDP is not forwarded.'
            )
          )
        } else {
          setMotivoUscita(null)
        }
        schermiRef.current.clear()
        audioDiSistemaRef.current.clear()
        volumiAudioRemotiRef.current.clear()
        fermaTuttoAudio()
        // Anche qui, e non solo in `esci`: da una stanza si esce anche perche'
        // un moderatore ti ha cacciato o perche' e' caduta la linea, e in quei
        // due casi nessuno passa da li'. Senza, il microfono resterebbe aperto
        // — spia accesa, dispositivo occupato — fino alla chiusura dell'app.
        //
        // E con la catena le memorie che valevano per questa stanza: un
        // sussurro che si chiude dopo, un tasto del push-to-talk rimasto giu',
        // non devono riaprire niente su una stanza morta. La stanza si lascia
        // andare solo se in `stanzaRef` c'e' ancora lei: `entra` stacca i
        // gestori della vecchia prima di chiuderla, ma un'uscita arrivata lo
        // stesso non deve portarsi via la chiamata nuova. Il motivo resta
        // quello scritto qui sopra, `stato` passa a Disconnected da
        // `ConnectionStateChanged`, e chi rientra passa da `entra`, che parte
        // proprio da una stanza nulla.
        if (stanzaRef.current === stanza) {
          stanzaRef.current = null
          void dimenticaLaStanza()
        }
        spegniRiascolto()
        ridisegna()
      })

      stanza.on(RoomEvent.MediaDevicesError, (e: Error) => {
        setErrore(
          e.name === 'NotAllowedError'
            ? MAC
              ? traduciOra('macOS did not give permission to use the microphone or camera. Turn on PulseTalk in System Settings > Privacy & Security, then reopen it.')
              : traduciOra('Windows did not give permission to use the microphone or camera. It is fixed in Settings > Privacy.')
            : traduciOra('Problem with a device: {errore}', { errore: e.message })
        )
      })

      stanza.on(
        RoomEvent.DataReceived,
        (carico: Uint8Array, da?: RemoteParticipant) => {
          try {
            const dati = JSON.parse(new TextDecoder().decode(carico))

            if (dati.tipo === 'punta' && da) {
              // Su una propria condivisione con l'interazione tolta, i
              // puntatori altrui si buttano via qui.
              //
              // Il controllo sta da questa parte e non da quella di chi indica
              // perche' e' l'unica che conta: chi condivide decide sul proprio
              // schermo, e un client modificato non puo' aggirarlo.
              if (senzaInterazioneRef.current.has(String(dati.schermo))) return

              accogliPuntatore({
                id: String(dati.id ?? `${da.identity}-${dati.istante}`),
                schermo: String(dati.schermo),
                x: Number(dati.x),
                y: Number(dati.y),
                colore: coloreDi(da.identity),
                nome: da.name || da.identity,
                tenuto: Boolean(dati.tenuto)
              })
              return
            }

            if (dati.tipo === 'lascia' && da) {
              lasciaPuntatore(String(dati.id), String(dati.schermo))
              return
            }

            if (dati.tipo !== 'chat') return
            setMessaggi((precedenti) => [
              ...precedenti.slice(-199),
              {
                id: `${da?.identity ?? '?'}-${dati.istante}`,
                da: da?.name || da?.identity || 'qualcuno',
                testo: String(dati.testo).slice(0, 2000),
                istante: dati.istante,
                mio: false
              }
            ])
          } catch {
            // Un pacchetto dati che non e' una chat: lo mandera' una versione
            // futura, e questa non deve rompersi per non conoscerlo.
          }
        }
      )
    },
    [
      accogliPuntatore,
      lasciaPuntatore,
      applicaAudio,
      avviaDiagnosticaAudio,
      fermaDiagnosticaAudio,
      dimenticaLaStanza,
      fermaTuttoAudio,
      potaCondivisioni,
      rimuoviRiproduzioneAudio,
      ridisegna
    ]
  )

  const entra = useCallback(
    async (ingresso: Ingresso, config: Impostazioni) => {
      // La stanza di prima, se ne e' rimasta una, si chiude qui.
      //
      // Due `Room` con la stessa identita' non convivono: la seconda che si
      // collega caccia la prima, e la SFU lo dice con DUPLICATE_IDENTITY. Il
      // guaio non e' la cacciata, e' chi la racconta: ad arrivare non e' un
      // messaggio ma il gestore `Disconnected` della stanza vecchia, che
      // spegne il microfono, svuota gli elenchi e scrive "sei entrato da
      // un'altra finestra" addosso alla chiamata nuova — quella che nel
      // frattempo si stava collegando per davvero. Da fuori si vede: entro, mi
      // dice che sono altrove, mi butta fuori con la diagnosi sbagliata (la
      // SFU non risponde), e al secondo tentativo funziona.
      //
      // Ci si arriva senza fare niente di strano: due clic sul canale prima
      // che il primo abbia finito. Il guardiano in `entraInVoce` guarda
      // `ingresso`, che fino alla risposta del server e' ancora nullo.
      //
      // `removeAllListeners` prima di `disconnect`, e non dopo: e' proprio la
      // sua uscita che non deve raccontare niente a nessuno.
      const precedente = stanzaRef.current
      if (precedente) {
        stanzaRef.current = null
        precedente.removeAllListeners()
        await precedente.disconnect().catch(() => {})
      }

      setErrore(null)
      setMotivoUscita(null)
      setMessaggi([])
      volumiAudioRemotiRef.current.clear()
      audioDiSistemaRef.current.clear()
      // Le impostazioni con cui si entra sono quelle che valgono da adesso:
      // il microfono si apre leggendole da qui, e un disegno che non e' ancora
      // arrivato non deve far aprire quelle di prima.
      impostazioniRef.current = config
      // Un sussurro della stanza di prima non attraversa il cambio: la
      // stanzetta la chiude `usaSussurro` quando vede la stanza nuova, e quel
      // «rimetti il microfono» non deve accendere niente qui.
      sussurroAttivo.current = false
      mutaSussurroRef.current = null
      voceNelSussurro.current = false
      pttGiu.current = false
      // Il desiderio per il microfono si decide qui, prima del collegamento:
      // un pulsante premuto mentre ci si collega lo cambia, e `avviaMicrofono`
      // qui sotto parte da quello che c'e' scritto a quel punto.
      microfonoVoluto.current =
        config.microfonoAllIngresso !== false && config.premiPerParlare !== true
      // Le condivisioni aperte valgono per la stanza da cui si esce, non per
      // quella in cui si entra: entrando altrove si riparte da nessuna, e i
      // due posti sono di nuovo liberi.
      guardateRef.current.clear()
      nonAscoltateRef.current.clear()
      setQuanteGuardate(0)
      // Da adesso un allegato che sale deve farsi da parte: la linea serve
      // prima alle voci.
      segnalaChiamata(true)
      limitiRef.current = ingresso.limiti

      // L'uscita si risolve PRIMA di costruire la stanza, come il microfono.
      //
      // L'id salvato e' quello del giorno in cui lo si e' scelto: le cuffie
      // ricollegate, un aggiornamento dei driver, e Windows ne da' un altro.
      // Passato com'e', LiveKit chiedeva un dispositivo che non esiste e le
      // voci uscivano dal predefinito di Windows — cioe' spesso dalle casse,
      // mentre la cancellazione dell'eco ascoltava le cuffie. E' l'eco che si
      // sentiva in cuffia: le voci uscivano da dove l'AEC non guardava.
      //
      // E lo stesso id lo prendono tutti gli altri suoni locali (riascolto,
      // suoni dell'app, soundboard, biblioteca): vedi `uscitaAudio.ts`.
      const uscita =
        (await idDaAprire('altoparlante', config.altoparlanteId, config.altoparlanteNome).catch(
          () => undefined
        )) ?? null
      impostaUscitaAudio(uscita)

      const stanza = new Room({
        // Spento di serie, ed e' una posizione.
        //
        // `adaptiveStream` abbassa la qualita' di cio' che ricevi in base a
        // quanto e' grande il riquadro sullo schermo. E' ragionevole, fa
        // risparmiare banda a tutti, ed e' anche il motivo per cui in Discord
        // il codice condiviso in un riquadro piccolo e' illeggibile. Qui la
        // qualita' e' quella che si e' chiesta, finche' non si dice il
        // contrario in Impostazioni.
        adaptiveStream: config.adattaAllaFinestra,
        // Questo invece resta acceso: mette in pausa i livelli che nessuno sta
        // guardando. Non toglie qualita' a chi guarda, toglie lavoro a chi
        // trasmette per gli assenti.
        dynacast: true,
        disconnectOnPageLeave: true,
        // I riquadri li mettiamo noi negli elementi <video>: senza questo,
        // livekit-client ne creerebbe di suoi in un angolo del documento.
        audioOutput: uscita ? { deviceId: uscita } : undefined
      })

      aggancia(stanza)
      stanzaRef.current = stanza
      entratoRef.current = Date.now()

      // Collegarsi e' l'unica cosa lunga qui dentro, ed e' la finestra in cui
      // qualcun altro puo' entrare altrove: una chiamata in arrivo a cui si
      // risponde, un canale premuto in un'altra colonna. Chi entra dopo prende
      // il posto in `stanzaRef` e chiude questa; quando poi il `connect` di qui
      // torna — o fallisce proprio perche' l'abbiamo chiusa — non c'e' piu'
      // niente da preparare, e continuare vorrebbe dire montare mezza sessione
      // sopra a quella buona.
      //
      // L'errore, in quel caso, non e' un errore: e' l'effetto di una chiusura
      // voluta. Rilanciarlo farebbe smontare al chiamante la chiamata nuova
      // credendo di ripulire questa.
      try {
        await stanza.connect(ingresso.sfuUrl, ingresso.gettone)
      } catch (errore) {
        // Un'altra stanza, e non una qualunque differenza: quando il
        // collegamento fallisce da solo il gestore `Disconnected` ha gia'
        // svuotato `stanzaRef`, e prenderlo per una chiusura voluta voleva dire
        // tornare nell'atrio senza una parola. Chi invece ha chiuso apposta lo
        // sa il chiamante: vedi `annullata` in App.
        if (stanzaRef.current && stanzaRef.current !== stanza) return
        throw errore
      }
      if (stanzaRef.current !== stanza) {
        await stanza.disconnect().catch(() => {})
        return
      }

      // Chi condivideva gia' prima che arrivassimo: `autoSubscribe` se le
      // prenderebbe tutte all'ingresso, ed entrare in una stanza con sei
      // schermi accesi vorrebbe dire sei flussi addosso prima ancora di aver
      // detto "ciao".
      potaCondivisioni(stanza)

      // La sordina attraversa le stanze: chi cambia canale senza riaccendere
      // niente resta sordo anche di la', e di la' bisogna che si veda. La
      // stanza e' nuova, gli attributi ripartono vuoti, e l'unico che sa come
      // stanno le cose e' questo lato.
      if (sordinaRef.current) {
        await stanza.localParticipant
          .setAttributes({ [ATTRIBUTO_SORDINA]: '1' })
          .catch(() => {})
      }

      // Il microfono si prepara solo se si puo' trasmettere: in una stanza da
      // palco un ospite che vede il pulsante acceso e non viene sentito da
      // nessuno e' peggio che non vederlo affatto.
      //
      // Acceso, di serie. Si entra in un vocale per parlare, e un microfono
      // spento all'ingresso vuol dire che la prima frase di ogni chiamata e'
      // qualcun altro che dice "non ti sento". Chi preferisce il contrario
      // spegne l'interruttore nelle impostazioni: allora la traccia si pubblica
      // zittita, e zittita davvero — vedi `avviaMicrofono`.
      //
      // Sotto sordina si entra zittiti anche col microfono acceso di serie:
      // la sordina attraversa le stanze (qui sopra), e un microfono in onda in
      // una stanza in cui non si sente niente e' la cosa che la sordina deve
      // impedire. Il desiderio resta scritto, e lo rimette chi la toglie.
      if (ingresso.permessi.puoTrasmettere) {
        const imp = impostazioniMicrofono()
        try {
          // La soglia prima della catena: decide il guadagno automatico, che
          // si fissa aprendo il dispositivo. L'effetto che la porta la' gira
          // dopo, e la catena si sarebbe aperta con quella di prima.
          impostaSogliaMicrofono(config.sogliaMicrofono ?? 0)
          if (imp) {
            await avviaMicrofono(
              stanza,
              imp,
              !microfonoVoluto.current || sordinaRef.current || sussurroAttivo.current
            )
          }
        } catch (e) {
          setErrore(traduciOra('The microphone does not start: {errore}', { errore: (e as Error).message }))
        }
      }

      if (config.riascolto !== false) {
        riascoltoRef.current = creaRiascolto(config.secondiRiascolto || 30)
        setRiascoltoAttivo(true)
        // Chi era gia' dentro quando siamo arrivati: le sue tracce erano gia'
        // sottoscritte, e l'evento che le aggiunge all'anello e' passato prima
        // che l'anello esistesse.
        stanza.remoteParticipants.forEach((partecipante) => {
          const voce = partecipante.getTrackPublication(Track.Source.Microphone)
          const traccia = voce?.track?.mediaStreamTrack
          if (traccia) riascoltoRef.current?.aggiungi(partecipante.identity, traccia)
        })
        // E la propria, che non passa da `TrackSubscribed` perche' alla
        // propria traccia non ci si iscrive: si pubblica.
        aggiungiLaMiaVoce(stanza, riascoltoRef.current)
      }

      // Chi era gia' dentro prima di noi: i volumi decisi in una chiamata
      // precedente valgono ancora, e vanno rimessi adesso.
      applicaAudio()
      suona('entrato')
      ridisegna()
    },
    [aggancia, applicaAudio, impostazioniMicrofono, potaCondivisioni, ridisegna]
  )

  const esci = useCallback(async () => {
    if (stanzaRef.current) suona('uscito')
    for (const schermo of schermiRef.current.values()) {
      await schermo.chiudi().catch(() => {})
    }
    schermiRef.current.clear()
    audioDiSistemaRef.current.clear()
    volumiAudioRemotiRef.current.clear()
    guardateRef.current.clear()
    nonAscoltateRef.current.clear()
    setQuanteGuardate(0)
    segnalaChiamata(false)
    await stanzaRef.current?.disconnect()
    stanzaRef.current = null
    // La catena si chiude e si dimentica com'era aperta: la prossima chiamata
    // riparte dalle impostazioni, non da un confronto con una catena morta.
    // E con la stanza se ne vanno le memorie del microfono che valevano per
    // lei: vedi `dimenticaLaStanza`.
    await dimenticaLaStanza()
    spegniRiascolto()
    setStato(ConnectionState.Disconnected)
    setMessaggi([])
    ridisegna()
  }, [dimenticaLaStanza, ridisegna])

  // Chiudere la finestra durante una chiamata deve valere come uscire, non
  // come sparire: gli altri devono vedere il posto vuoto subito.
  useEffect(() => {
    return () => {
      void stanzaRef.current?.disconnect()
    }
  }, [])

  // Le impostazioni audio cambiate mentre si e' dentro alla chiamata.
  //
  // Prima valevano solo dal rientro successivo: si cambiava microfono nelle
  // impostazioni, si continuava a parlare in quello vecchio, e non lo diceva
  // nessuno.
  //
  // La traccia che pubblichiamo NON e' quella del microfono: e' l'uscita della
  // catena audio (vedi `avviaMicrofono`), con dentro soppressione del rumore,
  // cancello, guadagno e limitatore. `switchActiveDevice` di LiveKit non lo sa
  // — aprirebbe il dispositivo per conto suo e metterebbe in onda quello
  // grezzo — quindi la strada e' una sola: `aggiornaMicrofono`, che rifa' la
  // catena e scambia la traccia dentro alla STESSA pubblicazione.
  //
  // E soprattutto: questo effetto non guarda piu' `stato`. Ci guardava, e a
  // ogni riconnessione — Connected dopo SignalReconnecting, cioe' ogni volta
  // che la linea tossisce — toglieva il microfono e ne riapriva un altro da
  // capo. Una catena nuova e' una cancellazione dell'eco che ricomincia a
  // imparare da zero: per qualche secondo chi parlava dalle casse si sentiva
  // ritornare in cuffia, ed e' l'eco di cui ci si lamentava. Una
  // riconnessione ripubblica da se' la stessa traccia fornita da noi; qui si
  // reagisce soltanto a quello che e' cambiato davvero nelle impostazioni.
  //
  // Il confronto fine — cosa costringe a riaprire e cosa no — lo fa
  // `aggiornaMicrofono` contro quello che ha applicato lui: chiamarlo al
  // primo giro, o con valori uguali, non rifa' niente.
  //
  // L'automute acceso o spento, e non la soglia: e' il passaggio da zero a
  // qualcosa che accende o spegne il guadagno automatico, e quello si decide
  // solo aprendo il dispositivo. Muovere la soglia restando sopra zero non
  // rifa' niente, e regolarla guardando il misuratore non apre buchi nel
  // suono per gli altri.
  const cancelloAcceso = (impostazioni.sogliaMicrofono ?? 0) > 0

  useEffect(() => {
    const stanza = stanzaRef.current
    if (!stanza) return
    const imp = impostazioniMicrofono()
    if (!imp) return

    // La soglia la porta sulla catena un effetto piu' sotto, che gira dopo
    // questo: senza questa riga la catena nuova potrebbe leggere quella
    // vecchia, e aprirsi col guadagno automatico sbagliato.
    impostaSogliaMicrofono(impostazioniRef.current.sogliaMicrofono ?? 0)

    void aggiornaMicrofono(stanza, imp)
      .then(() => {
        // La traccia e' la stessa, ma dentro c'e' un'altra MediaStreamTrack:
        // l'anello del riascolto teneva quella vecchia, che adesso tace.
        if (stanzaRef.current === stanza) aggiungiLaMiaVoce(stanza, riascoltoRef.current)
        ridisegna()
      })
      .catch((e: Error) => {
        setErrore(traduciOra('I could not switch microphone: {errore}', { errore: e.message }))
      })
  }, [
    impostazioni.cancellazioneEco,
    impostazioni.soppressioneRumore,
    impostazioni.microfonoId,
    impostazioni.microfonoNome,
    impostazioni.microfonoCanale,
    impostazioni.modoAudio,
    cancelloAcceso,
    impostazioniMicrofono,
    ridisegna
  ])

  // Ogni volta che la catena rinasce — un cambio d'impostazione qui sopra, o
  // una riapertura decisa da `microfono.ts` — la propria voce nell'anello del
  // riascolto va ripresa: era appesa alla traccia della catena morta.
  useEffect(
    () =>
      suCambioCatena(() => {
        const stanza = stanzaRef.current
        if (stanza) aggiungiLaMiaVoce(stanza, riascoltoRef.current)
      }),
    []
  )

  // L'altoparlante invece e' innocuo: cambia solo dove esce il suono gia'
  // ricevuto, quindi si applica sempre, anche al primo giro.
  //
  // E vale per tutto, non solo per le voci: lo stesso id risolto va a
  // `uscitaAudio.ts`, da cui lo prendono il riascolto, i suoni dell'app, la
  // soundboard e la biblioteca. Finche' quelli suonavano dal predefinito di
  // Windows e la chiamata da un'altra uscita, rientravano nel microfono da
  // dove la cancellazione dell'eco non guardava. Anche fuori da una chiamata:
  // la biblioteca suona anche li'.
  useEffect(() => {
    let annullato = false
    void idDaAprire('altoparlante', impostazioni.altoparlanteId, impostazioni.altoparlanteNome)
      .catch(() => undefined)
      .then((vero) => {
        if (annullato) return
        impostaUscitaAudio(vero ?? null)
        const stanza = stanzaRef.current
        if (!stanza || stato !== ConnectionState.Connected) return
        return stanza.switchActiveDevice('audiooutput', vero ?? 'default')
      })
      .catch(() => {
        // Non tutti i sistemi lasciano scegliere l'uscita: se non si puo', si
        // resta su quella di Windows senza dire niente. Non e' un guasto.
      })
    return () => {
      annullato = true
    }
  }, [impostazioni.altoparlanteId, impostazioni.altoparlanteNome, stato])

  // E la camera, ma solo se e' accesa: se e' spenta se ne riparla
  // all'accensione, che gia' legge l'impostazione giusta.
  useEffect(() => {
    const stanza = stanzaRef.current
    if (!stanza || stato !== ConnectionState.Connected) return
    if (!stanza.localParticipant.isCameraEnabled) return
    void idDaAprire('camera', impostazioni.cameraId, impostazioni.cameraNome)
      .then((vera) => stanza.switchActiveDevice('videoinput', vera ?? 'default'))
      .catch(() => {})
  }, [impostazioni.cameraId, impostazioni.cameraNome, stato])

  // -- Le azioni --------------------------------------------------------------

  // -- Il microfono: chi lo vuole acceso, e dove --------------------------------
  //
  // Le memorie stanno qui in cima perche' le leggono tutti i gesti sotto.
  //
  // C'e' un solo microfono e tre posti che lo vorrebbero comandare: il
  // pulsante (o il push-to-talk), la sordina e il sussurro. Finche' ognuno
  // accendeva e spegneva per conto suo, uno dei tre accendeva la traccia della
  // stanza grande mentre si sussurrava — e chi stava sussurrando si sentiva
  // due volte, una nell'orecchio e una davanti a tutti. Adesso la regola e':
  // sotto sordina o dentro a un sussurro il pulsante non accende la stanza
  // grande, **scrive il desiderio**; e il desiderio lo rimette chi chiude la
  // sordina o il sussurro.

  /**
   * Il microfono della stanza grande come lo vuole l'utente: il pulsante, o
   * il tasto del push-to-talk.
   *
   * E' il desiderio, non lo stato. Prima le memorie erano due — com'era prima
   * della sordina, com'era prima del sussurro — e ognuna si scriveva leggendo
   * `microfonoInOnda`, cioe' lo stato del momento: con una coda di lavori in
   * mezzo quello stato e' gia' vecchio quando lo si legge, e due pressioni
   * ravvicinate del pulsante facevano lo stesso gesto due volte invece di
   * annullarsi. Adesso c'e' una memoria sola, la si cambia subito, in modo
   * sincrono, e chi chiude la sordina o il sussurro rimette questa.
   */
  const microfonoVoluto = useRef(false)
  /** Se si sta sussurrando: lo legge il misuratore del proprio livello. */
  const sussurroAttivo = useRef(false)
  /**
   * Se nel sussurro si vuole parlare: e' il microfono «vero» finche' dura.
   *
   * Parte acceso — si apre un sussurro per dire qualcosa — tranne col
   * push-to-talk, dove a decidere e' il tasto anche li'.
   */
  const voceNelSussurro = useRef(false)
  /** Come si zittisce la traccia della stanzetta: la da' `usaSussurro`. */
  const mutaSussurroRef = useRef<((muto: boolean) => Promise<void>) | null>(null)
  /** Il tasto del push-to-talk e' giu' adesso. */
  const pttGiu = useRef(false)

  /**
   * La stanza, se il microfono si puo' toccare adesso.
   *
   * Una stanza chiusa — usciti, cacciati, linea caduta — non va toccata:
   * mettere in coda un lavoro su di lei vorrebbe dire riaprire la catena
   * appena chiusa, con la spia accesa e nessuno dall'altra parte. Una che
   * si sta ancora collegando nemmeno: il microfono lo apre `entra` quando
   * il collegamento torna, leggendo `microfonoVoluto`, e un lavoro messo in
   * coda prima pubblicherebbe su una stanza che non c'e' ancora. La
   * riconnessione invece va bene: la stanza e' quella, e il lavoro la
   * aspetta.
   */
  const stanzaPerMicrofono = useCallback((): Room | null => {
    const stanza = stanzaRef.current
    if (!stanza) return null
    if (stanza.state === ConnectionState.Disconnected) return null
    if (stanza.state === ConnectionState.Connecting) return null
    return stanza
  }, [])

  /**
   * Il microfono della stanza grande com'e' giusto che sia adesso.
   *
   * Sempre in coda, anche quando sembra gia' a posto: i lavori sono
   * idempotenti, e il «sembra» lo direbbe `microfonoInOnda`, che non sa cosa
   * c'e' ancora in coda davanti. Sotto sordina o nel sussurro resta spento —
   * e anche se qui ci si sbagliasse lo terrebbe spento `impostaSilenzioForzato`.
   */
  const applicaMicrofono = useCallback(
    (stanza: Room): Promise<void> => {
      const acceso = microfonoVoluto.current && !sordinaRef.current && !sussurroAttivo.current
      const imp = acceso ? (impostazioniMicrofono() ?? undefined) : undefined
      return impostaMutoMicrofono(stanza, !acceso, imp)
    },
    [impostazioniMicrofono]
  )

  // Finche' si sussurra o si e' sotto sordina la stanza grande non deve
  // sentire niente, e la regola la deve sapere anche la coda del microfono:
  // un'accensione messa in coda un istante prima, o una ripubblicazione dopo
  // un cambio d'impostazione, gira quando gira — e trovandola gia' scritta
  // lassu' non apre niente.
  useEffect(() => {
    impostaSilenzioForzato(() => sussurroAttivo.current || sordinaRef.current)
    return () => impostaSilenzioForzato(null)
  }, [])

  const alternaMicrofono = useCallback(async () => {
    const stanza = stanzaRef.current
    if (!stanza) return

    // Nel sussurro il pulsante comanda la stanzetta: e' li' che si sta
    // parlando. La stanza grande resta spenta, e quello che si e' scelto
    // vale anche per dopo — chi si zittisce nel sussurro non si ritrova in
    // onda davanti a tutti quando lo chiude.
    if (sussurroAttivo.current) {
      const vuole = !voceNelSussurro.current
      voceNelSussurro.current = vuole
      microfonoVoluto.current = vuole
      if (!sordinaRef.current) await mutaSussurroRef.current?.(!vuole).catch(() => {})
      suona(vuole ? 'microfonoAcceso' : 'microfonoSpento')
      ridisegna()
      return
    }

    // Sotto sordina non si va in onda: si scrive il desiderio, e lo si dice,
    // perche' un pulsante che suona «acceso» e non accende niente, senza una
    // riga di spiegazione, sembra un guasto.
    if (sordinaRef.current) {
      const vuole = !microfonoVoluto.current
      microfonoVoluto.current = vuole
      if (vuole) {
        setErrore(traduciOra('Deafen is on: the microphone will turn on when you turn deafen off.'))
      }
      suona(vuole ? 'microfonoAcceso' : 'microfonoSpento')
      ridisegna()
      return
    }

    // Fuori da tutto, il pulsante e basta. Si rovescia il desiderio, non lo
    // stato: due pressioni ravvicinate si annullano anche se la prima e'
    // ancora in coda. La prima accensione dentro alla chiamata — nessuna
    // traccia ancora — la fa `impostaMutoMicrofono` con la catena completa, e
    // mai con i valori di serie di livekit-client.
    const vuole = !microfonoVoluto.current
    microfonoVoluto.current = vuole
    const viva = stanzaPerMicrofono()
    if (viva) {
      try {
        await applicaMicrofono(viva)
      } catch (e) {
        // Un microfono che non parte non e' un desiderio da tenere da parte:
        // la prossima pressione deve riprovare ad accenderlo, non spegnerlo.
        if (vuole) microfonoVoluto.current = false
        setErrore(traduciOra('The microphone does not start: {errore}', { errore: (e as Error).message }))
      }
    }
    suona(microfonoVoluto.current ? 'microfonoAcceso' : 'microfonoSpento')
    ridisegna()
  }, [applicaMicrofono, ridisegna, stanzaPerMicrofono])

  /**
   * Il microfono a comando, per il push-to-talk. Vedi l'interfaccia.
   *
   * Le stesse regole del pulsante: nel sussurro il tasto apre la stanzetta e
   * non la stanza grande, sotto sordina scrive soltanto il desiderio. Le
   * impostazioni le legge dal ref, perche' `usaPremiPerParlare` si tiene
   * questa funzione in tasca fra un ridisegno e l'altro.
   */
  const impostaMicrofono = useCallback(
    async (acceso: boolean) => {
      const stanza = stanzaRef.current
      if (!stanza) return
      pttGiu.current = acceso
      microfonoVoluto.current = acceso

      if (sussurroAttivo.current) {
        voceNelSussurro.current = acceso
        if (!sordinaRef.current) await mutaSussurroRef.current?.(!acceso).catch(() => {})
        ridisegna()
        return
      }

      if (sordinaRef.current) return

      // Nessun «e' gia' cosi'»: lo stato che si leggerebbe non sa cosa c'e'
      // ancora in coda. Tasto giu' e su in fretta, col controllo, lasciavano
      // passare il giu' e scartare il su — il microfono restava aperto a
      // tasto alzato. Il lavoro si mette sempre, e la coda li fa in ordine.
      const viva = stanzaPerMicrofono()
      if (!viva) return
      try {
        await applicaMicrofono(viva)
      } catch (e) {
        if (acceso) {
          // Come per il pulsante: un microfono che non parte non e' un
          // desiderio da tenere da parte, e chi l'ha chiesto deve saperlo chiuso.
          microfonoVoluto.current = false
          setErrore(traduciOra('The microphone does not start: {errore}', { errore: (e as Error).message }))
        }
      }
      ridisegna()
    },
    [applicaMicrofono, ridisegna, stanzaPerMicrofono]
  )

  const alternaCamera = useCallback(async () => {
    const stanza = stanzaRef.current
    if (!stanza) return
    if (stanza.localParticipant.isCameraEnabled) {
      await stanza.localParticipant.setCameraEnabled(false)
    } else {
      const preset =
        PRESET_CAMERA.find((p) => p.id === impostazioni.presetCamera) ?? PRESET_CAMERA[0]
      await accendiCamera(stanza, preset, limitiRef.current!, impostazioni.cameraId, impostazioni.cameraNome)
    }
    suona(stanza.localParticipant.isCameraEnabled ? 'cameraAccesa' : 'cameraSpenta')
    ridisegna()
  }, [impostazioni.cameraId, impostazioni.presetCamera, ridisegna])

  const ascoltaAnche = useCallback((identita: string, traccia: MediaStreamTrack | null) => {
    if (traccia) rilevatore.current?.aggiungi(identita, traccia)
    else rilevatore.current?.togli(identita)
  }, [])

  /**
   * Spegne il microfono qui dentro finche' si sussurra, e poi lo rimette.
   *
   * Si riaccende **solo se era acceso**, la stessa regola della sordina: chi
   * stava zitto prima resta zitto dopo, altrimenti chiudere un sussurro
   * rimetterebbe in onda qualcuno che non l'aveva chiesto. E non si riaccende
   * mai sotto sordina, che vuol dire proprio «fuori dalla conversazione in
   * tutti e due i versi».
   *
   * L'ordine all'apertura e' voluto: prima si spegne qui, **aspettando** che
   * sia spento davvero, e solo dopo si accende la stanzetta. Prima i due
   * gesti partivano insieme e per qualche centinaio di millisecondi la stessa
   * voce usciva da due stanze: l'altro del sussurro la sentiva due volte, e
   * la stanza grande sentiva proprio la frase che doveva restare privata.
   *
   * E la riaccensione passa da `impostaMutoMicrofono`, mai da
   * `setMicrophoneEnabled(true)`: quella, senza una traccia pubblicata, apre
   * il dispositivo per conto suo con i valori di serie — niente cancello,
   * niente guadagno, niente soppressione — e la mette accanto a quella della
   * catena. Due microfoni in onda, di cui uno grezzo.
   */
  const sussurroInCorso = useCallback(
    async (attivo: boolean, mutaSussurro?: (muto: boolean) => Promise<void>) => {
      if (attivo) {
        const giaDentro = sussurroAttivo.current
        sussurroAttivo.current = true
        mutaSussurroRef.current = mutaSussurro ?? null
        if (!giaDentro) {
          // Il desiderio per la stanza grande resta in `microfonoVoluto`, e
          // lo si rimette chiudendo. Nella stanzetta si parte accesi — ci si
          // entra per dire qualcosa — tranne col push-to-talk, e tranne chi
          // si e' chiuso da Pulse Mixer: li' il pulsante resta rosso, e la
          // sua voce non deve uscire finche' non lo riapre.
          voceNelSussurro.current = impostazioniRef.current.premiPerParlare
            ? pttGiu.current
            : !mutoDalMixer()
        }
        // Sempre, e aspettando: non «se e' in onda». Un'accensione ancora in
        // coda non si vede da `microfonoInOnda`, e sarebbe arrivata dopo,
        // aprendo la stanza grande mentre si sussurra. Questo lavoro le passa
        // dietro, e solo quando ha finito si apre la stanzetta.
        const stanza = stanzaPerMicrofono()
        if (stanza) await impostaMutoMicrofono(stanza, true).catch(() => {})
        // Il sussurro puo' essersi chiuso mentre si aspettava.
        if (!sussurroAttivo.current) return
        if (!sordinaRef.current && voceNelSussurro.current) {
          await mutaSussurroRef.current?.(false).catch(() => {})
        }
        ridisegna()
        return
      }

      // Una chiusura senza apertura — la stanzetta che si smonta dopo un
      // cambio di stanza, per esempio — non deve riaccendere niente.
      if (!sussurroAttivo.current) return
      sussurroAttivo.current = false
      mutaSussurroRef.current = null
      voceNelSussurro.current = false

      // Sotto sordina il desiderio resta li', e lo rimettera' chi la toglie;
      // fuori, la stanza grande torna come la si voleva.
      const stanza = stanzaPerMicrofono()
      if (!stanza || sordinaRef.current) return
      await applicaMicrofono(stanza).catch(() => {})
      ridisegna()
    },
    [applicaMicrofono, ridisegna, stanzaPerMicrofono]
  )

  const alternaSordina = useCallback(() => {
    sordinaRef.current = !sordinaRef.current
    setSordina(sordinaRef.current)
    applicaAudio()

    // Sordina vuol dire fuori dalla conversazione in tutti e due i versi: non
    // sento loro e non mi sentono. Mutare solo l'ascolto lascia la parte
    // peggiore delle due, quella in cui uno continua a parlare a gente che non
    // lo puo' sentire rispondere.
    //
    // Dentro a un sussurro il microfono che conta e' quello della stanzetta:
    // si spegne quello, e la stanza grande — gia' spenta — resta com'e'.
    //
    // Il desiderio non si tocca: sta in `microfonoVoluto`, e togliendo la
    // sordina si rimette quello — chi era gia' muto prima resta muto.
    const stanza = stanzaRef.current
    const viva = stanzaPerMicrofono()
    if (viva) {
      if (sordinaRef.current) {
        // La stanza grande si spegne sempre, anche nel sussurro e anche se
        // sembra gia' spenta: un'accensione ancora in coda non si vede, e
        // questo lavoro le passa dietro.
        void impostaMutoMicrofono(viva, true).catch(() => {}).then(ridisegna)
        if (sussurroAttivo.current) {
          void mutaSussurroRef.current?.(true).catch(() => {}).then(ridisegna)
        }
      } else if (sussurroAttivo.current) {
        if (voceNelSussurro.current) {
          void mutaSussurroRef.current?.(false).catch(() => {}).then(ridisegna)
        }
      } else {
        void applicaMicrofono(viva).catch(() => {}).then(ridisegna)
      }
    }

    // E lo devono sapere anche gli altri.
    //
    // Il microfono spento si vede da solo — e' una traccia che smette di
    // arrivare — ma la sordina no: dall'altra parte si vede una persona muta,
    // che e' la stessa faccia di chi sta semplicemente ascoltando in silenzio.
    // Sono due cose molto diverse da sapere prima di rivolgergli la parola.
    //
    // Va per attributi e non per messaggio dati: un attributo resta appeso al
    // partecipante e arriva da solo a chi entra dopo, mentre un messaggio lo
    // sente solo chi era gia' in stanza quando e' partito.
    void stanza?.localParticipant
      .setAttributes({ [ATTRIBUTO_SORDINA]: sordinaRef.current ? '1' : '' })
      .catch(() => {
        // Un server che non concede di scrivere i propri attributi non deve
        // impedire la sordina: resta una cosa che gli altri non vedono.
      })

    suona(sordinaRef.current ? 'sordinaAccesa' : 'sordinaSpenta')
  }, [applicaAudio, applicaMicrofono, ridisegna, stanzaPerMicrofono])

  /**
   * Come ci si fa vedere a camera spenta, detto agli altri.
   *
   * Deve saperlo la stanza, non solo questo computer: il personaggio lo
   * disegnano i client degli altri, sul loro schermo, con la voce che stanno
   * gia' ricevendo. Se la scelta restasse qui, l'unico a vederla sarebbe chi
   * l'ha fatta — cioe' l'unico a cui non serve.
   *
   * Si riscrive anche a ogni riconnessione: gli attributi vivono quanto la
   * sessione sulla SFU, e chi rientra dopo una caduta ripartirebbe con la
   * scelta di serie.
   */
  useEffect(() => {
    if (stato !== ConnectionState.Connected) return
    void stanzaRef.current?.localParticipant
      .setAttributes({ [ATTRIBUTO_ASPETTO]: impostazioni.aspettoSenzaCamera ?? 'immagine' })
      .catch(() => {
        // Senza il permesso di scrivere i propri attributi si resta la foto
        // ferma per gli altri. Si vede male, non si rompe niente.
      })
  }, [stato, impostazioni.aspettoSenzaCamera])

  /**
   * Il microfono sta raccogliendo qualcosa, o e' solo acceso?
   *
   * Due battiti e non uno. Quello veloce tiene il **picco** del quarto d'ora:
   * guardare il livello una volta ogni quindici secondi vorrebbe dire decidere
   * su un istante, e l'istante giusto per trovare zero e' fra una parola e
   * l'altra. Quello lento dice il risultato agli altri, e solo quando cambia:
   * un attributo riscritto ogni quindici secondi con lo stesso valore e'
   * traffico verso tutti quelli in stanza per non dire niente.
   *
   * `livelloMicrofono` torna zero anche senza catena aperta — microfono spento,
   * o non ancora acceso — e li' l'attributo direbbe «bassa» a chi e'
   * semplicemente muto. Non e' un guaio: chi legge dall'altra parte guarda
   * prima se la traccia c'e', e un microfono spento resta «muto» qualunque cosa
   * dica questo.
   */
  useEffect(() => {
    if (stato !== ConnectionState.Connected) return
    let picco = 0
    let detto: string | null = null

    const guarda = window.setInterval(() => {
      picco = Math.max(picco, livelloMicrofono())
    }, PASSO_VOCE_MS)

    const dillo = window.setInterval(() => {
      const adesso = picco < VOCE_BASSA ? 'bassa' : ''
      picco = 0
      if (adesso === detto) return
      detto = adesso
      void stanzaRef.current?.localParticipant
        .setAttributes({ [ATTRIBUTO_VOCE]: adesso })
        .catch(() => {
          // Un server che non concede di scrivere i propri attributi non deve
          // rompere niente: si perde una sfumatura del cartellino, e basta.
        })
    }, DILLO_VOCE_MS)

    return () => {
      window.clearInterval(guarda)
      window.clearInterval(dillo)
    }
  }, [stato])

  /**
   * La qualita' di cio' che si RICEVE, decisa da cosa si sta guardando.
   *
   * Chi guarda uno schermo in primo piano lo vuole intero; gli altri schermi,
   * grandi come francobolli nella striscia, non hanno bisogno di trenta
   * fotogrammi al secondo per dire che sono ancora li'. Abbassarli fa
   * risparmiare banda a chi riceve senza togliere niente a cio' che sta
   * effettivamente guardando.
   *
   * Sugli schermi il simulcast e' spento di proposito — chi condivide lo fa per
   * farsi leggere — quindi qui LOW non toglie pixel: toglie fotogrammi, grazie
   * ai livelli temporali di VP9. E' la degradazione giusta per un francobollo.
   *
   * Le persone restano fuori: una faccia sgranata in un riquadro piccolo e' il
   * genere di risparmio che si nota subito e non ripaga.
   */
  /** Con quale preset e' partita ogni condivisione, per id di traccia. */
  const presetSchermiRef = useRef(new Map<string, string>())

  /**
   * Quali delle proprie condivisioni sono stereoscopiche, per **nome** della
   * traccia — non per id, perche' e' il nome che finisce nell'attributo che
   * leggono gli altri.
   */
  const stereoSchermiRef = useRef(new Map<string, Stereo>())

  /**
   * Riscrive l'attributo con tutte le proprie condivisioni in 3D.
   *
   * Tutto insieme e non una voce per volta: gli attributi di LiveKit si
   * scrivono per chiave, e la chiave qui e' una sola con dentro l'oggetto. Con
   * la mappa vuota si scrive la stringa vuota invece di `{}`, cosi' chi legge
   * non deve distinguere fra «niente 3D» e «non l'ha mai detto».
   */
  const pubblicaStereo = useCallback(() => {
    const stanza = stanzaRef.current
    if (!stanza) return
    const mappa = Object.fromEntries(stereoSchermiRef.current)
    void stanza.localParticipant
      .setAttributes({
        [ATTRIBUTO_STEREO]: Object.keys(mappa).length > 0 ? JSON.stringify(mappa) : ''
      })
      .catch(() => {})
  }, [])

  /**
   * Le proprie condivisioni su cui gli altri non possono indicare.
   *
   * Serve a chi condivide, non a chi guarda: e' qui che i puntatori in arrivo
   * vengono ignorati. La spunta nel selettore decide, e da quel momento nessun
   * alone compare piu' sul proprio monitor per quella condivisione.
   */
  const senzaInterazioneRef = useRef(new Set<string>())

  /**
   * Cambia la qualita' di una condivisione gia' accesa.
   *
   * Non la ferma e non la ripubblica: bitrate e fotogrammi si riscrivono sul
   * mittente vivo, quindi chi sta guardando non vede nessuna interruzione. Chi
   * condivide una partita puo' alzare il bitrate mentre gioca.
   */
  const cambiaQualitaCondivisione = useCallback(
    async (idTraccia: string, presetId: string) => {
      const pubblicato = schermiRef.current.get(idTraccia)
      if (!pubblicato) return
      const preset = PRESET_SCHERMO.find((p) => p.id === presetId)
      if (!preset) return

      try {
        await cambiaQualitaSchermo(pubblicato, preset, limitiRef.current!)
        presetSchermiRef.current.set(idTraccia, presetId)
        ridisegna()
      } catch (e) {
        setErrore(traduciOra('I could not change the quality: {errore}', { errore: (e as Error).message }))
      }
    },
    [ridisegna]
  )

  /** Il preset con cui sta andando una condivisione, se e' una nostra. */
  const presetDiCondivisione = useCallback(
    (idTraccia: string): string | null => presetSchermiRef.current.get(idTraccia) ?? null,
    []
  )

  const avvisaAudioRifiutato = useCallback((errore: string) => {
    setErrore(traduciOra('The share is going out without audio: {errore}', { errore }))
  }, [])

  // Gli avvisi dell'eseguibile che cattura l'audio: qualcosa sul computer di
  // chi condivide rimanda il suo microfono alle casse, e la condivisione lo
  // porterebbe agli altri una seconda volta. Arrivano gia' tradotti.
  const avvisaAudioCondiviso = useCallback((avvisi: string[]) => {
    if (avvisi.length) setErrore(avvisi.join(' '))
  }, [])

  /**
   * Cambia finestra o monitor senza togliere la publication dalla stanza.
   *
   * La nuova cattura viene consegnata a `LocalTrack.replaceTrack`: per chi
   * guarda il trackSid e l'elemento video/audio restano gli stessi. Soltanto
   * l'eventuale audio associato puo' nascere o sparire indipendentemente.
   */
  const cambiaSorgenteCondivisione = useCallback(
    async (
      idTraccia: string,
      sorgente: Sorgente | null,
      presetRichiesto?: PresetSchermo,
      audioSistema?: ModoAudioSistema
    ) => {
      const pubblicato = schermiRef.current.get(idTraccia)
      const limiti = limitiRef.current
      if (!pubblicato || !limiti) return

      const presetId = presetSchermiRef.current.get(idTraccia) ?? impostazioni.presetSchermo
      const preset =
        presetRichiesto ?? PRESET_SCHERMO.find((p) => p.id === presetId) ?? PRESET_SCHERMO[0]
      if (!preset) return

      // La stessa regola di `condividi`: passando a uno schermo intero, se
      // un'altra condivisione porta gia' l'audio di sistema questa lo perde
      // (o, se e' di solo audio, non cambia).
      const altraDiSistema = [...audioDiSistemaRef.current].some(
        (id) => id !== idTraccia && schermiRef.current.has(id)
      )
      let modoAudio: ModoAudioSistema =
        pubblicato.tipo === 'solo-audio' ? 'condiviso' : (audioSistema ?? impostazioni.audioSistema)
      let tolto = false
      if (altraDiSistema && modoAudio === 'condiviso' && sorgente?.tipo === 'schermo') {
        if (pubblicato.tipo === 'solo-audio') {
          setErrore(traduciOra('You are already sharing the sound of a whole screen. Stop that share first: two would send the same sound twice.'))
          return
        }
        modoAudio = 'niente'
        tolto = true
      }

      setErrore(null)
      try {
        const stream = await catturaSchermo(sorgente, preset, modoAudio, avvisaAudioRifiutato, avvisaAudioCondiviso)
        const diSistema = stream.getAudioTracks().length > 0 && portaAudioDiSistema(sorgente, stream)
        if (diSistema && altraDiSistema) {
          if (pubblicato.tipo === 'solo-audio') {
            stream.getTracks().forEach((t) => t.stop())
            setErrore(traduciOra('You are already sharing the sound of a whole screen. Stop that share first: two would send the same sound twice.'))
            return
          }
          for (const traccia of stream.getAudioTracks()) {
            traccia.stop()
            stream.removeTrack(traccia)
          }
          tolto = true
        }
        if (tolto) {
          setErrore(traduciOra('This share goes out without sound: you are already sharing the sound of a whole screen, and a second one would send it twice.'))
        }
        await pubblicato.cambiaSorgente(stream, preset, limiti, sorgente?.nome)
        // Il segno si decide da quello che e' uscito davvero, non dallo
        // stream di partenza. In Electron l'audio di uno schermo intero arriva
        // rimandato (vedi `catturaSchermo` in `pubblica.ts`): lo stream qui
        // sopra non ha tracce audio, `diSistema` e' falso, e il segno se ne
        // andava proprio mentre `cambiaSorgente` l'audio di sistema lo
        // pubblicava — e la condivisione dopo lo avrebbe mandato due volte.
        if (pubblicato.audio && !tolto && portaAudioDiSistema(sorgente, stream)) {
          audioDiSistemaRef.current.add(idTraccia)
        } else {
          audioDiSistemaRef.current.delete(idTraccia)
        }
        annunciaAudioDiSistema()
        presetSchermiRef.current.set(idTraccia, preset.id)
        if (pubblicato.tipo === 'video') {
          schermiSuMonitorRef.current.set(
            idTraccia,
            sorgente?.tipo === 'schermo' ? sorgente.schermoId : null
          )
        } else {
          schermiSuMonitorRef.current.delete(idTraccia)
        }
        ridisegna()
      } catch (e) {
        const errore = e as Error
        if (errore.name === 'NotAllowedError') return
        setErrore(traduciOra('I could not switch source: {errore}', { errore: errore.message }))
      }
    },
    [annunciaAudioDiSistema, impostazioni.audioSistema, impostazioni.presetSchermo, pubblicaStereo, ridisegna]
  )

  /** Il riquadro in primo piano, per l'audio: lo aggiorna `applicaQualita`. */
  const aFuocoRef = useRef<string | null>(null)

  const applicaQualita = useCallback(
    (idAFuoco: string | null) => {
      // Non serve solo alla qualita': anche l'audio delle condivisioni guarda
      // qui, per far sentire solo quella che si sta guardando.
      aFuocoRef.current = idAFuoco
      applicaAudio()

      const stanza = stanzaRef.current
      if (!stanza) return

      // Con adaptiveStream acceso e' livekit a decidere in base alla
      // dimensione del riquadro: mettere bocca qui vorrebbe dire litigare con
      // lui a ogni ridisegno, e vincerebbe lui.
      if (impostazioni.adattaAllaFinestra) return

      for (const partecipante of stanza.remoteParticipants.values()) {
        for (const pubblicazione of partecipante.trackPublications.values()) {
          if (pubblicazione.source !== Track.Source.ScreenShare) continue
          if (!pubblicazione.isSubscribed) continue

          // Senza nessuno in primo piano si torna tutti pieni: in griglia si
          // guardano davvero tutti.
          const alta = idAFuoco === null || pubblicazione.trackSid === idAFuoco
          pubblicazione.setVideoQuality(alta ? VideoQuality.HIGH : VideoQuality.LOW)
        }
      }
    },
    [impostazioni.adattaAllaFinestra, applicaAudio]
  )

  /**
   * Il tempo di andata e ritorno verso la SFU, in millisecondi.
   *
   * Si legge dalle statistiche WebRTC della propria traccia, che e' l'unica
   * strada pubblica: livekit-client non espone un RTT suo, e frugare dentro al
   * suo motore vorrebbe dire rompersi al primo aggiornamento della libreria.
   *
   * Null finche' non c'e' niente da misurare — appena entrati, o con il
   * microfono mai acceso: meglio niente che uno zero che sembra un valore.
   */
  const [latenza, setLatenza] = useState<number | null>(null)

  useEffect(() => {
    if (stato !== ConnectionState.Connected) {
      setLatenza(null)
      return
    }

    const misura = async (): Promise<void> => {
      const stanza = stanzaRef.current
      if (!stanza) return

      // La propria traccia se c'e', altrimenti una qualunque ricevuta: la
      // coppia di connessioni e' la stessa, e il numero pure.
      const locale = stanza.localParticipant.getTrackPublication(Track.Source.Microphone)
      const traccia =
        locale?.track ??
        [...stanza.remoteParticipants.values()]
          .flatMap((p) => [...p.trackPublications.values()])
          .find((pu) => pu.isSubscribed && pu.track)?.track

      const rapporto = await traccia?.getRTCStatsReport().catch(() => undefined)
      if (!rapporto) return

      for (const voce of rapporto.values()) {
        if (voce.type === 'candidate-pair' && voce.state === 'succeeded') {
          const secondi = voce.currentRoundTripTime
          if (typeof secondi === 'number') {
            setLatenza(Math.round(secondi * 1000))
            return
          }
        }
      }
    }

    void misura()
    const battito = window.setInterval(() => void misura(), 3000)
    return () => window.clearInterval(battito)
  }, [stato])

  const impostaVolumeGenerale = useCallback(
    (volume: number) => {
      generaleRef.current = volume
      setVolumeGenerale(volume)
      applicaAudio()
    },
    [applicaAudio]
  )

  const volumiDi = useCallback(
    (identita: string): Volumi => volumi.get(identita) ?? VOLUMI_INIZIALI,
    [volumi]
  )

  const scrivi = useCallback(
    (identita: string, modifiche: Partial<Volumi>) => {
      const prossimi = new Map(volumiRef.current)
      prossimi.set(identita, { ...(prossimi.get(identita) ?? VOLUMI_INIZIALI), ...modifiche })
      volumiRef.current = prossimi
      setVolumi(prossimi)
      applicaAudio()
    },
    [applicaAudio]
  )

  const impostaVolume = useCallback(
    (identita: string, sorgente: SorgenteAudio, volume: number) => {
      // Muovere il cursore di uno che era zittito lo riaccende: e' quello che
      // uno intende facendolo, e il contrario — spostare un cursore e non
      // sentire niente — e' un minuto perso a cercare il perche'.
      scrivi(
        identita,
        sorgente === 'voce'
          ? { voce: volume, mutoVoce: false }
          : { schermo: volume, mutoSchermo: false }
      )
    },
    [scrivi]
  )

  const alternaMuto = useCallback(
    (identita: string, sorgente: SorgenteAudio) => {
      const suoi = volumiRef.current.get(identita) ?? VOLUMI_INIZIALI
      scrivi(
        identita,
        sorgente === 'voce' ? { mutoVoce: !suoi.mutoVoce } : { mutoSchermo: !suoi.mutoSchermo }
      )
    },
    [scrivi]
  )

  const impostaVolumeAudioCondiviso = useCallback(
    (id: string, valore: number) => {
      const pubblicato = schermiRef.current.get(id)
      if (!pubblicato || pubblicato.tipo !== 'solo-audio') return
      const volume = Math.max(0, Math.min(1, Number.isFinite(valore) ? valore : 1))
      pubblicato.impostaVolume(volume)
      // Come per i cursori delle persone: muoverne uno significa voler
      // sentire/inviare la traccia, quindi la si riaccende se era muta.
      if (volume > 0 && pubblicato.muto) pubblicato.impostaMuto(false)
      annunciaAudioDiSistema()
      ridisegna()
    },
    [annunciaAudioDiSistema, ridisegna]
  )

  const alternaMutoAudioCondiviso = useCallback(
    (id: string) => {
      const pubblicato = schermiRef.current.get(id)
      if (!pubblicato || pubblicato.tipo !== 'solo-audio') return
      pubblicato.impostaMuto(!pubblicato.muto)
      ridisegna()
    },
    [ridisegna]
  )

  const statoAudioRemoto = useCallback((id: string) => {
    const esplicito = volumiAudioRemotiRef.current.get(id)
    if (esplicito) return esplicito
    const stanza = stanzaRef.current
    if (!stanza) return { volume: 1, muto: false }
    for (const partecipante of stanza.remoteParticipants.values()) {
      if (!partecipante.trackPublications.has(id)) continue
      const suoi = volumiRef.current.get(partecipante.identity) ?? VOLUMI_INIZIALI
      return { volume: suoi.schermo, muto: suoi.mutoSchermo }
    }
    return { volume: 1, muto: false }
  }, [])

  const impostaVolumeAudioRemoto = useCallback(
    (id: string, valore: number) => {
      const volume = Math.max(0, Math.min(1, Number.isFinite(valore) ? valore : 1))
      volumiAudioRemotiRef.current.set(id, { volume, muto: false })
      applicaAudio()
      ridisegna()
    },
    [applicaAudio, ridisegna]
  )

  const alternaMutoAudioRemoto = useCallback(
    (id: string) => {
      const attuale = statoAudioRemoto(id)
      volumiAudioRemotiRef.current.set(id, { ...attuale, muto: !attuale.muto })
      applicaAudio()
      ridisegna()
    },
    [applicaAudio, ridisegna, statoAudioRemoto]
  )

  const condividi = useCallback(
    async (
      sorgente: Sorgente | null,
      preset: PresetSchermo,
      audioSistema?: ModoAudioSistema,
      /** Solo l'audio, senza immagine: per la musica. */
      soloAudio = false,
      /** Il bitrate dell'audio condiviso. Serve solo con soloAudio. */
      bitrateAudio = 510_000,
      /** Se falso, gli altri non possono indicare punti su questa condivisione. */
      permettiInterazione = true,
      /**
       * La disposizione dei due occhi, per chi condivide da un visore.
       *
       * Non si indovina guardando il video, quindi la si dichiara qui e viaggia
       * in un attributo. Vedi `ATTRIBUTO_STEREO`.
       */
      stereo: Stereo = 'no'
    ) => {
      const stanza = stanzaRef.current
      const limiti = limitiRef.current
      if (!stanza || !limiti) return

      if (schermiRef.current.size >= limiti.streamPerPersona) {
        setErrore(
          traduciOra('The server allows {quanti} per person. Close one to open another.', { quanti: limiti.streamPerPersona })
        )
        return
      }

      // Un solo audio di sistema per persona: vedi `audioDiSistemaRef`.
      //
      // Se ce n'e' gia' uno in onda, un secondo schermo intero parte muto e
      // lo si dice; un secondo «solo audio» di uno schermo intero invece non
      // parte affatto, perche' senza audio non resterebbe niente da mandare.
      // Le finestre non c'entrano: il loro audio e' solo quello del loro
      // programma, e due finestre diverse sono due suoni diversi.
      const giaDiSistema = [...audioDiSistemaRef.current].some((id) => schermiRef.current.has(id))
      let modoAudio: ModoAudioSistema = soloAudio
        ? 'condiviso'
        : (audioSistema ?? impostazioni.audioSistema)
      let tolto = false
      if (giaDiSistema && modoAudio === 'condiviso' && sorgente?.tipo === 'schermo') {
        if (soloAudio) {
          setErrore(traduciOra('You are already sharing the sound of a whole screen. Stop that share first: two would send the same sound twice.'))
          return
        }
        modoAudio = 'niente'
        tolto = true
      }

      setErrore(null)
      try {
        // La scelta fatta nel selettore vince su quella di serie: si puo'
        // mandare l'audio di questa condivisione e non della prossima senza
        // dover cambiare le impostazioni e poi rimetterle a posto.
        // Senza immagine l'audio va chiesto comunque: Chromium non cattura
        // l'audio di una sorgente senza catturarne anche il video, e la
        // traccia video la butteremo via subito dopo.
        const stream = await catturaSchermo(sorgente, preset, modoAudio, avvisaAudioRifiutato, avvisaAudioCondiviso)

        // Dal browser la superficie la sceglie la persona nel selettore, e la
        // si conosce solo adesso: uno schermo intero col suo audio, accanto a
        // un altro, perde l'audio qui.
        const diSistema = stream.getAudioTracks().length > 0 && portaAudioDiSistema(sorgente, stream)
        if (diSistema && giaDiSistema) {
          if (soloAudio) {
            stream.getTracks().forEach((t) => t.stop())
            setErrore(traduciOra('You are already sharing the sound of a whole screen. Stop that share first: two would send the same sound twice.'))
            return
          }
          for (const traccia of stream.getAudioTracks()) {
            traccia.stop()
            stream.removeTrack(traccia)
          }
          tolto = true
        }
        if (tolto) {
          setErrore(traduciOra('This share goes out without sound: you are already sharing the sound of a whole screen, and a second one would send it twice.'))
        }
        const etichetta = sorgente?.nome ?? traduciOra('Screen {numero}', { numero: schermiRef.current.size + 1 })

        const finita = (idTraccia: string): void => {
          // Chiusa dalla barra di Windows o perche' la finestra non c'e'
          // piu': si toglie dall'elenco e si fa lo stesso rumore di quando la
          // si chiude dal pulsante, perche' per chi guarda e' successa
          // esattamente la stessa cosa.
          schermiRef.current.delete(idTraccia)
          audioDiSistemaRef.current.delete(idTraccia)
          annunciaAudioDiSistema()
          schermiSuMonitorRef.current.delete(idTraccia)
          presetSchermiRef.current.delete(idTraccia)
          senzaInterazioneRef.current.delete(idTraccia)
          if (stereoSchermiRef.current.delete(etichetta)) pubblicaStereo()
          suona('condivisioneFinita')
          ridisegna()
        }

        const pubblicato = soloAudio
          ? await pubblicaSoloAudio(stanza, stream, limiti, etichetta, bitrateAudio, finita)
          : await pubblicaSchermo(
          stanza,
          stream,
          preset,
          limiti,
          etichetta,
          (idTraccia) => {
            // Chiusa dalla barra di Windows o perche' la finestra non c'e'
            // piu': si toglie dall'elenco e si fa lo stesso rumore di quando
            // la si chiude dal pulsante, perche' per chi guarda e' successa
            // esattamente la stessa cosa.
            finita(idTraccia)
          }
        )
        schermiRef.current.set(pubblicato.id, pubblicato)
        // Dal risultato, come in `cambiaSorgenteCondivisione`: un audio
        // arrivato per una strada diversa dallo stream di partenza conta lo
        // stesso.
        if (pubblicato.audio && !tolto && portaAudioDiSistema(sorgente, stream)) {
          audioDiSistemaRef.current.add(pubblicato.id)
        }
        annunciaAudioDiSistema()
        // Serve a sapere quale voce e' spuntata nel menu, e a non riapplicare
        // una qualita' che c'e' gia'.
        presetSchermiRef.current.set(pubblicato.id, preset.id)
        // La chiave e' il nome della traccia — quello che vedono gli altri —
        // e non l'id, che loro non hanno modo di collegare a niente.
        if (stereo !== 'no' && !soloAudio) {
          stereoSchermiRef.current.set(etichetta, stereo)
          pubblicaStereo()
        }
        if (!permettiInterazione) senzaInterazioneRef.current.add(pubblicato.id)
        // Serve al puntatore: quando qualcuno indica questo riquadro, e' su
        // questo monitor che va disegnato l'alone. Le finestre singole non
        // hanno un monitor proprio — di quelle Electron non conosce la
        // posizione — e li' il cerchietto resta dentro all'app.
        schermiSuMonitorRef.current.set(
          pubblicato.id,
          sorgente?.tipo === 'schermo' ? sorgente.schermoId : null
        )
        suona('condivisioneIniziata')
        ridisegna()
      } catch (e) {
        const errore = e as Error
        // Chiudere il selettore di Chrome senza scegliere e' una risposta
        // legittima, non un guasto da mostrare in rosso.
        if (errore.name === 'NotAllowedError') return
        setErrore(traduciOra('The share did not start: {errore}', { errore: errore.message }))
      }
    },
    [annunciaAudioDiSistema, impostazioni.audioSistema, ridisegna]
  )

  const smettiDiCondividere = useCallback(
    async (id?: string) => {
      const daChiudere = id
        ? [schermiRef.current.get(id)].filter(Boolean)
        : [...schermiRef.current.values()]

      // I nomi si leggono prima di chiudere: dopo, le pubblicazioni non ci
      // sono piu' e la mappa dello stereo resterebbe con dentro condivisioni
      // finite — cioe' un attributo che dice «questa e' in 3D» di una traccia
      // che non esiste.
      const nomiChiusi = daChiudere.map((schermo) => schermo!.etichetta)

      for (const schermo of daChiudere) {
        await schermo!.chiudi().catch(() => {})
      }
      if (id) {
        schermiRef.current.delete(id)
        audioDiSistemaRef.current.delete(id)
        presetSchermiRef.current.delete(id)
        senzaInterazioneRef.current.delete(id)
        schermiSuMonitorRef.current.delete(id)
      } else {
        schermiRef.current.clear()
        audioDiSistemaRef.current.clear()
        schermiSuMonitorRef.current.clear()
      }
      annunciaAudioDiSistema()

      let toccata = false
      for (const nome of nomiChiusi) {
        if (stereoSchermiRef.current.delete(nome)) toccata = true
      }
      if (toccata) pubblicaStereo()

      if (daChiudere.length > 0) suona('condivisioneFinita')
      ridisegna()
    },
    [annunciaAudioDiSistema, pubblicaStereo, ridisegna]
  )

  const manda = useCallback((testo: string) => {
    const stanza = stanzaRef.current
    const pulito = testo.trim().slice(0, 2000)
    if (!stanza || !pulito) return

    const istante = Date.now()
    void stanza.localParticipant.publishData(
      new TextEncoder().encode(JSON.stringify({ tipo: 'chat', testo: pulito, istante })),
      { reliable: true }
    )
    setMessaggi((precedenti) => [
      ...precedenti.slice(-199),
      { id: `io-${istante}`, da: traduciOra('You'), testo: pulito, istante, mio: true }
    ])
  }, [])

  /**
   * Riascolta, abbassando il vivo mentre scorre.
   *
   * La barretta che avanza la disegna la stanza a partire da `fino`, che e'
   * l'istante in cui finira': un timer che conta all'indietro qui dentro
   * costerebbe un ridisegno ogni decimo di secondo di tutta la chiamata.
   */
  const riascolta = useCallback(() => {
    const anello = riascoltoRef.current
    if (!anello) return

    // Gia' in corso: questa pressione lo ferma e basta.
    //
    // Prima ogni pressione faceva ripartire da capo. Premuto tre volte di
    // seguito — cosa che si fa, perche' il primo secondo di riascolto sembra
    // silenzio — partivano tre riproduzioni sovrapposte, e si sentiva un coro.
    if (fermaRef.current) {
      fermaRef.current()
      fermaRef.current = null
      attenuazioneRef.current = 1
      applicaAudio()
      setRiascoltoInCorso(null)
      return
    }

    const finito = (): void => {
      fermaRef.current = null
      attenuazioneRef.current = 1
      applicaAudio()
      setRiascoltoInCorso(null)
    }

    const partito = anello.suona(impostazioni.secondiRiascolto || 30, finito)
    if (!partito) return

    attenuazioneRef.current = 0.3
    applicaAudio()
    fermaRef.current = partito.ferma
    setRiascoltoInCorso({ fino: Date.now() + partito.durata * 1000, durata: partito.durata })
  }, [applicaAudio, impostazioni.secondiRiascolto])

  const fermaRiascolto = useCallback(() => {
    fermaRef.current?.()
  }, [])

  const punta = useCallback(
    (schermo: string, x: number, y: number, tenuto = false) => {
      const stanza = stanzaRef.current
      if (!stanza) return

      const io = stanza.localParticipant

      // Un puntatore tenuto ha un id stabile — uno per persona — cosi' i
      // movimenti aggiornano quello che c'e' invece di accumularne uno nuovo a
      // ogni pixel. Il tocco invece ha l'istante, perche' due tocchi vicini
      // sono due cose distinte.
      const id = tenuto ? `${io.identity}-tenuto` : `${io.identity}-${Date.now()}`
      const carico = { tipo: 'punta', id, schermo, x, y, tenuto }

      void stanza.localParticipant.publishData(
        new TextEncoder().encode(JSON.stringify(carico)),
        // I movimenti di un puntatore tenuto sono tanti e sostituibili: se uno
        // si perde, quello dopo lo rimpiazza un centesimo di secondo dopo.
        // Chiederli affidabili li metterebbe in coda dietro a se stessi.
        { reliable: !tenuto }
      )

      // Anche a se stessi, subito: chi indica deve vedere dove ha indicato
      // senza aspettare che il pacchetto faccia il giro.
      accogliPuntatore({
        id,
        schermo,
        x,
        y,
        colore: coloreDi(io.identity),
        nome: io.name || 'tu',
        tenuto
      })
    },
    [accogliPuntatore]
  )

  /** Lascia la presa: il puntatore tenuto sparisce per tutti. */
  const lascia = useCallback(
    (schermo: string) => {
      const stanza = stanzaRef.current
      if (!stanza) return
      const id = `${stanza.localParticipant.identity}-tenuto`
      void stanza.localParticipant.publishData(
        new TextEncoder().encode(JSON.stringify({ tipo: 'lascia', id, schermo })),
        { reliable: true }
      )
      lasciaPuntatore(id, schermo)
    },
    [lasciaPuntatore]
  )

  const sbloccaAudio = useCallback(async () => {
    await stanzaRef.current?.startAudio()
    setAudioBloccato(false)
  }, [])

  // Le impostazioni che vanno portate su cose vive: il guadagno sul GainNode
  // del microfono, il volume generale sui partecipanti, i suoni sul loro
  // generatore. Sono tre effetti e non tre chiamate sparse nei gestori perche'
  // devono valere anche quando a cambiarle e' l'altra finestra — le
  // impostazioni arrivano anche da fuori, per IPC.
  useEffect(() => {
    impostaGuadagnoMicrofono(impostazioni.volumeMicrofono ?? 1)
  }, [impostazioni.volumeMicrofono])

  // La soglia dell'automute, applicata mentre si parla come il guadagno: la si
  // regola guardando il misuratore, e aspettare un rientro in stanza per
  // sentire l'effetto renderebbe la regolazione impossibile.
  useEffect(() => {
    impostaSogliaMicrofono(impostazioni.sogliaMicrofono ?? 0)
  }, [impostazioni.sogliaMicrofono])

  useEffect(() => {
    const valore = impostazioni.volumeUscita ?? 1
    generaleRef.current = valore
    setVolumeGenerale(valore)
    applicaAudio()
  }, [impostazioni.volumeUscita, applicaAudio])

  useEffect(() => {
    const vuole = impostazioni.riascolto !== false
    const stanza = stanzaRef.current
    if (!stanza || stato !== ConnectionState.Connected) return

    const secondi = impostazioni.secondiRiascolto || 30

    // Cambiare la durata durante una chiamata rifa' l'anello da capo, e quello
    // che c'era dentro se ne va. E' l'unica strada onesta: un anello si alloca
    // una volta sola, e allungarlo vorrebbe dire ricopiare i campioni vecchi in
    // un ordine che dipende da dove era arrivato a scrivere. Chi sposta questa
    // manopola sta decidendo per le prossime frasi, non per quelle appena dette.
    const daRifare = !!riascoltoRef.current && riascoltoRef.current.secondi !== secondi

    if (vuole && (!riascoltoRef.current || daRifare)) {
      riascoltoRef.current?.chiudi()
      riascoltoRef.current = creaRiascolto(secondi)
      setRiascoltoAttivo(true)
      stanza.remoteParticipants.forEach((partecipante) => {
        const traccia = partecipante.getTrackPublication(Track.Source.Microphone)?.track
          ?.mediaStreamTrack
        if (traccia) riascoltoRef.current?.aggiungi(partecipante.identity, traccia)
      })
      aggiungiLaMiaVoce(stanza, riascoltoRef.current)
    } else if (!vuole && riascoltoRef.current) {
      spegniRiascolto()
    }
  }, [impostazioni.riascolto, impostazioni.secondiRiascolto, stato])

  useEffect(() => {
    configuraSuoni({
      acceso: impostazioni.suoni !== false,
      volume: impostazioni.volumeSuoni ?? 0.6
    })
  }, [impostazioni.suoni, impostazioni.volumeSuoni])

  /*
   * La taratura della voce, messa dove la legge chi disegna le bocche.
   *
   * Sta qui e non nel banco di prova perche' questo hook e' montato sempre —
   * anche fuori da una chiamata — mentre quella pagina si apre una volta ogni
   * tanto. Chi tara e poi chiude le impostazioni deve trovarsela addosso
   * comunque.
   */
  useEffect(() => {
    impostaSuoni(impostazioni.vociTarate ?? null)
  }, [impostazioni.vociTarate])

  // -- La vista ---------------------------------------------------------------

  const { riquadri, persone, schermiAttivi, audioCondivisi, audioRemoti } = useMemo(() => {
    const stanza = stanzaRef.current
    if (!stanza || stato === ConnectionState.Disconnected) {
      return {
        riquadri: [] as Riquadro[],
        persone: [] as Persona[],
        schermiAttivi: [],
        audioCondivisi: [] as AudioCondiviso[],
        audioRemoti: [] as AudioRemoto[]
      }
    }

    const riquadri: Riquadro[] = []
    const persone: Persona[] = []

    riquadri.push(
      ...riquadriDi(
        stanza.localParticipant,
        true,
        cheParla,
        sordina,
        impostazioni.aspettoSenzaCamera ?? 'immagine',
        stereoSchermiRef.current
      )
    )
    persone.push(personaDa(stanza.localParticipant, true, cheParla, sordina))

    stanza.remoteParticipants.forEach((p) => {
      riquadri.push(...riquadriDi(p, false, cheParla))
      persone.push(personaDa(p, false, cheParla))
    })

    // Gli schermi davanti alle persone: se qualcuno sta mostrando qualcosa, e'
    // quella la cosa da guardare. Poi in ordine di nome — e non di chi parla,
    // che rimescolerebbe la griglia a ogni frase.
    riquadri.sort((a, b) => {
      if (a.tipo !== b.tipo) return a.tipo === 'schermo' ? -1 : 1
      return a.nome.localeCompare(b.nome, 'it')
    })
    persone.sort((a, b) => {
      if (a.locale !== b.locale) return a.locale ? -1 : 1
      return a.nome.localeCompare(b.nome, 'it')
    })

    const schermiAttivi = [...schermiRef.current.entries()]
      .filter(([, s]) => s.tipo === 'video')
      .map(([id, s]) => ({ id, etichetta: s.etichetta }))

    const audioCondivisi = [...schermiRef.current.entries()]
      .filter(([, s]) => s.tipo === 'solo-audio')
      .map(([id, s]) => ({
        id,
        etichetta: s.etichetta,
        volume: s.volume,
        muto: s.muto,
        attivo: !s.muto && s.volume > 0
      }))

    const audioRemoti: AudioRemoto[] = []
    stanza.remoteParticipants.forEach((partecipante) => {
      const suoi = volumiRef.current.get(partecipante.identity) ?? VOLUMI_INIZIALI
      partecipante.trackPublications.forEach((pubblicazione) => {
        if (pubblicazione.source !== Track.Source.ScreenShareAudio) return
        const etichetta = etichettaSoloAudio(pubblicazione.trackName || '')
        // L'audio che accompagna un riquadro video resta regolato dal menu di
        // quel riquadro; nel popup a onde entrano soltanto gli standalone.
        if (etichetta === null) return
        const esplicito = volumiAudioRemotiRef.current.get(pubblicazione.trackSid)
        audioRemoti.push({
          ascoltato: !nonAscoltateRef.current.has(pubblicazione.trackSid),
          id: pubblicazione.trackSid,
          identita: partecipante.identity,
          nome: partecipante.name || partecipante.identity,
          etichetta: etichetta || traduciOra('Audio from {nome}', { nome: partecipante.name || partecipante.identity }),
          volume: esplicito?.volume ?? suoi.schermo,
          muto: esplicito?.muto ?? suoi.mutoSchermo
        })
      })
    })
    audioRemoti.sort((a, b) =>
      `${a.nome}:${a.etichetta}`.localeCompare(`${b.nome}:${b.etichetta}`, 'it')
    )

    return { riquadri, persone, schermiAttivi, audioCondivisi, audioRemoti }
    // `giro` non si usa nel corpo: e' li' per far ricalcolare quando la stanza
    // cambia sotto, cosa che React da solo non puo' vedere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giro, stato, cheParla, sordina])

  /**
   * Chi ha il microfono spento adesso, per identita'.
   *
   * La colonna dei canali riceve le presenze dal server, che le ricava da una
   * fotografia della SFU: giusta quando viene scattata, ferma da li' in poi.
   * Per il canale in cui si e' dentro il dato vero ce l'abbiamo qui, e va
   * usato quello - altrimenti il simbolo del muto resta appeso addosso alla
   * persona sbagliata finche' qualcuno non entra o non esce.
   */
  const microfoniSpenti = useMemo(
    () => new Set(persone.filter((p) => !p.microfonoAcceso).map((p) => p.identita)),
    [persone]
  )

  /**
   * Chi ha la sordina adesso, per identita'.
   *
   * Come i microfoni spenti, e per lo stesso motivo: la colonna dei canali va
   * disegnata anche mentre si legge tutt'altro, e li' l'unica sorgente viva e'
   * questa. Le presenze del server non portano la sordina — e non potrebbero:
   * e' una scelta che sta sul computer di chi la fa, e arriva qui soltanto
   * perche' la si dice.
   */
  const sordine = useMemo(
    () => new Set(persone.filter((p) => p.sordina).map((p) => p.identita)),
    [persone]
  )

  const stanza = stanzaRef.current

  return {
    stanza,
    stato,
    errore,
    motivoUscita,
    riquadri,
    persone,
    messaggi,
    parlanti: cheParla,
    livelloVoce,
    boccaVoce,
    applausoVoce,
    applaudi,
    // Nel sussurro il pulsante comanda la stanzetta (vedi `alternaMicrofono`),
    // e deve mostrare quella: altrimenti resterebbe spento mentre si parla.
    microfonoAcceso: sussurroAttivo.current
      ? voceNelSussurro.current && !sordina
      : !!stanza && microfonoInOnda(stanza),
    microfonoVoluto: sussurroAttivo.current ? voceNelSussurro.current : microfonoVoluto.current,
    condivideAudioDiSistema: [...audioDiSistemaRef.current].some((id) => schermiRef.current.has(id)),
    cameraAccesa: !!stanza?.localParticipant.isCameraEnabled,
    sordina,
    volumeGenerale,
    schermiAttivi,
    // Erano gia' scritte, gia' dichiarate nell'interfaccia e gia' calcolate:
    // mancava solo che uscissero di qui. Senza queste righe restavano codice
    // morto, e il controllo dei tipi lo diceva.
    audioCondivisi,
    audioRemoti,
    cambiaSorgenteCondivisione,
    impostaVolumeAudioCondiviso,
    alternaMutoAudioCondiviso,
    impostaVolumeAudioRemoto,
    alternaMutoAudioRemoto,
    microfoniSpenti,
    sordine,
    latenza,
    applicaQualita,
    cambiaQualitaCondivisione,
    presetDiCondivisione,
    audioBloccato,
    sbloccaAudio,
    riascoltoAttivo,
    riascoltoInCorso,
    riascolta,
    fermaRiascolto,
    puntatori,
    punta,
    lascia,
    guarda,
    nonGuardare,
    /** Quante condivisioni altrui si stanno ricevendo adesso, su due. */
    quanteGuardate,
    entra,
    esci,
    alternaMicrofono,
    impostaMicrofono,
    sussurroInCorso,
    ascoltaAnche,
    alternaCamera,
    alternaSordina,
    condividi,
    smettiDiCondividere,
    manda,
    impostaVolumeGenerale,
    volumiDi,
    impostaVolume,
    alternaMuto
  }
}
