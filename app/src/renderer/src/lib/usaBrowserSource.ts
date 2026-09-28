import { useCallback, useEffect, useRef, useState } from 'react'
import { RoomEvent, type Participant, type Room } from 'livekit-client'
import type { Api } from './api'
import { frase } from './usaLingua'

/**
 * Le browser source: una finestra che OBS apre su una persona sola.
 *
 * ## Cos'e', in due righe
 *
 * Un indirizzo che si incolla dentro a OBS e che mostra **una** persona della
 * chiamata — la sua camera se ce l'ha accesa, altrimenti la sua immagine o il
 * suo personaggio — su fondo trasparente, senza riquadri, senza nomi, senza
 * niente della finestra di PulseTalk attorno. Chi fa una diretta compone la
 * scena come vuole invece di riprendere una schermata intera.
 *
 * ## Il permesso vive negli attributi, come quello delle registrazioni
 *
 * Stessa scelta e stesse ragioni (vedi `usaRegistrazione.ts`): un permesso
 * dato in una chiamata deve durare **quanto quella chiamata**, e un permesso
 * sul server durerebbe finche' qualcuno non si ricorda di toglierlo. Uscendo
 * dalla stanza gli attributi se ne vanno da soli, ed e' esattamente cio' che
 * si vuole da un «va bene, riprendimi».
 *
 * Due attributi e non uno, e sono due cose diverse:
 *
 *   `obs-chiedo`  chi vuole le sorgenti scrive un numero. E' una domanda a
 *                 tutti, non a qualcuno: chi la fa sta preparando una scena e
 *                 le vuole tutte, e chiederle una per volta sarebbe premere
 *                 dieci pulsanti per fare una cosa sola.
 *   `obs-chiave`  la risposta: il numero della domanda a cui si risponde, e la
 *                 chiave se e' un si'. Chiave vuota vuol dire no.
 *
 * Il numero della domanda e' quello che rende il si' **di quella volta**.
 * Senza, un permesso dato stamattina varrebbe per una richiesta fatta stasera
 * da un altro — che e' precisamente il genere di permesso che nessuno ha dato.
 *
 * ## Perche' la chiave passa dagli attributi e non dal server
 *
 * Perche' e' la strada corta e la strada onesta insieme. La chiave la emette
 * il server a **chi acconsente** (vedi `routes/browser-source.mjs`), e da li'
 * deve arrivare a chi l'ha chiesta: passandola per gli attributi la vede chi e'
 * in stanza e nessun altro, non c'e' nessun elenco da tenere sul disco, e
 * quando la chiamata finisce non resta niente da nessuna parte.
 *
 * Vuol dire che la vede **tutta la stanza** e non solo chi ha premuto. E' un
 * effetto voluto e non un buco: la domanda che si e' letta era «vuoi che si
 * possa fare una finestra su di te», non «vuoi che Tizio possa». Chi ha detto
 * di si' l'ha detto alla chiamata.
 */

/** Chi chiede. Il valore e' il numero della domanda, in millisecondi. */
const CHIEDO = 'obs-chiedo'

/** Chi risponde. Dentro: a quale domanda, e la chiave se e' un si'. */
const CHIAVE = 'obs-chiave'

interface Risposta {
  /** Il numero della domanda a cui questa risponde. */
  n: number
  /** Vuota vuol dire no. */
  chiave: string
}

/** La domanda che qualcuno ha fatto, e a cui non ho ancora risposto. */
export interface DomandaSorgente {
  n: number
  /** Chi l'ha fatta, col suo nome. */
  da: string
}

export interface Sorgenti {
  /** Chi ha detto di si', e con quale chiave. Per identita' — `u12`. */
  chiavi: Map<string, string>
  /** Chi ha detto di no: si sa che ha risposto, e che la risposta era no. */
  rifiutano: Set<string>
  /** La domanda rivolta a me, se c'e'. */
  domanda: DomandaSorgente | null
  /** Rispondo: un si' emette la chiave, un no scrive un no. */
  rispondi: (si: boolean) => Promise<void>
  /** Chiedo a tutti quelli in stanza. */
  chiediATutti: () => void
  /** L'indirizzo da incollare in OBS, o null se quella persona non ha acconsentito. */
  linkDi: (identita: string) => string | null
  /** L'ultimo intoppo, da mostrare una volta. */
  errore: string | null
  /** Dimentica l'intoppo. */
  scordaErrore: () => void
}

function leggi<T>(grezzo: string | undefined): T | null {
  if (!grezzo) return null
  try {
    return JSON.parse(grezzo) as T
  } catch {
    return null
  }
}

/**
 * L'indirizzo intero, che si compone qui e non sul server.
 *
 * Il server non sa da quale porta ci si e' arrivati: dietro a un reverse proxy
 * conosce il suo `localhost:8080` e non `https://talk.casa.it`, e un indirizzo
 * scritto li' dentro sarebbe giusto su una macchina sola. Qui invece si sa —
 * e' l'indirizzo con cui questa applicazione ha fatto l'accesso.
 *
 * La chiave sta dopo il cancelletto e non nel percorso: cosi' non finisce nei
 * log del server, non nel `Referer` di nessuno, e non nelle statistiche di un
 * proxy in mezzo. Il browser di OBS la legge lo stesso, perche' il pezzo dopo
 * il cancelletto e' l'unico che resta al client.
 */
function indirizzo(base: string, chiave: string): string {
  return `${base.replace(/\/+$/, '')}/obs.html#${chiave}`
}

