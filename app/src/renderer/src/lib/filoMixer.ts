import type { Impostazioni } from '@shared/tipi'
import { MIXER_ASSENTE, NESSUN_SEQ, type StatoPerMixer, type StatoPulseMixer, type TimbroMixer } from '@shared/pulseMixer'

/**
 * Le regole fra Pulse Mixer e la chiamata, senza React e senza dispositivi
 * veri: chi decide cosa, quale microfono e' quello con quel nome, e di chi e'
 * il muto quando i due lati lo toccano insieme.
 */

// -- I nomi -------------------------------------------------------------------

interface Dispositivo {
  deviceId: string
  kind: MediaDeviceKind
  label: string
}

/** Non sono dispositivi ma regole di Windows: vedi `usaDispositivi`. */
const GENERICI = new Set(['default', 'communications'])

/**
 * Il nome di Windows dentro all'etichetta di Chromium.
 *
 * Pulse Mixer manda il nome di Windows, che e' l'unico che conosce: gli id di
 * Chromium sono impronte calcolate sull'origine della pagina. Chromium pero'
 * ci aggiunge ` (vid:pid)` in coda sui dispositivi USB, e davanti alle voci
 * generiche il nome della regola.
 */
export function nomeDiWindows(etichetta: string): string {
  return etichetta
    .replace(/^(Default|Communications) - /, '')
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '')
    .trim()
}

/**
 * Il dispositivo con quel nome, se e' uno solo.
 *
 * Due schede identiche hanno lo stesso nome: tirare a indovinare vorrebbe dire
 * parlare in quella sbagliata, quindi si tiene la scelta fatta in PulseTalk.
 */
export function dispositivoPerNome<T extends Dispositivo>(
  elenco: readonly T[],
  tipo: MediaDeviceKind,
  nome: string | null
): T | null {
  if (!nome) return null
  const cercato = nomeDiWindows(nome)
  const omonimi = elenco.filter(
    (d) => d.kind === tipo && !GENERICI.has(d.deviceId) && nomeDiWindows(d.label) === cercato
  )
  return omonimi.length === 1 ? omonimi[0] : null
}

// -- I valori -----------------------------------------------------------------

export type VoceComandata =
  | 'microfono'
  | 'altoparlante'
  | 'guadagno'
  | 'soglia'
  | 'rumore'
  | 'eco'
  | 'volumeUscita'

export interface Sovrapposte {
  /** Le impostazioni che valgono adesso. Non si salvano mai. */
  efficaci: Impostazioni
  /** Quali di quelle le sta decidendo il mixer: i loro controlli qui non valgono. */
  comandate: ReadonlySet<VoceComandata>
  /** Il timbro da dare alla voce: nessuno, se il microfono non e' quello a cui era destinato. */
  timbro: TimbroMixer | null
  /** I dispositivi che il mixer ha chiesto e che qui non si trovano. */
  introvabili: string[]
}

/**
 * Le impostazioni salvate con sopra quelle del mixer.
 *
 * Un mixer collegato che non comanda niente restituisce **lo stesso oggetto**:
 * e' cio' che permette a `usaPulseMixer` di essere acceso di serie, perche'
 * averlo aperto senza avergli dato PulseTalk in mano non cambia proprio nulla.
 */
export function sovrapponi(
  impostazioni: Impostazioni,
  mixer: StatoPulseMixer,
  dispositivi: readonly Dispositivo[]
): Sovrapposte {
  const sopra: Partial<Impostazioni> = {}
  const comandate = new Set<VoceComandata>()
  const introvabili: string[] = []

  const cerca = (tipo: MediaDeviceKind, nome: string | null): Dispositivo | null => {
    const trovato = dispositivoPerNome(dispositivi, tipo, nome)
    // Senza etichette l'elenco non e' ancora quello vero, e dire che manca
    // qualcosa sarebbe gridare al lupo.
    if (nome && !trovato && dispositivi.some((d) => d.kind === tipo && d.label)) {
      introvabili.push(nome)
    }
    return trovato
  }

  const microfono = cerca('audioinput', mixer.microfonoNome)
  if (microfono) {
    comandate.add('microfono')
    sopra.microfonoId = microfono.deviceId
    sopra.microfonoNome = microfono.label
  }
  const altoparlante = cerca('audiooutput', mixer.altoparlanteNome)
  if (altoparlante) {
    comandate.add('altoparlante')
    sopra.altoparlanteId = altoparlante.deviceId
    sopra.altoparlanteNome = altoparlante.label
  }
  // La striscia e' di quel microfono. Se qui se ne sta usando un altro, i
  // ventiquattro decibel pensati per un dinamico arriverebbero su una cuffia.
  const suo = !mixer.microfonoNome || !!microfono
  if (suo && mixer.canale !== null) sopra.microfonoCanale = mixer.canale
  if (suo && mixer.guadagno !== null) {
    comandate.add('guadagno')
    sopra.volumeMicrofono = mixer.guadagno
  }
  if (suo && mixer.soglia !== null) {
    comandate.add('soglia')
    sopra.sogliaMicrofono = mixer.soglia
  }
  if (mixer.rumore !== null) {
    comandate.add('rumore')
    sopra.soppressioneRumore = mixer.rumore
  }
  if (mixer.eco !== null) {
    comandate.add('eco')
    sopra.cancellazioneEco = mixer.eco
  }
  // Con un ingresso solo l'eco non si cancella (vedi `vincoliMicrofono`): lo si
  // mostra spento, invece di un interruttore acceso che non fa niente.
  if (sopra.microfonoCanale) {
    comandate.add('eco')
    sopra.cancellazioneEco = 'spenta'
  }
  if (mixer.volumeUscita !== null) {
    comandate.add('volumeUscita')
    sopra.volumeUscita = mixer.volumeUscita
  }
  // Col mixer muto si entra zittiti, invece di entrare aperti e zittirsi un
  // istante dopo. Il contrario non c'e': il mixer aperto non accende il
  // microfono di chi ha scelto di entrare spento.
  if (mixer.muto === true) sopra.microfonoAllIngresso = false

  return {
    efficaci: Object.keys(sopra).length ? { ...impostazioni, ...sopra } : impostazioni,
    comandate,
    timbro: suo ? mixer.timbro : null,
    introvabili
  }
}

