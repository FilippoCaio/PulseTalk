import { configuraAnalizzatoreVoce } from './spettroVoce'
import {
  LocalAudioTrack,
  LocalVideoTrack,
  Track,
  type AudioCaptureOptions,
  type LocalTrackPublication,
  type Room,
  type TrackPublishOptions,
  type VideoCodec
} from 'livekit-client'
// La forma delle labbra si calcola con lo stesso conto per tutti: quello di
// la' e' l'unico posto in cui e' scritto, e questa e' la sola voce che non ci
// passa mai attraverso — la propria.
import { PASSO_BOCCA_MS, SOGLIA_BOCCA, boccaDaSpettro } from './vociAttive'
import { BOCCA_ZITTA, type Bocca } from './bocche'
import {
  entroILimiti,
  entroILimitiAudio,
  entroILimitiCamera,
  PROFILI_AUDIO,
  PROFILO_AUDIO_CONDIVISO,
  type Degradazione,
  type Limiti,
  type ModoAudio,
  type PresetCamera,
  type PresetSchermo
} from '@shared/qualita'
import type { ModoAudioSistema, Sorgente } from '@shared/tipi'
import { ponte } from '../ponte'
import { catturaAudioDiProcesso } from './audioProcesso'
import { apriMicrofonoScelto, idDaAprire } from './usaDispositivi'
import { catturaSchermoAndroid } from './android'
import { frase } from './usaLingua'

/**
 * Dove i tetti vengono tolti davvero.
 *
 * Tutto il resto del programma — il server, le stanze, i gettoni — serve a
 * portare due persone dentro la stessa chiamata. Quello che si vedono e' deciso
 * qui, in quattro decisioni che valgono piu' di qualunque numero:
 *
 *   1. `contentHint = 'text'`     dice al codificatore di tenere i bordi netti
 *                                 invece di ammorbidire per risparmiare bit.
 *   2. `degradationPreference`    dice cosa sacrificare quando non si arriva:
 *                                 i fotogrammi, o la risoluzione.
 *   3. niente simulcast           sullo schermo, dove le copie a bassa
 *                                 risoluzione mangiano meta' banda per niente.
 *   4. i parametri riscritti      dopo la pubblicazione, perche' e' l'unico
 *      sul sender                 punto in cui nessuna libreria puo' piu'
 *                                 abbassare quello che abbiamo chiesto.
 *
 * La quarta e' quella che tiene. Le prime tre passano da livekit-client, che
 * ha le sue idee su cosa sia ragionevole; l'ultima parla direttamente a WebRTC.
 */

function codecPerWebRtc(codec: string): VideoCodec {
  return codec as VideoCodec
}

/**
 * `nitidezza` -> 'maintain-resolution'.
 *
 * E' l'impostazione che separa uno schermo condiviso leggibile da una macchia
 * colorata. Con 'maintain-framerate' — il default di Chrome — appena la banda
 * stringe la risoluzione crolla, e il testo sparisce per primo perche' e' fatto
 * di dettagli sottili. Con 'maintain-resolution' cadono i fotogrammi: il
 * puntatore si muove a scatti, ma il codice resta leggibile.
 */
function preferenza(degradazione: Degradazione): RTCDegradationPreference {
  if (degradazione === 'nitidezza') return 'maintain-resolution'
  if (degradazione === 'fluidita') return 'maintain-framerate'
  return 'balanced'
}

/**
 * Riscrive i parametri del mittente dopo la pubblicazione.
 *
 * Serve perche' fra quello che si chiede e quello che parte c'e' di mezzo
 * livekit-client, che applica i suoi massimi, e Chrome, che applica i suoi.
 * `setParameters` e' l'ultimo anello: quello che si scrive qui e' quello che il
 * codificatore riceve.
 *
 * In particolare `scaleResolutionDownBy = 1` toglie qualunque riduzione che
 * qualcuno abbia deciso per noi, ed e' il motivo per cui uno schermo 4K arriva
 * davvero a 4K invece che al 1080p che sembrava ragionevole a qualche libreria.
 */
export async function forzaParametri(
  traccia: LocalVideoTrack,
  opzioni: { bitrate: number; fps: number; degradazione: Degradazione }
): Promise<void> {
  const mittente = traccia.sender
  if (!mittente) return

  const parametri = mittente.getParameters()
  parametri.degradationPreference = preferenza(opzioni.degradazione)

  // `encodings` puo' essere vuoto per un istante subito dopo la pubblicazione:
  // in quel caso non c'e' niente da riscrivere e si riprova al giro dopo.
  if (!parametri.encodings?.length) return

  for (const codifica of parametri.encodings) {
    codifica.active = true
    codifica.maxBitrate = opzioni.bitrate
    codifica.maxFramerate = opzioni.fps
    codifica.scaleResolutionDownBy = 1
  }

  try {
    await mittente.setParameters(parametri)
  } catch {
    // Chrome rifiuta i cambiamenti strutturali (aggiungere o togliere layer),
    // non questi. Se succede lo stesso, la pubblicazione resta valida con i
    // valori che livekit-client aveva gia' messo: peggiore, non rotta.
  }
}

