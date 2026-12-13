import { connect, type Socket } from 'node:net'
import {
  leggiRigaMixer,
  MIXER_ASSENTE,
  NESSUN_SEQ,
  type StatoPerMixer,
  type StatoPulseMixer
} from '@shared/pulseMixer'

/**
 * Il filo con Pulse Mixer.
 *
 * Il server e' lui, e quasi sempre non c'e': la maggior parte di chi usa
 * PulseTalk non ce l'ha. Non trovarlo e' quindi il caso normale, e non deve
 * costare niente — un tentativo ogni cinque secondi — ne' lasciare righe in
 * nessun registro.
 *
 * I comandi passano alla finestra e basta: non si scrivono nelle impostazioni,
 * perche' alla chiusura del mixer deve tornare da solo quello che la persona
 * aveva scelto qui.
 */

const PIPE = '\\\\.\\pipe\\PulseMixer'

/**
 * Quanto aspettare fra un tentativo e l'altro; l'ultimo vale per sempre.
 * Fitti all'inizio perche' all'accensione del computer le due app partono
 * insieme, e un mixer appena riavviato si ritrova subito.
 */
const ATTESE_MS = [1000, 2000, 5000]

/** Un messaggio vero sta in mezzo kilobyte. Oltre, dall'altra parte non c'e' il mixer. */
const RIGA_MASSIMA = 64 * 1024

export interface ClientePulseMixer {
  stato(): StatoPulseMixer
  /** Si puo' chiamare a ogni salvataggio: se non cambia niente non fa niente. */
  accendi(acceso: boolean): void
  manda(mio: StatoPerMixer): void
}

export function creaClientePulseMixer({
  quandoCambia,
  pipe = PIPE,
  attese = ATTESE_MS
}: {
  quandoCambia: (stato: StatoPulseMixer) => void
  /** Solo le prove li cambiano: il nome vero e' di un mixer che puo' essere acceso. */
  pipe?: string
  attese?: readonly number[]
}): ClientePulseMixer {
  let acceso = false
  let presa: Socket | null = null
  let timer: NodeJS.Timeout | null = null
  let tentativi = 0
  let stato = MIXER_ASSENTE
  let ultimoMio: StatoPerMixer | null = null

  const imposta = (nuovo: StatoPulseMixer): void => {
    if (JSON.stringify(nuovo) === JSON.stringify(stato)) return
    stato = nuovo
    quandoCambia(stato)
  }

  const scrivi = (messaggio: object): void => {
    if (presa && !presa.connecting && presa.writable) presa.write(JSON.stringify(messaggio) + '\n')
  }

  const collega = (): void => {
    timer = null
    const mia = connect(pipe)
    let resto = ''
    presa = mia
    mia.setEncoding('utf8')

    mia.on('connect', () => {
      scrivi({ tipo: 'ciao', protocollo: 1, app: 'PulseTalk', pid: process.pid })
      // Senza il `seq` che c'era scritto: contava i comandi del mixer di
      // prima, e uno appena riavviato ricomincia da capo. Con un numero vecchio
      // che per caso combacia prenderebbe per buono un muto che non ha ancora
      // comandato.
      if (ultimoMio) scrivi({ tipo: 'stato', ...ultimoMio, seq: NESSUN_SEQ })
    })

    mia.on('data', (pezzo) => {
      if (presa !== mia) return
      const righe = (resto + pezzo).split('\n')
      resto = righe.pop() ?? ''
      for (const riga of righe) {
        const letto = riga.length <= RIGA_MASSIMA ? leggiRigaMixer(riga) : null
        if (!letto) continue
        // Solo adesso, e non appena collegati: chi accetta e poi chiude o parla
        // d'altro non e' il mixer, e va riprovato con calma.
        tentativi = 0
        imposta(letto)
      }
      if (resto.length > RIGA_MASSIMA) mia.destroy()
    })

    // Dopo `error` arriva sempre `close`, ed e' li' che si riprova.
    mia.on('error', () => {})

    mia.on('close', () => {
      if (presa !== mia) return
      presa = null
      imposta(MIXER_ASSENTE)
      timer = setTimeout(collega, attese[Math.min(tentativi++, attese.length - 1)])
      timer.unref()
    })
  }

  return {
    stato: () => stato,
    accendi: (vuole) => {
      if (vuole === acceso) return
      acceso = vuole
      tentativi = 0
      if (acceso) {
        collega()
        return
      }
      if (timer) clearTimeout(timer)
      timer = null
      const vecchia = presa
      presa = null
      vecchia?.destroy()
      imposta(MIXER_ASSENTE)
    },
    manda: (mio) => {
      ultimoMio = mio
      scrivi({ tipo: 'stato', ...mio })
    }
  }
}
