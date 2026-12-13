import { useEffect, useState } from 'react'
import { Altoparlante, Telefono } from '../icone'
import { Bottone } from '../ui'
import { usaT } from '../lib/usaLingua'

/** Dopo quanto si dice che ci sta mettendo piu' del solito. */
const LENTO_DOPO_MS = 6000

/**
 * Si sta entrando in una chiamata, e si vede.
 *
 * Fra il clic e la stanza ci sono due attese: il server che prepara il
 * gettone, e la SFU che apre la strada ai pacchetti. Di solito fanno mezzo
 * secondo in tutto, ma su una rete lenta sono dieci — e in quei dieci secondi
 * lo schermo restava identico a prima del clic. Chi guardava concludeva che si
 * era piantato tutto, e ricliccava.
 *
 * Simbolo e titolo hanno la misura di quelli di `AtrioVocale`: premendo
 * «Entra» si riconosce lo stesso canale, con l'icona che comincia a pulsare.
 */
export default function EntrataInCorso({
  nome,
  diretta = false,
  collegando,
  annulla
}: {
  /** Il canale, o la persona quando e' una chiamata fra due. */
  nome: string
  diretta?: boolean
  /** Il server ha gia' risposto: adesso ci si collega alla stanza. */
  collegando: boolean
  /** Manca finche' non c'e' ancora niente da cui uscire. */
  annulla?: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const [lento, setLento] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setLento(true), LENTO_DOPO_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div
      role="status"
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-6 text-center"
    >
      <div className="flex flex-col items-center gap-2">
        <span className="relative flex h-14 w-14 items-center justify-center">
          <span className="onda-entrata" aria-hidden="true" />
          <span className="onda-entrata ritardo" aria-hidden="true" />
          <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-ok/20 text-ok ring-1 ring-ok/50">
            {diretta ? <Telefono className="h-7 w-7" /> : <Altoparlante className="h-7 w-7" />}
          </span>
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-testo">{nome}</h1>
        <p className="respiro text-sm font-medium text-ok">
          {collegando ? t('Connecting to the call…') : t('Joining the call…')}
        </p>
      </div>

      {/* Lo spazio c'e' anche prima che la frase compaia: senza, al sesto
          secondo tutto il blocco farebbe un salto verso l'alto. */}
      <p className="min-h-12 max-w-sm text-sm leading-relaxed text-testo-3">
        {lento && t('It is taking longer than usual, but nothing is stuck: PulseTalk is still trying.')}
      </p>

      {annulla && <Bottone onClick={annulla}>{t('Cancel')}</Bottone>}
    </div>
  )
}
