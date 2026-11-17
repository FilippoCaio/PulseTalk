import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { CartellaSpazi, Spazio, Utente } from '@shared/tipi'
import { coloreDi, inizialiDi } from '../lib/avatar'
import { PallinoStato } from '../PopupProfilo'
import { usaT } from '../lib/usaLingua'
import OverlaySpazio from './OverlaySpazio'
import { MenuCartella, TesseraCartella } from './Cartella'
import {
  disponi,
  metti as mettiInCartella,
  ritocca as ritoccaCartella,
  sciogli as sciogliCartella,
  unisci as unisciCartelle
} from '../lib/cartelleSpazi'
import { Bottone, Campo, Iniziali, Pastiglia, classiInput } from '../ui'
import { Chevron, Fumetto, Ingranaggio, Piu, Utenti } from '../icone'
import { SpieProblemi } from '../Problemi'

/**
 * Quanto sono smussati i quadrati dei server, a riposo e da scelti.
 *
 * Due valori e non uno: l'icona cambia forma quando la si apre o ci si passa
 * sopra, ed e' quel piccolo scatto — non un colore, non un bordo — la cosa
 * che dice "questo qui". Scritti una volta perche' li montano in quattro
 * posti — i messaggi diretti, ogni spazio, l'anello verde di chi sta
 * parlando, il piu' per crearne uno — e quattro copie a mano divergono al
 * primo ritocco: l'anello che non segue il raggio dell'icona sotto si vede
 * subito, perche' si stacca proprio negli angoli.
 *
 * Erano 24 e 16 pixel su un quadrato da 48, cioe' un cerchio che diventava
 * quasi un cerchio: la differenza fra riposo e scelto c'era ma andava cercata,
 * e con dodici server in colonna l'insieme era una fila di pastiglie tutte
 * uguali. A 12 e 6 restano quadrati con gli angoli tolti — la forma si
 * riconosce, l'iniziale dentro sta su una base larga invece che dentro a un
 * tondo, e il passaggio a scelto dimezza il raggio, che e' il salto che si
 * vede senza doverlo cercare.
 */
const RAGGIO_SCELTO = 'rounded-[12px]'
/**
 * Il riposo porta con se' il suo `group-hover`, e non e' pignoleria di stile.
 *
 * Tailwind non gira: legge i sorgenti e genera solo le classi che ci trova
 * scritte per intero. `group-hover:${RAGGIO_SCELTO}` diventa
 * `group-hover:rounded-[6px]` soltanto a schermo acceso — nel file c'e' un
 * pezzo di template, quindi quella regola nel foglio di stile non nascerebbe
 * mai e il cambio di forma sotto al cursore sparirebbe senza un errore da
 * nessuna parte. Scritte intere, invece, si vedono.
 */
const RAGGIO_RIPOSO = 'rounded-[12px]'
/** Lo stesso, per chi si accende da solo invece che dentro a un `group`. */
const RAGGIO_RIPOSO_SOLO = 'rounded-[12px]'

/**
 * L'immagine che si vede mentre si trascina un server: solo quel server.
 *
 * ## Cosa faceva prima, e perche'
 *
 * Niente: si lasciava fare al browser. Il browser fotografa l'elemento
 * trascinato **con tutti i suoi discendenti**, e dentro al pulsante di uno
 * spazio ce n'e' uno che non c'entra niente con l'icona — il cartellino
 * (`OverlaySpazio`), che compare col cursore sopra ed e' proprio quello che
 * c'e' sotto al cursore un istante prima di cominciare a trascinare.
 *
 * Il cartellino sta in posizione **fissa**: nel DOM e' dentro al pulsante, sullo
 * schermo e' un riquadro largo duecentoquaranta pixel disegnato altrove. Il
 * rettangolo da fotografare diventava quindi quello che contiene tutti e due —
 * l'icona e il cartellino — cioe' una fetta di barra larga mezzo schermo, con
 * dentro i pezzi delle icone vicine che ci capitavano in mezzo.
 *
 * ## Cosa fa adesso
 *
 * Fotografa una **copia staccata** della sola icona, appoggiata fuori dallo
 * schermo per il tempo di un giro di eventi. Una copia e non l'originale per
 * due ragioni: l'originale ha i fratelli appesi ai suoi bordi — la barretta di
 * «sei qui», il punto dei non letti — e ha addosso l'anello del passaggio del
 * cursore, che nella copia non scatta perche' la copia non sta dentro al
 * `group` e nessuno ci passa sopra.
 *
 * Si toglie con un timer a zero: il browser ha gia' preso la sua fotografia
 * quando il gestore finisce, e lasciarla li' vorrebbe dire una copia dimenticata
 * fuori schermo per ogni trascinamento.
 */
function figurinaDi(pulsante: HTMLElement, dati: DataTransfer): void {
  const icona = pulsante.querySelector<HTMLElement>('[data-icona]')
  if (!icona || typeof dati.setDragImage !== 'function') return

  const lato = icona.getBoundingClientRect()
  const copia = icona.cloneNode(true) as HTMLElement
  copia.style.position = 'fixed'
  // Fuori dallo schermo e non `display:none`: una copia nascosta non si puo'
  // fotografare, una copia lontana si'.
  copia.style.top = '-1000px'
  copia.style.left = '-1000px'
  copia.style.margin = '0'
  copia.style.pointerEvents = 'none'
  // Le misure vere e non quelle delle classi: con la densita' visiva su
  // «compatta» un'icona non e' piu' larga quaranta pixel.
  copia.style.width = `${lato.width}px`
  copia.style.height = `${lato.height}px`
  document.body.appendChild(copia)

  // Presa per il centro: il puntatore resta dove l'icona era sotto di lui,
  // invece di trovarsela appesa all'angolo.
  dati.setDragImage(copia, lato.width / 2, lato.height / 2)
  window.setTimeout(() => copia.remove(), 0)
}

