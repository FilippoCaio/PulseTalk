import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Un avviso che se ne va da solo.
 *
 * Serve ai messaggi che raccontano un tentativo andato storto — «il server ne
 * consente due per persona», «la condivisione non e' partita» — e non uno stato
 * in cui l'applicazione si trova. Un avviso del genere si legge una volta:
 * lasciato li' diventa arredamento, e chi torna nella stanza mezz'ora dopo
 * legge un divieto che riguardava un gesto che non ricorda piu' di aver fatto.
 *
 * Non e' per gli errori che restano veri finche' qualcuno non li ripara — «non
 * riesco a raggiungere il server» deve stare finche' il server non risponde.
 * Quelli sono stato, e lo stato non si nasconde a tempo.
 *
 * ## L'identificatore, che e' il motivo per cui questo non e' un `useState`
 *
 * Dentro non c'e' il testo ma il testo **piu' un numero che cresce a ogni
 * chiamata**. Con il solo testo, chiedere due volte di seguito la stessa cosa
 * proibita scriverebbe nello stato un valore identico a quello di prima: React
 * si accorge che non e' cambiato niente, non ridisegna, e il secondo tentativo
 * resterebbe senza risposta a schermo — muto proprio quando l'utente sta
 * insistendo. Con il numero il valore e' sempre nuovo, l'avviso ricompare, e il
 * conto alla rovescia riparte da capo.
 */
export function usaAvvisoEffimero(
  durataMs = 5000
): [string | null, (testo: string | null) => void] {
  const [avviso, setAvviso] = useState<{ testo: string; id: number } | null>(null)
  const contatore = useRef(0)

  const mostra = useCallback((testo: string | null): void => {
    setAvviso(testo === null ? null : { testo, id: ++contatore.current })
  }, [])

  useEffect(() => {
    if (!avviso) return
    const orologio = window.setTimeout(() => setAvviso(null), durataMs)
    // Il tempo riparte quando l'avviso cambia, e si ferma se il componente se
    // ne va: senza, un avviso nuovo erediterebbe il conto di quello vecchio e
    // sparirebbe dopo un istante.
    return () => window.clearTimeout(orologio)
  }, [avviso, durataMs])

  return [avviso?.testo ?? null, mostra]
}
