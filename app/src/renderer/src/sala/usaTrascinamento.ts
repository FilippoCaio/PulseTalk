import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as PointerEventReact } from 'react'

/**
 * Trascinare un riquadro per cambiarlo di posto, senza il trascinamento del
 * browser.
 *
 * ## Perche' non `draggable`
 *
 * Il trascinamento nativo di HTML5 costa quattro righe e regala un difetto che
 * non si puo' togliere: l'immagine che segue il cursore la disegna il browser,
 * e la disegna semitrasparente. Non e' una scelta di stile che si sovrascrive
 * - `setDragImage` accetta un altro elemento, non un'altra opacita' - e
 * l'originale intanto resta fermo al suo posto. Su un video in movimento il
 * risultato e' il peggiore possibile: si smette di vedere proprio la cosa che
 * si sta decidendo dove mettere.
 *
 * Con i puntatori il riquadro non si duplica: e' lui che si muove, opaco, e
 * sopra a tutti gli altri. In cambio tocca scrivere a mano cio' che il browser
 * regalava - la soglia prima di considerarlo un trascinamento, la cattura del
 * puntatore, il ritorno a posto - ed e' quello che c'e' qui sotto.
 *
 * ## Lo scambio avviene al rilascio, non durante
 *
 * Scambiare mentre si trascina - i riquadri che si riordinano sotto al dito -
 * sembra piu' vivo e in pratica balla: appena due riquadri si scambiano, il
 * cursore si ritrova sopra a quello appena arrivato e lo scambio si ripete al
 * fotogramma dopo. Ci si difende con isteresi e memoria dell'ultimo scambio, e
 * si finisce con una regola che nessuno sa piu' spiegare.
 *
 * Al rilascio invece la domanda e' una sola e ha una risposta sola: qual e' il
 * riquadro il cui centro e' piu' vicino a dove ho lasciato. Quello prende il
 * posto di questo, questo prende il suo, e tutti e due ci arrivano con una
 * transizione.
 *
 * ## FLIP
 *
 * I riquadri stanno in una griglia: cambiando l'ordine saltano da una cella
 * all'altra in un fotogramma, e nessuna proprieta' CSS anima quel salto. Il
 * rimedio ha un nome vecchio - First, Last, Invert, Play - ed e' l'unico che
 * funzioni: si misura dov'erano PRIMA, si lascia che il salto avvenga, si
 * misura dove sono FINITI, e si applica a ciascuno la traslazione che lo
 * riporta esattamente dov'era. A quel punto sono saltati per il layout e fermi
 * per l'occhio, e basta togliere quella traslazione con una transizione perche'
 * l'occhio veda uno spostamento invece di uno scatto.
 *
 * Il riquadro trascinato non e' un caso a parte: il suo "prima" e' dove lo si
 * e' lasciato con il dito - `getBoundingClientRect` include la traslazione che
 * lo stava seguendo - quindi la stessa animazione che scambia gli altri lo
 * porta dal dito alla sua nuova cella. E' quello lo "snap".
 *
 * ## Perche' non `usaSpostamento`
 *
 * In `lib/animazioni.ts` c'e' gia' una FLIP, e fa un lavoro piu' fine di
 * questa: anima anche la scala, e passa dalle Web Animations invece che dalle
 * transizioni. Anima pero' quando cambia una FIRMA, e misura le posizioni a
 * ogni ridisegno - il suo "prima" e' l'ultimo ridisegno avvenuto.
 *
 * Qui il "prima" non e' un ridisegno qualunque: e' l'istante del rilascio, con
 * il riquadro ancora sotto al dito. Durante il trascinamento i ridisegni
 * capitano solo quando cambia il riquadro piu' vicino - di proposito, perche'
 * ridisegnare la sala a ogni pixel del dito costerebbe caro - quindi l'ultimo
 * puo' essere avvenuto molto prima e molto lontano, e l'animazione partirebbe
 * da dove il dito passava allora invece che da dove l'ha lasciato.
 *
 * Le due convivono senza pestarsi: quella la' guarda una firma che non
 * contiene l'ordine dei riquadri, quindi un riordino non la sveglia.
 *
 * ## Due nodi e non uno: la cella resta, il riquadro va
 *
 * L'involucro con `data-riquadro` e' la **cella**, e non si muove mai: e' lui
 * che tiene il posto nella griglia. Dentro ci sta `data-trascina`, ed e' quello
 * che segue il dito. Prima erano lo stesso elemento, e finche' l'unica cosa da
 * disegnare era il riquadro andava bene.
 *
 * Non va piu' bene da quando nel buco lasciato dietro va disegnato qualcosa:
 * un figlio dell'involucro trascinato se ne andrebbe col padre, e non c'e'
 * `transform` inversa che tenga perche' l'involucro ritaglia. Separati, il
 * segno del posto vuoto sta nella cella - ferma - e il riquadro vola sopra.
 *
 * Il solo punto in cui la distinzione conta e' la misura per la FLIP: il
 * "prima" del trascinato e' dove sta il **figlio**, cioe' sotto al dito, non
 * dove sta la sua cella.
 *
 * ## Il recinto
 *
 * Il riquadro non esce dalla scatola che lo contiene. La scatola e' il primo
 * antenato che ritaglia - la griglia che scorre, la striscia che scorre - e il
 * conto si fa una volta all'inizio del trascinamento: da li' in poi lo
 * spostamento si limita perche' i quattro lati del riquadro restino dentro.
 *
 * Senza, portandolo a un estremo il riquadro sporgeva, il contenitore se ne
 * accorgeva e tirava fuori le barre di scorrimento - due barre che compaiono a
 * meta' trascinamento restringono l'area utile, e la griglia si ricalcola
 * sotto al dito. Il limite e' anche cio' che rende sempre vero il segno del
 * posto vuoto: cio' che si vede muoversi e' sempre tutto li'.
 */

