import { useEffect, useRef, useState } from 'react'
import { bitrateLeggibile } from '@shared/qualita'
import { coloreDi, inizialiDi } from '../lib/avatar'
import { osserva, type Statistiche } from '../lib/statistiche'
import type { Puntatore, Riquadro as Dati } from '../lib/usaSessione'
import {
  FERMO,
  limita,
  versoContenuto,
  versoElemento,
  versoIlPuntatore,
  type Misure,
  type Zoom
} from '../lib/zoom'
import {
  AltoparlanteMuto,
  Ingrandisci,
  Lucchetto,
  CuffieSpente,
  MicrofonoSpento,
  Rimpicciolisci,
  Lente,
  SchermoCondividi,
  SchermoStop,
  Stella
} from '../icone'
import { BottoneMuto, type VoceVolume } from './Volume'

/**
 * Un riquadro: una persona, o uno schermo.
 *
 * Sta sempre in 16:9, e non perche' i video lo siano — un avatar non ha una
 * forma — ma perche' otto riquadri tutti uguali si leggono con la coda
 * dell'occhio e otto riquadri di forme diverse no. La misura gliela passa la
 * griglia, che la calcola sullo spazio che c'e'; qui dentro si riempie e basta.
 *
 * Per la persona il video c'e' solo se la camera e' accesa; altrimenti resta
 * l'avatar, che e' comunque una presenza. Il bordo diventa verde quando parla,
 * ed e' l'unico movimento dell'interfaccia — proprio perche' si veda mentre si
 * sta guardando altro.
 *
 * I numeri veri (risoluzione, fotogrammi, bitrate, codec) compaiono passando
 * sopra col puntatore, e vengono da `getStats()`: sono cio' che il
 * codificatore sta facendo adesso, non cio' che gli e' stato chiesto.
 */
/**
 * Quanto tenere premuto perche' il puntatore diventi persistente.
 *
 * 1,35 secondi: abbastanza da non scattare per un clic un po' lento,
 * abbastanza poco da non far pensare che non stia succedendo niente.
 */
const ATTESA_PRESSIONE = 1350

