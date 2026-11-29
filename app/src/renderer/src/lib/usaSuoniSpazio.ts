import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RoomEvent, type RemoteParticipant, type Room } from 'livekit-client'
import type { LimitiSuoni, SuonoSpazio } from '@shared/tipi'
import { ErroreApi, type Api } from './api'
import { illeggibile, preparaSuono, TroppoGrosso } from './taglioSuono'
import { frase } from './usaLingua'
import { seguiUscita } from './uscitaAudio'

/**
 * La pulsantiera: i suoni dello spazio, e il modo di farli sentire a tutti.
 *
 * ## Il suono non viaggia, viaggia il numero
 *
 * Premendo un pulsante non parte nessuna traccia audio: parte un pacchetto di
 * pochi byte sul canale dati — lo stesso su cui viaggiano la chat e i
 * puntatori — e ogni computer suona il **suo** file. E' la stessa scelta
 * dell'applauso in `usaSessione.ts`, e per le stesse ragioni.
 *
 * Costa zero banda in salita, arriva istantaneo e non passa dal microfono:
 * quindi si sente uguale a chi ha il microfono spento, non viene mangiato dal
 * soppressore di rumore, e non gli si accavalla sopra la propria voce. Un
 * suono pubblicato come traccia vera avrebbe dovuto negoziare una
 * pubblicazione nuova a ogni pressione — decimi di secondo — e su una
 * pulsantiera i decimi di secondo sono tutto.
 *
 * Il prezzo, e va detto: chi guarda da una Browser Source di OBS non sente
 * niente, perche' quella pagina riceve tracce e non esegue questo codice. Un
 * suono premuto qui non finisce in una registrazione fatta da un altro
 * computer.
 *
 * ## I file si scaricano una volta sola
 *
 * Il primo che li usa li prende dal server e li tiene decodificati in memoria.
 * Un suono e' immutabile per costruzione — si toglie e se ne mette un altro,
 * con un id nuovo — quindi la cache non ha niente da invalidare, e la rotta
 * risponde `immutable` per il caso in cui l'app venga riaperta.
 */

/** Ogni quanto una stessa persona puo' far partire un suono. */
const PASSO_MS = 1500

/**
 * Quanti suoni possono sovrapporsi.
 *
 * Non e' un limite di potenza: quattro persone che premono insieme fanno una
 * cosa divertente, dieci fanno un muro di rumore sopra a chi sta parlando. Il
 * quinto si perde, e perdersi e' cio' che deve fare.
 */
const INSIEME_MAX = 4

/** Cosa si accetta di caricare, con lo stesso elenco del server. */
const TIPI = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
  'audio/opus'
])

/** Un file che non e' diventato un suono, e il perche' in tre parole. */
export interface Fallito {
  nome: string
  motivo: string
}

/**
 * Com'e' andato un caricamento in blocco, in quattro elenchi.
 *
 * Quattro e non due, perche' «non e' entrato» ha quattro significati diversi e
 * confonderli manda a riprovare cose che non hanno bisogno di essere
 * riprovate. **Messi** sono entrati. **Tagliati** sono entrati accorciati.
 * **Saltati** c'erano gia' — non e' un errore, e' un gesto ripetuto.
 * **Falliti** sono gli unici su cui ci sia qualcosa da fare.
 */
export interface Esito {
  messi: number
  falliti: Fallito[]
  tagliati: string[]
  /** Quelli che portavano un nome gia' presente sulla pulsantiera. */
  saltati: string[]
}

/**
 * La spazzatura che i siti di effetti sonori attaccano ai nomi dei file.
 *
 * Non e' una lista inventata: e' quello che si trova davvero dentro a una
 * cartella di novanta effetti scaricati in una sera —
 * `vine-boom-sound-effect_KT89XIq.mp3`, `yt1s_wU4BGgD.mp3`,
 * `air-horn-club-sample_1-online-audio-converter.mp3`. Senza toglierla, la
 * pulsantiera si riempie di pulsanti che si chiamano «vine boom sound effect
 * KT89XIq», e a quel punto il nome va riscritto a mano venti volte — che e'
 * esattamente cio' che il nome preso dal file doveva evitare.
 *
 * Si applicano in giro finche' non mordono piu': un solo nome puo' portarne
 * due o tre attaccate una all'altra.
 */
