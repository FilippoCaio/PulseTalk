import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { RoomEvent, Track, type RemoteParticipant, Room } from 'livekit-client'
import Personaggio from './sala/Personaggio'
import { coloreDi, inizialiDi } from './lib/avatar'
import { creaRilevatoreVoci, type RilevatoreVoci } from './lib/vociAttive'
import './index.css'
import { traduciOra } from './lib/usaLingua'
import { caricaLingua } from './lib/pacchettiLingua'
import { linguaDelSistema } from '@shared/lingue'

// La sorgente di OBS non ha impostazioni: la lingua e' quella del sistema su
// cui gira OBS. I pacchetti compilati dentro si accendono subito, prima del
// primo disegno, cosi' nemmeno il primo messaggio esce nella lingua sbagliata.
void caricaLingua(linguaDelSistema(navigator.languages))

/**
 * La finestra che OBS apre su una persona sola.
 *
 * ## Che pagina e'
 *
 * Un secondo ingresso dell'applicazione web, non un secondo programma:
 * `obs.html` accanto a `index.html`, stesso sorgente e stesso `Personaggio`.
 * L'indirizzo se lo copia chi prepara una diretta dal menu del tasto destro,
 * e dentro c'e' una chiave firmata (vedi `routes/browser-source.mjs`) che vale
 * per una persona, in un canale, per mezza giornata.
 *
 * Qui dentro non si fa l'accesso e non si puo': OBS apre l'indirizzo con un
 * browser suo, senza sessione. La chiave e' l'unica cosa che questa pagina ha,
 * ed e' anche l'unica che le serve.
 *
 * ## Cosa mostra, e perche' proprio quello
 *
 * Cio' che quella persona sta mostrando **davvero** in chiamata, che sono tre
 * cose diverse e non una:
 *
 *   la camera       se ce l'ha accesa, a tutto riquadro;
 *   la sua immagine se ha scelto la foto — quella del profilo, o le iniziali;
 *   il personaggio  se ha scelto quello, con la bocca che si muove sulla voce.
 *
 * La scelta non la fa questa pagina: la legge dall'attributo `aspetto` del
 * partecipante, che e' lo stesso da cui la legge la sala. Cosi' chi passa dal
 * personaggio alla camera a meta' diretta cambia anche qui, senza che nessuno
 * tocchi niente in OBS.
 *
 * ## L'audio si sente solo se lo si chiede
 *
 * `?suono=1` nell'indirizzo, e di serie e' spento. Chi fa una diretta la voce
 * della chiamata ce l'ha quasi sempre gia' — dal desktop, o da una traccia
 * separata — e una browser source che la porta una seconda volta produce
 * un'eco che si sente solo dalla registrazione, cioe' quando e' tardi.
 *
 * Muta pero' non vuol dire scollegata: la traccia arriva lo stesso e passa
 * dall'analizzatore, perche' e' la voce a muovere la bocca del personaggio.
 * Senza, la faccia resterebbe immobile.
 */

/** Chi si sta guardando, com'e' arrivato dal server. */
interface Chi {
  gettone: string
  sfuUrl: string
  identita: string
  nome: string
  avatar: string | null
}

/**
 * Ogni quanto si ricontrolla cos'e' cambiato in stanza.
 *
 * Gli eventi di LiveKit dicono gia' quasi tutto — una traccia che arriva, una
 * che si spegne, un attributo che cambia — ma «quasi» non basta a una pagina
 * che deve restare giusta per otto ore senza che nessuno la guardi. Un giro di
 * controllo ogni mezzo secondo costa niente e chiude il caso che gli eventi
 * non coprono: quello in cui se ne perde uno.
 */
const CONTROLLO_MS = 500