// -- Schermo ------------------------------------------------------------------

/**
 * Chiede a Chromium i pixel dello schermo.
 *
 * Dentro Electron la sorgente e' gia' stata scelta nel nostro selettore, e
 * `preparaCattura` l'ha appena detta al processo principale: qui si chiede e
 * basta. Nel browser questa chiamata fa comparire la finestra di Chrome, ed e'
 * giusto cosi' — nel web la scelta di cosa mostrare non deve mai essere di
 * chi guarda.
 */
export async function catturaSchermo(
  sorgente: Sorgente | null,
  preset: PresetSchermo,
  audioSistema: ModoAudioSistema
): Promise<MediaStream> {
  // Una scheda di acquisizione o una camera non passano da desktopCapturer:
  // si aprono come un microfono, con il loro id. L'audio di sistema qui non
  // c'entra — se il dispositivo ha un suo audio arriva insieme.
  if (sorgente?.tipo === 'dispositivo') {
    return navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: { exact: sorgente.id },
        frameRate: { ideal: preset.fps, max: preset.fps },
        ...(preset.altezza > 0 ? { height: { max: preset.altezza } } : {})
      },
      audio: false
    })
  }

  /**
   * L'audio lo prende il processo, non le casse.
   *
   * La differenza non e' un dettaglio: il loopback di Chromium prende tutto
   * cio' che esce dall'uscita predefinita di Windows - quindi anche PulseTalk,
   * quindi le voci di chi e' in chiamata - e condividendo *una finestra*
   * prende lo stesso tutto il computer. La cattura per processo prende
   * l'applicazione scelta e nient'altro, oppure, per uno schermo intero, tutto
   * tranne noi. Vedi `lib/audioProcesso.ts`.
   *
   * Non vale per «Solo a loro»: li' il suono deve restare muto sul computer di
   * chi condivide, e a farlo e' `loopbackWithMute`, che e' di Chromium.
   * Catturare il processo lo lascerebbe suonare dalle casse come se niente
   * fosse, cioe' farebbe una cosa diversa da quella scritta nel menu.
   */
  const audioDalProcesso =
    ponte.elettrone && !!sorgente && audioSistema === 'condiviso' && ponte.audioPerApplicazione

  if (ponte.elettrone && sorgente) {
    // Chiedere anche il loopback vorrebbe dire mandare due volte lo stesso
    // suono, la seconda con dentro tutta la chiamata.
    await ponte.preparaCattura({
      sorgenteId: sorgente.id,
      audioSistema: audioDalProcesso ? 'niente' : audioSistema
    })
  }

  const vincoliVideo: MediaTrackConstraints = {
    frameRate: { ideal: preset.fps, max: preset.fps }
  }

  // Altezza 0 significa "nativa": non si scrive nessun vincolo, cosi' Chrome
  // consegna i pixel veri dello schermo. Metterci un massimo alto sarebbe
  // uguale in teoria, e in pratica su qualche driver fa scattare una scalatura
  // che non serviva a niente.
  if (preset.altezza > 0) {
    vincoliVideo.height = { max: preset.altezza }
    vincoliVideo.width = { max: Math.ceil((preset.altezza * 16) / 9) }
  }

  // L'audio del processo parte insieme al video, non dopo: l'eseguibile, il
  // servizio audio di Windows e la cattura dello schermo sono tre attese
  // indipendenti, e metterle in fila allungava di qualche decimo proprio il
  // momento in cui chi condivide guarda lo schermo e aspetta.
  const audioInArrivo =
    audioDalProcesso && sorgente ? catturaAudioDiProcesso(sorgente.id) : null

  let stream: MediaStream
  try {
    if (ponte.android) {
      const latoMassimo = preset.altezza > 0 ? Math.round((preset.altezza * 16) / 9) : 1600
      stream = await catturaSchermoAndroid(latoMassimo, preset.fps, preset.indizio)
    } else if (typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      throw new Error(frase('Screen sharing is not available in this browser.'))
    } else {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: vincoliVideo,
        // Nel browser questo diventa la spunta "condividi l'audio"; dentro
        // Electron e' il loopback di Windows, gia' deciso da preparaCattura.
        audio:
          audioSistema === 'niente' || audioDalProcesso
            ? false
            : vincoliAudioCondiviso(audioSistema)
      })
    }
  } catch (errore) {
    // Senza video la condivisione non c'e', e l'audio partito in parallelo
    // non deve restare acceso a registrare qualcuno per niente.
    void audioInArrivo?.then((esito) => ('audio' in esito ? esito.audio.chiudi() : undefined))
    throw errore
  }

  const video = stream.getVideoTracks()[0]
  if (video) {
    // La riga piu' economica di tutto il programma, e una delle piu' efficaci.
    video.contentHint = preset.indizio
  }

  if (audioInArrivo) {
    const esito = await audioInArrivo
    if ('audio' in esito) {
      stream.addTrack(esito.audio.traccia)
    } else {
      // Si condivide lo stesso, senza suono. Ricadere adesso sul loopback non
      // si puo' - `getDisplayMedia` e' gia' passata e l'audio non si aggiunge
      // dopo - e mandare le voci della chiamata dentro alla condivisione
      // sarebbe comunque il male peggiore. Resta scritto in `audio.log`.
      ponte.diagnosticaAudio(`cattura per processo non riuscita: ${esito.errore}`)
    }
  }

  for (const audio of stream.getAudioTracks()) preparaTracciaAudioCondivisa(audio)

  return stream
}