export default function Riquadro({
  dati,
  foto,
  mostraStatistiche,
  aFuoco,
  volumi,
  puntatori,
  quandoPunta,
  quandoTiene,
  quandoLascia,
  quandoMenu,
  quandoScelto,
  guarda,
  nonGuardare,
  smettiDiCondividere,
  puoiGuardare = true,
  aTuttaSuperficie = false,
  specchiaCamera = false,
  nuovo = true
}: {
  dati: Dati
  /** La foto profilo, se ne ha caricata una. Altrimenti restano le iniziali. */
  foto?: string | null
  mostraStatistiche: boolean
  aFuoco: boolean
  /** I cursori da mettere nel fumetto dell'altoparlante. Vuoti: niente pulsante. */
  volumi?: VoceVolume[]
  /** I "guarda qui" da disegnare qui sopra, gia' filtrati per questo riquadro. */
  puntatori?: Puntatore[]
  /** Indica un punto con un tocco, in frazioni di video da 0 a 1. */
  quandoPunta?: (x: number, y: number) => void
  /**
   * Tiene premuto: un puntatore che resta e si trascina.
   *
   * La seconda modalita'. Il tocco dice "guarda qui adesso" e si spegne da
   * solo; questo e' un dito appoggiato che segue quello di cui si sta
   * parlando, e resta finche' non si lascia.
   */
  quandoTiene?: (x: number, y: number) => void
  quandoLascia?: () => void
  /** Tasto destro: apre il menu del riquadro alle coordinate del puntatore. */
  quandoMenu?: (x: number, y: number) => void
  quandoScelto: () => void
  /** Comincia a ricevere questa condivisione. Solo su quelle altrui. */
  guarda?: () => void
  /** Smette di riceverla, e libera il posto per un'altra. */
  nonGuardare?: () => void
  /**
   * Chiude la propria condivisione. Solo sulle proprie, ovviamente.
   *
   * Sta sul riquadro e non solo nella barra in basso perche' e' li' che si
   * guarda: chi vuole smettere di mostrare qualcosa sta fissando la cosa che
   * mostra, e mandarlo a cercare il comando in fondo allo schermo — fra sei
   * icone che riguardano altro — e' un giro che si fa proprio nel momento in
   * cui si ha fretta di chiudere.
   */
  smettiDiCondividere?: () => void
  /** Falso quando i posti sono gia' occupati: il pulsante lo dice invece di non fare niente. */
  puoiGuardare?: boolean
  /**
   * Questo riquadro e' la sala: niente raggi, nessun bordo, e l'angolo non e'
   * piu' suo.
   *
   * Le prime due cose sono di forma — a filo dei bordi della finestra un
   * riquadro arrotondato con la sua cornice si legge come una figurina
   * appiccicata sopra allo schermo. La terza e' una collisione vera: il
   * comando della sovraimpressione sta in basso a destra, e li' in basso a
   * destra c'e' gia' il tutto schermo dell'overlay. Sovrapposti erano due
   * icone una sopra l'altra, e nessuna delle due si capiva piu'.
   *
   * Si torna indietro lo stesso: Esc esce dal tutto schermo e il comando
   * ricompare, e il menu del tasto destro ha "Togli dal primo piano" senza
   * passare da li'.
   */
  aTuttaSuperficie?: boolean
  /** Solo anteprima locale della webcam; non modifica mai la traccia pubblicata. */
  specchiaCamera?: boolean
  /**
   * Vero solo la prima volta che questo riquadro compare nella sala.
   *
   * Lo decide la sala, non lui: questo componente viene rimontato ogni volta
   * che il riquadro cambia posto — la griglia, la striscia e il posto grande
   * sono tre rami diversi — e da dentro non c'e' modo di distinguere "sono
   * appena arrivato" da "mi hanno spostato". Senza questa distinzione
   * l'animazione di comparsa riparte a ogni ingrandimento, su tutti i riquadri
   * insieme, e quello che si vede e' un lampo.
   */
  nuovo?: boolean
}): React.JSX.Element {
  const video = useRef<HTMLVideoElement>(null)
  const scatola = useRef<HTMLDivElement>(null)
  const [statistiche, setStatistiche] = useState<Statistiche | null>(null)
  const [zoom, setZoom] = useState<Zoom>(FERMO)
  const [zoomVisibile, setZoomVisibile] = useState(false)
  const [misure, setMisure] = useState<Misure>({
    larghezza: 0,
    altezza: 0,
    videoLargo: 0,
    videoAlto: 0
  })
  // Da dove e' partito il trascinamento, e se si e' mosso abbastanza da non
  // essere piu' un clic.
  const presa = useRef<{ x: number; y: number; zoom: Zoom; mosso: boolean } | null>(null)

  /**
   * La pressione lunga che accende il puntatore tenuto.
   *
   * `attesa` e' il timer che deve maturare senza che il dito scappi; `vivo`
   * dice che il puntatore c'e' e che ogni movimento va mandato.
   */
  const lunga = useRef<{
    attesa: number | null
    vivo: boolean
    /** Da dove e' partita la pressione: serve a capire se il dito e' scappato. */
    da: { x: number; y: number } | null
  }>({ attesa: null, vivo: false, da: null })

  const fermaAttesa = (): void => {
    if (lunga.current.attesa !== null) window.clearTimeout(lunga.current.attesa)
    lunga.current.attesa = null
    lunga.current.da = null
  }

  // Si ingrandiscono schermi e webcam quando c'e' davvero una traccia video.
  // L'avatar resta fermo: ingrandire delle iniziali non aggiunge informazione.
  const ingrandibile = !!dati.traccia && !dati.bloccato

  useEffect(() => {
    if (!ingrandibile) return
    setZoomVisibile(true)
    const timer = window.setTimeout(() => setZoomVisibile(false), 1400)
    return () => window.clearTimeout(timer)
  }, [zoom.scala, ingrandibile])

  useEffect(() => {
    const elemento = video.current
    const traccia = dati.traccia
    if (!elemento || !traccia) return

    traccia.attach(elemento)
    return () => {
      traccia.detach(elemento)
    }
  }, [dati.traccia])

  // Numeri senza traccia non sono numeri vecchi: sono numeri falsi. Chi spegne
  // la camera lascerebbe li' l'ultima risoluzione e l'ultimo bitrate, e
  // passandoci sopra si leggerebbe la descrizione di qualcosa che non sta piu'
  // trasmettendo — per sempre, perche' il riquadro della persona resta e con
  // lui lo stato. Si azzerano appena la traccia se ne va.
  useEffect(() => {
    if (!mostraStatistiche || !dati.traccia) {
      setStatistiche(null)
      return
    }
    return osserva(dati.traccia, setStatistiche)
  }, [dati.traccia, mostraStatistiche])

  /**
   * Le due misure che servono alla matematica dello zoom.
   *
   * La scatola cambia quando cambia la finestra o quando qualcuno entra; i
   * pixel veri del video cambiano quando arriva il primo fotogramma e quando
   * chi condivide cambia risoluzione. Senza il secondo, le bande nere sopra e
   * sotto verrebbero contate come parte dell'immagine, e ogni "guarda qui"
   * finirebbe qualche decina di pixel piu' in alto di dove e' stato messo.
   */
  useEffect(() => {
    const elemento = scatola.current
    if (!elemento) return

    const misura = (): void => {
      const v = video.current
      setMisure((prima) => {
        const dopo = {
          larghezza: elemento.clientWidth,
          altezza: elemento.clientHeight,
          videoLargo: v?.videoWidth ?? 0,
          videoAlto: v?.videoHeight ?? 0
        }
        return prima.larghezza === dopo.larghezza &&
          prima.altezza === dopo.altezza &&
          prima.videoLargo === dopo.videoLargo &&
          prima.videoAlto === dopo.videoAlto
          ? prima
          : dopo
      })
    }

    misura()
    const osservatore = new ResizeObserver(misura)
    osservatore.observe(elemento)

    const v = video.current
    v?.addEventListener('loadedmetadata', misura)
    v?.addEventListener('resize', misura)
    return () => {
      osservatore.disconnect()
      v?.removeEventListener('loadedmetadata', misura)
      v?.removeEventListener('resize', misura)
    }
  }, [dati.traccia])

  // Un riquadro che smette di essere grande torna a distanza normale: restare
  // ingranditi dentro a una tessera da duecento pixel non serve a nessuno.
  useEffect(() => {
    if (!aFuoco) setZoom(FERMO)
  }, [aFuoco])

  const dove = (evento: { clientX: number; clientY: number }): { x: number; y: number } => {
    const r = scatola.current!.getBoundingClientRect()
    return { x: evento.clientX - r.left, y: evento.clientY - r.top }
  }

  // Il bordo e' un elemento suo, sopra a tutto il resto.
  //
  // Le due strade ovvie falliscono tutte e due, e in modi opposti. Un `ring`
  // normale e' un'ombra disegnata *fuori* dal riquadro: nella striscia, che
  // scorre in orizzontale e quindi taglia anche sopra e sotto, spariva per
  // meta'. Portarlo dentro con `ring-inset` risolveva il taglio e creava il
  // guaio simmetrico: un'ombra interna viene disegnata sotto ai figli, e un
  // video che riempie il riquadro se la mangia tutta — bordo invisibile
  // proprio a chi ha la camera accesa.
  //
  // Un fratello in `absolute inset-0` non e' ne' fuori — quindi non si taglia —
  // ne' sotto — quindi il video non lo copre. E non prende i clic, che
  // altrimenti si fermerebbero sul bordo invece di arrivare al riquadro.
  const zittito = (volumi ?? []).some((voce) => voce.muto)

  /**
   * Il colore del bordo, in ordine di importanza.
   *
   * Rosso cio' che si e' zittito, verde chi parla, azzurro cio' che si sta
   * guardando, grigio tutto il resto.
   *
   * IL ROSSO VIENE PRIMA DEL VERDE, e prima stava dopo. Zittendo qualcuno e
   * poi sentendolo parlare il bordo diventava verde: il verde dice "sta
   * arrivando voce da qui", che di uno zittito e' falso - la voce arriva alla
   * SFU, non alle proprie orecchie. Peggio ancora, il rosso spariva proprio
   * nel momento in cui serviva: uno parla, tu non lo senti, e l'unico segno
   * che te ne spiegava il motivo se n'e' andato mentre lo guardavi. Adesso uno
   * zittito resta rosso anche mentre parla, che e' esattamente la cosa da
   * sapere.
   *
   * Il rosso viene anche prima dell'azzurro: l'azzurro dice dove si sta
   * guardando - una cosa che si sa gia', perche' e' il riquadro grande davanti
   * agli occhi - mentre il rosso dice che da li' non arriva piu' niente, che
   * e' la cosa che si dimentica. Chi zittisce una condivisione e poi torna
   * dieci minuti dopo si chiede perche' non si senta, e il bordo e' l'unico
   * posto in cui la risposta puo' stare senza aprire niente.
   */
  const bordo = zittito
    ? 'border-2 border-male'
    : dati.parla
      ? 'border-2 border-ok'
      : aFuoco
        ? 'border-2 border-vivo'
        : 'border border-bordo group-hover:border-fondo-3'

  /** Vero per un istante dopo un trascinamento: serve a mangiarsi il clic dopo. */
  const pretesa = useRef(false)

  const rotella = (evento: React.WheelEvent): void => {
    if (!ingrandibile || !aFuoco) return
    evento.preventDefault()
    // Un passo moltiplicativo e non additivo: da 1 a 2 e da 4 a 8 devono
    // costare lo stesso numero di scatti, altrimenti in alto si striscia.
    const passo = Math.exp(-evento.deltaY * 0.0015)
    setZoom((prima) => versoIlPuntatore(prima, prima.scala * passo, dove(evento), misure))
  }

  const premuto = (evento: React.PointerEvent): void => {
    // Solo il tasto sinistro. Col destro si apre il menu, e senza questa riga
    // tenerlo premuto un secondo e mezzo — cioe' il tempo di leggere le voci
    // del menu appena aperto — faceva partire un "guarda qui" a tutta la
    // stanza, da un gesto che non c'entrava niente.
    if (evento.button !== 0) return

    // La pressione lunga vale anche a zoom 1, dove non c'e' niente da
    // trascinare: e' il caso normale, e legarla allo zoom la renderebbe una
    // funzione che si scopre per sbaglio.
    if (quandoTiene) {
      const punto = dove(evento)
      ;(evento.target as HTMLElement).setPointerCapture?.(evento.pointerId)
      fermaAttesa()
      lunga.current.da = punto
      lunga.current.attesa = window.setTimeout(() => {
        lunga.current = { attesa: null, vivo: true, da: null }
        const frazione = versoContenuto(punto, zoom, misure)
        quandoTiene(frazione.x, frazione.y)
      }, ATTESA_PRESSIONE)
    }

    if (!ingrandibile || zoom.scala <= 1) return
    presa.current = { ...dove(evento), zoom, mosso: false }
    ;(evento.target as HTMLElement).setPointerCapture?.(evento.pointerId)
  }

  const mosso = (evento: React.PointerEvent): void => {
    // Puntatore tenuto acceso: da qui in poi il movimento e' suo, e non
    // sposta l'immagine.
    if (lunga.current.vivo && quandoTiene) {
      const frazione = versoContenuto(dove(evento), zoom, misure)
      quandoTiene(frazione.x, frazione.y)
      return
    }

    // Il dito si e' mosso prima che l'attesa maturasse: era un trascinamento,
    // non una pressione lunga.
    //
    // Il punto di partenza e' quello della pressione lunga e non quello del
    // trascinamento: a zoom 1 il secondo non esiste — non c'e' niente da
    // spostare — e il puntatore sarebbe comparso dopo 1,35 s dove il dito non
    // era piu'.
    const partenza = lunga.current.da
    if (lunga.current.attesa !== null && partenza) {
      const punto = dove(evento)
      if (Math.abs(punto.x - partenza.x) + Math.abs(punto.y - partenza.y) > 6) fermaAttesa()
    }

    const da = presa.current
    if (!da) return
    const adesso = dove(evento)
    const dx = adesso.x - da.x
    const dy = adesso.y - da.y
    if (Math.abs(dx) + Math.abs(dy) > 3) presa.current = { ...da, mosso: true }
    setZoom(limita({ scala: da.zoom.scala, x: da.zoom.x + dx, y: da.zoom.y + dy }, misure))
  }

  const lasciato = (): void => {
    fermaAttesa()

    if (lunga.current.vivo) {
      lunga.current.vivo = false
      quandoLascia?.()
      // Il clic che segue il rilascio non deve indicare una seconda volta.
      pretesa.current = true
    }

    // Un trascinamento non e' un clic: senza questa riga, ogni spostamento
    // dell'immagine toglierebbe anche il fuoco al riquadro.
    if (presa.current?.mosso) pretesa.current = true
    presa.current = null
  }

  /**
   * Cosa vuol dire un clic, e dipende da dove sta il riquadro.
   *
   * Su uno schermo **in sovraimpressione** indica: e' il gesto che si fa dieci
   * volte in una sessione, e la' c'e' l'immagine grande su cui indicare un
   * punto ha senso. Ovunque altro — nella striscia, nella griglia, su una
   * persona — il clic mette a fuoco.
   *
   * Prima indicava anche da piccolo, per non avere una regola che vale a
   * meta'. Ma su una tessera da duecento pixel un pixel di riquadro sono dieci
   * pixel di schermo vero: si indicava a caso, e soprattutto si indicava
   * *senza volerlo*, perche' li' il clic che uno intende e' "portamelo
   * davanti". La regola non e' a meta': si indica dove si sta guardando.
   *
   * Dopo un trascinamento non succede niente: si stava spostando l'immagine,
   * non indicando un punto.
   */
  const cliccato = (evento: React.MouseEvent): void => {
    if (pretesa.current) {
      pretesa.current = false
      return
    }
    if (quandoPunta && dati.traccia) {
      const frazione = versoContenuto(dove(evento), zoom, misure)
      quandoPunta(frazione.x, frazione.y)
      return
    }
    quandoScelto()
  }

  /*
   * `scheda` fa comparire il riquadro invece di farlo apparire.
   *
   * La stessa animazione per tutte e tre le posizioni — grande, striscia,
   * griglia — perche' e' lo stesso fatto: qualcuno e' entrato, o ha messo su
   * uno schermo. Un riquadro che spunta gia' fatto in mezzo agli altri si nota
   * meno di uno che arriva, ed e' proprio la cosa che si vuole notare mentre
   * si sta guardando altro.
   */
  return (
    <div
      ref={scatola}
      onClick={cliccato}
      onContextMenu={(e) => {
        if (!quandoMenu) return
        // Senza questo esce il menu di Chromium ("Ricarica", "Ispeziona"), che
        // dentro a un'applicazione non ha senso di esistere.
        e.preventDefault()
        quandoMenu(e.clientX, e.clientY)
      }}
      onWheel={rotella}
      onPointerDown={premuto}
      onPointerMove={mosso}
      onPointerUp={lasciato}
      onPointerCancel={lasciato}
      onDoubleClick={() => !quandoPunta && ingrandibile && setZoom(FERMO)}
      className={`${nuovo ? 'scheda' : ''} group relative h-full w-full overflow-hidden bg-fondo-2 ${
        aTuttaSuperficie ? 'rounded-none' : 'rounded-xl'
      } ${
        dati.tipo === 'schermo' ? 'bg-black' : ''
      } ${quandoPunta ? 'cursor-crosshair' : ''}`}
    >
      {/* Il bordo, sopra a tutto e senza rubare i clic. */}
      {!aTuttaSuperficie && (
        <div
          className={`pointer-events-none absolute inset-0 z-10 rounded-xl transition-colors ${bordo}`}
        />
      )}
      {dati.traccia ? (
        <video
          ref={video}
          // Il proprio video non deve mai suonare: sarebbe il ritorno di se'
          // stessi con qualche decimo di ritardo, che e' insopportabile.
          muted={dati.locale}
          autoPlay
          playsInline
          // `contain` sugli schermi: un 16:10 dentro a un riquadro 16:9 va
          // mostrato intero con due bande, non tagliato — il pezzo tagliato e'
          // sempre quello che serviva. Sulle camere invece `cover`, perche' un
          // volto con le bande nere ai lati sta male e non si perde niente.
          className={`h-full w-full ${dati.tipo === 'schermo' ? 'object-contain' : 'object-cover'}`}
          style={
            zoom.scala > 1 || (specchiaCamera && dati.tipo === 'persona' && dati.locale)
              ? {
                  transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scala})${
                    specchiaCamera && dati.tipo === 'persona' && dati.locale ? ' scaleX(-1)' : ''
                  }`,
                  // Niente transizione: durante il trascinamento l'immagine
                  // deve stare sotto al dito, non rincorrerlo.
                  transformOrigin: 'center',
                  cursor: 'grab'
                }
              : undefined
          }
        />
      ) : (
        <Avatar dati={dati} foto={foto} zittito={zittito} />
      )}

      {dati.inArrivo && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="respiro text-sm text-testo-3">arriva…</span>
        </div>
      )}

      {/* La condivisione chiusa.
          Il riquadro c'e' — si sa chi condivide, e quante ne ha aperte — ma il
          video non lo si sta scaricando. In una stanza con dieci schermi
          accesi, prenderli tutti vuol dire non vederne bene nessuno e non
          sentire piu' nessuno parlare: si aprono quelli che servono. */}
      {dati.bloccato && (
        <div
          onClick={(evento) => evento.stopPropagation()}
          onPointerDown={(evento) => evento.stopPropagation()}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-fondo/85 p-3 text-center"
        >
          <button
            onClick={guarda}
            disabled={!puoiGuardare || !guarda}
            title={
              puoiGuardare
                ? `Comincia a ricevere la condivisione di ${dati.nome}, immagine e suono`
                : "Ne stai gia' guardando due: chiudine una per aprire questa"
            }
            className="flex items-center gap-2 rounded-lg bg-fondo-3 px-3 py-2 text-sm text-testo transition-colors hover:bg-bordo disabled:cursor-not-allowed disabled:opacity-40"
          >
            {puoiGuardare ? (
              <SchermoCondividi className="h-4 w-4" />
            ) : (
              <Lucchetto className="h-4 w-4" />
            )}
            Guarda e ascolta
          </button>
          {/* Di chi e', e quale delle sue. Sulle condivisioni la targhetta col
              nome non c'e' piu', e da un rettangolo grigio non si capisce che
              schermo si sta per aprire. */}
          <p className="max-w-full truncate text-[11px] text-testo-3">
            {puoiGuardare
              ? `${dati.nome}${dati.etichetta ? ` · ${dati.etichetta}` : ''}`
              : 'Ne stai guardando due: chiudine una'}
          </p>
        </div>
      )}

      {/* I comandi che lasciano la stanza com'e': zittisci, chiudi la
          condivisione, riporta lo zoom a uno. In alto a destra e solo
          passandoci sopra, perche' un riquadro che mostra sempre tre pulsanti
          e' un riquadro che mostra meno video. */}
      <div
        onClick={(evento) => evento.stopPropagation()}
        className="absolute top-2 right-2 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
      >
        {/* L'altoparlante e' un interruttore, e lo e' su tutto: sulle
            condivisioni e sulle persone.
            Era un fumetto col cursore, e il cursore era la risposta a una
            domanda che nessuno fa di fretta. Quello che si fa di fretta e' far
            tacere qualcosa — una notifica, uno che ha lasciato acceso un
            video, uno che sta mangiando — e un fumetto lo fa costare due clic
            coprendo intanto un pezzo di riquadro. Il livello preciso non
            sparisce: sta nel menu del tasto destro, insieme a tutto il resto
            che si regola una volta per sessione. */}
        {volumi && volumi.length > 0 && (
          <BottoneMuto
            voci={volumi}
            titolo={dati.tipo === 'schermo' ? `l'audio di ${dati.nome}` : `la voce di ${dati.nome}`}
          />
        )}

        {/* Solo su una condivisione altrui che si sta ricevendo: e' il modo di
            liberare uno dei due posti senza aspettare che l'altro smetta. */}
        {nonGuardare && !dati.bloccato && (
          <Comando titolo="Smetti di guardare e ascoltare — libera un posto" premi={nonGuardare}>
            <SchermoStop className="h-4 w-4" />
          </Comando>
        )}

        {ingrandibile && zoom.scala > 1 && (
          <Comando titolo="Reset zoom al 100%" premi={() => setZoom(FERMO)}>
            <Lente className="h-4 w-4" />
          </Comando>
        )}
      </div>

      {/* La sovraimpressione, da sola e in basso a destra.
          Sta lontana dagli altri comandi apposta. Gli altri si premono col
          riquadro dove sta — zittisci, chiudi, riporta lo zoom a uno — e
          lasciano la stanza com'e'; questo la ribalta, e un pulsante che
          ribalta la stanza non va messo a un centimetro da quello che
          silenzia una notifica. In basso a destra e' anche dove sta il
          tutto-schermo dell'overlay: due comandi che parlano di quanto e'
          grande una cosa, nello stesso angolo — che va bene finche' sono a
          distanza, e non va piu' bene quando il riquadro si prende tutta la
          sala e finiscono uno sopra all'altro. Li' questo si toglie: vedi
          `aTuttaSuperficie`. */}
      {!aTuttaSuperficie && (
        <div
          onClick={(evento) => evento.stopPropagation()}
          className="absolute right-2 bottom-2 z-20 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
        >
          <Comando
            titolo={
              aFuoco
                ? 'Rimetti nella griglia'
                : dati.tipo === 'schermo'
                  ? "Metti in sovraimpressione — da li' il clic indica"
                  : 'Metti a fuoco'
            }
            premi={quandoScelto}
          >
            {aFuoco ? (
              <Rimpicciolisci className="h-4 w-4" />
            ) : (
              <Ingrandisci className="h-4 w-4" />
            )}
          </Comando>
        </div>
      )}

      {/* I "guarda qui". Sopra al video ma sotto ai comandi, e trasparenti ai
          clic: indicare non deve rubare la possibilita' di cliccare. */}
      {(puntatori ?? []).map((puntatore) => {
        const punto = versoElemento(puntatore, zoom, misure)
        return (
          <div
            key={puntatore.id}
            className="pointer-events-none absolute z-[15]"
            style={{ left: punto.x, top: punto.y }}
          >
            <span
              className="alone absolute rounded-full"
              style={{ borderColor: puntatore.colore }}
            />
            <span
              className="alone ritardo absolute rounded-full"
              style={{ borderColor: puntatore.colore }}
            />
            <span
              className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ background: puntatore.colore, boxShadow: `0 0 10px ${puntatore.colore}` }}
            />
            <span className="svanisci absolute top-4 left-0 -translate-x-1/2 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white">
              {puntatore.nome}
            </span>
          </div>
        )
      })}

      {/* L'angolo in alto a sinistra, in colonna: lo zoom sopra, i numeri sotto.
          Erano due riquadri appoggiati nello stesso punto, e chi ingrandiva con
          le statistiche accese si ritrovava la percentuale scritta sopra al
          bitrate — proprio nel momento in cui serviva leggerla. Impilati non si
          toccano piu', e lo zoom resta il primo che si incontra scendendo
          dall'angolo.

          Lo zoom si guarda per un istante e poche volte in una sessione: e'
          l'unica etichetta della chiamata che puo' permettersi di essere
          vistosa, perche' quando c'e' e' l'unica cosa che si sta cercando.
          Fondo pieno, anello chiaro, ombra: leggibile anche appoggiata sul
          bianco di un documento condiviso. */}
      <div className="pointer-events-none absolute top-2 left-2 z-20 flex max-w-[calc(100%-1rem)] flex-col items-start gap-1.5">
        {zoomVisibile && ingrandibile && (
          <div
            onClick={(evento) => {
              evento.stopPropagation()
              if (zoom.scala > 1) setZoom(FERMO)
            }}
            title={zoom.scala > 1 ? 'Reset zoom al 100% (anche con doppio clic)' : 'Zoom 100%'}
            className={`comparsa numeri pointer-events-auto flex items-center gap-1.5 rounded-lg bg-black/85 px-2.5 py-1.5 text-xs leading-none font-semibold text-white shadow-lg shadow-black/50 ring-1 ring-white/25 backdrop-blur-sm ${
              zoom.scala > 1 ? 'cursor-pointer hover:bg-black hover:ring-white/40' : ''
            }`}
          >
            <Lente className="h-4 w-4" />
            Zoom {Math.round(zoom.scala * 100)}%
          </div>
        )}

        {/* `dati.traccia` anche qui e non solo nell'effetto: l'azzeramento
            arriva dopo che il browser ha gia' disegnato, e ci starebbe un
            fotogramma con i numeri di prima addosso all'avatar. */}
        {mostraStatistiche && dati.traccia && statistiche && (
          <Numeri statistiche={statistiche} locale={dati.locale} />
        )}
      </div>

      {/* Il nome, in una targhetta invece che sopra a un alone.
          La sfumatura nera larga tutto il riquadro serviva a rendere leggibile
          un testo appoggiato sul video, e per farlo scuriva la parte bassa di
          ogni cosa — il fondo di una faccia, l'ultima riga di un terminale
          condiviso. La targhetta porta il suo fondo con se': copre le parole e
          basta.

          Sulle condivisioni non c'e' niente. Il nome sta gia' nel menu del
          tasto destro e nel pannello delle condivisioni, e su uno schermo
          altrui e' esattamente il posto dove passa la barra delle
          applicazioni. */}
      {/* Chiudi la propria condivisione, in basso a sinistra.

          Quell'angolo sulle condivisioni e' libero — la targhetta col nome
          c'e' solo sulle persone — ed e' il piu' lontano dai comandi che
          riguardano il guardare, che stanno tutti a destra. Su cio' che si sta
          mostrando a qualcun altro, un pulsante che chiude non deve poter
          essere premuto per sbaglio al posto di uno che regola il volume. */}
      {dati.locale && dati.tipo === 'schermo' && smettiDiCondividere && (
        <div className="absolute bottom-2 left-2 z-20 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button
            onClick={(e) => {
              // Il riquadro sotto reagisce al clic mettendo a fuoco: senza
              // questo, chiudere la condivisione la ingrandirebbe un istante
              // prima di farla sparire.
              e.stopPropagation()
              smettiDiCondividere()
            }}
            title="Smetti di condividere"
            aria-label="Smetti di condividere"
            className="flex h-8 items-center gap-1.5 rounded-lg bg-male/90 px-2.5 text-xs font-medium text-white shadow-lg shadow-black/40 backdrop-blur-sm transition-colors hover:bg-male"
          >
            <SchermoStop className="h-4 w-4" />
            Smetti
          </button>
        </div>
      )}

      {dati.tipo === 'persona' && (
        // Il tetto si stringe solo mentre i comandi ci sono: adesso in basso a
        // destra c'e' la sovraimpressione, e su un riquadro da duecento pixel
        // un nome lungo ci finiva sotto. A riposo la targhetta si riprende
        // tutto lo spazio, perche' a riposo li' non c'e' niente.
        <div className="pointer-events-none absolute bottom-2 left-2 max-w-[calc(100%-1rem)] transition-[max-width] group-hover:max-w-[calc(100%-3.5rem)]">
          <div className="flex items-center gap-1.5 rounded-lg bg-black/60 px-2 py-1 text-xs backdrop-blur-sm">
            {dati.moderatore && (
              <span title="Modera questa stanza" className="shrink-0 text-attenzione">
                <Stella className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="truncate font-medium text-white/90">
              {dati.nome}
              {dati.locale && <span className="font-normal text-white/50"> (tu)</span>}
            </span>

            {/* Chi ho zittito io e chi si e' zittito da solo sono due silenzi
                diversi, e vanno distinti senza dover andare a cercare dove si
                era lasciato il cursore. */}
            {zittito && (
              <span title="L'hai zittito tu" className="shrink-0 text-male/90">
                <AltoparlanteMuto className="h-3.5 w-3.5" />
              </span>
            )}
            {!dati.microfonoAcceso && (
              <span
                title={dati.sordina ? 'Non parla e non sente' : 'Microfono spento'}
                className={`shrink-0 ${dati.sordina ? 'text-male/90' : 'text-white/45'}`}
              >
                <MicrofonoSpento className="h-3.5 w-3.5" />
              </span>
            )}
            {/* Le cuffie barrate accanto al microfono barrato: le due insieme
                dicono una terza cosa, cioe' che non e' il caso di parlargli.
                Il microfono da solo e' uno che sta ascoltando in silenzio. */}
            {dati.sordina && (
              <span title="Non parla e non sente" className="shrink-0 text-male/90">
                <CuffieSpente className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Un pulsante dei comandi sopra al video: vetro scuro, e con un nome. */
function Comando({
  titolo,
  premi,
  children
}: {
  titolo: string
  premi: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      onClick={premi}
      title={titolo}
      aria-label={titolo}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-black/55 text-white/85 backdrop-blur-sm transition-colors hover:bg-black/80 hover:text-white"
    >
      {children}
    </button>
  )
}

/**
 * L'avatar, quando la camera e' spenta.
 *
 * Iniziali su un colore ricavato dall'identita'. Un alone dello stesso colore
 * dietro, che pulsa piano quando parla: il bordo verde dice *chi*, l'alone lo
 * dice anche a chi sta guardando il riquadro da vicino invece che la griglia.
 *
 * Di uno zittito l'alone non si accende, per la stessa ragione per cui il suo
 * bordo resta rosso: dicono tutti e due "sta arrivando voce da qui", e da uno
 * zittito non ne arriva. Due segni della stessa cosa devono spegnersi insieme,
 * altrimenti quello rimasto smentisce l'altro.
 *
 * Le iniziali sono disegnate dentro a un SVG e non scritte in HTML, e non e'
 * un vezzo: il riquadro cambia misura di continuo — grande a fuoco, minuscolo
 * nella striscia — e un `font-size` in pixel andrebbe bene a una sola di
 * quelle misure. Dentro al `viewBox` la scritta scala insieme al cerchio, da
 * sola e senza calcoli.
 */
function Avatar({
  dati,
  foto,
  zittito
}: {
  dati: Dati
  foto?: string | null
  zittito?: boolean
}): React.JSX.Element {
  const colore = coloreDi(dati.identita)

  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="relative aspect-square h-[42%] max-h-28 min-h-9">
        <div
          className={`absolute -inset-[12%] rounded-full transition-opacity duration-200 ${
            dati.parla && !zittito ? 'opacity-25' : 'opacity-0'
          }`}
          style={{ background: colore }}
        />
        {foto ? (
          <img src={foto} alt="" className="relative h-full w-full rounded-full object-cover" />
        ) : (
          <svg viewBox="0 0 100 100" className="relative h-full w-full select-none" aria-hidden="true">
            <circle cx="50" cy="50" r="50" fill={colore} />
            <text
              x="50"
              y="50"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="38"
              fontWeight="600"
              fill="rgba(0,0,0,0.75)"
            >
              {inizialiDi(dati.nome)}
            </text>
          </svg>
        )}
      </div>
    </div>
  )
}

function Numeri({
  statistiche,
  locale
}: {
  statistiche: Statistiche
  locale: boolean
}): React.JSX.Element {
  const { larghezza, altezza, fps, bitrate, codec, perdita, motivoRiduzione } = statistiche

  return (
    // La posizione non e' piu' sua: sta nella colonna in alto a sinistra,
    // sotto all'etichetta dello zoom. A destra ci sono i comandi, che
    // comparendo finirebbero sopra ai numeri proprio mentre si sta cercando
    // di leggerli.
    <div className="numeri pointer-events-none space-y-0.5 rounded-lg bg-black/65 px-2 py-1.5 text-[11px] leading-tight text-white/70 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
      {larghezza && altezza && (
        <div>
          {larghezza}×{altezza}
          {fps != null && <span className="text-white/45"> · {fps} fps</span>}
        </div>
      )}
      {bitrate != null && (
        <div>
          {bitrateLeggibile(bitrate)}
          {codec && <span className="text-white/45"> · {codec}</span>}
        </div>
      )}
      {perdita != null && perdita > 1 && (
        <div className="text-attenzione">{perdita.toFixed(1).replace('.', ',')}% perso</div>
      )}
      {/* La riga che risponde a "perche' si vede male" senza doverlo dedurre. */}
      {locale && motivoRiduzione && (
        <div className="text-attenzione">
          {motivoRiduzione === 'cpu' ? 'riduco: processore' : 'riduco: banda'}
        </div>
      )}
    </div>
  )
}
