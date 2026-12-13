import { useCallback, useEffect, useRef, useState } from 'react'
import type { BigliettoBrano, SessioneMedia } from '@shared/tipi'
import type { Api } from '../lib/api'
import type { SessioniMedia } from '../lib/usaSessioniMedia'
import { Avviso, Bottone } from '../ui'
import { Nota, Play } from '../icone'
import { usaT } from '../lib/usaLingua'
import { seguiUscitaElemento } from '../lib/uscitaAudio'

/**
 * Il lettore della biblioteca del server.
 *
 * Qui la musica passa davvero da questa finestra: un `<audio>` che scarica i
 * byte dal NAS e si tiene a tempo con la sessione condivisa. E' l'opposto di
 * Spotify, dove si comanda un player che sta altrove e da qui non passa niente.
 *
 * ## Le regole della sincronia, che sono quelle di GuardaInsieme
 *
 * **Si corregge solo sopra soglia.** Sotto un secondo e mezzo di scarto non si
 * tocca niente. Inseguire il decimo di secondo vorrebbe dire un salto ogni due
 * secondi, e la musica che salta e' peggio della musica mezzo secondo indietro
 * — in un brano, poi, un salto si sente molto piu' che in un video.
 *
 * **Il tempo lo tiene il server.** `media.posizioneAttesa` e' una sottrazione
 * fatta sull'orologio del server, non su quello di questo computer. Chi ha
 * l'orologio avanti di tre secondi non trascina dietro gli altri.
 *
 * **Cio' che arriva non rimbalza.** Mentre si applica uno stato remoto gli
 * eventi dell'elemento sono ignorati: senza, una pausa ricevuta genererebbe un
 * comando di pausa verso il server, che tornerebbe indietro a tutti.
 *
 * ## Perche' un biglietto invece del token di sempre
 *
 * Un `<audio src="...">` non manda intestazioni, quindi l'`Authorization:
 * Bearer` che porta ogni altra chiamata li' non arriva. Mettere il token della
 * sessione nell'URL lo scriverebbe nei log del server e in qualunque proxy in
 * mezzo — la stessa ragione per cui il flusso degli eventi non usa
 * `EventSource`. Quindi si chiede un biglietto: vale per un brano, due ore, e
 * questa persona.
 */

/** Sotto questo scarto non si salta: la musica che salta e' peggio. */
const SOGLIA_MS = 1500

/** Ogni quanto si guarda se si e' rimasti indietro. */
const CONTROLLO_MS = 2000

/** Il volume e' di chi ascolta, non della sessione: resta su questo computer. */
const CHIAVE_VOLUME = 'pt-volume-biblioteca'

function volumeSalvato(): number {
  try {
    const letto = Number(localStorage.getItem(CHIAVE_VOLUME))
    return Number.isFinite(letto) && letto >= 0 && letto <= 1 ? letto : 0.8
  } catch {
    return 0.8
  }
}

