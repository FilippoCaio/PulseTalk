/**
 * I preset di qualita', cioe' il motivo per cui questo programma esiste.
 *
 * Non importa niente da livekit-client di proposito: questo file lo legge
 * anche il processo principale, che gira su Node e non ha il DOM. Sono numeri
 * e nomi, e la traduzione in oggetti WebRTC avviene una volta sola, in
 * `renderer/src/lib/pubblica.ts`.
 *
 * Per avere un riferimento di quanto siano alti questi numeri:
 *
 *   Discord gratis     schermo 1080p30 a 2,5 Mbit/s      voce  96 kbit/s mono
 *   Discord Nitro      schermo 4K60    a   8 Mbit/s      voce 384 kbit/s
 *   qui                schermo 4K60    a  50 Mbit/s      voce 510 kbit/s stereo
 *
 * La differenza si vede soprattutto sul testo piccolo, che e' poi il caso per
 * cui si condivide uno schermo il 90% delle volte.
 */

import { frase } from './lingue'

export type Codec = 'vp9' | 'vp8' | 'h264' | 'av1'

/**
 * Cosa dire al codificatore quando la banda non basta.
 *
 * E' l'impostazione che conta di piu' di tutte, piu' del bitrate.
 *
 *   nitidezza  tiene la risoluzione e lascia cadere i fotogrammi. Il testo
 *              resta leggibile, il movimento diventa a scatti.
 *   fluidita'  tiene i fotogrammi e riduce la risoluzione. E' quello che fa
 *              Discord, ed e' il motivo per cui il codice condiviso diventa
 *              una macchia appena qualcuno muove una finestra.
 *   bilanciato lascia decidere al browser.
 */
export type Degradazione = 'nitidezza' | 'fluidita' | 'bilanciato'

export interface PresetSchermo {
  id: string
  nome: string
  /** Una riga che dice quando sceglierlo, mostrata sotto al nome. */
  spiegazione: string
  /** 0 = la risoluzione nativa dello schermo, senza ridurre niente. */
  altezza: number
  fps: number
  bitrate: number
  codec: Codec
  degradazione: Degradazione
  /**
   * `contentHint` sulla traccia. Non e' un sinonimo della degradazione: quella
   * dice cosa sacrificare, questo dice come codificare. 'text' accende nel
   * codificatore le scelte che tengono i bordi netti — ed e' gratis.
   */
  indizio: 'text' | 'detail' | 'motion'
  /**
   * Questo preset esiste per far *leggere*, e la nitidezza non si baratta mai.
   *
   * E' l'unica esenzione dalla regola di casa (`limiti.preferisciFps`), che
   * altrimenti manda tutti a tenere i fotogrammi e lasciar andare la
   * risoluzione. Su una condivisione di codice quella regola e' il difetto:
   * chi guarda non ha bisogno che lo scorrimento sia liscio, ha bisogno di
   * leggere i nomi delle variabili — e mezzo secondo a scatti costa meno di
   * una riga illeggibile.
   *
   * Ce l'ha un preset solo, e va bene cosi': se diventassero due, quello in
   * piu' dovrebbe spiegare perche' anche lui si legge invece di guardarsi.
   */
  lettura: boolean
}

export const PRESET_SCHERMO: PresetSchermo[] = [
  {
    id: 'codice',
    nome: frase('Code and text'),
    spiegazione: frase('Native resolution, sharpness above everything. For actually reading what is written.'),
    altezza: 0,
    fps: 30,
    bitrate: 25_000_000,
    codec: 'vp9',
    degradazione: 'nitidezza',
    indizio: 'text',
    lettura: true
  },
  {
    id: 'gioco',
    nome: frase('Games and motion'),
    spiegazione: frase('1440p at 60, encoded by the graphics card. Smooth, and it does not heat the processor.'),
    altezza: 1440,
    fps: 60,
    bitrate: 35_000_000,
    codec: 'h264',
    degradazione: 'fluidita',
    indizio: 'motion',
    lettura: false
  },
  {
    id: 'tutto',
    nome: frase('No compromises'),
    spiegazione: frase('4K at 60 frames, 50 Mbit/s. It wants a serious upload and a processor that keeps up.'),
    altezza: 2160,
    fps: 60,
    bitrate: 50_000_000,
    codec: 'vp9',
    degradazione: 'nitidezza',
    indizio: 'detail',
    lettura: false
  },
  {
    id: 'leggero',
    nome: frase('Slow line'),
    spiegazione: frase('1080p30 at 4 Mbit/s. For a phone hotspot, or a laptop that struggles.'),
    altezza: 1080,
    fps: 30,
    bitrate: 4_000_000,
    codec: 'h264',
    degradazione: 'nitidezza',
    indizio: 'text',
    lettura: false
  }
]