const SPAZZATURA: RegExp[] = [
  // Il sito da cui e' stato scaricato, in testa.
  /^(y2mate|yt1s|ytmp3|mp3juices|savefrom)[.a-z]*\s*[-_]\s*/i,
  /^(y2mate|yt1s|ytmp3|mp3juices|savefrom)[.a-z]*[-_]/i,
  // Il convertitore, in coda.
  /[-_\s]*online[-_\s]?audio[-_\s]?converter$/i,
  /[-_\s]*audio[-_\s]?converter$/i,
  /[-_\s]*made[-_\s]?with[-_\s]?clipchamp$/i,
  /[-_\s]*converted$/i,
  // «vine boom sound effect» e' «vine boom»: e' una pulsantiera di effetti
  // sonori, dirlo su ogni pulsante non distingue niente da niente.
  /[-_\s]*sound[-_\s]?effects?$/i,
  // Il codice che i siti aggiungono per non sovrascrivere: sette caratteri
  // fra lettere e cifre, oppure una fila di numeri.
  /_[A-Za-z0-9]{7}$/,
  /_\d{3,}$/,
  // La copia numerata del sistema operativo.
  /\s*\((\d+)\)$/,
  /[-_\s]*cop(y|ia)$/i
]

/**
 * Un nome che e' solo un codice non e' un nome.
 *
 * Una parola sola, senza spazi, con dentro maiuscole, minuscole e cifre
 * mescolate: e' quello che resta di `yt1s_wU4BGgD.mp3` dopo aver tolto il nome
 * del sito, ed e' l'identificativo con cui quel sito ha salvato il file. Non
 * dice niente a nessuno.
 *
 * I tre requisiti insieme, e non uno solo: «Boom2» ha maiuscola e cifra ma e'
 * corto, «monella» non ha ne' l'una ne' l'altra, «censor beep 1» ha uno spazio.
 * Una parola vera che li soddisfi tutti e tre esiste — ma e' molto piu' raro di
 * un codice, e il costo dello sbaglio e' un pulsante da rinominare a mano.
 */
const SOLO_CODICE = /^(?=[^\s]{5,16}$)(?=.*\d)(?=.*[a-z])(?=.*[A-Z])[A-Za-z0-9]+$/

/** Un nome che e' solo un UUID non e' un nome: e' l'id di un file. */
const SOLO_UUID = /^[0-9a-f]{8}[-\s][0-9a-f]{4}[-\s][0-9a-f]{4}[-\s][0-9a-f]{4}[-\s][0-9a-f]{12}/i

/**
 * Il nome di un suono, ricavato dal nome del file.
 *
 * Via l'estensione, via la spazzatura dei siti, via i trattini e gli
 * underscore: «vine-boom-sound-effect_KT89XIq.mp3» diventa «vine boom».
 * Quaranta caratteri, che e' il tetto del server.
 *
 * Quando dopo la pulizia non resta niente di leggibile — un file che si chiama
 * come il proprio UUID — si ripiega su «suono»: un pulsante chiamato «suono»
 * si riconosce come da rinominare, uno chiamato «53b1bab6 a8c3 4a1a 82db»
 * sembra un guasto.
 */
export function nomeDaFile(nomeFile: string): string {
  let nome = String(nomeFile ?? '').replace(/\.[^.]+$/, '')

  // In giro finche' cambia qualcosa: `x_online-audio-converter_KT89XIq` ne ha
  // due, e togliendone una sola resterebbe l'altra.
  for (let giro = 0; giro < 6; giro += 1) {
    const prima = nome
    for (const sporco of SPAZZATURA) nome = nome.replace(sporco, '')
    if (nome === prima) break
  }

  nome = nome
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!nome || SOLO_UUID.test(nome) || SOLO_CODICE.test(nome)) return 'suono'
  return nome.slice(0, 40).trim() || 'suono'
}

