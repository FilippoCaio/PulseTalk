import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  BranoTrovato,
  CollegamentoProvider,
  Impostazioni,
  ProviderMusica,
  SessioneMedia
} from '@shared/tipi'
import { LettoreBiblioteca } from './LettoreBiblioteca'
import type { Api } from '../lib/api'
import type { SessioniMedia } from '../lib/usaSessioniMedia'
import { ponte } from '../ponte'
import { Avviso, Bottone, Didascalia, Tendina, Titoletto, classiInput } from '../ui'
import { Avanti, Cestino, Chiudi, Nota, Pausa, Play } from '../icone'
import { usaT } from '../lib/usaLingua'

/**
 * Ascoltare insieme.
 *
 * Cosa fa PulseTalk e cosa fa il provider, perche' la differenza spiega tutto
 * il resto:
 *
 *   **PulseTalk** tiene la sessione: la coda condivisa, chi ha aggiunto cosa,
 *   quale brano sta suonando e da che punto. E' roba nostra, sta sul NAS, e
 *   funziona anche per chi non ha collegato nessun account — vede la coda, vede
 *   cosa sta suonando, ci puo' aggiungere brani.
 *
 *   **Il provider** suona, e qui ce ne sono due fatti in modo opposto.
 *
 * **Spotify** suona altrove: si comanda l'applicazione che quella persona ha
 * gia' aperta, attraverso l'API ufficiale, e da qui non passa un byte di
 * musica. Serve un account collegato, serve Premium, e la sincronizzazione ha
 * internet in mezzo.
 *
 * **La biblioteca del server** suona qui: un `<audio>` in questa finestra, che
 * scarica i byte dal NAS e si tiene a tempo da solo — lo stesso meccanismo di
 * GuardaInsieme, con l'orologio del server e una soglia sotto la quale non si
 * corregge. Niente account, niente Premium: chi entra in chiamata sente.
 *
 * Cosa distingue i due non e' il nome ma `riproduzioneLocale`, che arriva dal
 * server. Scriverlo qui come elenco di nomi noti vorrebbe dire che il terzo
 * provider diventa una caccia al tesoro dentro a questo file.
 *
 * Perche' non una "Jam" vera: Spotify non ha nessuna API pubblica per le
 * sessioni condivise. Non esiste modo di farla creare da un programma, e
 * arrivarci vorrebbe dire API private o reverse engineering — cose che qui non
 * entrano. Quindi si fa l'unica cosa che l'API ufficiale consente: si comanda
 * il player di chi ha dato il permesso, e lo si tiene al passo con la sessione.
 *
 * Le conseguenze, dette prima invece che scoperte premendo:
 *   - i comandi di riproduzione richiedono Spotify Premium;
 *   - serve avere Spotify aperto da qualche parte;
 *   - la sincronizzazione non e' campione-esatta: fra il comando e il player
 *     di quella persona c'e' internet.
 */
