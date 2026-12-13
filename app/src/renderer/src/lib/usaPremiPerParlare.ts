import { useEffect, useRef } from 'react'
import { MAC } from './sistema'
import { frase, traduciOra } from './usaLingua'

/**
 * Push-to-talk: il microfono si apre mentre il tasto e' giu'.
 *
 * ## Dove funziona, e va detto prima
 *
 * **Mentre la finestra di PulseTalk e' quella davanti.** Non e' una scelta di
 * comodo: un tasto tenuto premuto sopra a un'altra applicazione lo sente solo
 * un aggancio di sistema alla tastiera, e in Electron `globalShortcut` non
 * esiste per questo — sa dire «premuto», non sa dire «lasciato», quindi il
 * microfono resterebbe aperto per sempre alla prima volta.
 *
 * Chi ha bisogno di zittirsi con l'applicazione dietro ad altre finestre ha
 * gia' la scorciatoia globale del muto, che quella si' vive nel processo
 * principale ed e' fatta apposta per quel momento.
 *
 * ## Perche' `code` e non `key`
 *
 * `code` e' il tasto fisico e non cambia con la lingua della tastiera ne' con
 * i modificatori premuti insieme. Con `key`, «A» tenuto premuto insieme a
 * Shift arriva come `A` e al rilascio come `a`: il `keyup` non corrisponderebbe
 * al `keydown`, e il microfono resterebbe aperto.
 *
 * ## Le tre volte in cui si chiude senza un `keyup`
 *
 * Un `keydown` senza il suo `keyup` e' un microfono aperto a tempo
 * indeterminato, ed e' il modo peggiore di sbagliare in un'applicazione di
 * voce. Succede in tre casi, e tutti e tre si chiudono qui: la finestra perde
 * il fuoco col tasto premuto (Alt+Tab), la pagina viene nascosta, oppure si
 * spegne l'interruttore mentre si sta parlando.
 */
export function usaPremiPerParlare({
  attivo,
  tasto,
  codaMs,
  inChiamata,
  impostaMicrofono
}: {
  /** L'interruttore delle impostazioni. */
  attivo: boolean
  /** Il tasto fisico, come `KeyboardEvent.code`. */
  tasto: string
  /** Quanto resta aperto dopo il rilascio: senza, l'ultima sillaba si perde. */
  codaMs: number
  /** Fuori da una chiamata non c'e' niente da aprire. */
  inChiamata: boolean
  impostaMicrofono: (acceso: boolean) => Promise<void>
}): void {
  // Le funzioni fresche lette al momento del tasto, non catturate dentro agli
  // ascoltatori: rimetterli a ogni ridisegno della sala vorrebbe dire staccarli
  // e riattaccarli decine di volte al secondo mentre qualcuno parla.
  const azione = useRef(impostaMicrofono)
  azione.current = impostaMicrofono

  const giu = useRef(false)
  const coda = useRef<number | null>(null)

  useEffect(() => {
    if (!attivo || !inChiamata || !tasto) return

    const fermaCoda = (): void => {
      if (coda.current !== null) {
        window.clearTimeout(coda.current)
        coda.current = null
      }
    }

    const chiudiSubito = (): void => {
      fermaCoda()
      if (!giu.current) return
      giu.current = false
      void azione.current(false)
    }

    const premuto = (e: KeyboardEvent): void => {
      if (e.code !== tasto) return
      // Un tasto che scrive, mentre si sta scrivendo, scrive e basta. Vale solo
      // per i tasti che producono un carattere: chi ha scelto Ctrl o Shift lo
      // ha scelto proprio perche' puo' premerlo dentro alla chat.
      if (scriveQualcosa(tasto) && dentroAUnCampo(e.target)) return
      // La ripetizione della tastiera manda decine di `keydown` al secondo
      // mentre si tiene premuto: il primo apre, gli altri non hanno niente da
      // dire. Servono pero' a spegnere una coda gia' partita, nel caso raro di
      // un `keyup` fantasma in mezzo.
      fermaCoda()
      if (giu.current) return
      giu.current = true
      void azione.current(true)
    }

    const lasciato = (e: KeyboardEvent): void => {
      // Il rilascio non guarda dove si trova il fuoco: se e' aperto va chiuso,
      // e il fuoco puo' essere cambiato mentre il tasto era giu'.
      if (e.code !== tasto || !giu.current) return
      fermaCoda()
      // La coda non e' cortesia: il tasto lo si lascia mentre l'ultima parola
      // sta ancora finendo, sempre.
      coda.current = window.setTimeout(() => {
        coda.current = null
        giu.current = false
        void azione.current(false)
      }, Math.max(0, codaMs))
    }

    const nascosto = (): void => {
      if (document.visibilityState === 'hidden') chiudiSubito()
    }

    window.addEventListener('keydown', premuto)
    window.addEventListener('keyup', lasciato)
    window.addEventListener('blur', chiudiSubito)
    document.addEventListener('visibilitychange', nascosto)

    return () => {
      window.removeEventListener('keydown', premuto)
      window.removeEventListener('keyup', lasciato)
      window.removeEventListener('blur', chiudiSubito)
      document.removeEventListener('visibilitychange', nascosto)
      // Spegnendo l'interruttore o uscendo dalla chiamata col tasto ancora
      // premuto, il `keyup` arriverebbe quando qui non ascolta piu' nessuno.
      chiudiSubito()
    }
  }, [attivo, codaMs, inChiamata, tasto])

  /**
   * Acceso l'interruttore, il microfono si chiude.
   *
   * Push-to-talk vuol dire «aperto solo mentre premo»: restare aperti perche'
   * lo si era prima di accendere l'interruttore e' il contrario di cio' che si
   * e' appena chiesto, e nessuno se ne accorgerebbe finche' non e' tardi.
   */
  useEffect(() => {
    if (!attivo || !inChiamata) return
    void azione.current(false)
  }, [attivo, inChiamata])
}

/** I modificatori: premerli in un campo di testo non scrive niente. */
const MODIFICATORI = new Set([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight'
])

function scriveQualcosa(code: string): boolean {
  return !MODIFICATORI.has(code)
}

function dentroAUnCampo(bersaglio: EventTarget | null): boolean {
  if (!(bersaglio instanceof HTMLElement)) return false
  const nome = bersaglio.tagName
  return nome === 'INPUT' || nome === 'TEXTAREA' || bersaglio.isContentEditable
}

/** Come si scrive un `KeyboardEvent.code` per farlo leggere a una persona. */
export function nomeTasto(code: string): string {
  if (!code) return frase('none')
  const noti: Record<string, string> = {
    ControlLeft: frase('Left Ctrl'),
    ControlRight: frase('Right Ctrl'),
    ShiftLeft: frase('Left Shift'),
    ShiftRight: frase('Right Shift'),
    AltLeft: frase('Left Alt'),
    AltRight: frase('Right Alt'),
    MetaLeft: MAC ? frase('Left Command') : frase('Left Windows'),
    MetaRight: MAC ? frase('Right Command') : frase('Right Windows'),
    Space: frase('Space bar'),
    Backquote: frase('Backtick (`)'),
    CapsLock: frase('Caps Lock'),
    Tab: 'Tab'
  }
  if (noti[code]) return noti[code]
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  if (code.startsWith('Numpad')) return traduciOra('Numpad {tasto}', { tasto: code.slice(6) })
  return code
}