export interface PresetCamera {
  id: string
  nome: string
  altezza: number
  fps: number
  bitrate: number
  codec: Codec
}

export const PRESET_CAMERA: PresetCamera[] = [
  { id: 'alta', nome: '1080p 30', altezza: 1080, fps: 30, bitrate: 4_000_000, codec: 'vp9' },
  { id: 'media', nome: '720p 30', altezza: 720, fps: 30, bitrate: 1_800_000, codec: 'vp9' },
  { id: 'quattrok', nome: '4K 30', altezza: 2160, fps: 30, bitrate: 12_000_000, codec: 'vp9' }
]

/**
 * I due modi dell'audio, e sono davvero due mestieri diversi.
 *
 * `voce` e' quello che fanno tutti: mono, cancellazione dell'eco accesa,
 * soppressione del rumore accesa, guadagno automatico. Perfetto per parlare,
 * distruttivo per qualunque altra cosa — la soppressione del rumore scambia
 * una chitarra per rumore e la cancella a meta' frase.
 *
 * `musica` spegne tutto e apre a 510 kbit/s in stereo. Serve le cuffie, perche'
 * senza cancellazione dell'eco le casse rientrano nel microfono, ma e' l'unico
 * modo per far sentire uno strumento a qualcuno che non e' nella stanza.
 */
export type ModoAudio = 'voce' | 'musica'

export interface ProfiloAudio {
  bitrate: number
  stereo: boolean
  cancellazioneEco: boolean
  /**
   * Cosa vuol dire `auto` nella soppressione del rumore del microfono: vero
   * e' il filtro forte (RNNoise), falso e' nessun filtro. Chi ha scelto a mano
   * nelle impostazioni passa sopra a questo valore. Vedi `SoppressioneRumore`
   * in `tipi.ts` e `vincoliMicrofono` in `microfono.ts`.
   */
  soppressioneRumore: boolean
  guadagnoAutomatico: boolean
  /** Smette di trasmettere nei silenzi. Fa risparmiare banda e taglia le code
   *  delle note: acceso per la voce, spento per la musica. */
  silenzioCompresso: boolean
}

export const PROFILI_AUDIO: Record<ModoAudio, ProfiloAudio> = {
  voce: {
    bitrate: 128_000,
    stereo: false,
    cancellazioneEco: true,
    soppressioneRumore: true,
    guadagnoAutomatico: true,
    silenzioCompresso: true
  },
  musica: {
    bitrate: 510_000,
    stereo: true,
    cancellazioneEco: false,
    soppressioneRumore: false,
    guadagnoAutomatico: false,
    silenzioCompresso: false
  }
}

/**
 * L'audio di una condivisione, che non e' un microfono e non lo diventa mai.
 *
 * Sta scritto a parte e non si ricava da `PROFILI_AUDIO` di proposito. `voce` e
 * `musica` descrivono come catturare e pubblicare il microfono di chi le
 * imposta: sono la risposta alla domanda "come suono io". Quello che esce dalle
 * casse mentre si condivide uno schermo non e' nessuno che parla — e' la
 * colonna sonora di cio' che si sta mostrando — e va trattato sempre allo
 * stesso modo, a prescindere da come e' impostato il microfono di chi
 * condivide.
 *
 * Legarlo a `modoAudio` avrebbe prodotto la cosa piu' difficile da diagnosticare
 * di tutte: una condivisione che cambia qualita' da sola quando chi condivide
 * tocca un'impostazione che parla di tutt'altro.
 *
 * Stereo e senza compressione dei silenzi, sempre: la musica in mono e' meta'
 * della musica, e il DTX mangia le code delle note e le dissolvenze.
 */
export const PROFILO_AUDIO_CONDIVISO: ProfiloAudio = {
  bitrate: 510_000,
  stereo: true,
  cancellazioneEco: false,
  soppressioneRumore: false,
  guadagnoAutomatico: false,
  silenzioCompresso: false
}

