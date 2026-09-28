import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Freccetta } from './ui'

/**
 * Il cartellino che compare passando sopra a un pulsante, al posto di quello
 * del sistema.
 *
 * ## Perche' esiste
 *
 * Ogni icona di questa app porta un `title`, ed e' giusto: un'icona senza nome
 * si impara solo premendola. Quello che ne usciva pero' era il riquadro del
 * sistema operativo — grigio, con il suo carattere e non il nostro, appoggiato
 * dove decide lui, dopo circa un secondo e senza nessun segno di chi l'abbia
 * chiamato. In mezzo alla barra di una chiamata, dove i pulsanti sono otto e
 * larghi trentasei pixel, «vicino» non basta a dire quale.
 *
 * Il cartellino degli spazi — quello che passando sopra a un server ne dice il
 * nome — quel problema lo aveva gia' risolto: fondo dell'app, contorno
 * dell'app, e una punta che guarda l'origine. Questo file prende quella stessa
 * forma e la da' a tutti gli altri `title` dell'app, senza doverli riscrivere
 * uno per uno.
 *
 * ## Come fa a prenderli tutti
 *
 * Non c'e' niente da cambiare nei 168 posti che hanno un `title`: un solo
 * ascolto in cima al documento aspetta che il cursore arrivi su qualcosa che ce
 * l'ha, e in quel momento **si prende l'attributo** — se lo mette da parte in
 * `data-titolo` e lo toglie dall'elemento. Senza `title` il browser non ha piu'
 * niente da mostrare, quindi il riquadro grigio non nasce; il testo torna al
 * suo posto appena il cursore se ne va, cosi' chi legge la pagina da fuori (un
 * lettore di schermo, una prova automatica) lo ritrova dov'era.
 *
 * Il prezzo di questa scelta e' una mutazione del DOM fuori da React, ed e'
 * l'unica di tutta l'app. Vale il cambio: l'alternativa era passare in
 * quarantatre file a rinominare un attributo, e poi ricordarsene ogni volta che
 * se ne scrive uno nuovo — cioe' dimenticarsene.
 *
 * Chi non vuole il cartellino scrive `data-cartellino="niente"`. Chi lo vuole
 * senza `title` — perche' il nome ce l'ha gia' da un `aria-label` — scrive il
 * testo li' dentro: `data-cartellino="Zittisci"`.
 */
