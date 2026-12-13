import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC,
  type AvvisoDiretto,
  type Impostazioni,
  type PersonaOverlay,
  type PreparazioneAggiornamento,
  type Puntata,
  type SceltaCattura,
  type Scorciatoia,
  type Sorgente,
  type StatoAggiornamento
} from '@shared/tipi'
import type { StatoPerMixer, StatoPulseMixer } from '@shared/pulseMixer'

/**
 * L'unico varco fra la pagina e il resto del programma.
 *
 * La lista e' corta apposta, e resta corta anche se un giorno servisse una
 * scorciatoia in piu': la pagina non puo' leggere un file, non puo' vedere il
 * token in chiaro finche' non lo chiede, e non puo' catturare uno schermo che
 * l'utente non abbia scelto nel selettore.
 *
 * La stessa pagina gira anche nel browser, dove questo oggetto non esiste. E'
 * `ponte.ts`, dall'altra parte, a occuparsi della differenza.
 */

/**
 * La porta dei campioni della cattura per applicazione, girata alla pagina.
 *
 * Una MessagePort non passa da `contextBridge`: con l'isolamento acceso la
 * strada documentata e' `window.postMessage` da qui, che la consegna al mondo
 * della pagina. Dall'altra parte la raccoglie `ponte.ts`, che guarda anche che
 * il messaggio venga da questa finestra e non dall'iframe di YouTube.
 */
ipcRenderer.on(IPC.audioProcessoPorta, (evento, id: string) => {
  // `globalThis` e' la finestra: il preload si compila senza i tipi del DOM.
  const pagina = globalThis as unknown as {
    postMessage(messaggio: unknown, origine: string, trasferiti: unknown[]): void
  }
  pagina.postMessage({ pulsetalkPortaAudio: String(id) }, '*', evento.ports)
})