/** I tetti che il server dichiara in GET /api/config. */
export interface Limiti {
  bitrateSchermo: number
  fpsSchermo: number
  altezzaSchermo: number
  bitrateCamera: number
  altezzaCamera: number
  bitrateVoce: number
  streamPerPersona: number
  personePerStanza: number
  /**
   * La regola di casa su cosa lasciar cadere quando la banda non basta.
   *
   * Accesa — ed e' il default — ogni preset dello schermo tiene i fotogrammi
   * e lascia scendere la risoluzione, tranne quello di lettura. Spenta, ogni
   * preset resta com'e' scritto e «Senza compromessi» difende la risoluzione
   * a scatti.
   *
   * Sta fra i tetti e non fra i preset perche' e' una domanda sulla *linea*,
   * non sul contenuto: chi trasmette sa cosa sta mostrando, ma e' chi tiene
   * il server a sapere quanta banda in salita c'e' davvero e cosa succede
   * quando finisce.
   */
  preferisciFps: boolean
}

export const LIMITI_PRUDENTI: Limiti = {
  bitrateSchermo: 50_000_000,
  fpsSchermo: 60,
  altezzaSchermo: 2160,
  bitrateCamera: 12_000_000,
  altezzaCamera: 2160,
  bitrateVoce: 510_000,
  streamPerPersona: 4,
  personePerStanza: 0,
  preferisciFps: true
}

/**
 * Il preset ridotto entro cio' che il server e' disposto a reggere.
 *
 * Chi trasmette sceglie, il server pone il tetto, e vince il piu' basso. Non
 * e' una restrizione arbitraria: e' la linea in salita del NAS, che va divisa
 * fra tutti quelli che stanno trasmettendo nello stesso momento.
 */
export function entroILimiti(preset: PresetSchermo, limiti: Limiti): PresetSchermo {
  return {
    ...preset,
    bitrate: Math.min(preset.bitrate, limiti.bitrateSchermo),
    fps: Math.min(preset.fps, limiti.fpsSchermo),
    // 0 vuol dire "nativa": resta 0 se anche il tetto e' generoso, altrimenti
    // diventa il tetto — che e' comunque meglio che non trasmettere.
    altezza: preset.altezza === 0
      ? (limiti.altezzaSchermo >= 2160 ? 0 : limiti.altezzaSchermo)
      : Math.min(preset.altezza, limiti.altezzaSchermo),
    // La regola di casa vince sul carattere del preset, tranne dove si legge.
    //
    // Il tetto e il modo di degradare sono la stessa decisione presa due
    // volte: abbassare il bitrate senza dire cosa sacrificare significa
    // lasciare che il codificatore difenda i pixel e mandi il movimento a
    // tre fotogrammi al secondo — che e' come si guarda una condivisione
    // rotta. Chi abbassa il tetto sta dicendo "ce n'e' meno di prima", e la
    // risposta giusta per quasi tutto e' tenere il movimento.
    //
    // Quasi tutto, non tutto: «Codice e testo» esiste per essere letto, e li'
    // la risposta giusta e' l'opposto.
    degradazione:
      limiti.preferisciFps && !preset.lettura ? 'fluidita' : preset.degradazione
  }
}

export function entroILimitiCamera(preset: PresetCamera, limiti: Limiti): PresetCamera {
  return {
    ...preset,
    bitrate: Math.min(preset.bitrate, limiti.bitrateCamera),
    altezza: Math.min(preset.altezza, limiti.altezzaCamera)
  }
}

export function entroILimitiAudio(profilo: ProfiloAudio, limiti: Limiti): ProfiloAudio {
  return { ...profilo, bitrate: Math.min(profilo.bitrate, limiti.bitrateVoce) }
}

/** 4.2 -> "4,2" in italiano, "4.2" in inglese: una cifra dopo la virgola, sempre. */
export function unDecimale(numero: number, lingua: string): string {
  return numero.toLocaleString(lingua, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

/** 4_200_000 -> "4,2 Mbit/s". Per l'interfaccia e per le statistiche. */
export function bitrateLeggibile(bit: number, lingua: string): string {
  if (bit >= 1_000_000) {
    const mega = bit / 1_000_000
    return `${mega >= 10 ? Math.round(mega) : unDecimale(mega, lingua)} Mbit/s`
  }
  return `${Math.round(bit / 1000)} kbit/s`
}