/**
 * I vincoli dell'audio di una condivisione, scritti per esteso.
 *
 * Prima qui c'era un booleano nudo — `audio: true` — e cio' che arrivava lo
 * decideva Chromium con i suoi valori di serie, che sono quelli di un
 * microfono perche' e' per un microfono che quelle tre lavorazioni sono state
 * inventate.
 *
 * La cancellazione dell'eco e' la peggiore delle tre, e non di poco. Su un
 * loopback fa esattamente il suo mestiere: sottrae dal segnale catturato cio'
 * che sta uscendo dalle casse. Solo che su un loopback quello che esce dalle
 * casse *e'* il segnale catturato, quindi sottrae il suono da se stesso — e chi
 * ascolta dall'altra parte sente una musica che va e viene, si sfarfalla, e
 * sparisce del tutto nei passaggi piu' pieni. Sembra un problema di rete, e non
 * lo e'.
 *
 * Le altre due fanno danni piu' silenziosi: la soppressione del rumore scambia
 * un piatto o un riverbero per rumore e lo cancella, il guadagno automatico
 * insegue la dinamica e appiattisce i crescendo.
 *
 * Nessun vincolo sulla frequenza di campionamento, e non e' una dimenticanza:
 * chiederne una qualunque — anche 48 kHz, anche "la piu' comune" — obbliga
 * Chromium a ricampionare quando la sorgente ne dichiara un'altra. Senza
 * vincolo arriva quella nativa, che e' la sola che non costa niente; da li' la
 * legge `creaCatenaAudioCondiviso` da `getSettings()` e ci apre l'AudioContext
 * sopra, cosi' nemmeno noi ne aggiungiamo uno.
 */
function vincoliAudioCondiviso(audioSistema: ModoAudioSistema): MediaTrackConstraints {
  return {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    // Ideale e non esatto: una scheda audio mono esiste, e su quella un
    // `exact: 2` farebbe fallire tutta la cattura — video compreso — invece di
    // consegnare l'unico canale che c'e'.
    channelCount: { ideal: 2 },
    // Nel browser e' cosi' che si chiede "mandalo agli altri senza farlo
    // suonare anche qui". Dentro Electron la stessa scelta l'ha gia' fatta
    // `preparaCattura` scegliendo fra `loopback` e `loopbackWithMute`, e
    // questo vincolo viene ignorato senza far danni.
    suppressLocalAudioPlayback: audioSistema === 'soloRemoto'
  } as MediaTrackConstraints
}

/**
 * Quel poco che si puo' dire a una traccia audio gia' catturata.
 *
 * `contentHint` non e' un sinonimo dei vincoli qui sopra: quelli dicono come
 * catturare, questo dice al codificatore Opus come trattare cio' che gli
 * arriva. `music` gli toglie le scorciatoie pensate per il parlato — che sotto
 * a una chitarra si sentono tutte.
 */
function preparaTracciaAudioCondivisa(traccia: MediaStreamTrack): void {
  traccia.contentHint = 'music'
}

export interface SchermoPubblicato {
  /**
   * Come questa condivisione si chiama per tutti gli altri.
   *
   * E' il trackSid del video, o quello dell'audio quando video non ce n'e'.
   * Esiste come campo suo perche' con la condivisione di solo audio nessuno
   * puo' piu' scrivere `pubblicato.video.trackSid` e sperare che ci sia.
   */
  id: string
  /** Distingue i riquadri video dalle tracce che vivono nel menu audio. */
  tipo: 'video' | 'solo-audio'
  /** Manca nelle condivisioni di solo audio. */
  video: LocalTrackPublication | null
  audio: LocalTrackPublication | null
  /** Il nome da mostrare: la finestra, o cio' che si sta suonando. */
  etichetta: string
  /** Volume trasmesso. Ha effetto sulle condivisioni di solo audio. */
  volume: number
  /** Vero quando una condivisione di solo audio sta inviando silenzio. */
  muto: boolean
  /** Regola la singola traccia senza ripubblicarla. */
  impostaVolume: (volume: number) => void
  /** Zittisce o riaccende la singola traccia senza spegnerla. */
  impostaMuto: (muto: boolean) => void
  /**
   * Scambia cio' che viene catturato conservando la publication LiveKit.
   *
   * Il trackSid video (o audio, per una condivisione solo-audio) non cambia:
   * chi guarda resta agganciato allo stesso riquadro/elemento audio.
   */
  cambiaSorgente: (
    stream: MediaStream,
    preset: PresetSchermo,
    limiti: Limiti,
    etichetta?: string
  ) => Promise<void>
  /** Ferma la cattura e toglie le tracce dalla stanza. */
  chiudi: () => Promise<void>
}