/** Quanto muoversi prima che sia un trascinamento e non un clic. */
const SOGLIA_PX = 6

/** Quanto dura il ritorno a posto. Sta in CSS ovunque tranne qui. */
const DURATA_MS = 260
const CURVA = 'cubic-bezier(0.28, 0.75, 0, 1)'

/** I comandi dentro al riquadro: premendo loro non si trascina niente. */
const COMANDI = 'input, button, select, textarea, a, [role="menu"], [role="menuitem"]'

/** Il figlio che segue il dito, dentro alla cella che resta ferma. */
const MOBILE = ':scope > [data-trascina]'

/**
 * Il valore riportato fra due estremi.
 *
 * Con gli estremi incrociati - il riquadro e' piu' grande della scatola che lo
 * contiene, e non ci sta comunque - si tiene il mezzo: sporgere di poco da
 * tutt'e due i lati e' l'unica risposta che non incolla il riquadro a un bordo.
 */
function dentro(valore: number, minimo: number, massimo: number): number {
  if (minimo > massimo) return (minimo + massimo) / 2
  return Math.min(Math.max(valore, minimo), massimo)
}

/** I quattro lati, in coordinate di finestra. */
interface Recinto {
  sinistra: number
  cima: number
  destra: number
  fondo: number
}

/**
 * La scatola oltre la quale il riquadro non deve andare.
 *
 * E' il primo antenato che ritaglia, cioe' con un `overflow` diverso da
 * `visible`: la stessa cosa che decide dove finisce la griglia. Si misura la
 * sua area **interna** - `clientWidth` e `clientLeft`, non il rettangolo di
 * fuori - perche' il bordo e il posto riservato alla barra di scorrimento non
 * sono spazio in cui un riquadro possa stare.
 */
function recintoDi(elemento: HTMLElement): Recinto {
  let genitore = elemento.parentElement
  while (genitore) {
    const stile = getComputedStyle(genitore)
    if (stile.overflowY !== 'visible' || stile.overflowX !== 'visible') {
      const scatola = genitore.getBoundingClientRect()
      const sinistra = scatola.left + genitore.clientLeft
      const cima = scatola.top + genitore.clientTop
      return {
        sinistra,
        cima,
        destra: sinistra + genitore.clientWidth,
        fondo: cima + genitore.clientHeight
      }
    }
    genitore = genitore.parentElement
  }
  return {
    sinistra: 0,
    cima: 0,
    destra: window.innerWidth,
    fondo: window.innerHeight
  }
}

