import { useCallback, useEffect, useRef, useState } from 'react'
import type { Canale, Evento, Messaggio, Ricevute } from '@shared/tipi'
import type { Api } from './api'

/**
 * Quanto resta acceso «sta scrivendo» dopo l'ultimo colpo ricevuto.
 *
 * Piu' lungo dell'intervallo con cui i colpi partono, e non di poco: se i due
 * numeri fossero vicini, un colpo in ritardo di mezzo secondo spegnerebbe e
 * riaccenderebbe la scritta, e una scritta che lampeggia si guarda invece di
 * leggersi.
 */
const DURA_SCRIVE = 5000

/** Ogni quanto si dice «sto scrivendo», al massimo. */
const RITMO_SCRIVE = 3000

/**
 * I messaggi di un canale.
 *
 * Lo storico si carica a pagine, dal fondo verso l'alto, e i messaggi nuovi
 * arrivano sul flusso degli eventi invece che con una richiesta. Cambiare
 * canale butta via tutto e ricomincia: tenere in memoria lo storico di venti
 * canali per il caso in cui si torni indietro costa piu' di quanto valga.
 */
export function usaChat(
  api: Api | null,
  canale: Canale | null,
  iscrivi: (callback: (evento: Evento) => void) => () => void
): {
  messaggi: Messaggio[]
  altri: boolean
  caricando: boolean
  errore: string | null
  /** Le due spunte, solo nelle conversazioni dirette. */
  ricevute: Ricevute | null
  risaliDiUnaPagina: () => void
  manda: (dati: { testo?: string; rispondeA?: number | null; allegati?: number[] }) => Promise<void>
  modifica: (id: number, testo: string) => Promise<void>
  elimina: (id: number) => Promise<void>
  reagisci: (id: number, emoji: string) => Promise<void>
  /** I messaggi fissati qui dentro, dal piu' recente. */
  fissati: Messaggio[]
  fissa: (id: number, fissato: boolean) => Promise<void>
  /** Chi sta scrivendo qui dentro adesso, senza di te. */
  scrivono: { utente: number; nome: string }[]
  /** Da chiamare mentre si scrive: si occupa lei di non esagerare. */
  segnalaCheScrivo: () => void
} {
  const [messaggi, setMessaggi] = useState<Messaggio[]>([])
  const [altri, setAltri] = useState(false)
  const [caricando, setCaricando] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  /**
   * Fin dove e' arrivato, e fin dove ha letto, chi sta dall'altra parte.
   *
   * `null` quando la domanda non ha senso: in un canale di spazio "gli e'
   * arrivato" non vuol dire niente — arrivato a chi, dei quaranta? — e infatti
   * il server lo manda solo per le conversazioni dirette.
   */
  const [ricevute, setRicevute] = useState<Ricevute | null>(null)
  /**
   * I messaggi fissati di questo canale, dal piu' recente.
   *
   * Tenuti a parte e non ricavati da `messaggi`: un fissato di sei mesi fa non
   * e' fra i cinquanta caricati, e cercarlo li' dentro vorrebbe dire trovarne
   * solo alcuni — cioe' un elenco che mente su quanti sono.
   */
  const [fissati, setFissati] = useState<Messaggio[]>([])

  /**
   * Chi sta scrivendo, e da quando.
   *
   * L'istante serve a farli scadere: non esiste un evento «ho smesso», e non
   * potrebbe esistere — chi chiude il portatile a meta' frase non manda
   * niente. Ogni colpo che arriva rimanda in avanti la scadenza; chi non ne
   * manda piu' sparisce da solo dopo qualche secondo.
   */
  const [scriventi, setScriventi] = useState<{ utente: number; nome: string; fino: number }[]>([])

  // L'ultimo messaggio che abbiamo segnato come letto. Serve a non ripetere la
  // stessa chiamata a ogni ridisegno.
  const lettoFino = useRef(0)

  /**
   * Il canale si riconosce dal suo id, non dall'oggetto che lo descrive.
   *
   * Chi chiama questo hook costruisce quell'oggetto a ogni render — per le
   * conversazioni dirette e' un canale finto messo insieme sul momento, per i
   * canali veri e' una voce dentro a un elenco che si rilegge a ogni evento del
   * server. In entrambi i casi l'identita' cambia in continuazione mentre il
   * canale resta lo stesso, e legare gli effetti a quell'identita' voleva dire
   * rifare tutto da capo per niente: la pagina di messaggi richiesta di nuovo,
   * l'elenco sostituito da uno equivalente, le spunte azzerate e ridisegnate.
   * E' lo sfarfallio che si vedeva nei diretti, dove gli eventi arrivano di
   * continuo — ogni "e' entrato", ogni "sta scrivendo".
   *
   * Peggio del tremolio c'era un giro che si alimentava da solo: rileggendo i
   * messaggi `lettoFino` tornava a zero, quindi si rimandava "letto fin qui",
   * il server rispondeva annunciando le ricevute, l'evento faceva ridisegnare,
   * e si ricominciava.
   *
   * Quello che cambia dentro all'oggetto e non e' l'id — il nome, i non letti,
   * l'argomento — riguarda chi lo disegna, e arriva li' comunque: non e' roba
   * per cui ricaricare la conversazione.
   */
  const idCanale = canale?.id ?? null

  // -- La prima pagina, a ogni cambio di canale ------------------------------

  useEffect(() => {
    if (!api || !idCanale) {
      setMessaggi([])
      setAltri(false)
      return
    }

    let valido = true
    setCaricando(true)
    setErrore(null)
    lettoFino.current = 0
    setRicevute(null)

    void api
      .messaggi(idCanale, { quanti: 50 })
      .then(({ messaggi, altri, ricevute }) => {
        if (!valido) return
        setMessaggi(messaggi)
        setAltri(altri)
        setRicevute(ricevute ?? null)
      })
      .catch((e) => valido && setErrore((e as Error).message))
      .finally(() => valido && setCaricando(false))

    return () => {
      // Cambiare canale mentre la pagina sta arrivando non deve far comparire
      // i messaggi di quello vecchio dentro a quello nuovo.
      valido = false
    }
  }, [api, idCanale])

  /**
   * I fissati si chiedono una volta per canale.
   *
   * Non insieme ai messaggi: quella richiesta e' quella che riempie lo schermo
   * e non deve aspettare una seconda risposta per farlo. Questa arriva quando
   * arriva, e finche' non c'e' la striscia dei fissati semplicemente non si
   * vede — che e' esattamente cio' che si vuole quando non ce ne sono.
   */
  useEffect(() => {
    setFissati([])
    if (!api || !idCanale) return
    let valido = true
    void api
      .fissati(idCanale)
      .then((r) => valido && setFissati(r.fissati))
      .catch(() => {
        // Un canale senza fissati e uno che non ha saputo rispondere si
        // vedono uguali, ed e' giusto: non c'e' niente da fare in nessuno
        // dei due casi.
      })
    return () => {
      valido = false
    }
  }, [api, idCanale])

  // -- Quello che arriva dal flusso ------------------------------------------

  useEffect(() => {
    if (!idCanale) return

    return iscrivi((evento) => {
      if (!('canale' in evento) || evento.canale !== idCanale) return

      if (evento.tipo === 'messaggio') {
        setMessaggi((prima) =>
          // Il proprio messaggio e' gia' stato aggiunto quando la POST e'
          // tornata: senza questo controllo comparirebbe due volte.
          prima.some((m) => m.id === evento.messaggio.id) ? prima : [...prima, evento.messaggio]
        )
        // Chi ha mandato ha finito di scrivere, e non c'e' bisogno che lo
        // dica: il messaggio e' la prova. Senza questa riga la scritta
        // resterebbe accesa per qualche secondo *sopra* al messaggio appena
        // arrivato, cioe' nel momento in cui e' piu' evidentemente falsa.
        const autore = evento.messaggio.autore
        setScriventi((prima) => prima.filter((s) => s.utente !== autore))
      } else if (evento.tipo === 'messaggio-modificato') {
        setMessaggi((prima) => prima.map((m) => (m.id === evento.messaggio.id ? evento.messaggio : m)))
      } else if (evento.tipo === 'messaggio-eliminato') {
        setMessaggi((prima) =>
          prima.map((m) => (m.id === evento.id ? { ...m, eliminato: true, testo: '', allegati: [], reazioni: [] } : m))
        )
      } else if (evento.tipo === 'ricevute') {
        setRicevute(evento.ricevute)
      } else if (evento.tipo === 'reazioni') {
        setMessaggi((prima) =>
          prima.map((m) => (m.id === evento.messaggio ? { ...m, reazioni: evento.reazioni } : m))
        )
      } else if (evento.tipo === 'scrive') {
        const fino = Date.now() + DURA_SCRIVE
        setScriventi((prima) => [
          ...prima.filter((s) => s.utente !== evento.utente),
          { utente: evento.utente, nome: evento.nome, fino }
        ])
      } else if (evento.tipo === 'messaggio-fissato') {
        const quale = evento.messaggio
        setMessaggi((prima) => prima.map((m) => (m.id === quale.id ? quale : m)))
        setFissati((prima) => {
          const senza = prima.filter((m) => m.id !== quale.id)
          if (!quale.fissato) return senza
          // In ordine di quando sono stati fissati, i piu' recenti in cima:
          // e' lo stesso ordine che manda il server, e vale mantenerlo qui
          // invece di richiedere l'elenco a ogni puntina premuta.
          return [quale, ...senza].sort((a, b) => b.fissato - a.fissato)
        })
      }
    })
  }, [idCanale, iscrivi])

  /**
   * Il giro che fa scadere chi ha smesso di scrivere.
   *
   * Gira solo quando c'e' qualcuno: un intervallo acceso su una chat ferma
   * sarebbe un risveglio al secondo per non fare niente, moltiplicato per
   * quante finestre di chat sono aperte.
   */
  useEffect(() => {
    if (scriventi.length === 0) return
    const passo = window.setInterval(() => {
      const adesso = Date.now()
      setScriventi((prima) => {
        const vivi = prima.filter((s) => s.fino > adesso)
        return vivi.length === prima.length ? prima : vivi
      })
    }, 1000)
    return () => window.clearInterval(passo)
  }, [scriventi.length])

  /**
   * Dice agli altri che si sta scrivendo, senza esagerare.
   *
   * Una richiesta a ogni tasto sarebbe una richiesta ogni ottanta millisecondi
   * per una scritta che ne dura quattromila. Se ne manda una e poi si tace per
   * un pezzo: chi riceve tiene comunque acceso piu' a lungo dell'intervallo
   * fra due colpi, quindi la scritta non lampeggia.
   */
  const ultimoColpo = useRef(0)
  const segnalaCheScrivo = useCallback((): void => {
    if (!api || !idCanale) return
    const adesso = Date.now()
    if (adesso - ultimoColpo.current < RITMO_SCRIVE) return
    ultimoColpo.current = adesso
    api.stoScrivendo(idCanale)
  }, [api, idCanale])

  // Cambiando canale il conto riparte: il colpo mandato di la' non vale di qua.
  useEffect(() => {
    ultimoColpo.current = 0
    setScriventi([])
  }, [idCanale])

  // -- Segnare come letto ----------------------------------------------------

  /**
   * Letto vuol dire guardato.
   *
   * La condizione non e' "il canale e' aperto" ma "il canale e' aperto e la
   * finestra si vede". Sono due cose diverse: chi lascia PulseTalk aperto su
   * un canale e va a lavorare altrove non sta leggendo niente, e segnare come
   * letto in quel caso vuol dire che il numero blu non comparira' mai — cioe'
   * esattamente il difetto opposto a quello che si vuole togliere.
   *
   * Tornando a guardare, si segna: e' il `visibilitychange` qui sotto.
   */
  const visibile = (): boolean =>
    typeof document === 'undefined' || document.visibilityState !== 'hidden'

  // L'ultimo id sta in un ref e non fra le dipendenze: serve al gestore della
  // visibilita', che vive quanto il canale e non quanto l'elenco dei messaggi.
  const ultimoId = useRef(0)
  ultimoId.current = messaggi.length ? messaggi[messaggi.length - 1].id : 0

  const segnaFinQui = useCallback(() => {
    if (!api || !idCanale || !visibile()) return
    const ultimo = ultimoId.current
    if (!ultimo || ultimo <= lettoFino.current) return

    // Si segna prima e si disfa in caso di errore, invece di segnare dopo la
    // risposta: senza, ogni ridisegno mentre la richiesta e' in volo ne
    // manderebbe un'altra uguale.
    const prima = lettoFino.current
    lettoFino.current = ultimo

    void api.segnaLetto(idCanale, ultimo).catch(() => {
      // Un pallino che resta acceso e' fastidioso, non grave: non vale un
      // errore in faccia a chi sta leggendo. Si rimette pero' il segnaposto
      // dov'era, cosi' il prossimo messaggio riprova invece di lasciarlo
      // acceso per sempre.
      if (lettoFino.current === ultimo) lettoFino.current = prima
    })
  }, [api, idCanale])

  useEffect(() => {
    if (messaggi.length === 0) return
    segnaFinQui()
  }, [messaggi, segnaFinQui])

  useEffect(() => {
    if (typeof document === 'undefined') return
    const quando = (): void => segnaFinQui()
    document.addEventListener('visibilitychange', quando)
    window.addEventListener('focus', quando)
    return () => {
      document.removeEventListener('visibilitychange', quando)
      window.removeEventListener('focus', quando)
    }
  }, [segnaFinQui])

  // -- Le azioni -------------------------------------------------------------

  const risaliDiUnaPagina = useCallback(() => {
    if (!api || !idCanale || caricando || !altri || messaggi.length === 0) return
    setCaricando(true)
    void api
      .messaggi(idCanale, { prima: messaggi[0].id, quanti: 50 })
      .then((piu) => {
        setMessaggi((prima) => [...piu.messaggi, ...prima])
        setAltri(piu.altri)
      })
      .catch((e) => setErrore((e as Error).message))
      .finally(() => setCaricando(false))
  }, [api, idCanale, caricando, altri, messaggi])

  const manda = useCallback(
    async (dati: { testo?: string; rispondeA?: number | null; allegati?: number[] }) => {
      if (!api || !idCanale) return
      const { messaggio } = await api.scrivi(idCanale, dati)
      // Si aggiunge subito, senza aspettare il proprio evento dal flusso: chi
      // scrive deve vedere il messaggio comparire nell'istante in cui preme
      // Invio, non dopo un giro di rete.
      setMessaggi((prima) => (prima.some((m) => m.id === messaggio.id) ? prima : [...prima, messaggio]))
    },
    [api, idCanale]
  )

  const modifica = useCallback(
    async (id: number, testo: string) => {
      if (!api) return
      const { messaggio } = await api.modificaMessaggio(id, testo)
      setMessaggi((prima) => prima.map((m) => (m.id === id ? messaggio : m)))
    },
    [api]
  )

  const elimina = useCallback(
    async (id: number) => {
      if (!api) return
      await api.eliminaMessaggio(id)
      setMessaggi((prima) =>
        prima.map((m) => (m.id === id ? { ...m, eliminato: true, testo: '', allegati: [], reazioni: [] } : m))
      )
    },
    [api]
  )

  const reagisci = useCallback(
    async (id: number, emoji: string) => {
      if (!api) return
      const { reazioni } = await api.reagisci(id, emoji)
      setMessaggi((prima) => prima.map((m) => (m.id === id ? { ...m, reazioni } : m)))
    },
    [api]
  )

  /**
   * Fissa o libera.
   *
   * Non tocca niente qui: l'evento torna indietro anche a chi ha premuto, e ad
   * aggiornare l'elenco e' quello. Anticiparlo qui vorrebbe dire scrivere due
   * volte la stessa cosa in due punti diversi, e il giorno in cui i due punti
   * non concordano piu' e' il giorno in cui la puntina mostra il contrario di
   * quello che il server ha scritto.
   */
  const fissa = useCallback(
    async (id: number, fissato: boolean): Promise<void> => {
      if (!api) return
      await api.fissaMessaggio(id, fissato)
    },
    [api]
  )

  return {
    fissati,
    fissa,
    scrivono: scriventi.map(({ utente, nome }) => ({ utente, nome })),
    segnalaCheScrivo,
    messaggi,
    altri,
    caricando,
    errore,
    ricevute,
    risaliDiUnaPagina,
    manda,
    modifica,
    elimina,
    reagisci
  }
}