// -- Il muto ------------------------------------------------------------------

export type Chiamata = Omit<StatoPerMixer, 'seq'>

/**
 * Un muto solo, comandabile da due lati.
 *
 * Il mixer manda sempre lo stato intero, quindi quasi ogni messaggio ripete il
 * muto di prima mentre a cambiare e' un'altra manopola. Contano allora solo i
 * **passaggi**: un valore ripetuto non e' un ordine, ed e' cosi' che chi si
 * zittisce qui mentre il mixer sposta il guadagno non si ritrova riaperto.
 *
 * Il resto della pace lo fa `seq`: si dichiara un comando come applicato solo
 * quando lo e' davvero, perche' il mixer adotta il nostro muto solo se il
 * numero e' il suo ultimo. Dichiararlo prima gli farebbe adottare il contrario
 * di cio' che ha appena chiesto.
 *
 * E quando non si capisce di chi sia l'ultima parola, vince il muto: un
 * microfono chiuso per sbaglio si riapre con un clic, uno aperto per sbaglio
 * lo hanno gia' sentito tutti.
 */
export function creaFiloMuto(porte: {
  impostaMicrofono: (acceso: boolean) => Promise<void>
  manda: (stato: StatoPerMixer) => void
  /**
   * Un comando e' arrivato in fondo. Va richiamata `aggiorna` con la chiamata
   * riletta: quella dell'ultimo giro puo' essere di prima del comando.
   */
  finito: () => void
}): { aggiorna: (mixer: StatoPulseMixer, chiamata: Chiamata) => void } {
  let visto = MIXER_ASSENTE
  let eraInChiamata = false
  let inCorso = 0
  let applicato = NESSUN_SEQ
  let detto: StatoPerMixer | null = null
  /**
   * Il mixer puo' aver saputo, su questo stesso `seq`, che il microfono era
   * aperto. Se poi manda «aperto» puo' essere la nostra notizia che torna
   * indietro, e non una richiesta.
   */
  let apertoRaccontato = false

  const comanda = (acceso: boolean): void => {
    inCorso++
    applicato = NESSUN_SEQ
    void porte
      .impostaMicrofono(acceso)
      .catch(() => {})
      .then(() => {
        inCorso--
        porte.finito()
      })
  }

  const racconta = (chiamata: Chiamata): void => {
    const stato: StatoPerMixer = { seq: applicato, ...chiamata }
    if (JSON.stringify(stato) === JSON.stringify(detto)) return
    detto = stato
    if (
      stato.seq === visto.seq &&
      stato.inChiamata &&
      !stato.muto &&
      !stato.sordina &&
      !stato.premiPerParlare
    ) {
      apertoRaccontato = true
    }
    porte.manda(stato)
  }

  return {
    aggiorna: (mixer, chiamata) => {
      // Un mixer appena collegato, e una chiamata appena cominciata, non hanno
      // un «prima»: si puo' solo zittire.
      const prima =
        visto.collegato && mixer.collegato && eraInChiamata && chiamata.inChiamata
          ? visto.muto
          : null

      if (chiamata.inChiamata && mixer.muto !== null && mixer.muto !== prima) {
        if (mixer.muto) {
          if (!chiamata.muto) comanda(false)
        } else if (
          prima === true &&
          chiamata.muto &&
          !chiamata.premiPerParlare &&
          !apertoRaccontato
        ) {
          comanda(true)
        }
      }

      if (mixer.seq !== visto.seq || mixer.collegato !== visto.collegato) apertoRaccontato = false
      visto = mixer
      eraInChiamata = chiamata.inChiamata
      if (inCorso === 0) applicato = mixer.seq
      racconta(chiamata)
    }
  }
}