interface CatenaAudioCondiviso {
  ingresso: MediaStreamTrack
  uscita: MediaStreamTrack
  contesto: AudioContext
  guadagno: GainNode
  chiudi: () => Promise<void>
}

/** Metadato leggero nel nome LiveKit: distingue l'audio standalone da quello di un video. */
export const PREFISSO_SOLO_AUDIO = 'pulsetalk:solo-audio:'

/**
 * Il suffisso che lega una traccia audio al video della stessa condivisione.
 *
 * LiveKit non lega fra loro due tracce dello stesso partecipante: le pubblica
 * e basta. La cosa che le tiene insieme e' il nome, che scegliamo noi —
 * "Finestra" e "Finestra (audio)" — e questo e' l'unico posto in cui quella
 * convenzione e' scritta. Chi deve risalire dall'audio al suo video passa da
 * `nomeDelVideoDi`, non riscrive la regola.
 */
export const SUFFISSO_AUDIO_DI_VIDEO = ' (audio)'

/** Il nome che l'audio di questa condivisione avra' sulla SFU. */
export function nomeAudioDi(nomeVideo: string): string {
  return `${nomeVideo}${SUFFISSO_AUDIO_DI_VIDEO}`
}

/**
 * Da "Finestra (audio)" a "Finestra". Nullo se questa traccia non e' l'audio
 * di nessun video — cioe' se e' una condivisione di solo audio.
 */
export function nomeDelVideoDi(nomeTraccia: string): string | null {
  return nomeTraccia.endsWith(SUFFISSO_AUDIO_DI_VIDEO)
    ? nomeTraccia.slice(0, -SUFFISSO_AUDIO_DI_VIDEO.length)
    : null
}

export function etichettaSoloAudio(nomeTraccia: string): string | null {
  if (nomeTraccia.startsWith(PREFISSO_SOLO_AUDIO)) {
    return nomeTraccia.slice(PREFISSO_SOLO_AUDIO.length)
  }
  // Compatibilita' con le versioni che gia' pubblicavano audio standalone ma
  // non avevano ancora il prefisso. L'audio di un video nasce invece sempre
  // con il suffisso " (audio)".
  return nomeDelVideoDi(nomeTraccia) === null ? nomeTraccia : null
}

function limitaVolume(volume: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1))
}

/**
 * Come si pubblica l'audio di una condivisione, in un posto solo.
 *
 * Le due strade — lo schermo con il suo audio e la condivisione di solo audio —
 * sono lo stesso caso con e senza immagine, e finche' le opzioni stavano
 * scritte due volte potevano divergere: e' successo, ed e' il genere di cosa
 * che si scopre mesi dopo perche' "la musica si sente peggio quando condivido
 * anche lo schermo" non e' una frase che porta a un file.
 *
 * Il profilo e' `PROFILO_AUDIO_CONDIVISO` e non ha niente a che vedere con
 * `modoAudio`, che descrive il microfono di chi condivide.
 */
function opzioniAudioCondiviso(
  nome: string,
  limiti: Limiti,
  tetto = PROFILO_AUDIO_CONDIVISO.bitrate
): TrackPublishOptions {
  const profilo = entroILimitiAudio(PROFILO_AUDIO_CONDIVISO, limiti)
  return {
    source: Track.Source.ScreenShareAudio,
    name: nome,
    audioPreset: { maxBitrate: Math.min(profilo.bitrate, tetto) },
    forceStereo: profilo.stereo,
    // DTX taglia i silenzi: su una voce fa risparmiare, su una traccia
    // musicale mangia le code delle note e i passaggi in dissolvenza.
    dtx: profilo.silenzioCompresso,
    red: false
  }
}

/**
 * Un GainNode fra la cattura e LiveKit permette di regolare una sola
 * condivisione, mentre `participant.setVolume` riguarda cio' che si riceve.
 * La rampa breve evita il click elettrico prodotto da un salto secco a zero.
 *
 * Un nodo e uno solo, e resti uno solo. Qui dentro non entrano filtri,
 * compressori, ne' niente che venga letto da `PROFILI_AUDIO`: quei profili
 * riguardano il microfono, e una catena che li leggesse anche solo per sbaglio
 * farebbe cambiare la condivisione a chi tocca un'impostazione del microfono.
 * Il ricampionamento non lo aggiungiamo noi — il contesto nasce alla frequenza
 * che la sorgente dichiara.
 */
