import { useCallback, useEffect, useRef, useState } from 'react'
import { RoomEvent, Room, Track, type RemoteParticipant, type Room as Stanza } from 'livekit-client'
import type { Api } from './api'
import { suona } from './suoni'
import { frase, traduciOra } from './usaLingua'

/**
 * Il sussurro: due che parlano fra loro senza uscire dalla chiamata.
 *
 * ## Cosa succede davvero
 *
 * I due restano nella stanza grande e continuano a **sentire** tutto: nessuno
 * si perde niente di cio' che si dice. Quello che cambia e' dove va il loro
 * microfono — si spegne di la' e si accende in una stanzetta a due, aperta
 * apposta sulla SFU (vedi `routes/sussurro.mjs`).
 *
 * Per gli altri sono due persone che hanno chiuso il microfono. Non e' una
 * finzione: l'hanno chiuso davvero. Non c'e' nessun trucco grafico che finge
 * un silenzio, e non ce ne sarebbe potuto essere uno onesto — far vedere una
 * traccia che sale mentre non sale sarebbe raccontare una bugia agli altri
 * client, e quelli si fidano di noi.
 *
 * ## Perche' una stanza vera
 *
 * Perche' l'unico audio privato e' quello che il server non manda. La strada
 * corta — una seconda traccia nella stanza grande, con gli altri client
 * gentilmente pregati di non ascoltarla — e' la stessa idea che `sfu.mjs`
 * rifiuta per le cuffie forzate: un client modificato ascolta lo stesso.
 *
 * ## L'invito e' un messaggio diretto, non un attributo
 *
 * Gli attributi del partecipante li leggono **tutti** quelli in stanza: ci
 * passano il consenso alla registrazione e quello delle browser source, e va
 * bene, perche' quelli riguardano la stanza. Un sussurro no — «posso dirti una
 * cosa nell'orecchio» chiesto a voce alta non e' la stessa domanda. Quindi
 * `publishData` con `destinationIdentities`, che il server consegna soltanto a
 * chi e' scritto sopra.
 *
 * Vuol dire anche che chi rifiuta rifiuta in silenzio: nessun altro sa che gli
 * e' stato chiesto niente.
 */

/** Il tipo dei messaggi diretti che si scambiano i due. Uno solo, con dentro un verbo. */
const TIPO = 'sussurro'

type Cosa = 'invito' | 'si' | 'no' | 'fine'

interface Messaggio {
  tipo: typeof TIPO
  cosa: Cosa
  /** Il numero dell'invito: distingue questo dal precedente. */
  n: number
}

/** L'invito che qualcuno mi ha fatto, e a cui non ho ancora risposto. */
export interface Invito {
  n: number
  /** Chi l'ha fatto: `u12`. */
  da: string
  nome: string
}

export interface Sussurro {
  /** Con chi si sta sussurrando adesso, per identita'. Nullo: con nessuno. */
  con: string | null
  /** Vero mentre si aspetta che l'altro risponda. */
  inAttesa: boolean
  /** L'invito ricevuto e non ancora risposto. */
  invito: Invito | null
  /** Chiedi a qualcuno. */
  chiedi: (identita: string) => void
  /** Rispondi all'invito qui sopra. */
  rispondi: (si: boolean) => void
  /** Chiudi il sussurro in corso. */
  chiudi: () => void
  /** L'ultimo intoppo, da mostrare una volta. */
  errore: string | null
}

const vuoto: Sussurro = {
  con: null,
  inAttesa: false,
  invito: null,
  chiedi: () => {},
  rispondi: () => {},
  chiudi: () => {},
  errore: null
}

/**
 * Quanto si aspetta una risposta prima di lasciar perdere.
 *
 * Un invito che resta appeso per sempre e' un pulsante che non torna piu'
 * premibile: chi ha chiesto resta «in attesa» anche quando dall'altra parte
 * hanno chiuso il computer. Mezzo minuto e' piu' del tempo che serve a
 * leggere una riga e premere un tasto, e meno di quanto serve a dimenticarsi
 * di aver chiesto.
 */
const ATTESA_MS = 30_000

const idDi = (identita: string): number => Number(identita.slice(1))