export interface Pulsantiera {
  /** Se questa chiamata puo' averla: nei messaggi diretti non c'e' uno spazio. */
  possibile: boolean
  suoni: SuonoSpazio[]
  limiti: LimitiSuoni | null
  /** Chi amministra lo spazio puo' togliere anche i suoni degli altri. */
  moderatore: boolean
  /**
   * Se chi sta guardando puo' aggiungere e togliere.
   *
   * Lo dice il server (`TALK_SUONI_CHI_CARICA`), non si deduce dal ruolo: su
   * un'istanza in cui la pulsantiera la compone chi amministra il server,
   * qui e' falso per tutti gli altri e il pannello non disegna nemmeno il
   * pulsante. Vero quando il server non ne parla — le versioni di prima non
   * conoscono questa regola, e li' caricava chiunque.
   */
  puoCaricare: boolean
  caricando: boolean
  /** Vero mentre sta caricando: il pannello spegne il pulsante. */
  inCarica: boolean
  /** A che punto e' il caricamento in blocco. Nullo quando non ce n'e' uno. */
  avanzamento: { fatto: number; totale: number } | null
  errore: string | null
  /** Quale suono sta suonando adesso, per accendere il pulsante. */
  attivo: number | null
  aggiorna: () => void
  /** Premi: lo sentono tutti quelli in chiamata, te compreso. */
  premi: (id: number) => void
  /**
   * Carica dei file in fila, prendendo il nome da ciascuno.
   *
   * Torna quanti ne sono entrati, quali no con il motivo — un file storto in
   * mezzo a venti non deve fermare gli altri diciannove — e quali sono stati
   * accorciati, perche' un suono che arriva mozzato senza che nessuno lo abbia
   * detto sembra un suono rotto.
   */
  carica: (files: File[]) => Promise<Esito>
  /** Cambia nome ed emoji di un suono gia' messo. */
  rinomina: (id: number, dati: { nome: string; emoji: string | null }) => Promise<boolean>
  elimina: (id: number) => Promise<void>
  /** Butta l'ultimo errore: lo chiama il pannello quando si riprova. */
  dimentica: () => void
}

/**
 * Il contesto audio, uno per applicazione e creato al primo suono.
 *
 * Separato da quello di `suoni.ts` e va bene cosi': sono due contesti, non due
 * schede audio, e il browser li mescola da solo. Tenerne uno solo avrebbe
 * voluto dire esportarlo da un modulo che non ha nessun altro motivo di
 * conoscere questo.
 */
let contesto: AudioContext | null = null

function prendiContesto(): AudioContext | null {
  try {
    if (!contesto) {
      contesto = new AudioContext()
      // Come per `suoni.ts`: sul dispositivo della chiamata, cosi' la
      // pulsantiera resta dentro al riferimento della cancellazione dell'eco
      // invece di uscire dalle casse e rientrare dal microfono.
      seguiUscita(contesto)
    }
    if (contesto.state === 'suspended') void contesto.resume()
    return contesto
  } catch {
    return null
  }
}

/** I suoni gia' scaricati e decodificati, per id. Vivono quanto la finestra. */
const decodificati = new Map<number, AudioBuffer>()

/**
 * Il file, aperto e messo in memoria come audio.
 *
 * Serve a tre cose: sapere quanti secondi dura, scrivere la durata accanto al
 * nome, e — quando e' troppo lungo — avere gia' in mano cio' che serve per
 * tagliarlo senza rileggere il file una seconda volta. Decodificare un
 * megabyte costa qualche decina di millisecondi.
 */
async function decodifica(file: File): Promise<AudioBuffer | null> {
  const ctx = prendiContesto()
  if (!ctx) return null
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer())
  } catch {
    // Un file che il browser non sa decodificare non e' per forza rotto — puo'
    // essere un formato che conosce solo il sistema — e non e' questo il posto
    // per dire di no: lo dira' il server guardando il tipo.
    return null
  }
}