async function creaCatenaAudioCondiviso(ingresso: MediaStreamTrack): Promise<CatenaAudioCondiviso> {
  const impostazioni = ingresso.getSettings()
  const contesto = new AudioContext({
    latencyHint: 'interactive',
    ...(impostazioni.sampleRate ? { sampleRate: impostazioni.sampleRate } : {})
  })
  const sorgente = contesto.createMediaStreamSource(new MediaStream([ingresso]))
  const guadagno = contesto.createGain()
  const destinazione = contesto.createMediaStreamDestination()
  sorgente.connect(guadagno)
  guadagno.connect(destinazione)
  await contesto.resume().catch(() => {})

  const uscita = destinazione.stream.getAudioTracks()[0]
  if (!uscita) {
    sorgente.disconnect()
    guadagno.disconnect()
    await contesto.close().catch(() => {})
    throw new Error(frase('I could not prepare the audio for the share.'))
  }

  let chiusa = false
  return {
    ingresso,
    uscita,
    contesto,
    guadagno,
    chiudi: async () => {
      if (chiusa) return
      chiusa = true
      sorgente.disconnect()
      guadagno.disconnect()
      uscita.stop()
      ingresso.stop()
      await contesto.close().catch(() => {})
    }
  }
}

/**
 * Condivide SOLO l'audio di una sorgente, senza immagine.
 *
 * Serve per la musica, ed e' il caso in cui il video non e' un di piu' ma un
 * danno: trenta megabit al secondo per mostrare la finestra ferma di un
 * lettore multimediale, mentre quello che conta sono i 510 kbit dell'audio.
 * Senza video la banda va tutta dove serve, e dall'altra parte non compare un
 * riquadro da guardare che non ha niente da mostrare.
 *
 * La cattura resta quella di sempre — Chromium non sa catturare l'audio di una
 * finestra senza catturarne anche l'immagine — ma la traccia video viene
 * fermata subito e non pubblicata mai.
 */
export async function pubblicaSoloAudio(
  stanza: Room,
  stream: MediaStream,
  limiti: Limiti,
  etichetta: string,
  bitrate: number,
  quandoFinisce?: (idTraccia: string) => void
): Promise<SchermoPubblicato> {
  const tracceAudio = stream.getAudioTracks()

  // Il video si ferma subito: non pubblicarlo basterebbe a non farlo viaggiare,
  // ma lasciarlo vivo terrebbe accesa la cattura dello schermo, con la sua
  // cornice gialla e il suo costo, per niente.
  for (const t of stream.getVideoTracks()) t.stop()

  if (!tracceAudio.length) {
    throw new Error(
      frase('This source gives no audio. On Windows the audio comes from a whole screen, or from a window by ticking "Share audio" in the picker.'
      )
    )
  }

  let catena = await creaCatenaAudioCondiviso(tracceAudio[0])
  const traccia = new LocalAudioTrack(catena.uscita, undefined, false, catena.contesto)
  const audio = await stanza.localParticipant.publishTrack(
    traccia,
    // Il bitrate scelto nel selettore e' un tetto in piu' sopra al profilo, non
    // un profilo diverso: chi condivide un podcast puo' spendere meno banda,
    // ma stereo e senza compressione dei silenzi restano com'erano.
    opzioniAudioCondiviso(`${PREFISSO_SOLO_AUDIO}${etichetta}`, limiti, bitrate)
  )

  let chiuso = false
  let tracciaAscoltata: MediaStreamTrack | null = null
  const terminata = (): void => {
    if (chiuso || tracciaAscoltata !== catena.ingresso) return
    void chiudi()
    quandoFinisce?.(audio.trackSid)
  }
  const ascoltaFine = (traccia: MediaStreamTrack): void => {
    tracciaAscoltata?.removeEventListener('ended', terminata)
    tracciaAscoltata = traccia
    traccia.addEventListener('ended', terminata, { once: true })
  }

  let volume = 1
  let muto = false
  const applicaVolume = (): void => {
    const prossimo = muto ? 0 : volume
    catena.guadagno.gain.setTargetAtTime(prossimo, catena.contesto.currentTime, 0.035)
  }

  const chiudi = async (): Promise<void> => {
    if (chiuso) return
    chiuso = true
    tracciaAscoltata?.removeEventListener('ended', terminata)
    tracciaAscoltata = null
    await stanza.localParticipant.unpublishTrack(traccia, true).catch(() => {})
    await catena.chiudi()
    for (const t of stream.getTracks()) t.stop()
  }

  const pubblicato: SchermoPubblicato = {
    id: audio.trackSid,
    tipo: 'solo-audio',
    video: null,
    audio,
    etichetta,
    volume,
    muto,
    impostaVolume: (valore) => {
      volume = limitaVolume(valore)
      pubblicato.volume = volume
      applicaVolume()
    },
    impostaMuto: (valore) => {
      muto = valore
      pubblicato.muto = muto
      applicaVolume()
    },
    cambiaSorgente: async (nuovoStream, _preset, _limiti, nuovaEtichetta) => {
      if (chiuso) {
        for (const t of nuovoStream.getTracks()) t.stop()
        throw new Error(frase('This share has already ended.'))
      }

      // Chromium consegna comunque il video: per una traccia audio non deve
      // mai arrivare ne' a LiveKit ne' al contatore delle condivisioni video.
      for (const t of nuovoStream.getVideoTracks()) t.stop()
      const nuovoIngresso = nuovoStream.getAudioTracks()[0]
      if (!nuovoIngresso) {
        for (const t of nuovoStream.getTracks()) t.stop()
        throw new Error(frase('The new source gives no audio.'))
      }

      const nuovaCatena = await creaCatenaAudioCondiviso(nuovoIngresso)
      tracciaAscoltata?.removeEventListener('ended', terminata)
      try {
        await traccia.replaceTrack(nuovaCatena.uscita, { userProvidedTrack: false })
      } catch (errore) {
        await nuovaCatena.chiudi()
        ascoltaFine(catena.ingresso)
        throw errore
      }

      const vecchiaCatena = catena
      catena = nuovaCatena
      applicaVolume()
      ascoltaFine(catena.ingresso)
      await vecchiaCatena.chiudi()
      for (const t of nuovoStream.getTracks()) {
        if (t !== catena.ingresso) t.stop()
      }
      if (nuovaEtichetta) {
        pubblicato.etichetta = nuovaEtichetta
      }
    },
    chiudi
  }

  ascoltaFine(catena.ingresso)
  return pubblicato
}

