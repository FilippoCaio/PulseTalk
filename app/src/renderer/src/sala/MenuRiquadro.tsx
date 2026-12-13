import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GenereRestrizione, Restrizione } from '@shared/tipi'
import { PannelloVolume, type VoceVolume } from './Volume'
import { Didascalia, Etichetta, Freccetta } from '../ui'
import { fraseRestrizione, type VoceModerazione } from '../lib/usaRestrizioni'
import {
  Altoparlante,
  AltoparlanteMuto,
  Camera,
  CameraSpenta,
  Cuffie,
  CuffieSpente,
  Espelli,
  Ingrandisci,
  Lente,
  MicrofonoSpento,
  Rimpicciolisci,
  SchermoCondividi,
  SchermoIntero,
  SchermoNormale,
  SchermoStop
} from '../icone'
import { frase, usaT } from '../lib/usaLingua'

/** Come si chiama, nel menu, cio' che si sta per fare o disfare. */
const PAROLE: Record<GenereRestrizione, { imponi: string; togli: string }> = {
  // Solo spegnere. Accendere la telecamera di qualcun altro non e' possibile
  // per nessuno, con nessun permesso, mai: non e' una voce che manca, e' una
  // voce che non deve esistere.
  camera: { imponi: frase('Force the camera off'), togli: frase('Give the camera back') },
  condivisione: { imponi: frase('Take sharing away'), togli: frase('Give sharing back') },
  microfono: { imponi: frase('Force the microphone muted'), togli: frase('Unmute the microphone') },
  cuffie: { imponi: frase('Force the headphones muted'), togli: frase('Give listening back') }
}

function iconaDi(genere: GenereRestrizione, attiva: boolean): React.ReactNode {
  if (genere === 'camera') return attiva ? <Camera /> : <CameraSpenta />
  if (genere === 'condivisione') return attiva ? <SchermoCondividi /> : <SchermoStop />
  if (genere === 'microfono') return attiva ? <Altoparlante /> : <MicrofonoSpento />
  return attiva ? <Cuffie /> : <CuffieSpente />
}

/** Quanto stare lontani dal bordo della finestra. */
const MARGINE = 8

/**
 * Il menu del tasto destro su un riquadro.
 *
 * Le stesse cose che stanno gia' sparse fra il fumetto dell'altoparlante, le
 * iconcine in alto a destra e la colonna delle persone — ma tutte insieme,
 * dove le sta cercando la mano, sul riquadro che si sta guardando. E' l'unico
 * gesto che nessuno deve imparare: dove c'e' roba, tasto destro.
 *
 * Non sa piu' cos'e' un riquadro: prende un titolo, delle voci di volume e
 * delle cose da fare. Serviva a farlo aprire anche sul video condiviso, che
 * riquadro non e' — ma per la mano che ci arriva sopra e' la stessa cosa, e
 * due menu diversi per lo stesso gesto sarebbero due menu da imparare.
 *
 * Qui dentro sta il cursore del volume, e non sta piu' da nessun'altra parte:
 * sui riquadri — condivisioni e persone — e' rimasto l'interruttore, che e'
 * cio' che si preme di fretta. Il livello preciso e' una cosa che si regola
 * una volta e si dimentica, e le cose che si regolano una volta stanno tutte
 * qui: insieme alla qualita' della propria condivisione, a cosa si sta
 * mostrando, e a chi si vuole cacciare fuori.
 */
