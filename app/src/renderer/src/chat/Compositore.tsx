import { useEffect, useRef, useState } from 'react'
import type { Allegato, Canale, Messaggio } from '@shared/tipi'
import type { Api, RisultatoGif, RisultatoImmagineWeb } from '../lib/api'
import { Avviso, Didascalia } from '../ui'
import { Chiudi, Globo, Graffetta, Immagine, Lente, Scintille } from '../icone'
import { usaT } from '../lib/usaLingua'
import { leggiBozza, scriviBozza } from '../lib/bozze'

/**
 * Dove si scrive.
 *
 * Gli allegati partono **prima** del messaggio: si trascina un'immagine, il
 * caricamento comincia subito, e intanto si finisce la frase. Al momento
 * dell'invio restano da mandare solo gli id — che e' anche il motivo per cui
 * premere Invio con una foto da dieci megabyte non fa aspettare nessuno.
 */
/**
 * Quanto puo' pesare un allegato.
 *
 * E' lo stesso tetto del server (`TALK_MAX_ALLEGATO`, 4 GB di serie).
 * Ripeterlo qui non e' una duplicazione inutile: e' cio' che permette di dirlo
 * prima di spedire, invece di far aspettare il caricamento di un file troppo
 * grande per poi rifiutarlo. Se di la' cambia, qui si vede solo un messaggio
 * un po' meno preciso — non si rompe niente.
 */
const ALLEGATO_MAX = 4 * 1024 * 1024 * 1024

const inMega = (byte: number): string =>
  byte >= 1024 * 1024 * 1024
    ? `${(byte / (1024 * 1024 * 1024)).toFixed(1)} GB`
    : `${Math.round(byte / (1024 * 1024))} MB`