/**
 * La riga delle icone, in cima a tutto.
 *
 * Bassa apposta: e' un indice, non un elenco. Il nome per esteso compare
 * passandoci sopra, perche' con quattro spazi le iniziali bastano e con venti
 * un elenco di nomi occuperebbe una fascia di schermo per sempre.
 *
 * ## Perche' orizzontale, e in cima
 *
 * Era una colonna a sinistra, come in Discord, ed e' la prima cosa che si vede
 * aprendo l'applicazione: la forma di quella colonna *e'* il modo in cui si
 * riconosce da quale programma si viene. Sopra, e in orizzontale, gli spazi
 * diventano quello che sono davvero — delle linguette fra cui si passa — e
 * lasciano alla sinistra dello schermo una colonna sola invece di due.
 *
 * Il guadagno non e' di gusto: sotto ai 1200 pixel due colonne piu' la sala
 * erano tre cose che si contendevano la larghezza, e la larghezza e' quella
 * che serve alla chiamata. In cima, la riga costa 64 pixel di altezza a tutti
 * e non toglie niente a nessuno in larghezza.
 *
 * ## Tre zone, e i due separatori che le dividono
 *
 *   a sinistra   chi si e' e con chi si parla: il proprio ritratto, gli amici,
 *                i messaggi diretti. Sono le cose che non appartengono a
 *                nessuno spazio, e stanno larghe quanto la colonna qui sotto —
 *                il separatore cade sul bordo di quella colonna, cosi' la riga
 *                in cima e cio' che ci sta sotto sono la stessa geometria e non
 *                due griglie che si somigliano;
 *   in mezzo     gli spazi, che scorrono se sono tanti;
 *   a destra     il server vero, dietro all'altro separatore. Cambiarlo cambia
 *                tutto quello che sta a sinistra, e una cosa con quel peso non
 *                va messa dove si passa continuamente.
 *
 * ## Il segno di quale e' aperto
 *
 * Una barretta chiara sotto all'icona, e nient'altro.
 *
 * Per qualche giorno e' stata una **linguetta**: lo spazio aperto si vestiva
 * del colore della schermata che apre, angoli di sopra smussati e fondo
 * attaccato alla riga, come le schede di un browser. Diceva una cosa che una
 * sottolineatura non dice — che la linguetta e la pagina sono lo stesso
 * oggetto — e per dirla chiedeva molto: due raccordi che sporgono fuori dai
 * fianchi, e quindi una distanza minima fra i server, un fondo che sconfina
 * sul vicino, un bordo sinistro da spegnere per non sdoppiare una riga e un
 * angolo che si spegneva con lui. Ogni ritocco ne scontentava un altro.
 *
 * Una barretta non ha fianchi. Dice «sei qui» con la stessa chiarezza, lascia
 * le icone vicine quanto pare a noi, e la riga sotto alla barra torna a essere
 * un bordo come tutti gli altri. Il segno di «c'e' da leggere» resta dov'e'
 * finito nel frattempo — un punto sull'angolo dell'icona, come sui messaggi
 * diretti — perche' sotto adesso c'e' questo.
 */