export default function MenuRiquadro({
  x,
  y,
  titolo,
  sottotitolo,
  cosa,
  intestazione,
  voci,
  aFuoco = false,
  metti,
  schermoIntero,
  azioni,
  caccia,
  moderazione,
  chiudiCondivisione,
  restrizioniAddosso,
  qualita,
  ancora,
  chiudi
}: {
  x: number
  y: number
  /** Di chi, o di cosa: la prima riga del menu. */
  titolo: string
  /** Quale delle sue, quando ce n'e' piu' d'una. */
  sottotitolo?: string
  /** Come chiamare cio' che si zittisce: "lo schermo", "la voce", "il video". */
  cosa: string
  /**
   * Un blocco libero in cima, sotto al titolo.
   *
   * Serve al pannellino sulla persona nella colonna dei canali, che sopra ai
   * comandi mostra faccia, nome e stato. Un nodo e non tre proprieta' perche'
   * cio' che ci va dentro non e' affare di questo menu.
   */
  intestazione?: React.ReactNode
  voci: VoceVolume[]
  aFuoco?: boolean
  /**
   * Mette a fuoco, o toglie dal fuoco se ci sta gia'.
   *
   * Facoltativo perche' questo stesso menu si apre anche fuori dalla griglia —
   * sull'elenco delle persone nella colonna dei canali — dove un "primo piano"
   * non vuol dire niente. E' lo stesso menu di proposito: sono le stesse cose
   * fatte alla stessa persona, e due menu diversi per la stessa domanda
   * sarebbero due menu da imparare.
   */
  metti?: () => void
  /** Solo sul riquadro grande: il vero schermo intero. */
  schermoIntero?: { attivo: boolean; alterna: () => void }
  /**
   * Le voci che valgono solo per questo tipo di riquadro, in fondo.
   *
   * `spento` e' l'unica voce disabilitata che questo menu ammette, e la regola
   * di poco piu' in giu' — «un pulsante spento racconta a chi non puo' cio' che
   * potrebbe fare qualcun altro» — qui non vale, perche' non parla di permessi.
   * Parla del **link della browser source**, che c'e' solo se quella persona ha
   * detto di si': spento vuol dire «non ha ancora acconsentito», ed e' proprio
   * cio' che chi apre il menu ha bisogno di sapere. Toglierlo dall'elenco
   * lascerebbe credere che la sorgente non esista, e chi sta preparando una
   * diretta si metterebbe a cercare un guasto che non c'e'.
   */
  azioni?: {
    icona: React.ReactNode
    testo: string
    fai: () => void
    pericolo?: boolean
    spento?: boolean
  }[]
  /** Gia' filtrato da chi apre il menu: se c'e', si puo' fare. */
  caccia?: () => Promise<void>
  /**
   * I provvedimenti che si possono prendere su chi sta in questo riquadro.
   *
   * Gia' filtrati da chi apre il menu: qui dentro ci sono soltanto quelli che
   * chi guarda ha il diritto di usare. Nascondere una voce non e' pero' cio'
   * che li fa rispettare — quello lo fa il server su ogni richiesta — ed e' il
   * motivo per cui non c'e' nessuna voce disabilitata: un pulsante spento
   * racconta a chi non puo' esattamente cosa potrebbe fare qualcun altro.
   */
  moderazione?: VoceModerazione[]
  /**
   * Ferma questa condivisione per tutti, adesso.
   *
   * Da tenere ben distinta dallo "smetti di guardare e ascoltare" qui sopra,
   * che riguarda solo chi preme: questa la chiude a tutta la stanza. Per
   * questo sta in fondo, in rosso, con le altre cose che si fanno agli altri.
   */
  chiudiCondivisione?: () => void
  /** Cio' che questa persona ha gia' addosso, per dirlo invece di lasciarlo indovinare. */
  restrizioniAddosso?: Restrizione[]
  /**
   * Solo sulla PROPRIA condivisione: cambiare qualita' mentre e' accesa.
   *
   * Il cambio non interrompe niente — bitrate e fotogrammi si riscrivono sul
   * mittente vivo — quindi si puo' alzare la qualita' a meta' partita senza
   * sparire per un secondo dagli schermi degli altri.
   */
  qualita?: {
    scelte: { id: string; nome: string; spiegazione: string }[]
    attuale: string | null
    cambia: (id: string) => void
  }
  /**
   * Da chi e' stato aperto, per chi ha un "chi".
   *
   * Il menu del tasto destro nasce sotto al puntatore e non indica niente: il
   * puntatore e' gia' li' e lo sa chi l'ha premuto. Aperto invece premendo una
   * riga in un elenco, il pannello compare **di fianco** a quella riga, e in
   * una colonna di dieci righe uguali «di fianco a quale» e' una domanda vera.
   * La freccetta risponde, ed e' la stessa che usano il cartellino e la scheda
   * di uno spazio.
   *
   * `verso` dice dove sta la riga rispetto al pannello; `punto` e' dove cade il
   * suo centro sull'asse della freccetta — la coordinata verticale della riga
   * per una freccetta di lato, quella orizzontale per una sopra o sotto.
   */
  ancora?: { verso: 'alto' | 'basso' | 'sinistra' | 'destra'; punto: number }
  chiudi: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const scatola = useRef<HTMLDivElement>(null)
  const [posto, setPosto] = useState({
    sinistra: x,
    alto: y,
    larghezza: 0,
    altezza: 0,
    pronto: false
  })

  // Prima si misura, poi si mostra: aperto vicino al bordo destro il menu
  // uscirebbe dalla finestra, e in una finestra senza barra di scorrimento
  // quello che esce non torna piu'.
  //
  // Due limiti per asse, e il secondo mancava. `Math.min` da solo tira il menu
  // su finche' il suo fondo rientra, e con un menu piu' alto dello spazio
  // disponibile quel conto da' un numero negativo: il fondo rientrava e la
  // cima usciva dall'altra parte. Succedeva a chi modera, che ha qualche voce
  // in piu' - cioe' proprio a chi il menu lo apre per farci qualcosa.
  //
  // Il `max` da solo pero' non basta, perche' un menu piu' alto della finestra
  // non ci sta e basta: da li' l'altezza massima e lo scorrimento qui sotto.
  useLayoutEffect(() => {
    const e = scatola.current
    if (!e) return

    const sistema = (): void => {
      // `offsetWidth/Height` e non `getBoundingClientRect()`, ed e' tutta la
      // differenza fra un menu dentro allo schermo e uno che ne esce.
      //
      // Il rettangolo del DOM misura cio' che si VEDE, cioe' dopo i transform.
      // Questo menu compare con `menu-comparsa`, che parte da `scale(0.92)`, e
      // il conto qui sotto si fa al montaggio - quando l'animazione e' al suo
      // primo fotogramma. Misurava quindi un menu piu' piccolo dell'otto per
      // cento: su uno alto quattrocentosettanta pixel sono trentotto pixel di
      // troppo concessi verso il basso, ed e' esattamente di quanto usciva
      // dalla finestra un attimo dopo, finita l'animazione.
      //
      // `offset*` misura la scatola di layout, che i transform non toccano:
      // e' la misura che il menu avra' a riposo, che e' la sola che interessa
      // a chi lo deve tenere dentro ai bordi.
      //
      // E' anche il motivo per cui il `ResizeObserver` qui sotto non bastava:
      // anche lui guarda il layout, e nel layout non era cambiato niente.
      const width = e.offsetWidth
      const height = e.offsetHeight
      setPosto({
        sinistra: Math.max(MARGINE, Math.min(x, window.innerWidth - width - MARGINE)),
        alto: Math.max(MARGINE, Math.min(y, window.innerHeight - height - MARGINE)),
        larghezza: width,
        altezza: height,
        pronto: true
      })
    }
    sistema()

    // E poi di nuovo, ogni volta che il menu cambia misura.
    //
    // Il conto di sopra e' giusto una volta sola: quella in cui viene fatto.
    // Ma questo menu cresce dopo essere comparso - l'elenco delle qualita'
    // della condivisione, le voci di chi modera, il pannello del volume che si
    // apre - e ogni riga in piu' lo allunga verso il basso senza che nessuno
    // rifaccia il conto. Aperto vicino al bordo inferiore usciva dalla
    // finestra: la posizione era giusta per il menu di prima, non per quello
    // che si stava guardando.
    //
    // L'osservatore lo rimette a posto a ogni cambio di altezza, e non costa
    // niente quando non cambia. Il `window.resize` e' la stessa cosa vista
    // dall'altra parte: rimpicciolire la finestra sposta i bordi, non il menu.
    const occhio = new ResizeObserver(sistema)
    occhio.observe(e)
    window.addEventListener('resize', sistema)
    return () => {
      occhio.disconnect()
      window.removeEventListener('resize', sistema)
    }
  }, [x, y])

  /**
   * Il fuoco ci entra, e quando si chiude torna da dove era venuto.
   *
   * Col tasto destro non si nota: la mano e' gia' sul mouse. Si nota aprendo
   * questo stesso pannello da tastiera sull'elenco delle persone, dove senza
   * queste righe il fuoco restava sulla riga dietro — e il Tab successivo
   * portava sulla persona dopo invece che dentro al pannello appena aperto.
   */
  useEffect(() => {
    const tornaA = document.activeElement as HTMLElement | null
    const dentro = scatola.current?.querySelector<HTMLElement>('[role="menuitem"]')
    ;(dentro ?? scatola.current)?.focus({ preventScroll: true })
    return () => tornaA?.focus?.({ preventScroll: true })
  }, [])

  // Si chiude con Escape, col clic fuori, e anche col tasto destro fuori:
  // aprirne due insieme e' un modo sicuro di lasciarne uno orfano a mezz'aria.
  useEffect(() => {
    const tasto = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') chiudi()
    }
    const fuori = (e: MouseEvent): void => {
      const bersaglio = e.target
      if (scatola.current?.contains(bersaglio as Node)) return
      // Il pulsante che apre questo menu non lo chiude da qui: se lo chiudesse,
      // ripremerlo sarebbe una chiusura seguita subito da una riapertura, e il
      // pannello non si toglierebbe mai di mezzo. Chi ha quell'attributo decide
      // da solo nel suo `onClick` se aprire, chiudere o cambiare persona.
      if (bersaglio instanceof Element && bersaglio.closest('[data-apre-menu]')) return
      chiudi()
    }
    window.addEventListener('keydown', tasto)
    window.addEventListener('blur', chiudi)

    // I due che ascoltano il mouse partono al giro dopo, e senza questo il
    // menu non si vedeva mai.
    //
    // Il tasto destro sul riquadro fa una cosa sola, ma l'evento passa da due
    // punti: React lo raccoglie sulla radice dell'applicazione e apre il menu,
    // e *poi* lo stesso evento continua a salire fino a `window`. In mezzo ai
    // due momenti React ha gia' montato questo componente e mandato in
    // esecuzione questo effetto - per gli eventi discreti non aspetta il
    // fotogramma dopo - quindi l'ascoltatore qui sotto esisteva in tempo per
    // sentire il clic che lo aveva creato. Il bersaglio era il riquadro, cioe'
    // fuori dal menu, quindi `fuori` chiudeva: aperto e richiuso nello stesso
    // istante, e da fuori sembrava che il tasto destro non facesse niente.
    //
    // Anche `mousedown`, non solo `contextmenu`: un clic destro li manda tutti
    // e due, e bastava quello a rifare lo stesso guaio.
    const dopo = window.setTimeout(() => {
      window.addEventListener('mousedown', fuori)
      window.addEventListener('contextmenu', fuori)
    }, 0)

    return () => {
      window.clearTimeout(dopo)
      window.removeEventListener('keydown', tasto)
      window.removeEventListener('mousedown', fuori)
      window.removeEventListener('contextmenu', fuori)
      window.removeEventListener('blur', chiudi)
    }
  }, [chiudi])

  const zittito = voci.length > 0 && voci.every((v) => v.muto)

  // A quanti pixel dalla cima (o dal fianco) del pannello cade la riga che
  // l'ha aperto. Una distanza dal bordo e non uno scostamento dal centro: il
  // centro dipende dall'altezza, che si misura in un istante e poi cambia
  // quando arrivano le restrizioni, e con lei si spostava la punta. La cima del
  // pannello invece e' quella che si vede, perche' e' la stessa `posto.alto`
  // scritta nello stile.
  const posizione = !ancora
    ? 0
    : ancora.verso === 'sinistra' || ancora.verso === 'destra'
      ? ancora.punto - posto.alto
      : ancora.punto - posto.sinistra

  /*
   * I blocchi del menu, in ordine, senza le righe che li separano: quelle le
   * mette il disegno qui sotto, fra due blocchi presenti e solo li'.
   *
   * `attaccata` dice chi puo' stare subito sotto al titolo senza una riga in
   * mezzo: il volume e il primo piano sono la continuazione naturale di «di
   * chi e' questo menu», le altre sezioni sono un discorso nuovo.
   */
  const sezioni: { chiave: string; presente: boolean; attaccata?: boolean; nodo: React.ReactNode }[] = [
    {
      chiave: 'volume',
      presente: voci.length > 0,
      attaccata: true,
      nodo: (
        <>
          <div className="px-1.5 pb-2">
            <PannelloVolume voci={voci} />
          </div>
          <Riga
            icona={zittito ? <AltoparlanteMuto /> : <Altoparlante />}
            testo={zittito ? t('Unmute {nome}', { nome: cosa }) : t('Mute {nome}', { nome: cosa })}
            fai={() => {
              // Con due cursori (voce e schermo) si zittisce tutto insieme:
              // singolarmente si fa gia' dai pulsanti qui sopra.
              for (const v of voci) if (v.muto === zittito) v.alternaMuto()
              chiudi()
            }}
          />
        </>
      )
    },
    {
      chiave: 'vista',
      presente: !!metti || !!schermoIntero,
      attaccata: true,
      nodo: (
        <>
          {metti && (
            <Riga
              icona={aFuoco ? <Rimpicciolisci /> : <Ingrandisci />}
              testo={aFuoco ? t('Take out of the foreground') : t('Put in the foreground')}
              fai={() => {
                metti()
                chiudi()
              }}
            />
          )}
          {schermoIntero && (
            <Riga
              icona={schermoIntero.attivo ? <SchermoNormale /> : <SchermoIntero />}
              testo={schermoIntero.attivo ? t('Leave full screen') : t('Full screen')}
              fai={() => {
                schermoIntero.alterna()
                chiudi()
              }}
            />
          )}
        </>
      )
    },
    {
      chiave: 'qualita',
      presente: !!qualita && qualita.scelte.length > 0,
      nodo: qualita && (
        <>
          <Etichetta come="div" className="px-1.5 pt-0.5 pb-1">
            {t('Share quality')}
          </Etichetta>
          {qualita.scelte.map((scelta) => (
            <Riga
              key={scelta.id}
              icona={<Lente />}
              testo={scelta.nome + (scelta.id === qualita.attuale ? ' ·' : '')}
              fai={() => {
                qualita.cambia(scelta.id)
                chiudi()
              }}
            />
          ))}
        </>
      )
    },
    {
      chiave: 'azioni',
      presente: !!azioni && azioni.length > 0,
      nodo: azioni?.map((azione) => (
        <Riga
          key={azione.testo}
          icona={azione.icona}
          testo={azione.testo}
          pericolo={azione.pericolo}
          spento={azione.spento}
          fai={() => {
            azione.fai()
            chiudi()
          }}
        />
      ))
    },
    {
      // Cosa gli e' gia' stato tolto, scritto e non da indovinare. Vale per chi
      // modera — che deve sapere se sta per rimettere o togliere — e vale
      // soprattutto per chi guarda il proprio riquadro e non capisce perche'
      // il microfono non risponde.
      chiave: 'restrizioni',
      presente: !!restrizioniAddosso && restrizioniAddosso.length > 0,
      nodo: (
        <div className="space-y-0.5 px-1.5 py-1">
          {restrizioniAddosso?.map((r) => (
            <Didascalia key={r.genere} come="p" tono="attenzione" className="leading-snug">
              {fraseRestrizione(r)}
            </Didascalia>
          ))}
        </div>
      )
    },
    {
      chiave: 'chiudiCondivisione',
      presente: !!chiudiCondivisione,
      nodo: chiudiCondivisione && (
        <Riga
          icona={<SchermoStop />}
          testo={t('Close this share for everyone')}
          pericolo
          fai={() => {
            chiudiCondivisione()
            chiudi()
          }}
        />
      )
    },
    {
      chiave: 'moderazione',
      presente: !!moderazione && moderazione.length > 0,
      nodo: (
        <>
          <Etichetta come="div" className="px-1.5 pt-0.5 pb-1">
            {t('Moderation')}
          </Etichetta>
          {moderazione?.map((voce) => (
            <Riga
              key={voce.genere}
              icona={iconaDi(voce.genere, voce.attiva)}
              testo={t(voce.attiva ? PAROLE[voce.genere].togli : PAROLE[voce.genere].imponi)}
              // Rimettere non e' pericoloso: il rosso e' per cio' che toglie
              // qualcosa a qualcuno, e usarlo anche per il contrario lo
              // svuoterebbe di significato.
              pericolo={!voce.attiva}
              fai={() => {
                voce.fai(!voce.attiva)
                chiudi()
              }}
            />
          ))}
        </>
      )
    },
    {
      chiave: 'caccia',
      presente: !!caccia,
      nodo: caccia && (
        <Riga
          icona={<Espelli />}
          testo={t('Kick from the channel')}
          pericolo
          fai={() => {
            void caccia()
            chiudi()
          }}
        />
      )
    }
  ]

  /*
   * Appeso al `body`, e non dove lo si scrive.
   *
   * `position: fixed` promette di ancorarsi alla finestra, e mantiene la
   * promessa finche' sopra non c'e' un antenato con un `transform`, un
   * `filter` o un `backdrop-filter`: uno qualunque di quei tre diventa lui il
   * riferimento, e da quel momento `fixed` e' fisso rispetto a un riquadro
   * invece che allo schermo. Il conto qui sopra pero' e' fatto su
   * `window.innerWidth` e `window.innerHeight`: se il riferimento non e' la
   * finestra, il conto tiene il menu dentro a un rettangolo che non e' quello
   * che si vede, ed e' cosi' che finiva a cavallo dei bordi.
   *
   * Questa sala e' piena di antenati di quel tipo - i riquadri si ingrandiscono
   * con un `transform`, la barra dei comandi ha lo sfondo sfocato - e cercarli
   * tutti sarebbe una caccia da rifare a ogni ritocco. Attaccato al `body` la
   * domanda non esiste: sopra non c'e' piu' niente che possa fargli cambiare
   * riferimento.
   */
  return createPortal(
    <div
      ref={scatola}
      role="menu"
      tabIndex={-1}
      onContextMenu={(e) => e.preventDefault()}
      className={`menu-comparsa fixed z-50 w-56 rounded-xl border border-bordo bg-fondo-2 shadow-xl shadow-black/40 ${
        posto.pronto ? 'opacity-100' : 'opacity-0'
      }`}
      style={{ left: posto.sinistra, top: posto.alto }}
    >
      {ancora && <Freccetta verso={ancora.verso} posizione={posizione} />}
      {/* Lo scorrimento sta nel figlio e non qui.

          Qui ritagliava: la freccetta sporge mezza fuori dal bordo, e un
          contenitore con `overflow` diverso da `visible` le taglia via
          la meta' che sta fuori — cioe' la punta.

          L'altezza massima e' la finestra meno i due margini: piu' alto di
          cosi' non ci sta, e invece di uscire si scorre. Con le voci di chi
          modera il menu supera i seicento pixel, che su un portatile in
          orizzontale e' gia' oltre. */}
      <div
        className="overflow-y-auto overscroll-contain rounded-xl p-2"
        style={{ maxHeight: `calc(100dvh - ${MARGINE * 2}px)` }}
      >
      {intestazione ?? (
        <div className="truncate px-1.5 pt-0.5 pb-2 text-xs font-semibold text-testo-2">
          {titolo}
          {sottotitolo && <span className="font-normal text-testo-3"> · {sottotitolo}</span>}
        </div>
      )}

      {/* Le sezioni, con una riga sola fra l'una e l'altra.

          Ogni blocco si portava dietro la sua riga di separazione - in cima,
          o in fondo come il volume - e bastava che due blocchi vicini ce
          l'avessero dalla parte che si tocca per vederne due parallele a
          quattro pixel: sul pannello di un'altra persona nel canale in cui si
          parla, il volume ne chiudeva una e i messaggi diretti ne aprivano
          un'altra. Adesso le sezioni sono un elenco e la riga si mette fra
          due che ci sono davvero, quindi fra due cose ce n'e' sempre una e
          mai due, e niente in cima o in fondo. */}
      {sezioni
        .filter((s) => s.presente)
        .map((s, i) => (
          <Fragment key={s.chiave}>
            {(i > 0 || !s.attaccata) && <div className="my-1 border-t border-bordo" />}
            {s.nodo}
          </Fragment>
        ))}
      </div>
    </div>,
    document.body
  )
}

function Riga({
  icona,
  testo,
  fai,
  pericolo = false,
  spento = false
}: {
  icona: React.ReactNode
  testo: string
  fai: () => void
  pericolo?: boolean
  spento?: boolean
}): React.JSX.Element {
  return (
    <button
      role="menuitem"
      onClick={fai}
      disabled={spento}
      className={`flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-sm transition-colors ${
        spento
          ? 'cursor-not-allowed text-testo-3 opacity-45'
          : pericolo
            ? 'text-male hover:bg-male/10'
            : 'text-testo-2 hover:bg-fondo-3 hover:text-testo-1'
      }`}
    >
      <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icona}</span>
      <span className="truncate">{testo}</span>
    </button>
  )
}