export function usaSussurro(
  stanzaGrande: Stanza | null,
  {
    api,
    canale,
    /** Spegne il microfono di la' mentre si sussurra, e poi lo rimette. */
    mutoNellaGrande,
    ascoltaAnche,
    microfonoId,
    altoparlanteId
  }: {
    api: Api | null
    canale: number | null
    mutoNellaGrande: (attivo: boolean) => void
    /** Fa arrivare la voce del sussurro al rilevatore, cosi' la bocca si muove. */
    ascoltaAnche: (identita: string, traccia: MediaStreamTrack | null) => void
    /**
     * Il microfono scelto nelle impostazioni, e va detto anche qui.
     *
     * La stanzetta apre una **seconda** presa sullo stesso dispositivo, con la
     * catena di serie di livekit invece di quella dell'applicazione. Senza
     * dirgli quale, prenderebbe quello di sistema — che su un computer con due
     * microfoni e' quasi sempre l'altro, e il guasto sarebbe «sussurro e non
     * mi sente».
     */
    microfonoId?: string | null
    altoparlanteId?: string | null
  }
): Sussurro {
  const [con, setCon] = useState<string | null>(null)
  const [inAttesa, setInAttesa] = useState(false)
  const [invito, setInvito] = useState<Invito | null>(null)
  const [errore, setErrore] = useState<string | null>(null)

  /** La stanzetta, che non passa da React: la si apre e la si chiude a mano. */
  const stanzetta = useRef<Room | null>(null)
  /** L'elemento a cui e' appesa la voce dell'altro. */
  const orecchio = useRef<HTMLAudioElement | null>(null)
  /** Il numero dell'invito mandato, per riconoscere la risposta giusta. */
  const mio = useRef<number>(0)
  /** Chi ho invitato: serve fra la domanda e il si'. */
  const invitato = useRef<string | null>(null)
  /** Di chi ho passato la voce al rilevatore, per potergliela togliere. */
  const ascoltato = useRef<string | null>(null)

  const manda = useCallback(
    (a: string, cosa: Cosa, n: number): void => {
      if (!stanzaGrande) return
      const messaggio: Messaggio = { tipo: TIPO, cosa, n }
      void stanzaGrande.localParticipant
        .publishData(new TextEncoder().encode(JSON.stringify(messaggio)), {
          reliable: true,
          destinationIdentities: [a]
        })
        .catch(() => setErrore(frase('The message did not arrive.')))
    },
    [stanzaGrande]
  )

  /**
   * Chiude la stanzetta e rimette il microfono dov'era.
   *
   * Scritta come funzione senza dipendenze da React e tenuta in un ref perche'
   * la chiamano quattro posti diversi — il pulsante, il messaggio dell'altro,
   * l'altro che se ne va, e lo smontaggio — e in almeno uno di quelli lo stato
   * di React e' gia' andato.
   */
  const chiudiTutto = useRef<() => void>(() => {})
  chiudiTutto.current = (): void => {
    const aperta = stanzetta.current
    stanzetta.current = null
    orecchio.current?.remove()
    orecchio.current = null
    if (ascoltato.current) {
      ascoltaAnche(ascoltato.current, null)
      ascoltato.current = null
    }
    if (aperta) void aperta.disconnect()
    invitato.current = null
    mio.current = 0
    setCon(null)
    setInAttesa(false)
    // Solo se c'era qualcosa da chiudere: rimettere il microfono di una stanza
    // in cui non si e' mai smesso di parlare lo riaccenderebbe a chi lo aveva
    // spento a mano.
    if (aperta) mutoNellaGrande(false)
  }

  /**
   * Entra nella stanzetta con qualcuno.
   *
   * L'ordine conta: prima si e' dentro e si pubblica, poi si spegne il
   * microfono di la'. Al contrario ci sarebbe mezzo secondo in cui non si parla
   * da nessuna parte — e in mezzo secondo si dice la prima parola, che e'
   * proprio quella che si voleva dire di nascosto.
   */
  const entra = useCallback(
    async (altro: string): Promise<void> => {
      if (!api || canale === null) return
      if (stanzetta.current) return
      try {
        const { gettone, sfuUrl } = await api.apriSussurro(canale, idDi(altro))
        const dentro = new Room()
        stanzetta.current = dentro

        dentro.on(RoomEvent.TrackSubscribed, (traccia) => {
          if (traccia.kind !== Track.Kind.Audio) return
          orecchio.current?.remove()
          const elemento = traccia.attach() as HTMLAudioElement
          elemento.style.display = 'none'
          document.body.appendChild(elemento)
          orecchio.current = elemento
          void elemento.play().catch(() => {})

          // E la stessa voce anche al rilevatore, sotto il nome vero di chi
          // parla: e' cio' che fa muovere la bocca del suo personaggio e
          // accendere il bordo del suo riquadro. Senza, i due si guarderebbero
          // due facce immobili mentre si stanno parlando.
          if (traccia.mediaStreamTrack) {
            ascoltato.current = altro
            ascoltaAnche(altro, traccia.mediaStreamTrack)
          }
        })

        // Chi se ne va dalla stanzetta chiude il sussurro: e' l'altro che ha
        // premuto «chiudi», o che ha perso la connessione. In tutti e due i
        // casi qui non resta niente da fare se non tornare com'era.
        dentro.on(RoomEvent.ParticipantDisconnected, () => chiudiTutto.current())

        await dentro.connect(sfuUrl, gettone)
        if (altoparlanteId) {
          await dentro.switchActiveDevice('audiooutput', altoparlanteId).catch(() => {})
        }
        await dentro.localParticipant.setMicrophoneEnabled(
          true,
          microfonoId ? { deviceId: { exact: microfonoId } } : undefined
        )

        mutoNellaGrande(true)
        setCon(altro)
        setInAttesa(false)
        suona('microfonoAcceso')
      } catch (e) {
        chiudiTutto.current()
        setErrore(e instanceof Error ? e.message : frase('The whisper did not start.'))
      }
    },
    [api, canale, microfonoId, altoparlanteId, mutoNellaGrande, ascoltaAnche]
  )

  const chiedi = useCallback(
    (altro: string): void => {
      if (!stanzaGrande || stanzetta.current) return
      const n = Date.now()
      mio.current = n
      invitato.current = altro
      setInAttesa(true)
      setErrore(null)
      manda(altro, 'invito', n)
    },
    [stanzaGrande, manda]
  )

  const rispondi = useCallback(
    (si: boolean): void => {
      const attuale = invito
      setInvito(null)
      if (!attuale) return
      manda(attuale.da, si ? 'si' : 'no', attuale.n)
      if (si) void entra(attuale.da)
    },
    [invito, manda, entra]
  )

  const chiudi = useCallback((): void => {
    const altro = con ?? invitato.current
    if (altro) manda(altro, 'fine', mio.current)
    chiudiTutto.current()
  }, [con, manda])

  // -- I messaggi che arrivano ------------------------------------------------

  useEffect(() => {
    if (!stanzaGrande) return

    const arriva = (carico: Uint8Array, da?: RemoteParticipant): void => {
      if (!da) return
      let dati: Messaggio
      try {
        dati = JSON.parse(new TextDecoder().decode(carico)) as Messaggio
      } catch {
        return
      }
      if (dati?.tipo !== TIPO) return

      if (dati.cosa === 'invito') {
        // Gia' dentro a un sussurro: si risponde di no da soli, senza far
        // comparire niente. Chi sta parlando con qualcuno non deve trovarsi
        // una finestra davanti nel mezzo di una frase, e chi ha chiesto merita
        // una risposta invece di un silenzio.
        if (stanzetta.current) return void manda(da.identity, 'no', dati.n)
        setInvito({ n: dati.n, da: da.identity, nome: da.name || da.identity })
        return
      }

      if (dati.cosa === 'si') {
        if (dati.n !== mio.current || da.identity !== invitato.current) return
        void entra(da.identity)
        return
      }

      if (dati.cosa === 'no') {
        if (dati.n !== mio.current) return
        invitato.current = null
        mio.current = 0
        setInAttesa(false)
        setErrore(traduciOra('{nome} cannot right now.', { nome: da.name || da.identity }))
        return
      }

      if (dati.cosa === 'fine') {
        // Anche l'invito ancora aperto: chi si e' ripensato prima che l'altro
        // rispondesse deve poter ritirare la domanda.
        setInvito((c) => (c && c.da === da.identity ? null : c))
        chiudiTutto.current()
      }
    }

    /*
     * Chi esce dalla chiamata esce anche dal sussurro.
     *
     * Senza, restando dentro alla stanzetta col microfono spento di la', si
     * finirebbe a parlare da soli in una stanza vuota — muti per tutti gli
     * altri, e senza un modo ovvio di accorgersene.
     */
    const seNeVa = (chi: RemoteParticipant): void => {
      if (chi.identity === con || chi.identity === invitato.current) chiudiTutto.current()
    }

    stanzaGrande.on(RoomEvent.DataReceived, arriva).on(RoomEvent.ParticipantDisconnected, seNeVa)
    return () => {
      stanzaGrande.off(RoomEvent.DataReceived, arriva).off(RoomEvent.ParticipantDisconnected, seNeVa)
    }
  }, [stanzaGrande, con, entra, manda])

  // Uscendo dalla chiamata grande cade anche la stanzetta: un sussurro senza
  // la stanza attorno non e' piu' un sussurro, e' una telefonata.
  useEffect(() => {
    if (stanzaGrande) return
    chiudiTutto.current()
  }, [stanzaGrande])

  // Smontando, si chiude. Vale al cambio di canale e alla chiusura della
  // finestra: una stanzetta lasciata aperta continuerebbe a mandare il
  // microfono a qualcuno che non c'e' piu' nessuno ad ascoltare.
  useEffect(() => () => chiudiTutto.current(), [])

  // L'attesa non dura per sempre.
  useEffect(() => {
    if (!inAttesa) return
    const via = window.setTimeout(() => {
      invitato.current = null
      mio.current = 0
      setInAttesa(false)
      setErrore(frase('No answer.'))
    }, ATTESA_MS)
    return () => window.clearTimeout(via)
  }, [inAttesa])

  // Un invito che nessuno guarda non resta li' tutta la sera.
  useEffect(() => {
    if (!invito) return
    const via = window.setTimeout(() => setInvito(null), ATTESA_MS)
    return () => window.clearTimeout(via)
  }, [invito])

  // Un errore che resta li' per sempre diventa parte dell'arredamento.
  useEffect(() => {
    if (!errore) return
    const via = window.setTimeout(() => setErrore(null), 6000)
    return () => window.clearTimeout(via)
  }, [errore])

  if (!stanzaGrande) return vuoto
  return { con, inAttesa, invito, chiedi, rispondi, chiudi, errore }
}