export default function BarraSpazi({
  spazi,
  cartelle = [],
  cambiaCartelle,
  aperto,
  utente,
  scegli,
  crea,
  apriAmici,
  richieste,
  apriProfilo,
  profiloAperto = false,
  apriDiretti,
  apriImpostazioni,
  direttiAperti = false,
  direttiNonLetti = 0,
  inVoce = null,
  profili,
  intestazione,
  apriElenco,
  className = ''
}: {
  spazi: Spazio[]
  /**
   * Le cartelle in cui sono raccolti gli spazi.
   *
   * Arrivano dalle impostazioni e non dal server: sono un modo di disporsi le
   * icone, non una proprieta' degli spazi. Vedi `lib/cartelleSpazi.ts`.
   */
  cartelle?: CartellaSpazi[]
  cambiaCartelle: (cartelle: CartellaSpazi[]) => void
  aperto: number | null
  utente: Utente
  scegli: (id: number) => void
  crea: (nome: string) => Promise<void>
  apriAmici: () => void
  /** Quante richieste di amicizia aspettano una risposta. */
  richieste: number
  /** Apre il pannello del profilo, quello con gli stati. */
  apriProfilo: () => void
  /** Se quel pannello e' aperto adesso. Serve solo a spegnere il cartellino. */
  profiloAperto?: boolean
  /** Apre la sezione dei messaggi diretti. */
  apriDiretti: () => void
  /**
   * Apre le impostazioni.
   *
   * Sta qui e non piu' in fondo alla colonna della chiamata: quel pannello
   * compare solo mentre si e' in chiamata e si sta guardando altrove, e le
   * impostazioni si aprono anche - soprattutto - quando non si sta parlando
   * con nessuno.
   */
  apriImpostazioni: () => void
  direttiAperti?: boolean
  /** Quanti messaggi diretti aspettano una risposta. */
  direttiNonLetti?: number
  /**
   * Il canale vocale in cui si sta parlando adesso.
   *
   * Serve al cartellino: passando sopra all'icona del server in cui c'e' la
   * chiamata, si vedono il canale e chi c'e' dentro senza doverci tornare.
   */
  inVoce?: number | null
  profili?: Map<number, { nome: string; avatar: string | null }>
  /**
   * Cosa sta sopra a tutto: il quadratino del server vero.
   *
   * Arriva da fuori invece di essere disegnato qui perche' non riguarda gli
   * spazi — riguarda la macchina su cui gli spazi stanno, e questa colonna e'
   * gia' piena di roba che parla di una macchina sola.
   */
  intestazione?: ReactNode
  /**
   * Solo telefono: al posto della fila, un pulsante che apre gli spazi in
   * colonna a tutta pagina (`ElencoSpazi`).
   *
   * Sul telefono la fila restava larga quello che avanzava dopo i quattro
   * pulsanti di sinistra, un centinaio di pixel: due icone e mezza, senza
   * nomi, e il resto da cercare scorrendo di lato. Il pulsante invece dice in
   * quale spazio si e', per nome, e ha un punto se altrove c'e' da leggere.
   *
   * Assente sul desktop, dove la fila ha la larghezza che le serve.
   */
  apriElenco?: () => void
  className?: string
}): React.JSX.Element {
  const [creando, setCreando] = useState(false)
  const { t } = usaT()
  const [nome, setNome] = useState('')
  const [inCorso, setInCorso] = useState(false)

  /**
   * Il trascinamento in corso, e su chi sta passando adesso.
   *
   * Due stati e non uno: `trascinato` dice **cosa** si ha in mano — serve a
   * spegnere il bersaglio di se stessi e a schiarire l'icona che si sta
   * muovendo — e `bersaglio` dice **dove** cadrebbe, che e' l'unico modo di
   * far vedere in anticipo che quel gesto creera' una cartella. Senza il
   * secondo, lasciare la presa sarebbe una sorpresa.
   */
  const [trascinato, setTrascinato] = useState<number | null>(null)
  const [bersaglio, setBersaglio] = useState<number | null>(null)

  /** Quale cartella ha il pannello del tasto destro aperto, e dove. */
  const [menuCartella, setMenuCartella] = useState<{
    id: string
    dove: { x: number; y: number }
  } | null>(null)

  /**
   * Cosa disegna la fila: spazi sciolti e cartelle, nell'ordine giusto.
   *
   * Ricalcolato a ogni giro e non tenuto da parte: gli spazi arrivano dal
   * server e possono cambiare per ragioni che non passano da questa barra —
   * si e' usciti da uno spazio dal telefono, un admin ne ha chiuso uno — e una
   * disposizione tenuta in memoria conterrebbe un numero morto. `disponi` la
   * ricostruisce buttando via cio' che non esiste piu'.
   */
  const elementi = disponi(spazi, cartelle)

  /** Per il pulsante del telefono: dove si e', e se altrove c'e' qualcosa. */
  const spazioCorrente = spazi.find((s) => s.id === aperto) ?? null
  const altroveDaLeggere = spazi.some(
    (s) => s.id !== aperto && s.canali.some((c) => c.nonLetti > 0)
  )
  const chiamataAltrove = spazi.some(
    (s) => s.id !== aperto && s.canali.some((c) => c.id === inVoce && c.tipo === 'voce')
  )
  /**
   * Quale icona ha il cursore sopra, e dove sta sullo schermo.
   *
   * L'ancoraggio serve perche' il cartellino non puo' piu' posizionarsi da
   * solo rispetto al bottone: questa barra scorre (`overflow-y-auto`, che
   * serve sul telefono), e una barra che scorre ritaglia cio' che le esce —
   * su tutti e due gli assi, perche' il CSS porta ad `auto` anche quello
   * lasciato `visible`. Un cartellino a `left: 100%` finiva quindi tagliato
   * via, e l'unica cosa che se ne vedeva era la barra di scorrimento
   * orizzontale che la sua sporgenza faceva comparire in fondo.
   *
   * Misurando qui e disegnando in posizione fissa, il cartellino esce dal
   * ritaglio: `fixed` si ancora alla finestra, non al contenitore.
   */
  const [sopra, setSopra] = useState<{ id: number; ancora: DOMRect; fondo: number } | null>(null)

  /**
   * Due misure e non una, e la seconda e' arrivata dopo un difetto.
   *
   * `ancora` e' il rettangolo dell'icona, e serve a centrare il cartellino
   * sotto di lei. Il *quando* comincia invece non e' il fondo dell'icona: e'
   * il fondo della barra. Finche' il pulsante era alto quanto tutta la barra
   * le due cose coincidevano, e il cartellino si posizionava benissimo dal
   * fondo dell'icona; da quando il pulsante e' alto quaranta ed e' centrato,
   * il fondo dell'icona sta dodici pixel piu' su, e il cartellino nasceva a
   * cavallo del bordo della barra invece che sotto - sembrava tagliato dalla
   * riga.
   *
   * Il fondo della barra lo si chiede al `nav` che contiene il pulsante, non a
   * un numero scritto qui: cosi' resta vero anche se un domani la barra cambia
   * altezza o si ritira.
   */
  const entra = (id: number) => (e: React.FocusEvent | React.MouseEvent): void => {
    const icona = e.currentTarget.getBoundingClientRect()
    const barra = e.currentTarget.closest('nav')?.getBoundingClientRect()
    setSopra({ id, ancora: icona, fondo: barra?.bottom ?? icona.bottom })
  }
  const esci = (id: number) => (): void => setSopra((q) => (q?.id === id ? null : q))

  /**
   * La fila degli spazi, e se ha altro da mostrare a destra o a sinistra.
   *
   * Con quattro spazi non serve nulla: ci stanno. Con venti la fila ne mostra
   * quanti ce ne entrano e gli altri restano fuori dal ritaglio — e finora
   * restavano fuori anche dalla vista, perche' l'unico modo di raggiungerli
   * era una barra di scorrimento che qui e' alta zero.
   */
  const fila = useRef<HTMLDivElement>(null)
  /** Falso sul telefono, dove al posto della fila c'e' il pulsante. */
  const conFila = !apriElenco
  const [scorribile, setScorribile] = useState({ prima: false, dopo: false })

  /**
   * Un pixel di tolleranza sui due capi, e non e' pignoleria.
   *
   * `scrollLeft` non e' un intero: con lo zoom della pagina, o su uno schermo
   * a densita' frazionaria, in fondo a sinistra vale 0.4 invece di 0 e in
   * fondo a destra si ferma mezzo pixel sotto al massimo. Confrontando con
   * zero secco, la freccia di un capo non spariva mai.
   */
  const misura = useCallback((): void => {
    const scatola = fila.current
    if (!scatola) return
    const massimo = scatola.scrollWidth - scatola.clientWidth
    // Sotto ai duecento pixel le frecce coprirebbero quasi tutto cio' che
    // servono a raggiungere: la fila resta larga sessanta pixel su un telefono,
    // e due pulsanti da cinquanta la spengono. Li' si scorre col dito, che e'
    // il gesto giusto e non ha bisogno di nessun pulsante.
    const cistanno = scatola.clientWidth >= 200
    setScorribile({
      prima: cistanno && scatola.scrollLeft > 1,
      dopo: cistanno && scatola.scrollLeft < massimo - 1
    })
  }, [])

  // Si rimisura quando cambia il numero di spazi e quando cambia la larghezza
  // della barra: sono le due cose che fanno nascere e morire il «di la'». La
  // colonna di sinistra si apre e si chiude, quindi la seconda succede spesso.
  useEffect(() => {
    misura()
    const scatola = fila.current
    if (!scatola || typeof ResizeObserver === 'undefined') return
    const osservatore = new ResizeObserver(misura)
    osservatore.observe(scatola)
    return () => osservatore.disconnect()
    // `conFila`: girando il telefono si passa dal pulsante alla fila, e la
    // fila nasce dopo che questo effetto e' gia' girato senza trovarla.
  }, [misura, spazi.length, conFila])

  /**
   * La rotellina, girata a mano.
   *
   * In `index.css` c'era scritto che ci pensa Chromium: su una scatola che
   * scorre *solo* in orizzontale, gira lui il movimento verticale. Il guaio e'
   * che questa scatola ha `overflow-x: auto` e nient'altro, e il CSS porta ad
   * `auto` anche l'asse lasciato `visible` — quindi per il browser scorre su
   * due assi, la scorciatoia non scatta, e la rotellina non spostava niente.
   *
   * Girarlo qui e' anche meglio che sistemare quell'asse: funziona uguale
   * nell'app installata, nel browser e sul telefono, senza dipendere da cosa
   * decide un motore.
   *
   * `passive: false` e' obbligatorio, e per questo l'ascolto non e' un
   * `onWheel`: React attacca la rotellina come passiva, e da la'
   * `preventDefault` non si puo' chiamare — la pagina si sarebbe mossa
   * insieme alla fila.
   */
  useEffect(() => {
    const scatola = fila.current
    if (!scatola) return
    const rotella = (evento: WheelEvent): void => {
      // Col Control premuto la rotellina e' lo zoom, e non e' cosa nostra.
      if (!evento.deltaY || evento.ctrlKey) return
      const massimo = scatola.scrollWidth - scatola.clientWidth
      if (massimo <= 0) return
      // Arrivati al capo l'evento torna a chi sta sotto invece di finire
      // mangiato: una fila finita non deve inchiodare la rotellina di chi ci
      // passa sopra per caso.
      const alCapo =
        evento.deltaY < 0 ? scatola.scrollLeft <= 0 : scatola.scrollLeft >= massimo
      if (alCapo) return
      evento.preventDefault()
      scatola.scrollLeft += evento.deltaY
    }
    scatola.addEventListener('wheel', rotella, { passive: false })
    return () => scatola.removeEventListener('wheel', rotella)
  }, [conFila])

  /**
   * Lo spazio aperto si fa vedere da solo.
   *
   * Ci si arriva anche senza premere la sua icona — da un invito, da una
   * notifica, o riaprendo l'applicazione dove si era rimasti — e con venti
   * spazi quello aperto puo' stare fuori dal ritaglio: la barretta di «sei
   * qui» ci sarebbe, e nessuno la vedrebbe. `nearest` non muove niente se e'
   * gia' in vista, quindi questo non contrasta con chi sta scorrendo a mano.
   */
  useEffect(() => {
    fila.current
      ?.querySelector<HTMLElement>('[data-aperto]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [aperto])

  /**
   * Un salto di due terzi di fila, e non di una fila intera.
   *
   * Restano sempre due o tre icone di quelle di prima: sono il filo che dice
   * dove si era, e senza di loro ogni premuta sembrerebbe di essere altrove.
   */
  const scorri = (verso: 1 | -1): void => {
    const scatola = fila.current
    if (!scatola) return
    scatola.scrollBy({
      left: verso * Math.max(144, scatola.clientWidth * 0.66),
      behavior: 'smooth'
    })
  }

  const conferma = async (): Promise<void> => {
    if (!nome.trim()) return
    setInCorso(true)
    try {
      await crea(nome.trim())
      setNome('')
      setCreando(false)
    } finally {
      setInCorso(false)
    }
  }

  /**
   * Un server della barra, disegnato una volta e montato in due posti.
   *
   * Era il corpo di `spazi.map`. E' diventato una funzione quando sono nate le
   * cartelle: la stessa tessera va disegnata nella fila e dentro a una cartella
   * aperta, e due copie dello stesso JSX sarebbero divergute al primo ritocco —
   * il punto dei non letti su una e non sull'altra, l'anello verde spostato di
   * un pixel.
   *
   * Resta una funzione dentro al componente e non un componente a se': legge
   * otto cose dalle chiusure (quale e' aperto, chi ha il cursore sopra, dove
   * si sta parlando, i profili per il cartellino) e passarle tutte come
   * proprieta' sarebbe una firma piu' lunga del corpo.
   */
  const tessera = (spazio: Spazio): React.JSX.Element => {
    const daLeggere = spazio.canali.reduce((somma, c) => somma + c.nonLetti, 0)
    const attivo = spazio.id === aperto
    // Il vocale di questa barra e' quello in cui si sta parlando adesso,
    // se appartiene a questo spazio. Null quasi sempre: si sta in una
    // stanza sola per volta.
    const vocale = spazio.canali.find((c) => c.id === inVoce && c.tipo === 'voce') ?? null

    return (
          <button
              key={spazio.id}
              // Il gancio con cui la fila ritrova lo spazio aperto per
              // portarselo in vista. `undefined` e non `false`: un
              // attributo `data-aperto="false"` esisterebbe comunque, e il
              // selettore `[data-aperto]` prende quelli che ci sono.
              data-aperto={attivo || undefined}
              onClick={() => scegli(spazio.id)}
              /* Il trascinamento: si prende un server e lo si lascia cadere su
                 un altro, e nasce una cartella. E' il gesto che tutti hanno
                 gia' imparato altrove, e non ha bisogno di nessun pulsante che
                 lo spieghi.

                 Il tipo del dato e' nostro (`text/pulsetalk-spazio`) e non
                 `text/plain`: cosi' un testo trascinato dentro dal desktop non
                 finisce per creare cartelle a caso, e un'icona trascinata
                 fuori dalla barra non lascia un numero dentro a un campo di
                 testo. */
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/pulsetalk-spazio', String(spazio.id))
                e.dataTransfer.effectAllowed = 'move'
                // Il cartellino sparisce **prima** che il browser fotografi
                // l'icona: e' un discendente di questo pulsante, quindi
                // finirebbe dentro alla fotografia. Vedi `figurinaDi`.
                setSopra(null)
                figurinaDi(e.currentTarget, e.dataTransfer)
                setTrascinato(spazio.id)
              }}
              onDragEnd={() => {
                setTrascinato(null)
                setBersaglio(null)
              }}
              onDragOver={(e) => {
                if (trascinato === null || trascinato === spazio.id) return
                e.preventDefault()
                setBersaglio(spazio.id)
              }}
              onDragLeave={() => setBersaglio((q) => (q === spazio.id ? null : q))}
              onDrop={(e) => {
                e.preventDefault()
                setBersaglio(null)
                const quale = Number(e.dataTransfer.getData('text/pulsetalk-spazio'))
                if (!Number.isFinite(quale) || quale === spazio.id) return
                cambiaCartelle(unisciCartelle(cartelle, quale, spazio.id))
              }}
              onMouseEnter={entra(spazio.id)}
              onMouseLeave={esci(spazio.id)}
              onFocus={entra(spazio.id)}
              onBlur={esci(spazio.id)}
              // Niente `title`: il cartellino dice gia' tutto, e i due insieme
              // farebbero comparire due riquadri sovrapposti dopo un secondo.
              aria-label={spazio.nome}
              /* Quaranta per quaranta, centrata, come ogni altra icona
                 della barra. Le linguette avevano tre imbottiture legate fra
                 loro da una somma - sei sopra, sei ai lati, sei sotto perche'
                 il centro dell'icona ricadesse dove doveva - e bastava
                 toccarne una per far scendere le icone degli spazi rispetto al
                 ritratto e al piu'. Adesso non c'e' nessuna somma: il pulsante
                 e' grande quanto l'icona che contiene, e sta in mezzo perche'
                 la fila e' `items-center`. */
              className="group relative flex h-10 w-10 shrink-0 items-center justify-center"
            >
              {/* Il passaggio del cursore lo dice un anello attorno
                  all'icona, e resta un segno diverso da quello di «sei qui».

                  Due segni che dicono cose diverse non devono somigliarsi:
                  l'anello sta *attorno* all'icona, la barretta sta *sotto*, e
                  nessuno dei due si puo' scambiare per l'altro nemmeno con la
                  coda dell'occhio. */}
              <span
                // Il gancio con cui `figurinaDi` ritrova cosa fotografare.
                data-icona
                className={`relative flex h-10 w-10 items-center justify-center text-base font-semibold transition-all ${
                  bersaglio === spazio.id
                    ? `${RAGGIO_SCELTO} ring-4 ring-vivo`
                    : attivo
                      ? RAGGIO_SCELTO
                      : `${RAGGIO_RIPOSO} ring-0 ring-testo/20 group-hover:ring-4`
                } ${trascinato === spazio.id ? 'opacity-40' : ''}`}
                style={{
                  /*
                   * Il colore e' quello dello spazio, aperto o chiuso che sia.
                   *
                   * Da aperto diventava `vivo`, cioe' l'azzurro dell'app: lo
                   * stesso per tutti, sempre. Vuol dire che lo spazio in cui
                   * si sta e' l'unico che si smette di riconoscere — e il
                   * colore serve esattamente a quello, a ritrovare un posto
                   * con la coda dell'occhio senza leggere le iniziali. Con
                   * dodici spazi in fila, quello aperto spariva dalla fila e
                   * ne compariva uno azzurro che poteva essere chiunque.
                   *
                   * «Sei qui» lo dice gia' la barretta qui sotto, ed e'
                   * arrivata apposta per dirlo da sola. Due segni per la
                   * stessa cosa non sono un rinforzo: uno dei due finisce per
                   * togliere qualcosa all'altro, e qui toglieva l'identita'.
                   */
                  background: coloreDi(`s${spazio.id}`),
                  // Il fondo del tema, non un nero scritto a mano: con un tema
                  // chiaro le iniziali devono scurirsi insieme a tutto il resto.
                  color: 'var(--pt-fondo)'
                }}
              >
                {spazio.icona || inizialiDi(spazio.nome)}

                {/* L'anello verde di chi sta parlando in quello spazio, appeso
                    all'icona e non al pulsante.

                    Adesso i due coincidono - il pulsante e' grande quanto
                    l'icona - ma resta appeso all'icona lo stesso: e' quello il
                    riquadro di cui deve seguire raggio e misura, e se un
                    domani il pulsante tornasse a essere piu' grande l'anello
                    non si sfalserebbe di nuovo. */}
                {vocale && (
                  <span
                    className={`pointer-events-none absolute inset-0 border-2 border-ok transition-all ${
                      attivo ? RAGGIO_SCELTO : RAGGIO_RIPOSO
                    }`}
                  />
                )}
              </span>

              {/* IL SEGNO DI «SEI QUI»: una barretta sotto all'icona.

                  Il colore e' `bg-testo` e non un bianco scritto a mano. Su
                  questo tema sono quasi la stessa cosa - il testo e' #e6e9f0 -
                  ma i dodici colori si possono cambiare, e con una tavolozza
                  chiara un bianco fisso diventerebbe un segno invisibile su un
                  fondo bianco. `testo` e' per definizione il colore che si
                  legge sopra al fondo, qualunque fondo sia.

                  C'e' sempre, e cambia larghezza invece di comparire: da
                  spento e' largo zero e trasparente, da acceso venti pixel.
                  Cosi' il passaggio da uno spazio all'altro lo fa la
                  `transition-all` che il tema gia' impone a tutto - il segno
                  si apre dal centro invece di lampeggiare - e non serve
                  montare e smontare un elemento a ogni clic.

                  Venti pixel, cioe' mezza icona: abbastanza da vedersi con la
                  coda dell'occhio, abbastanza poco da restare un segno sotto
                  all'icona e non una seconda icona.

                  I sette pixel di distacco vengono da un conto, non dal gusto.
                  L'icona finisce a 51.7 e la riga sta a 63: in mezzo restano
                  11.3 pixel, e una barretta alta 3 ci sta al centro solo se il
                  suo fondo cade a 58.7 - quattro pixel sopra la riga e quattro
                  sotto l'icona. A otto pendeva verso la riga, e un segno che
                  tocca il bordo sembra appartenere al bordo invece che
                  all'icona che deve marcare. */}
              <span
                className={`pointer-events-none absolute -bottom-[7px] left-1/2 h-[3px] -translate-x-1/2 rounded-full bg-testo transition-all ${
                  attivo ? 'w-5 opacity-100' : 'w-0 opacity-0'
                }`}
              />

              {/* Da leggere: un punto sull'angolo dell'icona, come i messaggi
                  diretti. Sta sull'angolo e non sotto perche' sotto adesso c'e'
                  il segno di «sei qui», e due significati nello stesso posto
                  non si distinguono. Non compare sullo spazio aperto: quello
                  lo stai guardando, non ha niente da segnalare. */}
              {daLeggere > 0 && !attivo && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-testo ring-2 ring-fondo-2" />
              )}

              {/* L'anello verde intorno all'icona del server in cui si sta
                  parlando: si vede da lontano, e da lontano e' l'unica cosa che
                  serve sapere.

                  Il raggio e' lo stesso dell'icona — le stesse due costanti,
                  non un valore fisso ricopiato qui. L'icona cambia forma da
                  sola — smussata a riposo, quasi quadra da aperta o sotto al
                  cursore — e un anello che non la seguiva restava squadrato
                  intorno a un quadrato con gli angoli tondi. */}
              {sopra?.id === spazio.id && (
                <OverlaySpazio
                  spazio={spazio}
                  canaleVocale={vocale}
                  profili={profili}
                  ancora={sopra.ancora}
                  fondo={sopra.fondo}
                />
              )}
            </button>
          )
  }

  return (
    <nav
      className={`barra-spazi relative flex h-16 w-full shrink-0 items-center overflow-x-auto overflow-y-hidden border-b border-bordo bg-fondo-2 ${className}`}
    >
      {/* La riga sotto e' tornata a essere il bordo della barra.

          Era stata staccata in un elemento a se' perche' un bordo passa
          **sotto** alle linguette e le taglierebbe via dal contenuto, mentre
          una linguetta deve interrompere quella riga per sembrare attaccata
          alla pagina. Senza linguette non c'e' piu' niente da interrompere: la
          riga divide la barra da cio' che ci sta sotto e basta, ed e' il
          mestiere di un bordo. */}
      {/* A sinistra, chi si e' e con chi si parla: il proprio ritratto, gli
          amici, i messaggi diretti. Sono le tre cose che non appartengono a
          nessuno spazio - riguardano la persona, non il posto - e stanno
          insieme, staccate dagli spazi da una riga.

          Il gruppo e' largo esattamente quanto la colonna qui sotto, e il
          separatore cade sul suo bordo: la riga in cima e la colonna diventano
          la stessa geometria invece di due griglie che si somigliano. Il
          `-ml-px` non e' pignoleria — il bordo della colonna sta *dentro* ai
          suoi 15rem, quindi senza quel pixel il separatore le resterebbe
          accanto invece che sopra. */}
      {/* Sul telefono la larghezza fissa non ha una colonna sotto con cui
          allinearsi, e quei pixel servono al pulsante degli spazi. */}
      <div
        className={`flex h-full shrink-0 items-center gap-2 px-3 ${apriElenco ? '' : 'w-60'}`}
      >
        {/* Apre il pannello, non le impostazioni: nove volte su dieci si preme
            per cambiare stato o per guardarsi il nome, e aprire un pannello a
            tutta pagina per quello e' un salto sproporzionato. */}
        <button
          data-apre-profilo
          onClick={apriProfilo}
          title={utente.nome}
          // Col pannello aperto il nome sta scritto dentro, in grande, sotto al
          // ritratto: il cartellino sarebbe la stessa parola una seconda volta,
          // appesa sopra al pannello che la sta gia' dicendo.
          data-cartellino={profiloAperto ? 'niente' : undefined}
          className="relative h-10 w-10 shrink-0 rounded-full ring-2 ring-transparent transition-all hover:ring-vivo"
        >
          {utente.avatar ? (
            <img src={utente.avatar} alt="" className="h-full w-full rounded-full object-cover" />
          ) : (
            <Iniziali identita={`u${utente.id}`} misura="piena">
              {inizialiDi(utente.nome)}
            </Iniziali>
          )}
          <PallinoStato
            stato={utente.stato ?? 'online'}
            className="h-3 w-3"
            fondo="var(--pt-fondo-2)"
          />
        </button>

        {/* Il pallino rosso e' l'unica cosa che porta ad aprire questo
            pannello: una richiesta di amicizia non ha nessun altro posto in cui
            farsi notare. */}
        <button
          onClick={apriAmici}
          title={
            richieste > 0 ? t('Friends — {quante} waiting', { quante: richieste }) : t('Friends')
          }
          aria-label={t('Friends')}
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-fondo text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
        >
          <Utenti />
          {richieste > 0 && (
            <Pastiglia tono="male" className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1">
              {richieste > 9 ? '9+' : richieste}
            </Pastiglia>
          )}
        </button>

        <button
          onClick={apriDiretti}
          title={t('Direct messages')}
          aria-label={t('Direct messages')}
          className="group relative flex h-10 w-10 shrink-0 items-center justify-center"
        >
          <span
            className={`flex h-10 w-10 items-center justify-center transition-all ${
              direttiAperti
                ? `${RAGGIO_SCELTO} bg-vivo text-fondo`
                : `${RAGGIO_RIPOSO} bg-fondo text-testo-2 group-hover:bg-fondo-3 group-hover:text-testo`
            }`}
          >
            <Fumetto className="h-5 w-5" />
          </span>
          {direttiNonLetti > 0 && (
            <Pastiglia tono="male" className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1">
              {direttiNonLetti > 9 ? '9+' : direttiNonLetti}
            </Pastiglia>
          )}
        </button>

        {/* Le impostazioni, dopo i diretti e non in fondo alla chiamata: sono
            la cosa che si apre anche - e soprattutto - quando non si sta
            parlando con nessuno, e il pannello in cui stavano prima compare
            solo mentre una chiamata e' in corso. */}
        <button
          onClick={apriImpostazioni}
          title={t('Settings')}
          aria-label={t('Settings')}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-fondo text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
        >
          <Ingranaggio className="h-5 w-5" />
        </button>

        {/* Gli avvisi accanto alle impostazioni: e' li' che quasi sempre si va
            a sistemarli, e nell'angolo in basso finivano sopra alla chiamata,
            vicino allo schermo intero. */}
        <SpieProblemi />
      </div>

      {/* Fra il gruppo di sinistra e gli spazi non c'e' nessun separatore, ed
          e' voluto: la riga verticale che divide i due pannelli la disegna gia'
          la colonna qui sotto, che sale fin sotto alla barra. Una seconda riga
          qui sarebbe a un pixel dalla prima. */}

      {/* Gli spazi, e sono icone con un segno sotto.

          Sono state linguette per qualche giorno, e la forma prometteva bene:
          quella aperta si vestiva del colore della schermata, con gli angoli
          smussati e il fondo attaccato alla riga, come le schede di un
          browser. Il prezzo pero' non era il disegno, erano le misure: una
          linguetta ha due raccordi che sporgono fuori dai suoi fianchi, e
          quelli decidono quanto lontani devono stare i server, dove finisce il
          fondo, quale bordo si puo' accendere e quale no. Ogni ritocco ne
          scontentava un altro.

          Un segno sotto all'icona non ha niente di tutto questo. Dice
          esattamente la stessa cosa - «sei qui» - e non ha fianchi, quindi le
          icone possono stare vicine quanto pare a noi e la riga sotto resta
          una riga.

          La fila prende lo stesso stacco del gruppo di sinistra, otto pixel:
          senza raccordi da far entrare non c'e' piu' nessuna misura da
          rispettare, e l'unica che resta ragionevole e' quella che gia' usa il
          resto della barra.

          I sei pixel di `pl-1.5` invece non sono estetica: sono lo spazio in
          cui vive l'anello del cursore. La fila scorre, e una scatola che
          scorre ritaglia cio' che le esce - anche di lato, anche sul bordo da
          cui non si scorre. L'anello e' un `ring-4`, cioe' quattro pixel
          **fuori** dall'icona: sul primo server cadevano oltre il bordo della
          fila e venivano tagliati, quindi l'evidenziazione si vedeva su tre
          lati e sul quarto no. Quattro sarebbero esattamente quelli che gli
          servono, e per questo ne mettiamo sei: un ritaglio che cade sullo
          stesso pixel del bordo dipende da come il browser arrotonda, e a
          schermo non intero arrotonda diverso. Due pixel di margine tolgono la
          domanda. A destra ce ne sono gia' otto. */}
      {/* La fila sta dentro a una scatola ferma, e non e' un livello di
          troppo: le due frecce vanno appoggiate ai capi della fila, e una
          cosa in posizione assoluta dentro a un contenitore che scorre
          scorre con lui — le frecce sarebbero scappate di lato insieme alle
          icone. La scatola non scorre, quindi i suoi capi stanno fermi. */}
      {apriElenco ? (
        <div className="flex h-full min-w-0 flex-1 items-center pr-1">
          <button
            type="button"
            onClick={apriElenco}
            title={t('All spaces')}
            aria-label={t('All spaces')}
            aria-haspopup="dialog"
            className="flex h-11 w-full min-w-0 items-center gap-2 rounded-xl bg-fondo pr-2 pl-1.5 text-left transition-colors hover:bg-fondo-3 active:bg-fondo-3"
          >
            {spazioCorrente ? (
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-sm font-semibold"
                style={{ background: coloreDi(`s${spazioCorrente.id}`), color: 'var(--pt-fondo)' }}
              >
                {spazioCorrente.icona || inizialiDi(spazioCorrente.nome)}
              </span>
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border-2 border-dashed border-bordo text-testo-3">
                <Piu className="h-4 w-4" />
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {spazioCorrente?.nome ?? t('Spaces')}
            </span>
            {/* Il punto dice che altrove c'e' qualcosa: verde se e' la
                chiamata in cui si sta parlando, chiaro se e' da leggere. */}
            {(chiamataAltrove || altroveDaLeggere) && (
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${chiamataAltrove ? 'bg-ok' : 'bg-testo'}`}
              />
            )}
            <Chevron className="h-4 w-4 shrink-0 text-testo-3" />
          </button>
        </div>
      ) : (
      <div className="relative h-full min-w-0 flex-1">
        <div
          ref={fila}
          onScroll={misura}
          className="barra-spazi fila-sfumata flex h-full w-full items-center gap-2 overflow-x-auto pr-2 pl-1.5"
          style={
            {
              // Larga quanto la freccia di quel capo, nelle stesse unita'.
              '--sfuma-prima': scorribile.prima ? 'calc(var(--spacing) * 13)' : '0px',
              '--sfuma-dopo': scorribile.dopo ? 'calc(var(--spacing) * 13)' : '0px'
            } as React.CSSProperties
          }
        >
          {elementi.map((elemento) =>
            elemento.tipo === 'spazio' ? (
              tessera(elemento.spazio)
            ) : (
              <span key={elemento.cartella.id} className="flex shrink-0 items-center gap-2">
                <TesseraCartella
                  cartella={elemento.cartella}
                  spazi={elemento.spazi}
                  raggio={elemento.cartella.aperta ? RAGGIO_SCELTO : RAGGIO_RIPOSO}
                  daLeggere={elemento.spazi.reduce(
                    (somma, s) => somma + s.canali.reduce((q, c) => q + c.nonLetti, 0),
                    0
                  )}
                  inVoce={elemento.spazi.some((s) =>
                    s.canali.some((c) => c.id === inVoce && c.tipo === 'voce')
                  )}
                  alterna={() =>
                    cambiaCartelle(
                      ritoccaCartella(cartelle, elemento.cartella.id, {
                        aperta: !elemento.cartella.aperta
                      })
                    )
                  }
                  menu={(dove) => setMenuCartella({ id: elemento.cartella.id, dove })}
                  quandoTrascina={trascinato !== null}
                  quandoCade={(quale) =>
                    cambiaCartelle(mettiInCartella(cartelle, elemento.cartella.id, quale))
                  }
                />

                {/* La striscia colorata sotto agli spazi della cartella aperta.
                    E' la cosa che dice dove finisce la cartella e ricomincia la
                    barra: senza, una cartella aperta sarebbe indistinguibile da
                    quattro server messi li' di fianco. */}
                {elemento.cartella.aperta && (
                  <span
                    className="flex shrink-0 items-center gap-2 rounded-[14px] px-2 py-1"
                    style={{
                      background: `color-mix(in srgb, ${elemento.cartella.colore} 20%, transparent)`,
                      boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${elemento.cartella.colore} 45%, transparent)`
                    }}
                  >
                    {elemento.spazi.map((spazio) => tessera(spazio))}
                  </span>
                )}
              </span>
            )
          )}

          {/* Lo puo' premere chiunque abbia un account.

              Prima era riservato a chi amministra l'istanza, ed era una regola
              presa dal caso piu' piccolo — quattro persone in casa, e una sola
              che crea. Uno spazio nuovo pero' nasce vuoto e invisibile: dentro
              c'e' chi l'ha fatto e nessun altro, e nella barra degli altri non
              compare niente finche' non li si invita. Non c'e' quindi niente da
              proteggere, e c'era da chiedere il permesso per farsi un posto dove
              parlare in tre. */}
          <span className="flex h-full shrink-0 items-center pl-1">
            <button
              onClick={() => setCreando(true)}
              title={t('New space')}
              aria-label={t('New space')}
              className={`flex h-10 w-10 shrink-0 items-center justify-center ${RAGGIO_RIPOSO_SOLO} border-2 border-dashed border-bordo text-testo-3 transition-all hover:border-vivo hover:text-vivo`}
            >
              <Piu />
            </button>
          </span>
        </div>

        {/* Le frecce, una per capo e solo dal lato in cui c'e' davvero
            altro.

            Sono l'unico segno che ci sia un «di la'»: la barra di
            scorrimento di questa fila e' alta zero apposta (vedi
            `.barra-spazi` in `index.css`, e la ragione e' buona — dieci
            pixel di barretta grigia mangerebbero il posto in cui vive il
            segno di «sei qui»). Ma togliere la barra ha tolto anche
            l'unica cosa che diceva che gli spazi non finiscono dove finisce
            la fila, e con dodici spazi su un portatile ne restavano fuori
            quattro di cui non si sapeva niente.

            La fila sfuma sotto alla freccia invece di finire contro un bordo:
            un'icona che ci passa si spegne piano, mentre contro un bordo netto
            sembrerebbe tagliata a meta'. La sfumatura e' `.fila-sfumata`. */}
        {scorribile.prima && (
          <button
            type="button"
            onClick={() => scorri(-1)}
            title={t('Earlier spaces')}
            aria-label={t('Scroll spaces towards the start')}
            className="absolute inset-y-0 left-0 flex items-center pr-7 pl-0.5 text-testo-3 transition-colors hover:text-testo"
          >
            <Chevron className="h-5 w-5 rotate-90" />
          </button>
        )}
        {scorribile.dopo && (
          <button
            type="button"
            onClick={() => scorri(1)}
            title={t('The other spaces')}
            aria-label={t('Scroll spaces towards the end')}
            className="absolute inset-y-0 right-0 flex items-center pr-0.5 pl-7 text-testo-3 transition-colors hover:text-testo"
          >
            <Chevron className="h-5 w-5 -rotate-90" />
          </button>
        )}
      </div>
      )}

      {/* Il server vero, in fondo a destra e dietro a una riga: cambiarlo
          cambia *tutto* quello che sta a sinistra — spazi, canali, persone,
          messaggi. Una cosa che ha quel peso non sta in mezzo alle altre, e
          nemmeno in cima all'elenco che governa: sta dall'altra parte, dove
          non la si preme per sbaglio passando da uno spazio all'altro. */}
      {intestazione && (
        <>
          <span className="h-8 w-px shrink-0 bg-bordo" />
          <span className="flex h-full shrink-0 items-center px-3">{intestazione}</span>
        </>
      )}

      {/* Il pannello della cartella: nome, colore, scioglimento.

          Disegnato qui in fondo e non dentro alla fila, ed e' obbligatorio: la
          fila scorre, e una scatola che scorre ritaglia cio' che le esce — il
          pannello si sarebbe visto a meta'. In posizione fissa si ancora alla
          finestra, che e' anche il posto giusto per un menu del tasto destro. */}
      {menuCartella &&
        (() => {
          const quale = cartelle.find((c) => c.id === menuCartella.id)
          if (!quale) return null
          return (
            <MenuCartella
              cartella={quale}
              dove={menuCartella.dove}
              ritocca={(modifiche) =>
                cambiaCartelle(ritoccaCartella(cartelle, quale.id, modifiche))
              }
              sciogli={() => cambiaCartelle(sciogliCartella(cartelle, quale.id))}
              chiudi={() => setMenuCartella(null)}
            />
          )
        })()}

      {creando && (
        <div
          className="velo fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
          onClick={() => setCreando(false)}
        >
          <div
            className="pannello w-full max-w-sm space-y-4 rounded-2xl border border-bordo bg-fondo-2 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-semibold">{t('New space')}</h2>
            <Campo
              etichetta={t('Name')}
              aiuto={t('It starts out private, with two channels — one text, one voice — so you can begin right away. Only you can see it until you invite someone.'
              )}
            >
              <input
                className={classiInput}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void conferma()}
                placeholder={t('Music')}
                autoFocus
              />
            </Campo>
            <div className="flex gap-2">
              <Bottone tono="vivo" disabled={inCorso || !nome.trim()} onClick={() => void conferma()}>
                {t('Create')}
              </Bottone>
              <Bottone tono="fantasma" onClick={() => setCreando(false)}>
                {t('Cancel')}
              </Bottone>
            </div>
          </div>
        </div>
      )}
    </nav>
  )
}
