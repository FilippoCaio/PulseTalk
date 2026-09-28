import { useEffect, useState } from 'react'
import type { Api } from '../../lib/api'
import type { InvitoSpazio, Ruolo, Spazio } from '@shared/tipi'
import { puo } from '@shared/permessi'
import { Avviso, Bottone, Campo, classiInput, Sezione, Tendina } from '../../ui'
import { Catena, Cestino, Spunta } from '../../icone'
import { usaT } from '../../lib/usaLingua'

/**
 * I codici per far entrare qualcuno in questo server.
 *
 * Il codice in chiaro esiste per il tempo di una risposta: il server ne
 * conserva solo l'impronta, e non c'e' nessuna rotta che possa ristamparlo.
 * Per questo, appena creato, sta li' grande in mezzo alla pagina con il
 * pulsante per copiarlo: se si chiude il pannello senza copiarlo, l'unica cosa
 * da fare e' farne un altro e cancellare quello.
 *
 * Chi non amministra vede solo i propri inviti: l'elenco di quelli altrui dice
 * chi sta portando dentro chi, e non e' affare di tutti.
 */
export default function InvitiSpazio({
  api,
  spazio,
  ruoli
}: {
  api: Api
  spazio: Spazio
  ruoli: Ruolo[] | null
}): React.JSX.Element {
  const { t, codice } = usaT()
  const [inviti, setInviti] = useState<InvitoSpazio[] | null>(null)
  const [appena, setAppena] = useState<string | null>(null)
  const [copiato, setCopiato] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  const [giorni, setGiorni] = useState(spazio.impostazioni.invitiGiorni)
  const [usi, setUsi] = useState(0)
  const [ruolo, setRuolo] = useState<number | null>(null)

  const amministra = puo(spazio.permessiMiei, 'manageServer')
  const gestisceRuoli = puo(spazio.permessiMiei, 'manageRoles')

  const carica = (): void => {
    void api
      .invitiSpazio(spazio.id)
      .then((r) => setInviti(r.inviti))
      .catch((e) => setErrore((e as Error).message))
  }

  useEffect(carica, [api, spazio.id])

  const crea = async (): Promise<void> => {
    setErrore(null)
    setCopiato(false)
    try {
      const { codice } = await api.creaInvitoSpazio(spazio.id, {
        giorni: amministra ? giorni : undefined,
        usi: amministra ? usi : undefined,
        ruolo
      })
      setAppena(codice)
      carica()
    } catch (e) {
      setErrore((e as Error).message)
    }
  }

  const copia = async (): Promise<void> => {
    if (!appena) return
    await navigator.clipboard.writeText(appena).catch(() => {})
    setCopiato(true)
  }

  return (
    <>
      <Sezione titolo={t('New invite')} sotto={t('A code to pass to whoever you want to let in here.')}>
        {errore && <Avviso>{t(errore)}</Avviso>}

        {amministra && (
          <div className="flex flex-wrap gap-2">
            <Campo etichetta={t('Duration')}>
              <Tendina
                className={classiInput}
                valore={giorni}
                cambia={(v) => setGiorni(Number(v))}
              >
                {[1, 3, 7, 14, 30].map((g) => (
                  <option key={g} value={g}>
                    {g === 1 ? t('One day') : t('{quanti} days', { quanti: g })}
                  </option>
                ))}
              </Tendina>
            </Campo>

            <Campo etichetta={t('How many people')}>
              <Tendina
                className={classiInput}
                valore={usi}
                cambia={(v) => setUsi(Number(v))}
              >
                <option value={0}>{t('No limit')}</option>
                {[1, 2, 5, 10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Tendina>
            </Campo>

            {gestisceRuoli && (
              <Campo
                etichetta={t('With a role')}
                aiuto={t('Whoever comes in with this code gets it straight away.')}
              >
                <Tendina
                  className={classiInput}
                  valore={ruolo ?? ''}
                  cambia={(v) => setRuolo(v ? Number(v) : null)}
                >
                  <option value="">{t('None')}</option>
                  {(ruoli ?? [])
                    .filter((r) => r.tipo === 'custom' || r.tipo === 'master')
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nome}
                      </option>
                    ))}
                </Tendina>
              </Campo>
            )}
          </div>
        )}

        {!amministra && (
          <p className="text-xs text-testo-3">
            {t('Duration and number of uses are decided by whoever administers the server:')}{' '}
            {spazio.impostazioni.invitiGiorni === 1
              ? t('one day')
              : t('{quanti} days', { quanti: spazio.impostazioni.invitiGiorni })}
            , {spazio.impostazioni.invitiUsoSingolo ? t('for one person only') : t('with no limit on people')}.
          </p>
        )}

        <Bottone tono="vivo" onClick={() => void crea()}>
          <Catena className="h-4 w-4" />
          {t('Create an invite')}
        </Bottone>

        {appena && (
          <div className="rounded-xl border border-vivo/40 bg-vivo/10 p-3">
            <p className="mb-2 text-xs text-testo-2">
              {t('Copy it now: the server only keeps its fingerprint, and there is no way to read it again.')}
            </p>
            <div className="flex gap-2">
              <input
                readOnly
                value={appena}
                onFocus={(e) => e.currentTarget.select()}
                className={`${classiInput} font-mono text-xs`}
              />
              <Bottone tono={copiato ? 'acceso' : 'normale'} onClick={() => void copia()}>
                {copiato ? <Spunta className="h-4 w-4" /> : null}
                {copiato ? t('Copied') : t('Copy')}
              </Bottone>
            </div>
          </div>
        )}
      </Sezione>

      <Sezione titolo={t('Open invites')} sotto={t('The ones still valid. Cancelling them shuts the door immediately.')}>
        {inviti === null ? (
          <p className="respiro text-sm text-testo-3">{t('loading…')}</p>
        ) : inviti.length === 0 ? (
          <p className="text-sm text-testo-3">{t('No open invites.')}</p>
        ) : (
          <div className="space-y-1">
            {inviti.map((invito) => (
              <div
                key={invito.id}
                className="flex items-center gap-3 rounded-lg border border-bordo bg-fondo-2 px-3 py-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">
                    {invito.usiMax === 0
                      ? t('{usati} used, no limit', { usati: invito.usi })
                      : t('{usati} of {massimo} used', { usati: invito.usi, massimo: invito.usiMax })}
                    {invito.nomeRuolo ? ` · ${t('gives the role {ruolo}', { ruolo: invito.nomeRuolo })}` : ''}
                  </span>
                  <span className="block text-xs text-testo-3">
                    {invito.nomeCreatore ? `${t('from {nome}', { nome: invito.nomeCreatore })} · ` : ''}
                    {t('expires on {data}', { data: new Date(invito.scade * 1000).toLocaleDateString(codice) })}
                  </span>
                </span>
                <button
                  title={t('Cancel this invite')}
                  aria-label={t('Cancel this invite')}
                  className="shrink-0 text-testo-3 hover:text-male"
                  onClick={() =>
                    void api
                      .eliminaInvitoSpazio(spazio.id, invito.id)
                      .then(carica)
                      .catch((e) => setErrore((e as Error).message))
                  }
                >
                  <Cestino className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Sezione>
    </>
  )
}
