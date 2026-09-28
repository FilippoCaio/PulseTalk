import { app } from 'electron'
import { LINGUA_SORGENTE, linguaDelSistema, type Dizionario } from '@shared/lingue'
import it from '../renderer/src/lingue/it'
import { leggiImpostazioni } from './impostazioni'

/**
 * Le poche frasi che il processo principale scrive da solo.
 *
 * Quasi tutto il testo dell'applicazione passa dalla finestra, che ha la sua
 * `t()`. Restano fuori le cose che il processo principale disegna senza la
 * finestra: la schermata dell'aggiornamento, la targa che sopravvive
 * all'installer, il riquadro di un messaggio diretto. Quelle devono uscire
 * nella stessa lingua dell'interfaccia, altrimenti chi usa l'app in inglese si
 * vede comparire l'italiano proprio nel momento in cui l'app si chiude.
 *
 * Il dizionario e' lo stesso della finestra, `lingue/it.ts`, e non una copia:
 * `scripts/frasi.mjs` legge anche questa cartella, quindi una frase scritta
 * qui con `testo()` che manca dal pacchetto si vede nello stesso elenco.
 *
 * Le frasi che invece viaggiano verso la finestra — gli errori degli
 * aggiornamenti, quelli della cattura — restano chiavi inglesi e le traduce
 * la finestra: e' lei che sa, istante per istante, che lingua e' accesa.
 */

const PACCHETTI: Record<string, Dizionario> = { it }

/** La lingua dell'interfaccia: quella scelta, o quella del sistema. */
function linguaAccesa(): string {
  const scelta = leggiImpostazioni().lingua
  if (scelta) return scelta
  return linguaDelSistema(app.getPreferredSystemLanguages())
}

/** Una frase nella lingua dell'interfaccia, con i segnaposto riempiti. */
export function testo(frase: string, valori?: Record<string, string | number>): string {
  const codice = linguaAccesa()
  const dizionario = codice === LINGUA_SORGENTE ? {} : (PACCHETTI[codice] ?? {})
  const tradotta = dizionario[frase] ?? frase
  if (!valori) return tradotta
  return tradotta.replace(/\{(\w+)\}/g, (intero, nome: string) =>
    nome in valori ? String(valori[nome]) : intero
  )
}

