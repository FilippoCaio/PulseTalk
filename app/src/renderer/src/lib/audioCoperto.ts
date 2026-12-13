/**
 * Lo stesso suono mandato due volte dalla stessa persona, e chi lo toglie.
 *
 * Uno schermo intero porta l'audio di tutto il computer. Se accanto la stessa
 * persona condivide anche una finestra, il suono di quella finestra arriva due
 * volte: da solo, e dentro a quello del computer, sfasato di qualche millesimo.
 *
 * ## Perche' lo toglie chi ascolta
 *
 * Le condivisioni si aprono una per una: c'e' chi segue lo schermo, chi solo la
 * finestra, chi tutte e due. Spegnendo la finestra da chi condivide, chi segue
 * solo quella resterebbe senza suono. Chi ascolta invece sa che cosa sta
 * sentendo, e gli manca una cosa sola: quale di quegli audio e' tutto il
 * computer. Quella la dichiara chi condivide, vedi `ATTRIBUTO_AUDIO_SISTEMA`.
 */

export interface AudioInAscolto {
  /** Il trackSid della traccia audio. */
  id: string
  /** Vero se adesso si sente davvero: ricevuto, non zittito, volume sopra zero. */
  siSente: boolean
}

/**
 * Quali audio di una persona tacciono perche' gia' dentro a quello del suo
 * computer.
 *
 * Nessuno, se l'audio del computer non e' dichiarato, non c'e' piu', o in
 * questo momento non si sente: un doppione si toglie solo quando c'e'
 * l'originale.
 */
export function audioCoperti(audio: AudioInAscolto[], diSistema: string | undefined): Set<string> {
  if (!diSistema || !audio.some((a) => a.id === diSistema && a.siSente)) return new Set()
  return new Set(audio.filter((a) => a.id !== diSistema).map((a) => a.id))
}
