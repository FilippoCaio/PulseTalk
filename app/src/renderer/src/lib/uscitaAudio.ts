/**
 * Dove escono i suoni di questo computer: un posto solo, per tutti.
 *
 * Le voci della chiamata escono dall'altoparlante scelto nelle impostazioni,
 * perche' LiveKit lo applica ai suoi `<audio>`. Tutto il resto — i suoni dei
 * pulsanti, la pulsantiera dello spazio, il riascolto, la biblioteca musicale —
 * nasceva in un AudioContext o in un elemento che nessuno aveva mai spostato, e
 * quindi suonava sull'uscita predefinita di Windows.
 *
 * Finche' le due uscite coincidono non si nota. Quando non coincidono — le voci
 * in cuffia e il predefinito sulle casse, che e' il caso piu' comune di chi ha
 * una cuffia USB — succedono due cose, e la seconda e' quella che fa male:
 *
 *   1. i suoni escono da un'altra parte rispetto alla chiamata, ed e' strano;
 *   2. escono dalle casse, il microfono li raccoglie, e la cancellazione
 *      dell'eco non li toglie: Chromium sottrae solo cio' che esce dal
 *      dispositivo su cui sta suonando la chiamata, perche' quello e' il suo
 *      riferimento. Chi ascolta dall'altra parte sente il battimano, il brano
 *      della biblioteca o il riascolto rimandati indietro come eco.
 *
 * Qui c'e' l'unica verita' sul dispositivo di uscita. Chi conosce la scelta
 * dell'utente (la sessione, che gia' la risolve per LiveKit) la scrive con
 * `impostaUscitaAudio`; chi suona qualcosa si aggancia con `seguiUscita` o
 * `seguiUscitaElemento` e da li' in poi segue i cambi da solo.
 *
 * `null` vuol dire "l'uscita predefinita", che per `setSinkId` si scrive `''`.
 */

let corrente: string | null = null
const ascoltatori = new Set<() => void>()

/** L'id gia' risolto (vedi `idDaAprire`), oppure null per il predefinito. */
export function impostaUscitaAudio(deviceId: string | null): void {
  // 'default' e' il nome che Chromium da' al predefinito fra i dispositivi:
  // per `setSinkId` il predefinito e' la stringa vuota, e trattarli come la
  // stessa cosa evita un giro di cambi che non cambiano niente.
  const prossimo = deviceId && deviceId !== 'default' ? deviceId : null
  if (prossimo === corrente) return
  corrente = prossimo
  for (const ascolta of [...ascoltatori]) {
    try {
      ascolta()
    } catch {
      // Un suono che non riesce a spostarsi non deve impedire agli altri di farlo.
    }
  }
}

export function uscitaAudio(): string | null {
  return corrente
}

/**
 * Un `setSinkId` rifiutato si riprova quando cambiano i dispositivi.
 *
 * Il caso tipico e' la cuffia USB scelta nelle impostazioni e attaccata dopo
 * l'avvio, o staccata e riattaccata: il primo tentativo fallisce perche' il
 * dispositivo non c'e', e senza un secondo tentativo i suoni resterebbero
 * sull'uscita predefinita fino al prossimo cambio di scelta, che magari non
 * arriva mai. Ogni ascoltatore riprova solo se l'ultimo tentativo e' fallito
 * (`applicata` torna `undefined`): per gli altri e' un giro a vuoto.
 */
let guardaDispositivi = false
function riprovaAlCambioDiDispositivi(): void {
  if (guardaDispositivi) return
  const dispositivi = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
  if (!dispositivi || typeof dispositivi.addEventListener !== 'function') return
  guardaDispositivi = true
  dispositivi.addEventListener('devicechange', () => {
    for (const ascolta of [...ascoltatori]) {
      try {
        ascolta()
      } catch {
        // Come sopra: uno che non riesce non ferma gli altri.
      }
    }
  })
}

/**
 * La forma di `setSinkId` su un AudioContext, che i tipi di TypeScript di
 * questa versione non conoscono ancora. Chromium la ha dalla 110.
 */
type ContestoConUscita = AudioContext & { setSinkId?: (id: string) => Promise<void> }
type ElementoConUscita = HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> }

/**
 * Tiene un AudioContext sull'uscita scelta, adesso e a ogni cambio.
 *
 * Senza `setSinkId` (un browser vecchio, Android) non si puo' fare niente e
 * non si finge: il suono resta dove il sistema lo manda. Un rifiuto — il
 * dispositivo staccato fra la scelta e adesso — si ignora per la stessa
 * ragione: meglio un suono sull'uscita sbagliata che un'eccezione in mezzo a
 * un clic.
 */
export function seguiUscita(contesto: AudioContext): () => void {
  const ctx = contesto as ContestoConUscita
  if (typeof ctx.setSinkId !== 'function') return () => {}
  let applicata: string | null | undefined = undefined
  const applica = (): void => {
    if (ctx.state === 'closed') return
    const voluta = corrente
    if (voluta === applicata) return
    applicata = voluta
    void ctx.setSinkId!(voluta ?? '').catch(() => {
      // Al prossimo cambio si riprova da capo.
      applicata = undefined
    })
  }
  applica()
  ascoltatori.add(applica)
  riprovaAlCambioDiDispositivi()
  return () => {
    ascoltatori.delete(applica)
  }
}

/** Lo stesso, per un `<audio>` o un `<video>`. */
export function seguiUscitaElemento(el: HTMLMediaElement): () => void {
  const elemento = el as ElementoConUscita
  if (typeof elemento.setSinkId !== 'function') return () => {}
  let applicata: string | null | undefined = undefined
  const applica = (): void => {
    const voluta = corrente
    if (voluta === applicata) return
    applicata = voluta
    void elemento.setSinkId!(voluta ?? '').catch(() => {
      applicata = undefined
    })
  }
  applica()
  ascoltatori.add(applica)
  riprovaAlCambioDiDispositivi()
  return () => {
    ascoltatori.delete(applica)
  }
}