export default function Compositore({
  api,
  canale,
  rispondiA,
  profili,
  annullaRisposta,
  manda,
  margine = '',
  segnalaCheScrivo
}: {
  api: Api
  canale: Canale
  rispondiA: Messaggio | null
  profili: Map<number, { nome: string; avatar: string | null }>
  annullaRisposta: () => void
  manda: (dati: { testo?: string; allegati?: number[] }) => Promise<void>
  /**
   * Classi di margine sinistro, per allinearsi al resto della chat.
   *
   * Arriva da fuori invece di essere decisa qui perche' dipende da cosa c'e'
   * a sinistra della chat, che il compositore non puo' sapere: vedi
   * `accantoAllaLinguetta` in `Chat`.
   */
  margine?: string
  /**
   * Da chiamare mentre si scrive, per dirlo agli altri.
   *
   * Facoltativa: chi usa il compositore senza una chat viva dietro - una
   * prova, un'anteprima - non ha nessuno a cui dirlo.
   */
  segnalaCheScrivo?: () => void
}): React.JSX.Element {
  const { t } = usaT()

  /**
   * Il testo, che appartiene al canale e non al compositore.
   *
   * `<Chat>` non ha una `key`, quindi passando da un canale di testo all'altro
   * React riusa questo stesso componente e lo stato non si azzera da solo: la
   * mezza frase scritta di la' compariva di qua, dentro alla casella, pronta
   * da mandare al posto sbagliato. Adesso ogni canale si tiene la sua.
   *
   * Il cambio si nota **durante il disegno** e non in un `useEffect`. Un
   * effetto gira dopo che il fotogramma e' andato a schermo: per un attimo si
   * vedrebbe la casella con dentro il testo del canale di prima, che e'
   * esattamente cio' che si sta togliendo di mezzo. Cosi' invece React rifa'
   * subito il disegno e quel fotogramma non esiste.
   */
  const [canaleDelTesto, setCanaleDelTesto] = useState(canale.id)
  const [testo, setTesto] = useState(() => leggiBozza(canale.id))
  if (canaleDelTesto !== canale.id) {
    setCanaleDelTesto(canale.id)
    setTesto(leggiBozza(canale.id))
  }

  /**
   * Cambia il testo e lo mette da parte, in un colpo solo.
   *
   * Scrivere la bozza da un effetto sarebbe stato il modo sbagliato: al cambio
   * di canale l'effetto che carica e quello che salva girano tutt'e due, e il
   * secondo scriverebbe il testo **vecchio** sotto all'identificativo
   * **nuovo** — cioe' proprio lo scambio di canale che si voleva impedire.
   * Salvando qui, la bozza segue il tasto premuto e non il ciclo di React.
   */
  const scrivi = (nuovo: string): void => {
    setTesto(nuovo)
    scriviBozza(canale.id, nuovo)
    // Solo mentre si aggiunge qualcosa: cancellare all'indietro fino a
    // svuotare la casella non e' scrivere, e dirlo agli altri sarebbe dire
    // una cosa che sta per non essere piu' vera.
    if (nuovo.trim()) segnalaCheScrivo?.()
  }
  const [allegati, setAllegati] = useState<Allegato[]>([])
  const [inCaricamento, setInCaricamento] = useState(0)
  const [avanzamento, setAvanzamento] = useState<{
    nome: string
    fatto: number
    totale: number
  } | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [sopra, setSopra] = useState(false)
  const [gifAperte, setGifAperte] = useState(false)
  const [gifDisponibili, setGifDisponibili] = useState<boolean | null>(null)
  const [cercaGif, setCercaGif] = useState('')
  const [gif, setGif] = useState<RisultatoGif[]>([])
  const [gifCaricando, setGifCaricando] = useState(false)
  // Chi ha servito questi risultati. Le condizioni d'uso di Tenor e di GIPHY
  // chiedono tutte e due che si veda, e non e' sempre lo stesso.
  const [attribuzioneGif, setAttribuzioneGif] = useState('')
  const [modo, setModo] = useState<'normale' | 'ai-chat' | 'ai-immagine'>('normale')
  const [ai, setAi] = useState<{
    chat: boolean
    immagini: boolean
    ricercaWeb: boolean
    ricercaImmagini: boolean
  } | null>(null)
  const [aiInCorso, setAiInCorso] = useState(false)
  const [immaginiAperte, setImmaginiAperte] = useState(false)
  const [queryImmagini, setQueryImmagini] = useState('')
  const [immagini, setImmagini] = useState<RisultatoImmagineWeb[]>([])
  const [immaginiCaricando, setImmaginiCaricando] = useState(false)
  // Se non funziona niente, la riga dei modi non si disegna affatto.
  const qualcheAi = Boolean(ai && (ai.chat || ai.immagini || ai.ricercaWeb || ai.ricercaImmagini))
  const annullaAi = useRef<AbortController | null>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let vivo = true
    void api
      .servizi()
      .then((s) => vivo && setAi(s.ai))
      .catch(
        () =>
          vivo &&
          setAi({ chat: false, immagini: false, ricercaWeb: false, ricercaImmagini: false })
      )
    return () => {
      vivo = false
      annullaAi.current?.abort()
    }
  }, [api])

  const carica = async (scelti: FileList | File[]): Promise<void> => {
    setErrore(null)
    for (const scelto of Array.from(scelti)) {
      // Il peso si guarda PRIMA di partire.
      //
      // Senza questo controllo un file da quattro giga veniva spedito per
      // intero, e la risposta era un "413" secco: un numero che non dice
      // quanto era grande il file, ne' quanto poteva esserlo. E nel frattempo
      // si era aspettato per niente.
      if (scelto.size > ALLEGATO_MAX) {
        setErrore(
          t('{nome} weighs {peso} and the limit is {limite}. For big files a link works better than an attachment.', {
            nome: scelto.name,
            peso: inMega(scelto.size),
            limite: inMega(ALLEGATO_MAX)
          })
        )
        continue
      }

      setInCaricamento((n) => n + 1)
      try {
        // La percentuale non e' un vezzo: un file da un giga sale in minuti, e
        // senza un numero che si muove l'unica cosa che si vede e' un'app che
        // non risponde. Arriva solo dai caricamenti a pezzi — sotto agli otto
        // mega non fa in tempo a servire.
        const allegato = await api.carica(scelto, (fatto) =>
          setAvanzamento({ nome: scelto.name, fatto, totale: scelto.size })
        )
        setAllegati((prima) => [...prima, allegato])
      } catch (e) {
        setErrore(`${scelto.name}: ${(e as Error).message}`)
      } finally {
        setInCaricamento((n) => n - 1)
        setAvanzamento(null)
      }
    }
  }

  const invia = async (): Promise<void> => {
    const pulito = testo.trim()
    if (!pulito && allegati.length === 0) return
    if (inCaricamento > 0) return

    if (modo !== 'normale') {
      if (!pulito || aiInCorso) return
      setAiInCorso(true)
      setErrore(null)
      const controllo = new AbortController()
      annullaAi.current = controllo
      try {
        if (modo === 'ai-chat') await api.aiChat(canale.id, pulito, controllo.signal)
        else await api.aiImmagine(canale.id, pulito, controllo.signal)
        scrivi('')
      } catch (e) {
        if (!controllo.signal.aborted) setErrore((e as Error).message)
      } finally {
        if (annullaAi.current === controllo) annullaAi.current = null
        setAiInCorso(false)
      }
      return
    }

    // Si svuota subito: se l'invio fallisce l'errore compare, ma il campo
    // vuoto e' cio' che ci si aspetta dopo aver premuto Invio.
    scrivi('')
    const daMandare = allegati
    setAllegati([])

    try {
      await manda({ testo: pulito, allegati: daMandare.map((a) => a.id) })
    } catch (e) {
      setErrore((e as Error).message)
      scrivi(pulito)
      setAllegati(daMandare)
    }
  }

  const apriGif = (): void => {
    const apri = !gifAperte
    setGifAperte(apri)
    if (apri && gifDisponibili === null) {
      void api.servizi().then((s) => setGifDisponibili(s.gif.disponibile)).catch((e) => {
        setGifDisponibili(false)
        setErrore((e as Error).message)
      })
    }
  }

  const cerca = async (): Promise<void> => {
    const q = cercaGif.trim()
    if (!q || !gifDisponibili) return
    setGifCaricando(true)
    setErrore(null)
    try {
      const risposta = await api.cercaGif(q)
      setGif(risposta.risultati)
      setAttribuzioneGif(risposta.attribuzione)
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setGifCaricando(false)
    }
  }

  const mandaGif = async (scelta: RisultatoGif): Promise<void> => {
    try {
      await manda({ testo: scelta.url })
      setGifAperte(false)
      setGif([])
      setCercaGif('')
    } catch (e) {
      setErrore((e as Error).message)
    }
  }

  const cercaImmaginiWeb = async (): Promise<void> => {
    const q = queryImmagini.trim()
    if (!q) return
    setImmaginiCaricando(true)
    setErrore(null)
    try {
      setImmagini((await api.cercaImmagini(q)).risultati)
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setImmaginiCaricando(false)
    }
  }

  const condividiImmagineWeb = async (scelta: RisultatoImmagineWeb): Promise<void> => {
    try {
      await api.usaImmagine(scelta.id)
      await manda({
        testo: [
          t('Image found on the web'),
          scelta.immagine,
          t('Source: {pagina}', { pagina: scelta.pagina }),
          t('Photo by {autore} on Unsplash', { autore: scelta.autore })
        ].join('\n')
      })
      setImmaginiAperte(false)
      setImmagini([])
      setQueryImmagini('')
    } catch (e) {
      setErrore((e as Error).message)
    }
  }

  return (
    <div
      className={`border-t border-bordo p-3 ${margine}`}
      onDragOver={(e) => {
        e.preventDefault()
        setSopra(true)
      }}
      onDragLeave={() => setSopra(false)}
      onDrop={(e) => {
        e.preventDefault()
        setSopra(false)
        if (e.dataTransfer.files.length) void carica(e.dataTransfer.files)
      }}
    >
      {rispondiA && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-fondo-2 px-3 py-1.5 text-xs">
          <span className="text-testo-3">{t('replying to')}</span>
          <span className="text-testo-2">
            {profili.get(rispondiA.autore)?.nome ?? t('someone')}
          </span>
          <span className="min-w-0 flex-1 truncate text-testo-3">{rispondiA.testo.slice(0, 80)}</span>
          <button
            onClick={annullaRisposta}
            title={t('Stop replying to this message')}
            aria-label={t('Cancel the reply')}
            className="shrink-0 text-testo-3 hover:text-testo"
          >
            <Chiudi className="h-4 w-4" />
          </button>
        </div>
      )}

      {errore && (
        <div className="mb-2">
          <Avviso>{t(errore)}</Avviso>
        </div>
      )}

      {gifAperte && (
        <div className="mb-2 max-w-3xl rounded-xl border border-bordo bg-fondo-2 p-3 shadow-lg">
          {gifDisponibili === null ? (
            <p className="respiro text-sm text-testo-3">{t('Checking the GIF service…')}</p>
          ) : !gifDisponibili ? (
            <p className="text-sm text-testo-3">
              {t('GIF search unavailable: whoever administers the server has to put a key in deploy/.env — TALK_GIPHY_API_KEY (free, ask GIPHY for it) or TALK_TENOR_API_KEY, if they already have one.'
              )}
            </p>
          ) : (
            <>
              <div className="flex gap-2">
                <input
                  value={cercaGif}
                  onChange={(e) => setCercaGif(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void cerca()
                    }
                  }}
                  placeholder={t('Search for a GIF')}
                  className="min-w-0 flex-1 rounded-lg border border-bordo bg-fondo px-3 py-1.5 text-sm outline-none focus:border-vivo"
                  autoFocus
                />
                <button
                  onClick={() => void cerca()}
                  disabled={!cercaGif.trim() || gifCaricando}
                  className="rounded-lg bg-vivo px-3 py-1.5 text-sm text-black disabled:opacity-50"
                >
                  {gifCaricando ? t('Searching…') : t('Search')}
                </button>
              </div>
              {/*
                Griglia a colonne strette, con le GIF alla loro altezza vera.

                Due modi sbagliati, provati in quest'ordine. Prima una griglia a
                celle uguali con `object-cover`: con la finestra larga venivano
                caselle da seicento pixel per centoventi, e le GIF uscivano
                tagliate a fette. Poi le colonne CSS, che tengono le proporzioni
                ma riempiono *per colonna*: dentro a un riquadro di altezza
                fissa il contenuto in eccesso non va sotto, va **a destra**, e
                lo scorrimento diventa orizzontale.

                Questa e' una griglia vera: le colonne le conta il browser
                (`auto-fill`), l'altezza di ogni GIF resta la sua, e cio' che non
                ci sta va sotto — che e' l'unica direzione in cui si ha voglia di
                scorrere cercando una GIF.
              */}
              {gif.length > 0 && (
                <div className="mt-2 grid max-h-72 grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] items-start gap-2 overflow-x-hidden overflow-y-auto">
                  {gif.map((scelta) => (
                    <button
                      key={scelta.id}
                      onClick={() => void mandaGif(scelta)}
                      title={t('Send {nome}', { nome: scelta.titolo || 'GIF' })}
                      className="block w-full overflow-hidden rounded-lg border border-bordo bg-fondo hover:border-vivo"
                    >
                      <img
                        src={scelta.anteprima}
                        alt={scelta.titolo || 'GIF'}
                        loading="lazy"
                        className="block h-auto w-full"
                      />
                    </button>
                  ))}
                </div>
              )}
              <Didascalia come="p" className="mt-2 text-right">{attribuzioneGif}</Didascalia>
            </>
          )}
        </div>
      )}

      {immaginiAperte && (
        <div className="mb-2 max-w-3xl rounded-xl border border-bordo bg-fondo-2 p-3 shadow-lg">
          <div className="flex gap-2">
            <input
              value={queryImmagini}
              onChange={(e) => setQueryImmagini(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void cercaImmaginiWeb())}
              placeholder={t('Search the web for images')}
              className="min-w-0 flex-1 rounded-lg border border-bordo bg-fondo px-3 py-1.5 text-sm outline-none focus:border-vivo"
              autoFocus
            />
            <button onClick={() => void cercaImmaginiWeb()} disabled={!queryImmagini.trim() || immaginiCaricando} className="rounded-lg bg-vivo px-3 text-sm text-black disabled:opacity-50">
              {immaginiCaricando ? t('Searching…') : t('Search')}
            </button>
          </div>
          <div className="mt-2 grid max-h-72 grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] items-start gap-2 overflow-x-hidden overflow-y-auto">
            {immagini.map((scelta) => (
              <button
                key={scelta.id}
                onClick={() => void condividiImmagineWeb(scelta)}
                className="block w-full overflow-hidden rounded-lg border border-bordo text-left hover:border-vivo"
              >
                <img src={scelta.anteprima} alt={scelta.titolo} loading="lazy" className="block h-auto w-full" />
                <Didascalia misura={10} className="block truncate px-2 py-1">{scelta.autore} · Unsplash</Didascalia>
              </button>
            ))}
          </div>
          <Didascalia come="p" className="mt-2">
            {t('Images found on the web · source and author will be included in the message.')}
          </Didascalia>
        </div>
      )}

      {/*
        La riga dei modi compare solo se c'e' almeno un modo che funziona.

        Prima i pulsanti c'erano sempre, spenti e con un `title` che spiegava
        cosa configurare sul server. Ma chi usa PulseTalk non e' chi amministra
        il NAS: leggere "AI Chat non configurata su questa istanza" ogni volta
        che si scrive un messaggio e' un promemoria per qualcun altro, occupa
        una riga e insegna che quattro pulsanti su cinque non si premono.

        E se resta solo "Chat" sparisce anche quello: un interruttore con una
        sola posizione non e' una scelta, e' una decorazione.
      */}
      {qualcheAi && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
          <button
            onClick={() => setModo('normale')}
            aria-pressed={modo === 'normale'}
            className={`inline-flex h-8 items-center rounded-lg border px-2.5 ${modo === 'normale' ? 'border-vivo bg-vivo/15 text-vivo' : 'border-bordo text-testo-3'}`}
          >
            {t('Chat')}
          </button>
          {ai?.chat && (
            <button
              onClick={() => setModo(modo === 'ai-chat' ? 'normale' : 'ai-chat')}
              title={t('Ask the AI without sending the prompt as a normal message')}
              aria-label={t('AI Chat mode')}
              aria-pressed={modo === 'ai-chat'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 ${modo === 'ai-chat' ? 'border-vivo bg-vivo/15 text-vivo' : 'border-bordo text-testo-3'}`}
            >
              <Scintille className="h-3.5 w-3.5" />
              AI Chat
            </button>
          )}
          {ai?.immagini && (
            <button
              onClick={() => setModo(modo === 'ai-immagine' ? 'normale' : 'ai-immagine')}
              title={t('Generate a new image')}
              aria-label={t('AI Image mode')}
              aria-pressed={modo === 'ai-immagine'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 ${modo === 'ai-immagine' ? 'border-vivo bg-vivo/15 text-vivo' : 'border-bordo text-testo-3'}`}
            >
              <Immagine className="h-3.5 w-3.5" />
              AI Image
            </button>
          )}
          {ai?.ricercaWeb && (
            <button
              onClick={() => setModo('ai-chat')}
              title={t('Use AI Chat with web search and sources')}
              aria-label={t('Web search through AI')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-bordo px-2.5 text-testo-3 hover:text-testo"
            >
              <Globo className="h-3.5 w-3.5" />
              {t('AI Search')}
            </button>
          )}
          {ai?.ricercaImmagini && (
            <button
              onClick={() => setImmaginiAperte((v) => !v)}
              title={t('Searches the web for existing images; does not generate any')}
              aria-label={t('Search the web for images')}
              aria-pressed={immaginiAperte}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 ${immaginiAperte ? 'border-vivo bg-vivo/15 text-vivo' : 'border-bordo text-testo-3 hover:text-testo'}`}
            >
              <Lente className="h-3.5 w-3.5" />
              {t('Web images')}
            </button>
          )}
        </div>
      )}

      {(allegati.length > 0 || inCaricamento > 0) && (
        <div className="mb-2 flex flex-wrap gap-2">
          {allegati.map((allegato) => (
            <span
              key={allegato.id}
              className="flex items-center gap-2 rounded-lg border border-bordo bg-fondo-2 px-2.5 py-1 text-xs"
            >
              <span className="max-w-40 truncate">{allegato.nome}</span>
              <button
                onClick={() => setAllegati((prima) => prima.filter((a) => a.id !== allegato.id))}
                title={t('Remove {nome}', { nome: allegato.nome })}
                aria-label={t('Remove {nome}', { nome: allegato.nome })}
                className="text-testo-3 hover:text-male"
              >
                <Chiudi className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          {inCaricamento > 0 && (
            <span className="respiro rounded-lg border border-bordo px-2.5 py-1 text-xs text-testo-3">
              {avanzamento
                ? `${avanzamento.nome} — ${Math.floor((avanzamento.fatto / avanzamento.totale) * 100)}%`
                : t('uploading {quanti}…', { quanti: inCaricamento })}
            </span>
          )}
        </div>
      )}

      {/* La riga: tutto alto ventiquattro pixel, e allineato in fondo.

          I tasti stavano su `pb-1` — quattro pixel di spinta verso l'alto
          scelti a occhio — mentre il campo di testo restava della sua altezza:
          la scritta usciva piu' in alto della graffetta e del GIF accanto. Ora
          la misura e' una sola, `h-6`, e ce l'hanno tutti e quattro: l'icona
          sta in mezzo alla sua riga, il testo in mezzo alla sua, e le due righe
          sono la stessa riga.

          `items-end` e non `items-center` perche' il campo cresce: scrivendo un
          paragrafo diventa alto centosessanta pixel, e i tasti devono restare
          in fondo accanto all'ultima riga invece di salire a meta' altezza. */}
      <div
        className={`flex items-end gap-2 rounded-xl border bg-fondo px-3 py-2 transition-colors ${
          sopra ? 'border-vivo' : 'border-bordo focus-within:border-fondo-3'
        }`}
      >
        <input
          ref={file}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void carica(e.target.files)
            e.target.value = ''
          }}
        />
        <button
          onClick={() => file.current?.click()}
          title={t('Attach a file')}
          aria-label={t('Attach a file')}
          className="flex h-6 shrink-0 items-center text-testo-3 hover:text-testo"
        >
          <Graffetta className="h-5 w-5" />
        </button>

        <button
          onClick={apriGif}
          title={t('Search for a GIF')}
          aria-label={t('Search for a GIF')}
          className={`flex h-6 shrink-0 items-center text-xs font-semibold ${gifAperte ? 'text-vivo' : 'text-testo-3 hover:text-testo'}`}
        >
          {t('GIF')}
        </button>

        <textarea
          value={testo}
          onChange={(e) => scrivi(e.target.value)}
          onPaste={(e) => {
            // Incollare uno screenshot deve funzionare come trascinarlo: e'
            // il modo in cui la meta' delle immagini finisce in una chat.
            const immagini = Array.from(e.clipboardData.files)
            if (immagini.length) {
              e.preventDefault()
              void carica(immagini)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void invia()
            }
          }}
          rows={1}
          placeholder={
            modo === 'ai-chat'
              ? t('Ask the AI something')
              : modo === 'ai-immagine'
                ? t('Describe the image to generate')
                : t('Write in #{canale}', { canale: canale.nome })
          }
          disabled={aiInCorso}
          className="max-h-40 min-h-6 flex-1 resize-none self-end bg-transparent py-0 text-sm leading-6 outline-none placeholder:text-testo-3"
          style={{ height: 'auto' }}
          onInput={(e) => {
            // Il campo cresce con il testo, fino a un tetto: scrivere un
            // paragrafo in una riga alta ventidue pixel e' scomodo, e un
            // campo che occupa mezzo schermo lo e' altrettanto.
            const elemento = e.currentTarget
            elemento.style.height = 'auto'
            elemento.style.height = `${Math.min(elemento.scrollHeight, 160)}px`
          }}
        />

        {/* Le scorciatoie, dietro a un punto di domanda.

            Erano una riga di testo sempre accesa sotto al campo: si legge una
            volta, la prima, e da li' in poi e' una striscia grigia che occupa
            spazio in fondo a ogni chat per ricordare una cosa che si e' gia'
            imparata premendo Invio. Dentro a un punto interrogativo restano
            per chi le cerca e spariscono per chi le sa.

            Si apre passandoci sopra **e** con il fuoco da tastiera: `hidden`
            gestito dal CSS invece che da uno stato React — non c'e' niente da
            ricordare fra un render e l'altro, e il pannello non esiste finche'
            il cursore non ci arriva. */}
        <span className="group relative flex h-6 shrink-0 items-center">
          <button
            type="button"
            title={t('How writing works here')}
            aria-label={t('How writing works here')}
            className="flex h-5 w-5 items-center justify-center rounded-full border border-bordo text-[calc(11px*var(--pt-testo-scala))] leading-none text-testo-3 transition-colors hover:border-testo-3 hover:text-testo"
          >
            ?
          </button>
          <Didascalia tono="secondario" className="pointer-events-none absolute right-0 bottom-full z-20 mb-2 hidden w-64 rounded-lg border border-bordo bg-fondo-2 px-3 py-2 leading-relaxed shadow-xl shadow-black/40 group-hover:block group-focus-within:block">
            {t('Enter to send, Shift+Enter for a new line. Drag or paste a file to attach it.'
            )}
          </Didascalia>
        </span>
      </div>

      {/* Resta solo cio' che non e' un promemoria: cosa sta succedendo adesso.
          La riga con le scorciatoie e' finita dentro al punto di domanda qui
          sopra, e quando non c'e' niente da dire non c'e' nemmeno la riga. */}
      {(aiInCorso || modo !== 'normale') && (
        <Didascalia come="p" className="mt-1 px-1">
          {aiInCorso ? (
            <button className="text-male underline" onClick={() => annullaAi.current?.abort()}>
              {t('Cancel the generation')}
            </button>
          ) : (
            t('The prompt goes to the configured provider and is not sent as a human message.')
          )}
        </Didascalia>
      )}
    </div>
  )
}