const api = {
  sorgenti: (): Promise<Sorgente[]> => ipcRenderer.invoke(IPC.sorgenti),

  /**
   * Se l'audio della condivisione si puo' prendere dal processo invece che
   * dalle casse. Lo decide il processo principale all'avvio - dipende da
   * Windows e da un eseguibile che puo' mancare - e lo consegna qui fra gli
   * argomenti, che e' il modo di saperlo senza aspettare una risposta.
   */
  audioPerApplicazione: process.argv.includes('--audio-per-applicazione'),

  // Va chiamata subito prima di getDisplayMedia(): dice al processo principale
  // quale sorgente consegnare e se attaccarci l'audio di sistema.
  preparaCattura: (scelta: SceltaCattura): Promise<void> =>
    ipcRenderer.invoke(IPC.preparaCattura, scelta),

  /** La nostra finestra, come sorgente di cattura. Vedi `IPC.sorgenteFinestra`. */
  sorgenteFinestra: (): Promise<string | null> => ipcRenderer.invoke(IPC.sorgenteFinestra),

  /**
   * Cosa mostrare nell'overlay.
   *
   * `send` e non `invoke`: sono notizie e non domande, e non c'e' niente da
   * aspettare indietro. Se l'overlay e' spento il processo principale le butta
   * via, e va bene cosi' - la finestra non deve sapere se qualcuno stia
   * guardando per raccontare com'e' fatta la chiamata.
   */
  overlay: {
    persone: (elenco: PersonaOverlay[]): void => ipcRenderer.send(IPC.overlayPersone, elenco),
    voci: (ids: string[]): void => ipcRenderer.send(IPC.overlayVoci, ids)
  },

  /**
   * L'audio della condivisione preso dal processo, non dalle casse.
   *
   * Torna un identificativo con cui riconoscere i campioni, oppure il motivo
   * per cui non si e' potuto. Chi chiama non deve fidarsi che vada bene: senza
   * questa strada la condivisione parte lo stesso, con il vecchio loopback di
   * tutto il sistema. Vedi `main/audioProcesso.ts`.
   */
  avviaAudioProcesso: (
    sorgenteId: string
  ): Promise<{ id: string; avvisi?: string[] } | { errore: string }> =>
    ipcRenderer.invoke(IPC.audioProcessoAvvia, sorgenteId),

  fermaAudioProcesso: (id: string): void => ipcRenderer.send(IPC.audioProcessoFerma, id),

  onAudioProcessoFinito: (callback: (id: string) => void) => {
    const gestore = (_evento: unknown, id: string): void => callback(id)
    ipcRenderer.on(IPC.audioProcessoFinito, gestore)
    return (): void => {
      ipcRenderer.removeListener(IPC.audioProcessoFinito, gestore)
    }
  },

  leggiImpostazioni: (): Promise<Impostazioni> => ipcRenderer.invoke(IPC.leggiImpostazioni),
  scriviImpostazioni: (
    modifiche: Partial<Impostazioni>
  ): Promise<{ impostazioni: Impostazioni; errore?: string }> =>
    ipcRenderer.invoke(IPC.scriviImpostazioni, modifiche),

  /** Collegarsi a un server (o rifare l'accesso a uno gia' collegato). */
  collegaServer: (dati: {
    indirizzo: string
    token?: string | null
    nome?: string | null
    utente?: string | null
    nomeVisibile?: string | null
  }): Promise<{ impostazioni: Impostazioni; errore?: string }> =>
    ipcRenderer.invoke(IPC.collegaServer, dati),

  passaAServer: (indirizzo: string): Promise<{ impostazioni: Impostazioni }> =>
    ipcRenderer.invoke(IPC.passaAServer, indirizzo),

  scollegaServer: (indirizzo: string): Promise<{ impostazioni: Impostazioni }> =>
    ipcRenderer.invoke(IPC.scollegaServer, indirizzo),

  onImpostazioniCambiate: (callback: (impostazioni: Impostazioni) => void) => {
    const gestore = (_evento: unknown, impostazioni: Impostazioni): void => callback(impostazioni)
    ipcRenderer.on(IPC.impostazioniCambiate, gestore)
    return (): void => {
      ipcRenderer.removeListener(IPC.impostazioniCambiate, gestore)
    }
  },

  onScorciatoia: (callback: (quale: Scorciatoia) => void) => {
    const gestore = (_evento: unknown, quale: Scorciatoia): void => callback(quale)
    ipcRenderer.on(IPC.scorciatoia, gestore)
    return (): void => {
      ipcRenderer.removeListener(IPC.scorciatoia, gestore)
    }
  },

  /** Lo stato del controllo aggiornamenti, e i tre comandi che lo muovono. */
  aggiornamento: {
    stato: (): Promise<StatoAggiornamento> => ipcRenderer.invoke(IPC.aggiornamentoStato),
    prepara: (vincolo: PreparazioneAggiornamento): Promise<StatoAggiornamento> =>
      ipcRenderer.invoke(IPC.aggiornamentoPrepara, vincolo),
    controlla: (): Promise<StatoAggiornamento> => ipcRenderer.invoke(IPC.aggiornamentoControlla),
    scarica: (): Promise<StatoAggiornamento> => ipcRenderer.invoke(IPC.aggiornamentoScarica),
    installa: (): Promise<void> => ipcRenderer.invoke(IPC.aggiornamentoInstalla),
    /** Restituisce la funzione per smettere di ascoltare. */
    ascolta: (quando: (stato: StatoAggiornamento) => void): (() => void) => {
      const gestore = (_e: unknown, stato: StatoAggiornamento): void => quando(stato)
      ipcRenderer.on(IPC.aggiornamento, gestore)
      return () => {
        ipcRenderer.off(IPC.aggiornamento, gestore)
      }
    }
  },

  /** Pulse Mixer: cosa chiede, e cosa gli si racconta della chiamata. */
  pulseMixer: {
    stato: (): Promise<StatoPulseMixer> => ipcRenderer.invoke(IPC.pulseMixerStato),
    /** Restituisce la funzione per smettere di ascoltare. */
    ascolta: (quando: (stato: StatoPulseMixer) => void): (() => void) => {
      const gestore = (_e: unknown, stato: StatoPulseMixer): void => quando(stato)
      ipcRenderer.on(IPC.pulseMixer, gestore)
      return () => {
        ipcRenderer.off(IPC.pulseMixer, gestore)
      }
    },
    manda: (mio: StatoPerMixer): void => ipcRenderer.send(IPC.pulseMixerManda, mio)
  },

  versione: (): Promise<{
    app: string
    elettrone: string
    chrome: string
    piattaforma: string
    architettura: string
  }> => ipcRenderer.invoke(IPC.versione),

  apriEsterno: (url: string): void => ipcRenderer.send(IPC.apriEsterno, url),

  /** Disegna un alone sul monitor condiviso, sopra a tutto il resto. */
  puntatore: (punta: Puntata): void => ipcRenderer.send(IPC.puntatore, punta),

  /**
   * Una riga tecnica e anonima sulle tracce WebRTC. Il processo principale la
   * conserva su disco: il renderer non ha accesso diretto ai file, e perdere
   * questi numeri alla chiusura renderebbe impossibili i guasti intermittenti.
   */
  diagnosticaAudio: (testo: string): void => ipcRenderer.send(IPC.diagnosticaAudio, testo),

  notifica: (avviso: { titolo: string; corpo: string }): void =>
    ipcRenderer.send(IPC.notifica, avviso),

  /** Lo zoom della pagina, chiesto dalle impostazioni di accessibilita'. */
  zoomInterfaccia: (fattore: number): void => ipcRenderer.send(IPC.zoomInterfaccia, fattore),

  /** Il riquadro di un messaggio diretto, sullo schermo principale. */
  avvisoDiretto: (avviso: AvvisoDiretto): void => ipcRenderer.send(IPC.avvisoDiretto, avviso),

  /** Il clic su quel riquadro torna qui, con la conversazione da aprire. */
  onApriDiretto: (callback: (conversazione: number | null) => void) => {
    const gestore = (_evento: unknown, conversazione: number | null): void =>
      callback(conversazione)
    ipcRenderer.on(IPC.apriDiretto, gestore)
    return (): void => {
      ipcRenderer.removeListener(IPC.apriDiretto, gestore)
    }
  }
}

export type ApiPulseTalk = typeof api

contextBridge.exposeInMainWorld('pulsetalk', api)