/**
 * Cambia la qualita' di una condivisione **gia' accesa**, senza spegnerla.
 *
 * Bitrate, fotogrammi e preferenza di degradazione si riscrivono direttamente
 * sul mittente WebRTC: non serve ripubblicare, quindi chi sta guardando non
 * vede il buco nero di un secondo che una ripubblicazione costerebbe. E' anche
 * il motivo per cui questa strada esiste invece di "chiudi e riapri": chi
 * condivide una partita o una compilazione non puo' permettersi di sparire per
 * alzare il bitrate.
 *
 * Quello che NON si puo' cambiare cosi' e' il codec e la sorgente: per quelli
 * la traccia va rifatta, e chi chiama deve saperlo.
 */
export async function cambiaQualitaSchermo(
  pubblicato: SchermoPubblicato,
  presetGrezzo: PresetSchermo,
  limiti: Limiti
): Promise<void> {
  const preset = entroILimiti(presetGrezzo, limiti)
  // Su una condivisione di solo audio non c e niente da riqualificare.
  const traccia = pubblicato.video?.track as LocalVideoTrack | undefined
  if (!traccia) return

  await forzaParametri(traccia, {
    bitrate: preset.bitrate,
    fps: preset.fps,
    degradazione: preset.degradazione
  })
}

export async function pubblicaSchermo(
  stanza: Room,
  stream: MediaStream,
  presetGrezzo: PresetSchermo,
  limiti: Limiti,
  etichetta: string,
  /**
   * Chiamata quando la condivisione finisce **da sola**: la finestra viene
   * chiusa, o si preme "Interrompi condivisione" nella barra di Windows.
   *
   * Senza questo avviso la traccia spariva davvero ma la sessione continuava
   * a contare quello schermo fra i suoi: restava il pulsante rosso per
   * chiudere una cosa gia' chiusa, e non lo si poteva nemmeno premere due
   * volte per farlo sparire.
   */
  quandoFinisce?: (idTraccia: string) => void
): Promise<SchermoPubblicato> {
  const preset = entroILimiti(presetGrezzo, limiti)

  const mediaVideo = stream.getVideoTracks()[0]
  if (!mediaVideo) throw new Error(frase('The capture returned no video.'))

  const traccia = new LocalVideoTrack(mediaVideo, undefined, false)

  const video = await stanza.localParticipant.publishTrack(traccia, {
    source: Track.Source.ScreenShare,
    // Il nome distingue il primo schermo dal secondo. LiveKit lascia
    // pubblicare piu' tracce con la stessa sorgente; senza un nome, dall'altra
    // parte sarebbero due riquadri identici senza modo di dire quale sia quale.
    name: etichetta,
    videoCodec: codecPerWebRtc(preset.codec),
    videoEncoding: {
      maxBitrate: preset.bitrate,
      maxFramerate: preset.fps,
      priority: 'high'
    },
    // Niente simulcast sullo schermo. LiveKit lo accenderebbe da solo, e
    // produrrebbe due copie ridotte che costano meta' della banda e che
    // nessuno guarda: chi condivide uno schermo lo condivide per farlo leggere.
    simulcast: false,
    // Per VP9 e AV1 restano i livelli temporali, che invece servono: chi ha la
    // linea lenta riceve meno fotogrammi, non meno pixel.
    scalabilityMode: preset.codec === 'vp9' || preset.codec === 'av1' ? 'L1T3' : undefined,
    degradationPreference: preferenza(preset.degradazione),
    // Un secondo codec di scorta raddoppia il lavoro del codificatore per
    // servire i browser vecchi. Qui i client li scegliamo noi.
    backupCodec: false
  })

  await forzaParametri(traccia, {
    bitrate: preset.bitrate,
    fps: preset.fps,
    degradazione: preset.degradazione
  })

  // Subito dopo la pubblicazione `encodings` puo' essere ancora vuoto: un
  // secondo giro poco dopo lo trova pronto. Costa un timer e salva il caso in
  // cui la prima scrittura non ha trovato niente da scrivere.
  setTimeout(() => {
    void forzaParametri(traccia, {
      bitrate: preset.bitrate,
      fps: preset.fps,
      degradazione: preset.degradazione
    })
  }, 1500)

  // L'audio di sistema, se c'e'. Sempre alla massima qualita' e sempre stereo:
  // non e' una voce, e' la colonna sonora di quello che si sta mostrando.
  let audio: LocalTrackPublication | null = null
  let tracciaAudio: LocalAudioTrack | null = null
  let mediaAudioCorrente: MediaStreamTrack | null = stream.getAudioTracks()[0] ?? null
  if (mediaAudioCorrente) {
    tracciaAudio = new LocalAudioTrack(mediaAudioCorrente, undefined, false)
    try {
      audio = await stanza.localParticipant.publishTrack(
        tracciaAudio,
        opzioniAudioCondiviso(nomeAudioDi(etichetta), limiti)
      )
    } catch (errore) {
      await stanza.localParticipant.unpublishTrack(traccia, true).catch(() => {})
      for (const t of stream.getTracks()) t.stop()
      throw errore
    }
  }

  let streamCorrente = stream
  let mediaVideoCorrente = mediaVideo
  let tracciaAscoltata: MediaStreamTrack | null = null
  let chiuso = false

  // Chi ferma la condivisione dalla barra di Windows invece che dalla nostra:
  // la traccia finisce, e la stanza deve accorgersene da sola.
  const terminata = (): void => {
    if (chiuso || tracciaAscoltata !== mediaVideoCorrente) return
    void chiudi()
    quandoFinisce?.(video.trackSid)
  }
  const ascoltaFine = (tracciaDaAscoltare: MediaStreamTrack): void => {
    tracciaAscoltata?.removeEventListener('ended', terminata)
    tracciaAscoltata = tracciaDaAscoltare
    tracciaAscoltata.addEventListener('ended', terminata, { once: true })
  }

  const chiudi = async (): Promise<void> => {
    if (chiuso) return
    chiuso = true
    tracciaAscoltata?.removeEventListener('ended', terminata)
    tracciaAscoltata = null
    if (tracciaAudio) {
      await stanza.localParticipant.unpublishTrack(tracciaAudio, true).catch(() => {})
    }
    await stanza.localParticipant.unpublishTrack(traccia, true).catch(() => {})
    mediaVideoCorrente.stop()
    mediaAudioCorrente?.stop()
    for (const t of streamCorrente.getTracks()) t.stop()
  }

  const pubblicato: SchermoPubblicato = {
    id: video.trackSid,
    tipo: 'video',
    video,
    audio,
    etichetta,
    volume: 1,
    muto: false,
    // Il volume per-condivisione serve alle tracce solo-audio. L'audio che
    // accompagna un video continua a seguire il volume dello schermo remoto.
    impostaVolume: () => {},
    impostaMuto: (valore) => {
      pubblicato.muto = valore
      const corrente = tracciaAudio
      if (corrente) void (valore ? corrente.mute() : corrente.unmute())
    },
    cambiaSorgente: async (nuovoStream, nuovoPresetGrezzo, nuoviLimiti, nuovaEtichetta) => {
      if (chiuso) {
        for (const t of nuovoStream.getTracks()) t.stop()
        throw new Error(frase('This share has already ended.'))
      }

      const nuovoVideo = nuovoStream.getVideoTracks()[0]
      if (!nuovoVideo) {
        for (const t of nuovoStream.getTracks()) t.stop()
        throw new Error(frase('The new capture returned no video.'))
      }

      const nuovoPreset = entroILimiti(nuovoPresetGrezzo, nuoviLimiti)
      nuovoVideo.contentHint = nuovoPreset.indizio
      const vecchioStream = streamCorrente
      const vecchioVideo = mediaVideoCorrente
      const vecchioAudio = mediaAudioCorrente

      // Togliere il nostro listener prima di replaceTrack e' essenziale:
      // LiveKit ferma la vecchia MediaStreamTrack dopo lo scambio, e quel
      // normale cleanup altrimenti sembrerebbe una richiesta di chiusura.
      tracciaAscoltata?.removeEventListener('ended', terminata)
      tracciaAscoltata = null
      try {
        await traccia.replaceTrack(nuovoVideo, { userProvidedTrack: false })
      } catch (errore) {
        for (const t of nuovoStream.getTracks()) t.stop()
        if (vecchioVideo.readyState === 'live') ascoltaFine(vecchioVideo)
        throw errore
      }

      mediaVideoCorrente = nuovoVideo
      streamCorrente = nuovoStream
      ascoltaFine(nuovoVideo)
      await forzaParametri(traccia, {
        bitrate: nuovoPreset.bitrate,
        fps: nuovoPreset.fps,
        degradazione: nuovoPreset.degradazione
      })
      setTimeout(() => {
        if (!chiuso && mediaVideoCorrente === nuovoVideo) {
          void forzaParametri(traccia, {
            bitrate: nuovoPreset.bitrate,
            fps: nuovoPreset.fps,
            degradazione: nuovoPreset.degradazione
          })
        }
      }, 800)

      // L'audio puo' esserci nella vecchia sorgente, nella nuova, in entrambe
      // o in nessuna. Se c'e' gia' una publication se ne scambia la traccia;
      // cosi' anche il suo trackSid resta fermo. Se nasce o sparisce si tocca
      // solo la publication audio: il video non viene mai interrotto.
      const nuovoAudio = nuovoStream.getAudioTracks()[0] ?? null
      if (nuovoAudio && tracciaAudio) {
        try {
          await tracciaAudio.replaceTrack(nuovoAudio, { userProvidedTrack: false })
          mediaAudioCorrente = nuovoAudio
        } catch {
          nuovoAudio.stop()
          mediaAudioCorrente = vecchioAudio
        }
      } else if (nuovoAudio) {
        const nuovaTracciaAudio = new LocalAudioTrack(nuovoAudio, undefined, false)
        try {
          // Le stesse opzioni della prima pubblicazione, dallo stesso posto:
          // qui prima erano riscritte a mano, e un audio nato cambiando
          // sorgente ignorava il profilo e i limiti del server.
          const nuovaPubblicazione = await stanza.localParticipant.publishTrack(
            nuovaTracciaAudio,
            opzioniAudioCondiviso(nomeAudioDi(nuovaEtichetta || pubblicato.etichetta), nuoviLimiti)
          )
          tracciaAudio = nuovaTracciaAudio
          audio = nuovaPubblicazione
          pubblicato.audio = nuovaPubblicazione
          mediaAudioCorrente = nuovoAudio
        } catch {
          nuovoAudio.stop()
          mediaAudioCorrente = null
        }
      } else if (tracciaAudio) {
        await stanza.localParticipant.unpublishTrack(tracciaAudio, true).catch(() => {})
        tracciaAudio = null
        audio = null
        pubblicato.audio = null
        mediaAudioCorrente = null
      } else {
        mediaAudioCorrente = null
      }

      // Si fermano tutte le catture vecchie tranne l'eventuale audio rimasto
      // in uso perche' il suo replaceTrack e' fallito. Anche le tracce extra
      // della nuova MediaStream vengono tolte: ne pubblichiamo al massimo una
      // per tipo.
      for (const t of vecchioStream.getTracks()) {
        if (t !== mediaAudioCorrente) t.stop()
      }
      for (const t of nuovoStream.getTracks()) {
        if (t !== mediaVideoCorrente && t !== mediaAudioCorrente) t.stop()
      }
      if (vecchioAudio && vecchioAudio !== mediaAudioCorrente) vecchioAudio.stop()
      if (nuovaEtichetta) pubblicato.etichetta = nuovaEtichetta
    },
    chiudi
  }

  ascoltaFine(mediaVideoCorrente)
  return pubblicato
}

