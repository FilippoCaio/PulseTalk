import { useEffect, useState } from 'react'
import type { Impostazioni } from '@shared/tipi'
import { Ingranaggio } from './icone'
import { livelloMicrofono } from './lib/microfono'
import { MAC } from './lib/sistema'
import { scegli, usaDispositivi, vociTendina } from './lib/usaDispositivi'
import { usaT } from './lib/usaLingua'
import { usaSovrapposte } from './lib/usaPulseMixer'
import { Didascalia, Etichetta, Numero, Tendina } from './ui'

const CLASSI_SELECT =
  'w-full rounded-lg border border-bordo bg-fondo px-2 py-1.5 text-xs text-testo focus:border-vivo focus:outline-none disabled:opacity-50'

/**
 * I controlli audio rapidi condivisi dalla barra della chiamata e dal
 * pannello dell'utente. Una sola implementazione evita che i due menu
 * finiscano per mostrare dispositivi o volumi diversi.
 */
export default function ControlliAudio({
  impostazioni,
  salva,
  apriImpostazioni,
  lato = 'tutto'
}: {
  impostazioni: Impostazioni
  salva: (modifiche: Partial<Impostazioni>) => void
  apriImpostazioni: () => void
  /**
   * Quale meta' mostrare: cio' che entra, cio' che esce, o tutto.
   *
   * Nasce dal pannello in basso a sinistra, dove il microfono e le cuffie sono
   * due pulsanti distinti e ognuno apre la sua tendina. Prima la freccetta del
   * microfono apriva anche altoparlante e volume di uscita: due comandi
   * separati che portavano allo stesso posto, e per cambiare l'altoparlante si
   * finiva sotto al microfono, che e' l'ultimo posto in cui uno lo cerca.
   *
   * `tutto` resta il valore di serie perche' la barra della chiamata ha un
   * pulsante solo, e li' dividere vorrebbe dire nasconderne meta'.
   */
  lato?: 'entrata' | 'uscita' | 'tutto'
}): React.JSX.Element {
  const { t } = usaT()
  const { tutti } = usaDispositivi()
  const { efficaci, comandate } = usaSovrapposte(impostazioni)
  const [livello, setLivello] = useState(0)

  const conEntrata = lato !== 'uscita'
  const conUscita = lato !== 'entrata'
  const decideIlMixer =
    (conEntrata && (comandate.has('microfono') || comandate.has('guadagno'))) ||
    (conUscita && (comandate.has('altoparlante') || comandate.has('volumeUscita')))

  useEffect(() => {
    // Il misuratore gira a ogni fotogramma: senza il microfono in vista non
    // c'e' niente da misurare, e tenerlo acceso sarebbe un ciclo di animazione
    // per disegnare una barretta che non c'e'.
    if (!conEntrata) return
    let vivo = true
    let fotogramma = 0
    const giro = (): void => {
      if (!vivo) return
      setLivello(livelloMicrofono())
      fotogramma = requestAnimationFrame(giro)
    }
    fotogramma = requestAnimationFrame(giro)
    return () => {
      vivo = false
      cancelAnimationFrame(fotogramma)
    }
  }, [conEntrata])

  // La radice quadrata rende leggibile la normale voce parlata, che su una
  // scala lineare resterebbe quasi sempre schiacciata contro il bordo.
  const percento = Math.min(100, (Math.sqrt(livello) / 0.6) * 100)

  return (
    <>
      {conEntrata && (
      <div>
        <Etichetta className="mb-1 block">{t('Microphone')}</Etichetta>
        <Tendina
          className={CLASSI_SELECT}
          disabilitato={comandate.has('microfono')}
          valore={efficaci.microfonoId ?? ''}
          cambia={(v) => salva(scegli('microfono', tutti, v))}
        >
          <option value="">{MAC ? t('System default') : t('Windows default')}</option>
          {vociTendina('microfono', tutti, efficaci).map((voce) => (
            <option key={voce.id} value={voce.id} disabled={voce.assente}>
              {voce.nome}
            </option>
          ))}
        </Tendina>

        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fondo-3">
          <div
            className="h-full rounded-full bg-ok transition-[width] duration-75"
            style={{ width: `${percento}%` }}
          />
        </div>
      </div>
      )}

      {conUscita && (
      <div>
        <Etichetta className="mb-1 block">{t('Speaker')}</Etichetta>
        <Tendina
          className={CLASSI_SELECT}
          disabilitato={comandate.has('altoparlante')}
          valore={efficaci.altoparlanteId ?? ''}
          cambia={(v) => salva(scegli('altoparlante', tutti, v))}
        >
          <option value="">{MAC ? t('System default') : t('Windows default')}</option>
          {vociTendina('altoparlante', tutti, efficaci).map((voce) => (
            <option key={voce.id} value={voce.id} disabled={voce.assente}>
              {voce.nome}
            </option>
          ))}
        </Tendina>
      </div>
      )}

      {conEntrata && (
      <Cursore
        nome={t('Input')}
        disabilitato={comandate.has('guadagno')}
        valore={efficaci.volumeMicrofono ?? 1}
        massimo={2}
        cambia={(volumeMicrofono) => salva({ volumeMicrofono })}
      />
      )}

      {conUscita && (
      <Cursore
        nome={t('Output')}
        disabilitato={comandate.has('volumeUscita')}
        valore={efficaci.volumeUscita ?? 1}
        massimo={1}
        cambia={(volumeUscita) => salva({ volumeUscita })}
      />
      )}

      {decideIlMixer && (
        <Didascalia come="p" className="leading-snug">
          {t('Pulse Mixer decides what is greyed out.')}
        </Didascalia>
      )}

      <button
        onClick={apriImpostazioni}
        className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-xs text-testo-2 hover:bg-fondo-3 hover:text-testo"
      >
        <Ingranaggio className="h-3.5 w-3.5" />
        {t('All audio settings')}
      </button>
    </>
  )
}

function Cursore({
  nome,
  valore,
  massimo,
  disabilitato,
  cambia
}: {
  nome: string
  valore: number
  massimo: number
  disabilitato: boolean
  cambia: (valore: number) => void
}): React.JSX.Element {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <Etichetta className="mb-1 block">{nome}</Etichetta>
        <Numero>{Math.round(valore * 100)}%</Numero>
      </div>
      <input
        type="range"
        min={0}
        max={massimo}
        step={0.05}
        value={valore}
        disabled={disabilitato}
        onChange={(e) => cambia(Number(e.target.value))}
        className="w-full disabled:opacity-50"
        aria-label={nome}
      />
    </div>
  )
}