export default function SessioneMusica({
  api,
  sessione,
  media,
  puoComandare,
  impostazioni,
  salva,
  chiudi
}: {
  api: Api
  sessione: SessioneMedia
  media: SessioniMedia
  puoComandare: boolean
  impostazioni: Impostazioni
  salva: (modifiche: Partial<Impostazioni>) => void
  chiudi: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const provider = sessione.provider ?? 'spotify'

  const [stato, setStato] = useState<{
    provider: ProviderMusica[]
    collegamenti: CollegamentoProvider[]
  } | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [cerca, setCerca] = useState('')
  const [risultati, setRisultati] = useState<BranoTrovato[] | null>(null)
  const [cercando, setCercando] = useState(false)
  const [dispositivi, setDispositivi] = useState<{ id: string; nome: string; attivo: boolean }[]>([])

  /** L'ultimo stato applicato al proprio player: evita di ricomandarlo uguale. */
  const applicato = useRef<string>('')

  const leggiStato = useCallback(() => {
    void api
      .musica()
      .then(setStato)
      .catch((e) => setErrore((e as Error).message))
  }, [api])

  useEffect(leggiStato, [leggiStato])

  const suoProvider = stato?.provider.find((p) => p.nome === provider) ?? null
  const collegato = stato?.collegamenti.find((c) => c.provider === provider) ?? null
  // Dal 2026 Spotify puo' omettere `product` da /me per le app in Development
  // Mode. Null quindi significa "non dichiarato", non "account gratuito": si
  // prova il comando e si lascia all'API Player l'eventuale 403 esplicito.
  const nonPremium = collegato?.prodotto === 'free'

  // -- Tenere il proprio player al passo --------------------------------------

  useEffect(() => {
    // Chi suona in casa propria non ha niente da allineare dall'altra parte
    // del mondo: ci pensa LettoreBiblioteca, che il player ce l'ha in mano.
    if (suoProvider?.riproduzioneLocale) return
    if (!collegato || nonPremium) return

    const s = sessione.stato
    const posizione = Math.floor(media.posizioneAttesa(sessione))

    // Una firma dello stato: cambia quando cambia il brano o quando si passa
    // da fermo a in movimento. Non contiene la posizione, o si manderebbe un
    // comando al secondo per il solo scorrere del tempo.
    const firma = `${s.riferimento ?? ''}|${s.inRiproduzione ? 1 : 0}|${s.aggiornato ?? 0}`
    if (firma === applicato.current) return
    applicato.current = firma

    void api
      .allineaMusica(provider, {
        riferimento: s.riferimento ?? null,
        posizioneMs: posizione,
        inRiproduzione: !!s.inRiproduzione,
        dispositivo: impostazioni.dispositivoMusica
      })
      .catch((e) => setErrore((e as Error).message))
  }, [
    api,
    provider,
    sessione,
    collegato,
    nonPremium,
    media,
    impostazioni.dispositivoMusica,
    suoProvider?.riproduzioneLocale
  ])

  // -- Cercare ----------------------------------------------------------------

  const cercaBrani = async (): Promise<void> => {
    if (!cerca.trim()) return
    setCercando(true)
    setErrore(null)
    try {
      const r = await api.cercaBrani(provider, cerca.trim())
      setRisultati(r.risultati)
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setCercando(false)
    }
  }

  const collega = async (): Promise<void> => {
    setErrore(null)
    try {
      const { autorizzazione } = await api.collegaMusica(provider)
      // Nel browser di sistema, non in una finestra dell'app: e' una pagina di
      // accesso di terzi, e va vista con la barra degli indirizzi davanti.
      await ponte.apriEsterno(autorizzazione)
    } catch (e) {
      setErrore((e as Error).message)
    }
  }

  const s = sessione.stato

  if (!suoProvider) {
    return <p className="respiro text-sm text-testo-3">{t('loading…')}</p>
  }

  if (!suoProvider.configurato) {
    return (
      <div className="space-y-3">
        <Avviso tono="attenzione">
          {suoProvider.riproduzioneLocale
            ? t('This server has no music folder set up. Whoever administers it does that in Settings, under Server, Music.'
              )
            : t('This server has no credentials for {servizio}. Whoever administers it adds them in Settings, under Server.',
                { servizio: suoProvider.etichetta }
              )}
        </Avviso>
        <p className="text-xs text-testo-3">
          {t('The shared queue works anyway: you can fill it together, and whoever wants to listen opens the tracks by hand.'
          )}
        </p>
        <Coda sessione={sessione} media={media} puoComandare={puoComandare} />
        <Bottone tono="fantasma" onClick={chiudi}>
          <Chiudi className="h-4 w-4" />
          {t('Close the session')}
        </Bottone>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* -- Il collegamento ------------------------------------------- */}
      {/*
        La biblioteca del server non ha account da collegare: e' del server, e
        chi e' in chiamata la sente. Mostrare qui un riquadro «Collega» con un
        pulsante che non fa niente sarebbe peggio che non mostrarlo.
      */}
      {!suoProvider.richiedeCollegamento ? (
        <LettoreBiblioteca
          api={api}
          provider={provider}
          sessione={sessione}
          media={media}
          puoComandare={puoComandare}
        />
      ) : !collegato ? (
        <div className="rounded-xl border border-bordo bg-fondo-2 p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Nota className="h-4 w-4" />
            {t('Connect {servizio}', { servizio: suoProvider.etichetta })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-testo-3">
            {t('It is what makes the music play on your computer. Without it you stay in the session and see the queue: nothing simply starts from here.'
            )}
          </p>
          <Bottone tono="vivo" className="mt-3" onClick={() => void collega()}>
            {t('Connect')}
          </Bottone>
          <button className="mt-2 block text-xs text-testo-3 underline" onClick={leggiStato}>
            {t('I already authorised it: check again')}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-bordo bg-fondo-2 px-3 py-2">
          <Nota className="h-4 w-4 shrink-0 text-ok" />
          <span className="min-w-0 flex-1 truncate text-sm">
            {collegato.nome ?? suoProvider.etichetta}
            {nonPremium && (
              <span className="ml-2 text-xs text-attenzione">{t('non-Premium account')}</span>
            )}
          </span>
          <button
            className="text-xs text-testo-3 underline hover:text-testo"
            onClick={() => {
              void api.scollegaMusica(provider).then(leggiStato)
            }}
          >
            {t('Disconnect')}
          </button>
        </div>
      )}

      {collegato && nonPremium && (
        <Avviso tono="attenzione">
          {suoProvider.limiti?.premium ??
            t('The playback controls need a Premium account.')}{' '}
          {t('The shared queue works anyway: you see what is playing and you can add tracks.')}
        </Avviso>
      )}

      {errore && <Avviso>{t(errore)}</Avviso>}
      {media.errore && <Avviso>{t(media.errore)}</Avviso>}

      {/* -- Cosa sta suonando ----------------------------------------- */}
      <div className="rounded-xl border border-bordo bg-fondo-2 p-3">
        {s.riferimento ? (
          <>
            <p className="truncate text-sm font-medium">{s.titolo || s.riferimento}</p>
            <p className="numeri mt-0.5 text-xs text-testo-3">
              {formatta(media.posizioneAttesa(sessione))}
              {s.durataMs ? ` / ${formatta(s.durataMs)}` : ''}
              {s.inRiproduzione ? '' : ` · ${t('paused')}`}
            </p>
          </>
        ) : (
          <p className="text-sm text-testo-3">{t('Nothing playing.')}</p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {puoComandare ? (
            <>
              <Bottone
                tono={s.inRiproduzione ? 'normale' : 'vivo'}
                disabled={!s.riferimento}
                onClick={() =>
                  void media.comanda(sessione.id, { azione: s.inRiproduzione ? 'pausa' : 'play' })
                }
              >
                {s.inRiproduzione ? <Pausa className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {s.inRiproduzione ? t('Pause') : t('Resume')}
              </Bottone>
              <Bottone
                tono="fantasma"
                disabled={sessione.coda.length === 0}
                onClick={() => void media.comanda(sessione.id, { azione: 'prossimo' })}
              >
                <Avanti className="h-4 w-4" />
                {t('Next')}
              </Bottone>
            </>
          ) : (
            <span className="text-xs text-testo-3">
              {t('The controls belong to whoever may share. You can add tracks to the queue.')}
            </span>
          )}

          <span className="flex-1" />

          <Bottone tono="fantasma" className="py-1 text-xs" onClick={chiudi}>
            <Chiudi className="h-3.5 w-3.5" />
            {t('Close')}
          </Bottone>
        </div>
      </div>

      {/* -- Dove suona ------------------------------------------------ */}
      {/*
        Solo per i provider che suonano altrove. Con la biblioteca il
        dispositivo e' questo, e una tendina per sceglierlo sarebbe una tendina
        con dentro una voce sola.
      */}
      {collegato && !nonPremium && !suoProvider.riproduzioneLocale && (
        <div className="flex items-center gap-2">
          <Tendina
            className={`${classiInput} text-xs`}
            valore={impostazioni.dispositivoMusica ?? ''}
            cambia={(v) => salva({ dispositivoMusica: v || null })}
            apre={() => {
              void api
                .dispositiviMusica(provider)
                .then((r) => setDispositivi(r.dispositivi))
                .catch(() => setDispositivi([]))
            }}
            aria-label={t('Where the music plays')}
          >
            <option value="">{t('Active device')}</option>
            {dispositivi.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
                {d.attivo ? ` (${t('active')})` : ''}
              </option>
            ))}
          </Tendina>
          <Didascalia>
            {suoProvider.limiti?.dispositivo ?? ''}
          </Didascalia>
        </div>
      )}

      {/* -- Cercare e accodare ---------------------------------------- */}
      {(collegato || !suoProvider.richiedeCollegamento) && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              className={classiInput}
              value={cerca}
              onChange={(e) => setCerca(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void cercaBrani()}
              placeholder={t('Search for a track')}
            />
            <Bottone tono="normale" disabled={!cerca.trim() || cercando} onClick={() => void cercaBrani()}>
              {cercando ? t('Searching…') : t('Search')}
            </Bottone>
          </div>

          {risultati !== null && (
            <div className="max-h-52 space-y-0.5 overflow-y-auto rounded-xl border border-bordo bg-fondo-2 p-2">
              {risultati.length === 0 ? (
                <p className="px-1 py-2 text-xs text-testo-3">{t('Nothing.')}</p>
              ) : (
                risultati.map((brano) => (
                  <div
                    key={brano.riferimento}
                    className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-fondo-3/60"
                  >
                    {brano.copertina?.startsWith('http') && (
                      <img src={brano.copertina} alt="" className="h-8 w-8 shrink-0 rounded" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{brano.titolo}</span>
                      <span className="block truncate text-xs text-testo-3">{brano.artista}</span>
                    </span>
                    <Bottone
                      tono="fantasma"
                      className="shrink-0 py-1 text-xs"
                      onClick={() =>
                        void media.accoda(sessione.id, {
                          riferimento: brano.riferimento,
                          titolo: `${brano.titolo} — ${brano.artista}`,
                          durata: brano.durata
                        })
                      }
                    >
                      {t('Queued')}
                    </Bottone>
                    {puoComandare && (
                      <Bottone
                        tono="vivo"
                        className="shrink-0 py-1 text-xs"
                        onClick={() =>
                          void media.comanda(sessione.id, {
                            azione: 'cambia',
                            riferimento: brano.riferimento,
                            titolo: `${brano.titolo} — ${brano.artista}`,
                            durataMs: brano.durata ?? 0
                          })
                        }
                      >
                        {t('Play the sound')}
                      </Bottone>
                    )}
                  </div>
                ))
              )}
              {risultati.length >= 10 && (
                <Didascalia come="p" className="px-1 pt-1">
                  {suoProvider.limiti?.ricerca ?? t('At most ten results per search.')}
                </Didascalia>
              )}
            </div>
          )}
        </div>
      )}

      <Coda sessione={sessione} media={media} puoComandare={puoComandare} />

      {suoProvider.limiti?.jam && (
        <Didascalia come="p" className="leading-relaxed">{suoProvider.limiti.jam}</Didascalia>
      )}
    </div>
  )
}

/** La coda condivisa: si legge sempre, anche senza nessun account collegato. */
function Coda({
  sessione,
  media,
  puoComandare
}: {
  sessione: SessioneMedia
  media: SessioniMedia
  puoComandare: boolean
}): React.JSX.Element {
  const { t } = usaT()
  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-bordo bg-fondo-2 p-2">
      <Titoletto come="p" className="mb-1 px-1">
        {t('Shared queue')} ({sessione.coda.filter((v) => !v.suonato).length})
      </Titoletto>
      {sessione.coda.length === 0 ? (
        <p className="px-1 py-2 text-xs text-testo-3">
          {t('Empty. Anyone in the call can add tracks, even without the controls.')}
        </p>
      ) : (
        sessione.coda.map((voce) => (
          <div
            key={voce.id}
            className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-fondo-3/50 ${
              voce.suonato ? 'text-testo-3 line-through' : 'text-testo-2'
            }`}
          >
            <span className="min-w-0 flex-1 truncate">{voce.titolo || voce.riferimento}</span>
            {voce.nomeAggiunto && (
              <Didascalia className="shrink-0">
                {t('by {chi}', { chi: voce.nomeAggiunto })}
              </Didascalia>
            )}
            {puoComandare && (
              <button
                onClick={() => void media.togliDallaCoda(sessione.id, voce.id)}
                title={t('Remove from the queue')}
                aria-label={t('Remove from the queue')}
                className="shrink-0 text-testo-3 opacity-0 group-hover:opacity-100 hover:text-male"
              >
                <Cestino className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))
      )}
    </div>
  )
}

/** Millisecondi in m:ss. */
function formatta(ms: number): string {
  const totale = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(totale / 60)}:${String(totale % 60).padStart(2, '0')}`
}