// -- Camera -------------------------------------------------------------------

export async function accendiCamera(
  stanza: Room,
  presetGrezzo: PresetCamera,
  limiti: Limiti,
  dispositivoId: string | null,
  dispositivoNome: string | null = null
): Promise<void> {
  const preset = entroILimitiCamera(presetGrezzo, limiti)

  // Come per il microfono: l'id salvato puo' essere scaduto, e in quel caso
  // Chromium aprirebbe un'altra camera senza dirlo.
  const scelto = await idDaAprire('camera', dispositivoId, dispositivoNome)

  await stanza.localParticipant.setCameraEnabled(
    true,
    {
      deviceId: scelto,
      resolution: {
        width: Math.round((preset.altezza * 16) / 9),
        height: preset.altezza,
        frameRate: preset.fps
      }
    },
    {
      videoCodec: codecPerWebRtc(preset.codec),
      videoEncoding: { maxBitrate: preset.bitrate, maxFramerate: preset.fps },
      // Sulla camera il simulcast serve eccome, ed e' l'opposto dello schermo:
      // un volto a 360p resta un volto riconoscibile, e chi ha la linea lenta
      // riceve quello invece di niente.
      simulcast: true,
      degradationPreference: 'balanced'
    }
  )
}

// -- Microfono ----------------------------------------------------------------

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

  const cattura: AudioCaptureOptions = {
    echoCancellation: cancellaEco,
    noiseSuppression: profilo.soppressioneRumore,
    autoGainControl: profilo.guadagnoAutomatico,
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
      `eco=${profilo.cancellazioneEco} rumore=${profilo.soppressioneRumore} ` +
      `agc=${profilo.guadagnoAutomatico}`
  )

  const traccia = new LocalAudioTrack(tracciaUscita, undefined, false)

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