function Sorgente({ chi, suono }: { chi: Chi; suono: boolean }): React.JSX.Element {
  const [aspetto, setAspetto] = useState<'immagine' | 'personaggio'>('immagine')
  const [conCamera, setConCamera] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const rilevatore = useRef<RilevatoreVoci | null>(null)

  const livello = useCallback((id: string) => rilevatore.current?.livelloDi(id) ?? 0, [])
  const bocca = useCallback(
    (id: string) => rilevatore.current?.boccaDi(id) ?? { larga: 15, alta: 2.5, verso: 0, occhi: 0 },
    []
  )

  useEffect(() => {
    const stanza = new Room({ adaptiveStream: true })
    const orecchie = creaRilevatoreVoci(() => {})
    rilevatore.current = orecchie
    void orecchie.sveglia()

    let vivo = true
    /** L'elemento a cui e' appesa la voce: si stacca e si riappende con la traccia. */
    let altoparlante: HTMLAudioElement | null = null
    /**
     * La traccia gia' data in pasto all'analizzatore.
     *
     * Serve perche' `sistema` gira anche a vuoto, due volte al secondo, e
     * `aggiungi` non e' gratis: stacca il nodo di prima e ne costruisce un
     * altro. Rifarlo ogni mezzo secondo vorrebbe dire una bocca che si azzera
     * di continuo — l'analizzatore nuovo parte vuoto — cioe' una faccia che
     * balbetta invece di parlare.
     */
    let ascoltata: MediaStreamTrack | null = null

    const suo = (): RemoteParticipant | undefined => {
      for (const p of stanza.remoteParticipants.values()) {
        if (p.identity === chi.identita) return p
      }
      return undefined
    }

    /**
     * Rimettere a posto cio' che si vede, da capo.
     *
     * Ricalcolare tutto invece di reagire al singolo evento: lo stato e' fatto
     * di tre cose — l'aspetto scelto, la camera accesa, la voce — e tenerle
     * allineate a pezzi vuol dire, prima o poi, una pagina che mostra una
     * camera spenta perche' un evento non e' arrivato. Il conto e' corto e
     * girarlo due volte di troppo non costa niente.
     */
    const sistema = (): void => {
      if (!vivo) return
      const persona = suo()
      if (!persona) {
        setConCamera(false)
        return
      }

      setAspetto(persona.attributes?.aspetto === 'personaggio' ? 'personaggio' : 'immagine')

      // -- La camera.
      const camera = persona.getTrackPublication(Track.Source.Camera)
      const accesa = !!camera?.track && !camera.isMuted && camera.isSubscribed
      setConCamera(accesa)
      if (accesa && video.current && camera.track) camera.track.attach(video.current)

      // -- La voce: all'analizzatore sempre, all'altoparlante solo se richiesto.
      const microfono = persona.getTrackPublication(Track.Source.Microphone)
      const traccia = microfono?.track
      if (traccia?.mediaStreamTrack) {
        if (ascoltata !== traccia.mediaStreamTrack) {
          ascoltata = traccia.mediaStreamTrack
          orecchie.aggiungi(chi.identita, ascoltata)
        }
        if (suono && !altoparlante) {
          altoparlante = traccia.attach() as HTMLAudioElement
          // Appeso al documento e non lasciato per aria: un elemento staccato
          // suona in qualche browser e in altri no, e questa pagina gira dentro
          // al browser di OBS, che non e' nessuno dei due che abbiamo provato.
          // Nascosto, perche' non deve occupare un pixel della scena.
          altoparlante.style.display = 'none'
          document.body.appendChild(altoparlante)
          void altoparlante.play().catch(() => {})
        }
      } else if (ascoltata) {
        ascoltata = null
        orecchie.togli(chi.identita)
      }
    }

    void stanza
      .connect(chi.sfuUrl, chi.gettone)
      .then(() => {
        sistema()
        // Il contesto audio puo' essere nato sospeso: qui la connessione e'
        // aperta, ed e' l'ultimo momento buono per riprovare a svegliarlo.
        void orecchie.sveglia()
      })
      .catch(() => {})

    stanza
      .on(RoomEvent.TrackSubscribed, sistema)
      .on(RoomEvent.TrackUnsubscribed, sistema)
      .on(RoomEvent.TrackMuted, sistema)
      .on(RoomEvent.TrackUnmuted, sistema)
      .on(RoomEvent.ParticipantConnected, sistema)
      .on(RoomEvent.ParticipantDisconnected, sistema)
      .on(RoomEvent.ParticipantAttributesChanged, sistema)

    const giro = window.setInterval(sistema, CONTROLLO_MS)

    return () => {
      vivo = false
      window.clearInterval(giro)
      altoparlante?.remove()
      orecchie.chiudi()
      rilevatore.current = null
      void stanza.disconnect()
    }
  }, [chi, suono])

  if (conCamera) {
    return (
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        className="h-full w-full object-cover"
      />
    )
  }

  if (aspetto === 'personaggio') {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="aspect-square h-full max-h-full">
          <Personaggio
            identita={chi.identita}
            livello={livello}
            bocca={bocca}
            // La ragione per cui questa proprieta' esiste. Lo sguardo punta al
            // riquadro di chi parla, e qui di riquadri non ce n'e' nessuno:
            // senza, gli occhi guarderebbero un angolo scelto dalla griglia di
            // una finestra che in OBS non c'e'.
            sguardoFermo
          />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="aspect-square h-[70%]">
        {chi.avatar ? (
          <img src={chi.avatar} alt="" className="h-full w-full rounded-full object-cover" />
        ) : (
          <span
            className="flex h-full w-full items-center justify-center rounded-full text-[22cqw] font-semibold text-black/75"
            style={{ background: coloreDi(chi.identita) }}
          >
            {inizialiDi(chi.nome)}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * Il guaio, scritto grande e in chiaro.
 *
 * Una browser source rotta in OBS e' un rettangolo vuoto, e un rettangolo
 * vuoto non dice se e' rotto l'indirizzo, se e' scaduto, o se semplicemente
 * quella persona non ha ancora acceso il computer. Chi la sta sistemando la
 * guarda dall'anteprima di OBS: scriverci sopra cos'e' successo e' l'unico
 * modo che ha di saperlo.
 */
function Guaio({ testo }: { testo: string }): React.JSX.Element {
  return (
    <div className="flex h-full w-full items-center justify-center p-4">
      <p className="rounded-xl bg-black/70 px-4 py-3 text-center text-sm text-white">{testo}</p>
    </div>
  )
}

function Pagina(): React.JSX.Element {
  const [chi, setChi] = useState<Chi | null>(null)
  const [guaio, setGuaio] = useState<string | null>(null)

  const suono = new URLSearchParams(window.location.search).get('suono') === '1'

  useEffect(() => {
    const chiave = window.location.hash.replace(/^#/, '')
    if (!chiave) {
      setGuaio(traduciOra('The key is missing: this address has to be copied from the right-click menu in the call.'))
      return
    }

    let vivo = true
    void fetch(`/api/browser-source/${encodeURIComponent(chiave)}`)
      .then(async (r) => {
        if (!vivo) return
        if (!r.ok) {
          setGuaio(
            r.status === 404
              ? traduciOra('This source is no longer valid: get a new address from the call.')
              : traduciOra('The server answered {stato}.', { stato: r.status })
          )
          return
        }
        setChi((await r.json()) as Chi)
      })
      .catch(() => vivo && setGuaio(traduciOra('I cannot reach the server.')))

    return () => {
      vivo = false
    }
  }, [])

  // Senza `t`: questa pagina e' l'altro punto d'ingresso, quello che gira
  // dentro a OBS. Non carica nessun pacchetto di lingua — non ha impostazioni,
  // non ha un utente, e chi la legge e' chi ha appena incollato l'indirizzo.
  if (guaio) return <Guaio testo={guaio} />
  // Vuota e non «sto caricando»: il buco dura un decimo di secondo e in OBS
  // una scritta che compare e sparisce a ogni avvio della scena si vede piu'
  // del buco.
  if (!chi) return <div className="h-full w-full" />
  return <Sorgente chi={chi} suono={suono} />
}

createRoot(document.getElementById('radice')!).render(
  <StrictMode>
    <div className="h-screen w-screen">
      <Pagina />
    </div>
  </StrictMode>
)