export interface Trascinamento {
  /** L'id che si sta trascinando adesso, o nulla. */
  trascinato: string | null
  /** L'id su cui si finirebbe rilasciando adesso, o nulla. */
  bersaglio: string | null
  /** Le proprieta' da mettere sull'involucro di ogni riquadro. */
  presa: (id: string) => {
    'data-riquadro': string
    onPointerDown: (evento: PointerEventReact) => void
  }
}

export function usaTrascinamento({
  ordine,
  scambia
}: {
  /** Gli id nell'ordine in cui si vedono adesso. */
  ordine: string[]
  /** Mette il primo al posto del secondo e viceversa. */
  scambia: (da: string, a: string) => void
}): Trascinamento {
  const [trascinato, setTrascinato] = useState<string | null>(null)
  const [bersaglio, setBersaglio] = useState<string | null>(null)

  /**
   * Tutto cio' che serve durante il trascinamento, fuori da React.
   *
   * In un ref e non in uno stato perche' cambia a ogni movimento del dito -
   * sessanta volte al secondo - e ridisegnare l'albero a ogni pixel per
   * spostare un elemento sarebbe un modo molto caro di scrivere una
   * `transform`. Quella la scriviamo direttamente sullo stile del nodo.
   */
  const presa = useRef<{
    id: string
    /** La cella: tiene il posto nella griglia e non si muove. */
    elemento: HTMLElement
    /** Il riquadro dentro alla cella: e' lui che segue il dito. */
    mobile: HTMLElement
    /** Dov'era il dito quando ha premuto. */
    daX: number
    daY: number
    /** Vero da quando si e' superata la soglia: prima e' ancora un clic. */
    parte: boolean
    /** Dov'era il riquadro prima di muoversi, e fin dove puo' arrivare. */
    base: DOMRect | null
    recinto: Recinto | null
    puntatore: number
  } | null>(null)

  /**
   * Dov'erano i riquadri un attimo prima del riordino.
   *
   * Si riempie al rilascio e si svuota nel `useLayoutEffect` qui sotto, che e'
   * l'unico a leggerla. Vuota quando non c'e' niente da animare: un riordino
   * che arriva da qualcos'altro - qualcuno entra, qualcuno se ne va - non deve
   * far volare i riquadri per lo schermo.
   */
  const prima = useRef<Map<string, DOMRect> | null>(null)

  /** Tutti gli involucri di riquadro che stanno accanto a quello dato. */
  const fratelli = (elemento: HTMLElement): HTMLElement[] => {
    const dentro = elemento.closest('[data-riquadri]') ?? elemento.parentElement
    if (!dentro) return [elemento]
    return [...dentro.querySelectorAll<HTMLElement>('[data-riquadro]')]
  }

  /**
   * Dove sta adesso ogni riquadro.
   *
   * Tutti dalla loro cella, tranne il trascinato: quello si misura dal figlio
   * che sta sotto al dito, che e' il solo posto da cui la FLIP possa partire.
   */
  const misura = (elemento: HTMLElement, mobile: HTMLElement): Map<string, DOMRect> => {
    const mappa = new Map<string, DOMRect>()
    for (const f of fratelli(elemento)) {
      const id = f.dataset.riquadro
      if (id) mappa.set(id, (f === elemento ? mobile : f).getBoundingClientRect())
    }
    return mappa
  }

  /** Chi ha il centro piu' vicino al punto, escluso se stesso. */
  const piuVicino = (elemento: HTMLElement, x: number, y: number): string | null => {
    let vincitore: string | null = null
    let minimo = Infinity
    for (const f of fratelli(elemento)) {
      const id = f.dataset.riquadro
      if (!id || f === elemento) continue
      const r = f.getBoundingClientRect()
      const dx = r.left + r.width / 2 - x
      const dy = r.top + r.height / 2 - y
      const d = dx * dx + dy * dy
      if (d < minimo) {
        minimo = d
        vincitore = id
      }
    }
    return vincitore
  }

  const finisci = useCallback((pulisci = true): void => {
    const p = presa.current
    presa.current = null
    setTrascinato(null)
    setBersaglio(null)
    if (!p) return
    p.elemento.releasePointerCapture?.(p.puntatore)
    // `pulisci` falso quando il riquadro sta gia' tornando a posto da solo:
    // azzerargli lo stile adesso vorrebbe dire interrompere l'animazione a
    // meta' e farlo comparire di scatto nella sua cella.
    if (!pulisci) return
    p.mobile.style.transition = ''
    p.mobile.style.transform = ''
    p.mobile.style.willChange = ''
    p.elemento.style.zIndex = ''
  }, [])

  useLayoutEffect(() => {
    const vecchie = prima.current
    prima.current = null
    if (!vecchie || vecchie.size === 0) return

    // Il salto e' gia' avvenuto: ogni riquadro sta nella sua nuova cella.
    // Rimetterlo dov'era con una `transform`, senza transizione, e poi
    // togliergliela con la transizione: il layout non si tocca, si muove solo
    // cio' che si vede.
    const nodi = document.querySelectorAll<HTMLElement>('[data-riquadro]')
    const daSciogliere: HTMLElement[] = []
    for (const nodo of nodi) {
      const id = nodo.dataset.riquadro
      const vecchia = id ? vecchie.get(id) : undefined
      if (!vecchia) continue
      const nuova = nodo.getBoundingClientRect()
      const dx = vecchia.left - nuova.left
      const dy = vecchia.top - nuova.top
      // Sotto al mezzo pixel non c'e' niente da animare, e una transizione che
      // parte da zero e' solo un fotogramma sprecato.
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
      nodo.style.transition = 'none'
      nodo.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
      daSciogliere.push(nodo)
    }
    if (daSciogliere.length === 0) return

    // Un fotogramma di attesa, e non e' pignoleria: assegnate nello stesso
    // fotogramma, la posizione di partenza e quella di arrivo si annullano e
    // il browser non anima niente. Leggere `offsetWidth` forza il calcolo dello
    // stile, che e' il modo di dire "questo stato consideralo avvenuto".
    for (const nodo of daSciogliere) void nodo.offsetWidth
    for (const nodo of daSciogliere) {
      nodo.style.transition = `transform ${DURATA_MS}ms ${CURVA}`
      nodo.style.transform = ''
    }

    const pulisci = window.setTimeout(() => {
      for (const nodo of daSciogliere) {
        nodo.style.transition = ''
        nodo.style.transform = ''
        nodo.style.zIndex = ''
        nodo.style.willChange = ''
      }
    }, DURATA_MS + 40)
    return () => window.clearTimeout(pulisci)
  }, [ordine])

  const presaDi = useCallback(
    (id: string) => ({
      'data-riquadro': id,
      onPointerDown: (evento: PointerEventReact): void => {
        // Solo il tasto sinistro: col destro si apre il menu, e trascinare col
        // destro non lo fa nessuno.
        if (evento.button !== 0) return
        // Un comando dentro al riquadro non trascina il riquadro. Il caso che
        // lo tradiva e' il cursore del volume: premendone la manopola il
        // riquadro se ne andava dietro al mouse e il volume non cambiava.
        if ((evento.target as HTMLElement).closest(COMANDI)) return

        const elemento = evento.currentTarget as HTMLElement
        presa.current = {
          id,
          elemento,
          mobile: elemento.querySelector<HTMLElement>(MOBILE) ?? elemento,
          daX: evento.clientX,
          daY: evento.clientY,
          parte: false,
          base: null,
          recinto: null,
          puntatore: evento.pointerId
        }

        const muovi = (e: PointerEvent): void => {
          const p = presa.current
          if (!p || e.pointerId !== p.puntatore) return

          if (!p.parte) {
            if (Math.hypot(e.clientX - p.daX, e.clientY - p.daY) < SOGLIA_PX) return
            p.parte = true
            // Misurato adesso, che e' l'ultimo istante in cui il riquadro sta
            // ancora fermo nella sua cella: da qui in poi porta addosso una
            // `transform`, e la misura direbbe dov'e' arrivato invece che da
            // dove e' partito.
            p.base = p.mobile.getBoundingClientRect()
            p.recinto = recintoDi(p.elemento)
            setTrascinato(p.id)
            p.elemento.setPointerCapture?.(p.puntatore)
            // Niente transizione mentre segue il dito: una transizione qui
            // vorrebbe dire un riquadro che insegue il cursore con mezzo
            // secondo di ritardo.
            p.mobile.style.transition = 'none'
            p.mobile.style.willChange = 'transform'
            // Lo strato sta sulla cella e non sul figlio: e' la cella che la
            // FLIP fa volare al rilascio, e da sopra a tutte le altre.
            p.elemento.style.zIndex = '30'
          }

          const { base: b, recinto: r } = p
          if (!b || !r) return
          const dx = dentro(e.clientX - p.daX, r.sinistra - b.left, r.destra - b.right)
          const dy = dentro(e.clientY - p.daY, r.cima - b.top, r.fondo - b.bottom)

          p.mobile.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
          // Il dito puo' uscire dal recinto anche se il riquadro no. Chiedere
          // «chi e' piu' vicino» da fuori vorrebbe dire scegliere il bersaglio
          // guardando un punto in cui il riquadro non puo' arrivare.
          setBersaglio(
            piuVicino(
              p.elemento,
              dentro(e.clientX, r.sinistra, r.destra),
              dentro(e.clientY, r.cima, r.fondo)
            )
          )
        }

        const lascia = (e: PointerEvent): void => {
          const p = presa.current
          window.removeEventListener('pointermove', muovi)
          window.removeEventListener('pointerup', lascia)
          window.removeEventListener('pointercancel', annulla)
          if (!p || e.pointerId !== p.puntatore) return finisci()

          if (!p.parte) return finisci()

          const r = p.recinto
          const a = piuVicino(
            p.elemento,
            r ? dentro(e.clientX, r.sinistra, r.destra) : e.clientX,
            r ? dentro(e.clientY, r.cima, r.fondo) : e.clientY
          )

          // Le posizioni si misurano ADESSO, con il riquadro ancora sotto al
          // dito: e' da li' che deve partire l'animazione, non dalla cella che
          // aveva lasciato.
          prima.current = misura(p.elemento, p.mobile)

          if (a && a !== p.id) {
            // La traslazione va tolta prima del riordino, altrimenti resta
            // addosso al riquadro e si somma a quella del FLIP.
            p.mobile.style.transition = ''
            p.mobile.style.transform = ''
            p.elemento.style.zIndex = ''
            scambia(p.id, a)
            finisci()
            return
          }

          // Lasciato dov'era. Non c'e' niente da riordinare, quindi il
          // `useLayoutEffect` non girera': il ritorno a posto lo fa qui questo
          // riquadro da solo, con la stessa durata e la stessa curva, perche'
          // rilasciarlo a meta' strada e vederlo scattare nella cella sarebbe
          // il difetto che si stava togliendo.
          prima.current = null
          const nodo = p.mobile
          const cella = p.elemento
          nodo.style.transition = `transform ${DURATA_MS}ms ${CURVA}`
          nodo.style.transform = ''
          window.setTimeout(() => {
            nodo.style.transition = ''
            nodo.style.willChange = ''
            cella.style.zIndex = ''
          }, DURATA_MS + 40)
          finisci(false)
        }

        const annulla = (): void => {
          window.removeEventListener('pointermove', muovi)
          window.removeEventListener('pointerup', lascia)
          window.removeEventListener('pointercancel', annulla)
          finisci()
        }

        window.addEventListener('pointermove', muovi)
        window.addEventListener('pointerup', lascia)
        window.addEventListener('pointercancel', annulla)
      }
    }),
    [finisci, scambia]
  )

  return { trascinato, bersaglio, presa: presaDi }
}