export default function Cartellini(): React.JSX.Element | null {
  /**
   * Il testo da mostrare, il rettangolo di chi lo ha chiamato, e la scatola
   * dentro alla quale quel qualcuno vive.
   */
  const [dato, setDato] = useState<{
    testo: string
    ancora: DOMRect
    ritaglio: { cima: number; fondo: number }
  } | null>(null)
  /**
   * Dove si e' potuto mettere il cartellino, misurato dopo averlo disegnato.
   *
   * Nullo finche' la misura non c'e': la scatola e' larga quanto il suo
   * contenuto, e quanto sia largo lo sa solo il browser dopo averlo composto.
   * Fino ad allora resta invisibile — `visibility`, non `opacity`, e senza
   * transizione: la misura arriva in un `useLayoutEffect`, cioe' prima che il
   * fotogramma vada a schermo, quindi non c'e' nessun salto da nascondere.
   */
  const [posa, setPosa] = useState<{
    sinistra: number
    cima: number
    verso: 'alto' | 'basso'
    scostamento: number
  } | null>(null)

  const scatola = useRef<HTMLDivElement>(null)

  useEffect(() => {
    /** Chi ha adesso il cursore sopra, e il testo che gli abbiamo tolto. */
    let ancora: Element | null = null
    let sfilato: string | null = null
    /** Vero se l'`aria-label` gliel'abbiamo messo noi, e va tolto al ritorno. */
    let etichettaNostra = false
    let attesa: number | undefined
    let vigile: MutationObserver | null = null
    let battito: number | undefined
    /** Se il cartellino e' gia' a schermo, o se la sua attesa deve ancora finire. */
    let acceso = false
    /**
     * Se questo cartellino l'ha chiamato la tastiera invece del mouse.
     *
     * Serve a sapere di chi e' il fuoco che lo tiene su: quello del tabulatore
     * lo apre e chiudendosi lo chiude, mentre il fuoco che si prende un
     * pulsante quando lo si preme col mouse non c'entra niente e non deve
     * toccarlo — premere un pulsante mentre ci si sta sopra e' il momento in
     * cui il cartellino serve di piu', perche' e' li' che il nome cambia.
     */
    let daTastiera = false

    /**
     * L'attesa prima che un cartellino compaia. Sempre la stessa, sempre da
     * capo.
     *
     * Un secondo e mezzo e' lungo apposta: il cartellino serve a chi non sa
     * cosa faccia un pulsante, e chi lo sa non deve vederlo mai. E' piu' di
     * quanto duri un movimento di passaggio e meno di quanto duri il fermarsi a
     * guardare.
     *
     * C'era anche una finestra "calda": entro mezzo secondo dalla chiusura
     * dell'ultimo, il prossimo compariva subito, per non far ripagare l'attesa
     * a chi passava da un pulsante al suo vicino. Il conto pero' era sbagliato
     * al contrario: **letto** un cartellino, si spostava il cursore e ne
     * saltavano fuori altri due o tre di fila, uno per ogni pulsante
     * attraversato — esattamente lo sciame che l'attesa lunga esisteva per
     * togliere. Adesso uscire da un pulsante azzera il conto: ogni cartellino
     * se lo fa meritare per intero.
     */
    const RITARDO = 1500

    /**
     * Il testo di un elemento: `data-cartellino`, `title`, o il `title` che gli
     * abbiamo appena tolto.
     *
     * L'ultimo caso e' quello normale, e all'inizio mancava: quando il
     * cartellino compare, il `title` da cui e' nato e' gia' finito in
     * `data-titolo` da un terzo di secondo — leggere solo `title` voleva dire
     * trovare il vuoto e spegnersi subito dopo essersi acceso.
     */
    const testoDi = (elemento: Element): string => {
      const scritto = elemento.getAttribute('data-cartellino')
      // «niente» non e' l'assenza di testo: e' un divieto, e vale anche su chi
      // un `title` ce l'ha. Serve a chi puo' spegnere il cartellino mentre il
      // cursore gli sta ancora sopra — il ritratto che apre il pannello del
      // profilo, per esempio: il pannello copre il pulsante, e il nome
      // resterebbe appeso li' sopra a dire cio' che il pannello dice gia'.
      if (scritto === 'niente') return ''
      if (scritto) return scritto
      return elemento.getAttribute('title') ?? elemento.getAttribute('data-titolo') ?? ''
    }

    /**
     * Toglie il `title` all'elemento e se lo mette da parte.
     *
     * Il `title` e' anche il nome accessibile di chi non ne ha altri, e per il
     * tempo in cui sta via quel nome sparirebbe. Glielo rimettiamo come
     * `aria-label`, ma solo a chi non ha gia' un nome suo: su un pulsante con
     * dentro una parola scritta, un `aria-label` la coprirebbe.
     */
    const prendi = (elemento: Element): void => {
      const titolo = elemento.getAttribute('title')
      if (titolo === null) return
      elemento.setAttribute('data-titolo', titolo)
      elemento.removeAttribute('title')
      sfilato = titolo
      if (!elemento.hasAttribute('aria-label') && !elemento.textContent?.trim()) {
        elemento.setAttribute('aria-label', titolo)
        etichettaNostra = true
      }
    }

    /**
     * Rende il `title` a chi lo aveva.
     *
     * Se nel frattempo React ne ha riscritto uno — succede quando il testo
     * cambia da solo, per esempio «Zittisci» che diventa «Riattiva» — quello
     * nuovo vince e il vecchio si butta: rimetterlo vorrebbe dire riportare
     * indietro una scritta che non e' piu' vera.
     */
    const rendi = (): void => {
      const elemento = ancora
      if (elemento) {
        if (sfilato !== null && !elemento.hasAttribute('title')) {
          elemento.setAttribute('title', sfilato)
        }
        elemento.removeAttribute('data-titolo')
        if (etichettaNostra) elemento.removeAttribute('aria-label')
      }
      ancora = null
      sfilato = null
      etichettaNostra = false
    }

    const spegni = (): void => {
      window.clearTimeout(attesa)
      window.clearInterval(battito)
      vigile?.disconnect()
      vigile = null
      acceso = false
      daTastiera = false
      rendi()
      setDato(null)
      setPosa(null)
    }

    /**
     * Fin dove arriva la scatola che contiene l'ancora, in alto e in basso.
     *
     * Serve a non coprire quello che sta *appena fuori* da quella scatola.
     * Nella scelta di cosa condividere le anteprime stanno in una griglia che
     * scorre, e sotto alla griglia c'e' la riga dei settaggi: passando su
     * un'anteprima dell'ultima fila, il cartellino nasceva otto pixel piu' in
     * giu' e si appoggiava sopra a «Qualita'» e «Condividi». Dentro alla
     * finestra ci stava — ed era l'unica cosa che guardava.
     *
     * La scatola e' il primo antenato che ritaglia, cioe' che ha un `overflow`
     * diverso da `visible`: e' la stessa cosa che decide dove finisce la
     * griglia, quindi non c'e' niente da dichiarare a mano.
     */
    const ritaglioDi = (elemento: Element): { cima: number; fondo: number } => {
      let genitore = elemento.parentElement
      while (genitore) {
        const stile = getComputedStyle(genitore)
        if (stile.overflowY !== 'visible' || stile.overflowX !== 'visible') {
          const scatola = genitore.getBoundingClientRect()
          return { cima: scatola.top, fondo: scatola.bottom }
        }
        genitore = genitore.parentElement
      }
      return { cima: 0, fondo: window.innerHeight }
    }

    /** Ridisegna il cartellino sopra all'ancora di adesso. */
    const mostra = (): void => {
      if (!ancora) return
      const testo = testoDi(ancora)
      if (!testo) return spegni()
      acceso = true
      setPosa(null)
      setDato({
        testo,
        ancora: ancora.getBoundingClientRect(),
        ritaglio: ritaglioDi(ancora)
      })
    }

    const accendi = (elemento: Element, tastiera = false): void => {
      if (elemento === ancora) return
      spegni()
      if (!testoDi(elemento)) return

      ancora = elemento
      daTastiera = tastiera
      // Prima cosa, prima ancora di decidere se e quando mostrare il nostro:
      // il riquadro del sistema parte da solo dopo un secondo, e l'unico modo
      // di non vederlo e' che a quel punto l'attributo non ci sia piu'.
      prendi(elemento)

      /**
       * Il testo puo' cambiare mentre il cursore e' fermo li' sopra.
       *
       * Un pulsante che si preme senza spostare il mouse — zittisci, riattiva,
       * apri, chiudi — riscrive il suo `title` subito dopo il clic. Senza
       * questo, il cartellino resterebbe a dire cio' che il pulsante faceva
       * prima di essere premuto, che e' esattamente il contrario di quello che
       * fa adesso.
       */
      vigile = new MutationObserver(() => {
        if (!ancora) return
        prendi(ancora)
        // Solo se e' gia' a schermo: se l'attesa deve ancora finire, il testo
        // nuovo lo legge lei da sola quando scade.
        if (acceso) mostra()
      })
      vigile.observe(elemento, { attributes: true, attributeFilter: ['title', 'data-cartellino'] })

      /**
       * Un battito lento per accorgersi di un'ancora sparita.
       *
       * `pointerout` non arriva se l'elemento sotto al cursore viene tolto
       * dalla pagina o disabilitato — e capita spesso, perche' molti di questi
       * pulsanti fanno proprio sparire cio' che li conteneva. Senza il
       * controllo, il cartellino resterebbe appeso al vuoto.
       */
      battito = window.setInterval(() => {
        if (!ancora?.isConnected) spegni()
      }, 400)

      attesa = window.setTimeout(() => {
        attesa = undefined
        mostra()
      }, RITARDO)
    }

    const cercaAncora = (bersaglio: EventTarget | null): Element | null => {
      if (!(bersaglio instanceof Element)) return null
      // `data-titolo` sta nell'elenco perche' e' dove finisce il `title` di chi
      // ha adesso il cartellino acceso: cercando solo `title`, l'ancora di
      // adesso non risulterebbe piu' un'ancora, e il primo movimento del mouse
      // sopra di lei spegnerebbe il cartellino appena acceso.
      const trovato = bersaglio.closest('[title], [data-titolo], [data-cartellino]')
      if (!trovato) return null
      // Il `title` di un `iframe` e' il suo nome per chi non lo vede, non un
      // suggerimento: il browser non lo mostra passandoci sopra, e non deve
      // farlo nemmeno questo.
      if (trovato.tagName === 'IFRAME') return null
      if (trovato.getAttribute('data-cartellino') === 'niente') return null
      return trovato
    }

    /**
     * Chi sta davvero sotto al cursore, che non sempre e' il bersaglio
     * dell'evento.
     *
     * Un pulsante disabilitato non riceve eventi del mouse: il `pointerover`
     * arriva a chi lo contiene, e da li' `closest` guarda in su e non lo trova
     * mai — restava l'unico posto dell'app con il riquadro grigio del sistema,
     * e sono proprio quelli su cui si vorrebbe leggere perche' non si possono
     * premere. `elementFromPoint` guarda in giu' invece che in su, e il
     * cartellino non lo intercetta perche' e' `pointer-events-none`.
     */
    const sottoAlCursore = (evento: PointerEvent): EventTarget | null =>
      document.elementFromPoint(evento.clientX, evento.clientY) ?? evento.target

    const sopra = (evento: PointerEvent): void => {
      // Col dito non esiste il «passarci sopra»: il tocco e' gia' una pressione,
      // e un cartellino che comparisse li' coprirebbe cio' che si sta premendo.
      if (evento.pointerType !== 'mouse') return
      const trovato = cercaAncora(sottoAlCursore(evento))
      if (trovato) accendi(trovato)
      else if (ancora) spegni()
    }

    /**
     * Il movimento, guardato solo mentre un cartellino e' appeso.
     *
     * Serve per la stessa ragione di sopra: uscendo da un pulsante disabilitato
     * verso il riquadro che lo contiene non esce nessun `pointerout` — il
     * bersaglio degli eventi era gia' il riquadro sia prima che dopo — e il
     * cartellino resterebbe li' a indicare un pulsante che il cursore ha
     * lasciato. A cartellino spento questo ascolto non fa niente.
     */
    const muove = (evento: PointerEvent): void => {
      if (!ancora || evento.pointerType !== 'mouse') return
      const trovato = cercaAncora(sottoAlCursore(evento))
      if (trovato === ancora) return
      if (trovato) accendi(trovato)
      else spegni()
    }

    const fuori = (evento: PointerEvent): void => {
      if (!ancora) return
      const dove = evento.relatedTarget
      // Muoversi dentro all'ancora — dal bordo del pulsante all'icona che ha
      // dentro — fa scattare `pointerout` lo stesso: non e' un'uscita.
      if (dove instanceof Node && ancora.contains(dove)) return
      spegni()
    }

    /**
     * Con la tastiera vale il fuoco, ma solo quello che si vede.
     *
     * `:focus-visible` e' la differenza fra chi sta girando fra i pulsanti col
     * tabulatore — e ha bisogno di sapere dove si trova — e chi ne ha appena
     * premuto uno col mouse, che il fuoco se lo prende comunque e non vuole
     * vedersi comparire niente.
     */
    const fuoco = (evento: FocusEvent): void => {
      const trovato = cercaAncora(evento.target)
      if (trovato?.matches(':focus-visible')) accendi(trovato, true)
    }

    /**
     * Il fuoco che se ne va chiude solo cio' che il fuoco aveva aperto.
     *
     * Un cartellino nato dal mouse non deve sparire perche' altrove e' cambiato
     * il fuoco: succedeva premendo il pulsante che si sta guardando, che il
     * fuoco se lo prende, e il cartellino se ne andava proprio mentre il suo
     * testo diventava vero.
     */
    const perdeFuoco = (): void => {
      if (daTastiera) spegni()
    }

    const tasto = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape') spegni()
    }

    document.addEventListener('pointerover', sopra)
    document.addEventListener('pointermove', muove)
    document.addEventListener('pointerout', fuori)
    document.addEventListener('focusin', fuoco)
    document.addEventListener('focusout', perdeFuoco)
    document.addEventListener('keydown', tasto)
    // Il cartellino sta in posizione fissa: se sotto scorre qualcosa, resta
    // fermo dov'era mentre il suo pulsante se ne va. `true` perche' lo
    // scorrimento di una colonna non sale fino al documento.
    document.addEventListener('scroll', spegni, true)
    window.addEventListener('resize', spegni)
    window.addEventListener('blur', spegni)

    return () => {
      spegni()
      document.removeEventListener('pointerover', sopra)
      document.removeEventListener('pointermove', muove)
      document.removeEventListener('pointerout', fuori)
      document.removeEventListener('focusin', fuoco)
      document.removeEventListener('focusout', perdeFuoco)
      document.removeEventListener('keydown', tasto)
      document.removeEventListener('scroll', spegni, true)
      window.removeEventListener('resize', spegni)
      window.removeEventListener('blur', spegni)
    }
    // Un ascolto solo, montato all'avvio e mai piu' rifatto: rifarlo a ogni
    // cartellino vorrebbe dire staccare e riattaccare sei ascolti sul
    // documento a ogni movimento del mouse. Per questo lo stato di dentro sta
    // in variabili locali e non in `useState`.
  }, [])

  /**
   * Dove sta il cartellino, misurato quando c'e' gia' ma non si vede ancora.
   *
   * Sotto all'ancora quasi sempre, sopra quando sotto non ci sta — la barra
   * della chiamata sta in fondo allo schermo, e li' «sotto» e' fuori dalla
   * finestra. Di lato invece si tiene dentro ai bordi da solo: un cartellino
   * centrato sull'ultimo pulsante a destra sporgerebbe, e allora si ferma prima
   * ed e' la punta a spostarsi per continuare a indicare il pulsante giusto.
   *
   * «Ci sta» si misura due volte: prima dentro alla scatola che contiene
   * l'ancora, poi — se in quella non ci sta ne' sotto ne' sopra — dentro alla
   * finestra. La prima misura e' quella che tiene il cartellino lontano da cio'
   * che sta appena fuori dalla sua scatola, tipicamente una barra di pulsanti;
   * la seconda e' l'ultima parola, perche' fuori dalla finestra non si legge.
   */
  useLayoutEffect(() => {
    if (!dato || !scatola.current) return
    const MARGINE = 8
    const BORDO = 8
    const mia = scatola.current.getBoundingClientRect()
    const ancora = dato.ancora

    const stoInFinestra = ancora.bottom + MARGINE + mia.height <= window.innerHeight - BORDO
    const stoNelRitaglio = ancora.bottom + MARGINE + mia.height <= dato.ritaglio.fondo
    const ciStaSopra = ancora.top - MARGINE - mia.height >= dato.ritaglio.cima
    const sotto = stoNelRitaglio || (!ciStaSopra && stoInFinestra)

    // Dentro alla finestra comunque: la scatola dell'ancora puo' cominciare
    // sopra al bordo di sopra dello schermo, e un cartellino li' non si legge.
    const cima = Math.min(
      Math.max(sotto ? ancora.bottom + MARGINE : ancora.top - MARGINE - mia.height, BORDO),
      Math.max(BORDO, window.innerHeight - BORDO - mia.height)
    )

    const centro = ancora.left + ancora.width / 2
    const sinistra = Math.min(
      Math.max(centro - mia.width / 2, BORDO),
      Math.max(BORDO, window.innerWidth - BORDO - mia.width)
    )

    setPosa({
      sinistra,
      cima,
      // `verso` dice dove sta l'origine rispetto al cartellino, non il
      // contrario: col cartellino sotto, il pulsante e' in alto.
      verso: sotto ? 'alto' : 'basso',
      scostamento: centro - (sinistra + mia.width / 2)
    })
  }, [dato])

  if (!dato) return null

  return (
    <div
      ref={scatola}
      role="tooltip"
      // Il mouse ci passa attraverso: un cartellino che intercettasse il
      // cursore si toglierebbe da solo il `pointerover` che lo tiene acceso, e
      // lampeggerebbe.
      //
      // Sopra a tutto il resto, apertura compresa: e' l'ultimo foglio della
      // pila, e non c'e' niente che debba stargli davanti.
      className="pointer-events-none fixed z-[110] w-max max-w-72 rounded-lg border border-bordo bg-fondo-2 px-2.5 py-1.5 text-xs leading-relaxed font-medium text-testo shadow-lg shadow-black/40"
      style={{
        left: posa?.sinistra ?? 0,
        top: posa?.cima ?? 0,
        visibility: posa ? 'visible' : 'hidden'
      }}
    >
      {posa && <Freccetta verso={posa.verso} scostamento={posa.scostamento} />}
      {dato.testo}
    </div>
  )
}