export function usaSuoniSpazio({
  api,
  stanza,
  spazio,
  volume,
  sordina
}: {
  api: Api
  /** La stanza LiveKit: e' da li' che si manda e si riceve. */
  stanza: Room | null
  /** Lo spazio della chiamata, o null se e' una chiamata fra due persone. */
  spazio: number | null
  volume: number
  /** Chi ha chiuso le cuffie non sente nemmeno questi. */
  sordina: boolean
}): Pulsantiera {
  const [suoni, setSuoni] = useState<SuonoSpazio[]>([])
  const [limiti, setLimiti] = useState<LimitiSuoni | null>(null)
  const [moderatore, setModeratore] = useState(false)
  const [caricando, setCaricando] = useState(false)
  const [inCarica, setInCarica] = useState(false)
  const [avanzamento, setAvanzamento] = useState<{ fatto: number; totale: number } | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [attivo, setAttivo] = useState<number | null>(null)

  // Le manopole lette al momento di suonare, non al momento di costruire la
  // funzione: cambiare volume mentre un pannello e' aperto deve valere per il
  // suono dopo, senza rifare gli ascoltatori del canale dati.
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  const sordinaRef = useRef(sordina)
  sordinaRef.current = sordina

  const ultimaVolta = useRef(new Map<string, number>())
  const inCorso = useRef(0)

  const aggiorna = useCallback(() => {
    if (spazio === null) return
    setCaricando(true)
    api
      .suoni(spazio)
      .then((esito) => {
        setSuoni(esito.suoni)
        setLimiti(esito.limiti)
        setModeratore(esito.moderatore)
        setErrore(null)
      })
      .catch((e: unknown) => {
        setErrore(e instanceof ErroreApi ? e.message : frase('I cannot read the sounds'))
      })
      .finally(() => setCaricando(false))
  }, [api, spazio])

  useEffect(() => {
    if (spazio === null) return
    aggiorna()
  }, [aggiorna, spazio])

  /**
   * Suona qui, adesso.
   *
   * Non dice niente a nessuno: e' il pezzo che gira sia su chi ha premuto sia
   * su chi ha ricevuto il pacchetto, ed e' l'unico posto in cui si guarda la
   * sordina — chi ha chiuso le cuffie non sente gli altri, e questo e' un
   * altro.
   */
  const suonaQui = useCallback(
    async (id: number) => {
      if (spazio === null || sordinaRef.current) return
      if (inCorso.current >= INSIEME_MAX) return

      const ctx = prendiContesto()
      if (!ctx) return

      let suono = decodificati.get(id)
      if (!suono) {
        try {
          const byte = await api.scaricaSuono(spazio, id)
          suono = await ctx.decodeAudioData(byte)
          decodificati.set(id, suono)
        } catch {
          // Un suono che non si scarica o non si decodifica non e' un errore da
          // mostrare: quando succede, succede mentre qualcun altro ha premuto un
          // pulsante, e una finestra rossa in mezzo a una chiamata per un file
          // rotto e' peggio del silenzio.
          return
        }
      }

      const sorgente = ctx.createBufferSource()
      sorgente.buffer = suono
      const manopola = ctx.createGain()
      manopola.gain.value = Math.max(0, Math.min(1, volumeRef.current))
      sorgente.connect(manopola).connect(ctx.destination)

      inCorso.current += 1
      setAttivo(id)
      sorgente.onended = () => {
        inCorso.current = Math.max(0, inCorso.current - 1)
        setAttivo((quale) => (quale === id ? null : quale))
      }
      sorgente.start()
    },
    [api, spazio]
  )

  /**
   * Premuto: parte il pacchetto e parte il suono, in quest'ordine.
   *
   * Prima si manda e poi si suona perche' il pacchetto ci mette il tempo della
   * rete e la decodifica il tempo del disco: mandando dopo, chi preme
   * sentirebbe il suono in anticipo su tutti gli altri.
   *
   * Il passo minimo vale anche per se stessi, e usa la stessa mappa: e' il
   * modo piu' semplice di non poter tenere premuto.
   */
  const premi = useCallback(
    (id: number) => {
      if (spazio === null) return
      const io = stanza?.localParticipant
      const adesso = Date.now()
      const chiave = io?.identity ?? 'io'
      if (adesso - (ultimaVolta.current.get(chiave) ?? 0) < PASSO_MS) return
      ultimaVolta.current.set(chiave, adesso)

      if (io) {
        void io.publishData(
          new TextEncoder().encode(JSON.stringify({ tipo: 'suono', suono: id })),
          { reliable: true }
        )
      }
      void suonaQui(id)
    },
    [spazio, stanza, suonaQui]
  )

  /**
   * Ascolta il canale dati: i suoni degli altri, e i cambi di elenco.
   *
   * Un ascoltatore in piu' sulla stanza, accanto a quello della chat: la
   * stanza LiveKit e' un emettitore di eventi, e quello li' scarta cio' che non
   * conosce senza rompersi. Vuol dire che questa funzione non tocca
   * `usaSessione.ts`, che e' il file piu' grosso dell'applicazione.
   */
  useEffect(() => {
    if (!stanza || spazio === null) return

    const arrivato = (carico: Uint8Array, da?: RemoteParticipant): void => {
      let dati: { tipo?: unknown; suono?: unknown }
      try {
        dati = JSON.parse(new TextDecoder().decode(carico))
      } catch {
        return
      }

      if (dati.tipo === 'suoni-cambiati') {
        aggiorna()
        return
      }
      if (dati.tipo !== 'suono' || typeof dati.suono !== 'number') return

      // Il passo minimo si controlla **da questa parte**, e non solo da quella
      // di chi preme: il freno di chi manda e' una cortesia del suo client, e
      // un client cambiato a mano non ce l'ha. Chi riceve difende le proprie
      // orecchie da solo.
      const chi = da?.identity ?? '?'
      const adesso = Date.now()
      if (adesso - (ultimaVolta.current.get(chi) ?? 0) < PASSO_MS) return
      ultimaVolta.current.set(chi, adesso)

      void suonaQui(dati.suono)
    }

    stanza.on(RoomEvent.DataReceived, arrivato)
    return () => {
      stanza.off(RoomEvent.DataReceived, arrivato)
    }
  }, [aggiorna, spazio, stanza, suonaQui])

  /** Dillo agli altri: qualcosa e' cambiato, rileggete l'elenco. */
  const avvisaGliAltri = useCallback(() => {
    const io = stanza?.localParticipant
    if (!io) return
    void io.publishData(new TextEncoder().encode(JSON.stringify({ tipo: 'suoni-cambiati' })), {
      reliable: true
    })
  }, [stanza])

  /**
   * Carica dei file, uno dietro l'altro, prendendo il nome dal file.
   *
   * Venti mp3 scaricati da un sito di effetti sonori si buttano dentro tutti
   * insieme, e il nome se lo portano addosso: si sistemano dopo, con la
   * matita, quelli che avevano un nome scritto male. E' l'opposto di un modulo
   * che chiede nome ed emoji prima di ogni file — venti volte tre campi per
   * una cosa che si fa una sera sola.
   *
   * In fila e non in parallelo: i tetti li conta il server una richiesta per
   * volta, e venti caricamenti insieme sulla linea di casa arrivano tutti piu'
   * tardi di venti in fila. Chi fallisce non ferma gli altri — torna in fondo
   * con il suo motivo scritto accanto.
   */
  const carica = useCallback(
    async (files: File[]): Promise<Esito> => {
      if (spazio === null) return { messi: 0, falliti: [], tagliati: [], saltati: [] }
      setErrore(null)

      const falliti: Fallito[] = []
      const tagliati: string[] = []
      const saltati: string[] = []
      const nuovi: SuonoSpazio[] = []
      const totale = files.length

      /**
       * Quanti ne entrano ancora, contati **prima** di caricare qualunque byte.
       *
       * E' la correzione di un difetto che si vedeva solo con una cartella
       * intera: si trascinavano novanta effetti, l'applicazione li caricava
       * tutti e novanta — decodificando, tagliando e mandando ogni file — e
       * poi il server ne accettava dodici e diceva di no agli altri
       * settantotto. I byte erano gia' saliti: restavano sul disco del server
       * come allegati senza messaggio, in attesa dello spazzino, e il giro
       * dopo ricominciava da capo.
       *
       * Il numero e' il piu' piccolo dei due tetti: quello dello spazio e
       * quello a testa. Si tiene qui e scende a ogni suono aggiunto, invece di
       * rileggere `limiti` — che si aggiorna solo a fine giro.
       */
      let posti = limiti
        ? Math.max(
            0,
            Math.min(limiti.perSpazio - suoni.length, limiti.perPersona - limiti.miei)
          )
        : files.length

      /**
       * I nomi gia' sulla pulsantiera, per non rimettere cio' che c'e'.
       *
       * Trascinare due volte la stessa cartella e' la cosa piu' facile del
       * mondo — la prima volta ne entrano dodici, si fa posto, e si ritrascina
       * tutto. Senza questo controllo la seconda passata rimetterebbe anche i
       * dodici che erano gia' dentro, e la pulsantiera si riempirebbe di
       * coppie.
       *
       * Per nome e non per contenuto: il contenuto lo conosce solo il server,
       * che le impronte le ha, e chiedergliele per novanta file vorrebbe dire
       * novanta richieste per rispondere a una domanda che il nome risolve.
       */
      const gia = new Set(suoni.map((s) => s.nome.trim().toLowerCase()))

      setInCarica(true)
      setAvanzamento({ fatto: 0, totale })

      for (const [indice, file] of files.entries()) {
        setAvanzamento({ fatto: indice, totale })
        const etichetta = file.name

        const tipo = (file.type || '').toLowerCase()
        if (!TIPI.has(tipo)) {
          falliti.push({ nome: etichetta, motivo: frase('is not an audio file') })
          continue
        }
        // L'unico tetto di byte rimasto e' quello di cio' che si riesce a
        // tenere in memoria per decodificarlo. Quello del server non ferma
        // piu' niente: se il file lo sfonda, viene ricodificato per starci.
        if (illeggibile(file)) {
          falliti.push({ nome: etichetta, motivo: new TroppoGrosso().message })
          continue
        }

        // Il nome del file **originale**, ripulito. Il file che sale puo'
        // chiamarsi in un altro modo — quando viene tagliato e' un MP3 nuovo —
        // ma il nome del pulsante viene da qui.
        const nome = nomeDaFile(file.name)

        if (gia.has(nome.toLowerCase())) {
          saltati.push(etichetta)
          continue
        }
        if (posti <= 0) {
          // Non e' un errore del file: e' finito il posto. Si dice, e
          // soprattutto **non si carica**.
          falliti.push({ nome: etichetta, motivo: frase('there is no room left') })
          continue
        }

        try {
          // Lungo non vuol piu' dire no. Vuol dire che di questo file si
          // tengono i primi secondi concessi e il resto si butta: quello che
          // sale e' un MP3 nuovo, e chi ha caricato lo legge a fine giro.
          const pronto = await preparaSuono(file, await decodifica(file), limiti)
          if (pronto.accorciato) tagliati.push(etichetta)

          const allegato = await api.carica(pronto.file)
          const suono = await api.aggiungiSuono(spazio, {
            allegato: allegato.id,
            nome,
            durataMs: Math.round(pronto.secondi * 1000)
          })
          nuovi.push(suono)
          gia.add(nome.toLowerCase())
          posti -= 1
        } catch (e: unknown) {
          falliti.push({
            nome: etichetta,
            motivo: e instanceof ErroreApi ? e.message : 'caricamento interrotto'
          })
        }
      }

      if (nuovi.length > 0) {
        setSuoni((prima) => [...prima, ...nuovi])
        setLimiti((prima) => (prima ? { ...prima, miei: prima.miei + nuovi.length } : prima))
        avvisaGliAltri()
      }

      setInCarica(false)
      setAvanzamento(null)
      return { messi: nuovi.length, falliti, tagliati, saltati }
    },
    [api, avvisaGliAltri, limiti, spazio, suoni]
  )

  /** Cambia nome ed emoji di un suono gia' messo. */
  const rinomina = useCallback(
    async (id: number, dati: { nome: string; emoji: string | null }): Promise<boolean> => {
      if (spazio === null) return false
      try {
        const nuovo = await api.modificaSuono(spazio, id, dati)
        setSuoni((prima) => prima.map((s) => (s.id === id ? nuovo : s)))
        avvisaGliAltri()
        return true
      } catch (e: unknown) {
        setErrore(e instanceof ErroreApi ? e.message : frase('I cannot rename this sound'))
        return false
      }
    },
    [api, avvisaGliAltri, spazio]
  )

  const elimina = useCallback(
    async (id: number) => {
      if (spazio === null) return
      try {
        await api.eliminaSuono(spazio, id)
        setSuoni((prima) => prima.filter((s) => s.id !== id))
        setLimiti((prima) =>
          prima ? { ...prima, miei: Math.max(0, prima.miei - 1) } : prima
        )
        decodificati.delete(id)
        avvisaGliAltri()
      } catch (e: unknown) {
        setErrore(e instanceof ErroreApi ? e.message : frase('I cannot remove this sound'))
      }
    },
    [api, avvisaGliAltri, spazio]
  )

  const dimentica = useCallback(() => setErrore(null), [])

  return useMemo(
    () => ({
      possibile: spazio !== null,
      suoni,
      limiti,
      moderatore,
      puoCaricare: limiti?.puoCaricare !== false,
      caricando,
      inCarica,
      avanzamento,
      errore,
      attivo,
      aggiorna,
      premi,
      carica,
      rinomina,
      elimina,
      dimentica
    }),
    [
      aggiorna,
      attivo,
      avanzamento,
      carica,
      caricando,
      elimina,
      errore,
      dimentica,
      inCarica,
      limiti,
      moderatore,
      premi,
      rinomina,
      spazio,
      suoni
    ]
  )
}