export function LettoreBiblioteca({
  api,
  provider,
  sessione,
  media,
  puoComandare
}: {
  api: Api
  provider: string
  sessione: SessioneMedia
  media: SessioniMedia
  puoComandare: boolean
}): React.JSX.Element {
  const { t } = usaT()
  const elemento = useRef<HTMLAudioElement | null>(null)

  const [biglietto, setBiglietto] = useState<(BigliettoBrano & { per: string }) | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [volume, setVolume] = useState(volumeSalvato)
  /**
   * Il browser ha rifiutato di suonare da solo.
   *
   * Succede quando la finestra non ha mai ricevuto un gesto: la regola
   * dell'autoplay vale anche qui dentro. Non e' un guasto e non va detto come
   * tale — va messo un pulsante, perche' un click e' esattamente cio' che
   * manca.
   */
  const [servePremere, setServePremere] = useState(false)

  /** La copertina, gia' scaricata: `img-src` non lascia puntare al server. */
  const [copertina, setCopertina] = useState<string | null>(null)

  /** Mentre si applica lo stato remoto, gli eventi dell'elemento non contano. */
  const applicando = useRef(false)
  /** Per quale brano l'elemento ha gia' la sorgente giusta. */
  const caricato = useRef<string | null>(null)

  const stato = sessione.stato
  const riferimento = stato.riferimento ?? null

  // -- Il biglietto ----------------------------------------------------------

  useEffect(() => {
    if (!riferimento) {
      setBiglietto(null)
      return
    }
    // Gia' in mano per questo brano: chiederne un altro a ogni ridisegno
    // vorrebbe dire ricaricare la sorgente e far ripartire l'audio da capo.
    if (biglietto?.per === riferimento) return

    let vivo = true
    void api
      .bigliettoBrano(provider, riferimento)
      .then((b) => {
        if (vivo) {
          setBiglietto({ ...b, per: riferimento })
          setErrore(null)
        }
      })
      .catch((e) => vivo && setErrore((e as Error).message))
    return () => {
      vivo = false
    }
  }, [api, provider, riferimento, biglietto?.per])

  useEffect(() => {
    if (!biglietto?.haCopertina) {
      setCopertina(null)
      return
    }
    let vivo = true
    let indirizzo: string | null = null
    void api
      .copertinaBrano(provider, biglietto.chiave)
      .then((url) => {
        indirizzo = url
        if (vivo) setCopertina(url)
        // Arrivata dopo il cambio di brano: nessuno la mostrera' mai, e
        // lasciarla in giro vorrebbe dire tenersi in memoria la copertina di
        // ogni brano ascoltato stasera.
        else URL.revokeObjectURL(url)
      })
      .catch(() => vivo && setCopertina(null))
    return () => {
      vivo = false
      if (indirizzo) URL.revokeObjectURL(indirizzo)
    }
  }, [api, provider, biglietto?.chiave, biglietto?.haCopertina])

  // -- Tenersi a tempo -------------------------------------------------------

  const allinea = useCallback(() => {
    const audio = elemento.current
    if (!audio || !biglietto || biglietto.per !== riferimento) return

    applicando.current = true
    try {
      const attesa = media.posizioneAttesa(sessione)

      // Brano nuovo: si carica e si va al punto giusto una volta sola. Il
      // salto vero lo fa `loadedmetadata`, perche' prima di allora
      // `currentTime` su una sorgente non ancora aperta non tiene.
      if (caricato.current !== riferimento) {
        caricato.current = riferimento
        audio.src = api.urlBrano(provider, biglietto.chiave)
        audio.load()
        return
      }

      const differenza = attesa - audio.currentTime * 1000
      if (Math.abs(differenza) > SOGLIA_MS && Number.isFinite(audio.duration)) {
        audio.currentTime = attesa / 1000
      }

      if (stato.inRiproduzione && audio.paused) {
        void audio
          .play()
          .then(() => setServePremere(false))
          // Non e' un errore da mostrare come tale: manca un gesto, e il
          // rimedio e' un pulsante.
          .catch(() => setServePremere(true))
      }
      if (!stato.inRiproduzione && !audio.paused) audio.pause()
    } finally {
      window.setTimeout(() => {
        applicando.current = false
      }, 250)
    }
  }, [api, provider, biglietto, riferimento, sessione, media, stato.inRiproduzione])

  useEffect(() => {
    allinea()
    const battito = window.setInterval(allinea, CONTROLLO_MS)
    return () => window.clearInterval(battito)
  }, [allinea])

  useEffect(() => {
    if (elemento.current) elemento.current.volume = volume
  }, [volume, biglietto])

  // La musica esce dallo stesso dispositivo delle voci della chiamata. Sul
  // predefinito di Windows — le casse, mentre la chiamata e' in cuffia — il
  // microfono la raccoglierebbe e la cancellazione dell'eco non la toglierebbe:
  // tutti la sentirebbero due volte, la seconda sporca e in ritardo.
  useEffect(() => {
    const audio = elemento.current
    if (!audio) return
    return seguiUscitaElemento(audio)
  }, [])

  // -- Quando il brano finisce ----------------------------------------------

  /**
   * Il passaggio al prossimo lo chiede uno solo.
   *
   * Se lo chiedessero tutti, alla fine di un brano arriverebbero cinque
   * comandi «prossimo» nello stesso decimo di secondo, e la coda salterebbe
   * cinque brani invece di uno. Chi comanda la sessione e' gia' uno solo: e'
   * lui a dirlo, gli altri lo ricevono.
   */
  const finito = useCallback(() => {
    if (applicando.current || !puoComandare) return
    if (sessione.coda.some((v) => !v.suonato)) {
      void media.comanda(sessione.id, { azione: 'prossimo' })
    } else {
      void media.comanda(sessione.id, { azione: 'pausa' })
    }
  }, [media, sessione.id, sessione.coda, puoComandare])

  return (
    <div className="rounded-xl border border-bordo bg-fondo-2 p-3">
      <audio
        ref={elemento}
        preload="auto"
        onLoadedMetadata={() => {
          const audio = elemento.current
          if (!audio) return
          audio.currentTime = media.posizioneAttesa(sessione) / 1000
          audio.volume = volume
          if (stato.inRiproduzione) {
            void audio.play().then(() => setServePremere(false)).catch(() => setServePremere(true))
          }
        }}
        onEnded={finito}
        onError={() => setErrore(t('This track cannot be played: the file may have moved.'))}
      />

      <div className="flex items-center gap-3">
        {copertina ? (
          <img src={copertina} alt="" className="h-12 w-12 shrink-0 rounded object-cover" />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-fondo-3">
            <Nota className="h-5 w-5 text-testo-3" />
          </span>
        )}

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {biglietto?.titolo || t('Nothing playing.')}
          </span>
          <span className="block truncate text-xs text-testo-3">
            {biglietto?.artista || t('Search the library and add something to the queue.')}
          </span>
        </span>
      </div>

      {servePremere && (
        <Bottone tono="vivo" className="mt-3" onClick={() => void elemento.current?.play()}>
          <Play className="h-4 w-4" />
          {t('Play here')}
        </Bottone>
      )}

      <label className="mt-3 flex items-center gap-2 text-xs text-testo-3">
        {t('Volume')}
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          className="flex-1"
          aria-label={t('Volume')}
          onChange={(e) => {
            const nuovo = Number(e.target.value)
            setVolume(nuovo)
            // Solo qui: il volume e' di chi ascolta, non della sessione. Uno
            // che abbassa non deve abbassare a tutti.
            try {
              localStorage.setItem(CHIAVE_VOLUME, String(nuovo))
            } catch {
              // Una finestra privata, o l'archivio pieno: si continua senza
              // ricordarselo, che e' molto meglio che non suonare.
            }
          }}
        />
      </label>

      {errore && (
        <div className="mt-3">
          <Avviso tono="attenzione">{t(errore)}</Avviso>
        </div>
      )}
    </div>
  )
}