export function usaBrowserSource(
  stanza: Room | null,
  {
    api,
    canale,
    /** Spenta, non fa niente e non mostra niente: e' l'interruttore della scheda. */
    accesa
  }: { api: Api | null; canale: number | null; accesa: boolean }
): Sorgenti {
  const [chiavi, setChiavi] = useState<Map<string, string>>(new Map())
  const [rifiutano, setRifiutano] = useState<Set<string>>(new Set())
  const [domanda, setDomanda] = useState<DomandaSorgente | null>(null)
  const [errore, setErrore] = useState<string | null>(null)

  /** L'ultima domanda fatta da me: non e' una domanda a me. */
  const mia = useRef<number | null>(null)

  const rileggi = useCallback((): void => {
    if (!stanza) return
    const tutti: Participant[] = [stanza.localParticipant, ...stanza.remoteParticipants.values()]

    const trovate = new Map<string, string>()
    const no = new Set<string>()
    for (const p of tutti) {
      const r = leggi<Risposta>(p.attributes?.[CHIAVE])
      if (!r) continue
      if (r.chiave) trovate.set(p.identity, r.chiave)
      else no.add(p.identity)
    }
    setChiavi(trovate)
    setRifiutano(no)

    /*
     * La domanda rivolta a me.
     *
     * Solo fra i remoti, e solo se non le ho gia' risposto: la mia stessa
     * domanda non e' una domanda a me, e aver risposto a quella di prima non
     * e' aver risposto a questa.
     *
     * Se ho gia' una chiave valida per una domanda **piu' recente** non
     * ricomincio da capo: due persone che premono il pulsante a dieci secondi
     * di distanza non devono produrre due finestre identiche.
     */
    const miaRisposta = leggi<Risposta>(stanza.localParticipant.attributes?.[CHIAVE])
    let trovata: DomandaSorgente | null = null
    for (const p of stanza.remoteParticipants.values()) {
      const n = Number(p.attributes?.[CHIEDO] ?? 0)
      if (!Number.isFinite(n) || n <= 0) continue
      if (miaRisposta && miaRisposta.n >= n) continue
      if (mia.current !== null && mia.current >= n) continue
      if (!trovata || n > trovata.n) trovata = { n, da: p.name || p.identity }
    }
    setDomanda(trovata)
  }, [stanza])

  useEffect(() => {
    if (!stanza) {
      setChiavi(new Map())
      setRifiutano(new Set())
      setDomanda(null)
      return
    }
    rileggi()
    stanza
      .on(RoomEvent.ParticipantAttributesChanged, rileggi)
      .on(RoomEvent.ParticipantConnected, rileggi)
      .on(RoomEvent.ParticipantDisconnected, rileggi)
      .on(RoomEvent.Connected, rileggi)
    return () => {
      stanza
        .off(RoomEvent.ParticipantAttributesChanged, rileggi)
        .off(RoomEvent.ParticipantConnected, rileggi)
        .off(RoomEvent.ParticipantDisconnected, rileggi)
        .off(RoomEvent.Connected, rileggi)
    }
  }, [stanza, rileggi])

  // Un errore che resta li' per sempre diventa parte dell'arredamento.
  useEffect(() => {
    if (!errore) return
    const via = window.setTimeout(() => setErrore(null), 8000)
    return () => window.clearTimeout(via)
  }, [errore])

  /**
   * La risposta, ed e' l'unico punto in cui si emette una chiave.
   *
   * Si emette **dopo** il si' e non prima: una chiave firmata e' gia' una
   * finestra aperta, e tenerne una pronta «casomai qualcuno acconsenta»
   * vorrebbe dire che il permesso non e' quello che la fa esistere.
   *
   * Il no si scrive lo stesso, e non e' un silenzio: senza, chi ha chiesto
   * vedrebbe per sempre una voce grigia senza sapere se sia un rifiuto o
   * qualcuno che sta ancora leggendo.
   */
  const rispondi = useCallback(
    async (si: boolean): Promise<void> => {
      if (!stanza || !domanda) return
      const n = domanda.n
      setDomanda(null)

      let chiave = ''
      if (si) {
        if (!api || canale === null) {
          setErrore(frase('There is no channel here to attach a source to.'))
          return
        }
        try {
          chiave = (await api.creaBrowserSource(canale)).chiave
        } catch (e) {
          setErrore(e instanceof Error ? e.message : frase('The source did not start.'))
          return
        }
      }

      const risposta: Risposta = { n, chiave }
      await stanza.localParticipant
        .setAttributes({ [CHIAVE]: JSON.stringify(risposta) })
        .catch(() => setErrore(frase('The answer did not reach the others.')))
    },
    [stanza, domanda, api, canale]
  )

  /**
   * La domanda a tutti, che e' un numero e nient'altro.
   *
   * Il numero e' l'ora in millisecondi: cresce sempre, non si ripete, e non ha
   * bisogno di un contatore da tenere d'accordo fra macchine diverse. Serve
   * solo a distinguere questa richiesta dalla precedente.
   */
  const chiediATutti = useCallback((): void => {
    if (!stanza) return
    const n = Date.now()
    mia.current = n
    void stanza.localParticipant
      .setAttributes({ [CHIEDO]: String(n) })
      .catch(() => setErrore(frase('The request did not go out.')))
  }, [stanza])

  const linkDi = useCallback(
    (identita: string): string | null => {
      if (!accesa || !api) return null
      const chiave = chiavi.get(identita)
      return chiave ? indirizzo(api.base, chiave) : null
    },
    [accesa, api, chiavi]
  )

  return {
    chiavi,
    rifiutano,
    // Spenta, la domanda non si mostra nemmeno: chi ha la scheda chiusa non
    // sta preparando nessuna scena, e una finestra che chiede il permesso per
    // una cosa che non si sta facendo e' solo un'interruzione.
    domanda: accesa ? domanda : null,
    rispondi,
    chiediATutti,
    linkDi,
    errore,
    scordaErrore: () => setErrore(null)
  }
}
