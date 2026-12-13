import { useEffect, useRef, useState } from 'react'
import type { Messaggio, Spazio } from '@shared/tipi'
import type { Api } from '../lib/api'
import { Avviso, Didascalia, classiInput } from '../ui'
import { usaT } from '../lib/usaLingua'

/**
 * Cercare nello storico.
 *
 * L'indice e' FTS5 di SQLite, sul NAS: nessun servizio esterno, nessun
 * documento che esce di casa. Cerca dalla terza lettera in poi e aspetta
 * duecento millisecondi dopo l'ultimo tasto — non per risparmiare al server,
 * che non se ne accorgerebbe, ma perche' i risultati che cambiano a ogni
 * carattere sono impossibili da leggere.
 */
export default function Ricerca({
  api,
  spazio,
  profili,
  vaiA,
  chiudi
}: {
  api: Api
  spazio: Spazio
  profili: Map<number, { nome: string; avatar: string | null }>
  vaiA: (canale: number) => void
  chiudi: () => void
}): React.JSX.Element {
  const { t, codice } = usaT()
  const [query, setQuery] = useState('')
  const [risultati, setRisultati] = useState<Messaggio[] | null>(null)
  const [cercando, setCercando] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const attesa = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (attesa.current) clearTimeout(attesa.current)
    if (query.trim().length < 3) {
      setRisultati(null)
      return
    }

    attesa.current = setTimeout(() => {
      setCercando(true)
      setErrore(null)
      void api
        .cerca(spazio.id, query.trim())
        .then(({ risultati }) => setRisultati(risultati))
        .catch((e) => setErrore((e as Error).message))
        .finally(() => setCercando(false))
    }, 200)

    return () => {
      if (attesa.current) clearTimeout(attesa.current)
    }
  }, [api, spazio.id, query])

  const nomeCanale = (id: number): string =>
    spazio.canali.find((c) => c.id === id)?.nome ?? t('a channel')

  return (
    <div
      className="velo absolute inset-0 z-30 flex items-start justify-center bg-black/70 p-0 backdrop-blur-sm sm:p-6 sm:pt-20"
      onClick={chiudi}
    >
      <div
        className="pannello flex h-full max-h-full w-full max-w-2xl flex-col overflow-hidden border border-bordo bg-fondo-2 sm:h-auto sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-bordo p-3">
          <input
            className={classiInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && chiudi()}
            placeholder={t('Search in {spazio}…', { spazio: spazio.nome })}
            autoFocus
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {errore && <Avviso>{t(errore)}</Avviso>}

          {query.trim().length > 0 && query.trim().length < 3 && (
            <p className="py-6 text-center text-sm text-testo-3">{t('At least three letters.')}</p>
          )}

          {cercando && <p className="respiro py-6 text-center text-sm text-testo-3">{t('searching…')}</p>}

          {!cercando && risultati?.length === 0 && (
            <p className="py-6 text-center text-sm text-testo-3">
              {t('Nothing contains those words.')}
            </p>
          )}

          <div className="space-y-1">
            {risultati?.map((messaggio) => (
              <button
                key={messaggio.id}
                onClick={() => vaiA(messaggio.canale)}
                className="block w-full rounded-lg border border-bordo bg-fondo px-3 py-2 text-left transition-colors hover:border-fondo-3"
              >
                <div className="flex items-baseline gap-2 text-xs text-testo-3">
                  <span className="text-testo-2">
                    {profili.get(messaggio.autore)?.nome ?? t('someone')}
                  </span>
                  <span>{t('in #{canale}', { canale: nomeCanale(messaggio.canale) })}</span>
                  <span className="numeri">
                    {new Date(messaggio.istante).toLocaleDateString(codice, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-3 text-sm break-words whitespace-pre-wrap text-testo">
                  {messaggio.testo}
                </p>
              </button>
            ))}
          </div>
        </div>

        <Didascalia come="p" className="border-t border-bordo px-3 py-2">
          {t('Searches every channel in this space. The index lives on the NAS: no message leaves the house to be searched.'
          )}
        </Didascalia>
      </div>
    </div>
  )
}
