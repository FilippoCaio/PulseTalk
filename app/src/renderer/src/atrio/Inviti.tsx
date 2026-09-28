import { useEffect, useState } from 'react'
import type { Utente } from '@shared/tipi'
import type { Api, InvitoAperto } from '../lib/api'
import { Avviso, Bottone, Campo, classiInput, Sezione, Tendina } from '../ui'
import { frase, usaT } from '../lib/usaLingua'

/**
 * Per quanto vale il codice, dalla piu' lunga in giu'.
 *
 * "A vita" sta in cima perche' e' la scelta che si fa apposta: l'invito di
 * casa, quello che si passa a chi arriva senza doverlo rifare ogni mese. Zero
 * giorni e' il modo in cui il server la scrive — la stessa convenzione degli
 * usi senza limite — e non vuol dire una porta senza serratura: gli usi hanno
 * comunque un tetto, e l'elenco qui sotto lo annulla quando ha fatto il suo.
 *
 * Un elenco e non piu' una casella dove scrivere il numero: chi crea un invito
 * sta scegliendo fra "per stasera" e "per sempre", non calibrando ventuno
 * giorni. Le durate che servivano davvero erano queste.
 */
const DURATE: { giorni: number; nome: string }[] = [
  { giorni: 0, nome: frase('Never expires') },
  { giorni: 1, nome: frase('One day') },
  { giorni: 3, nome: frase('Three days') },
  { giorni: 7, nome: frase('One week') },
  { giorni: 14, nome: frase('Two weeks') },
  { giorni: 30, nome: frase('One month') },
  { giorni: 90, nome: frase('Three months') },
  { giorni: 180, nome: frase('Six months') },
  { giorni: 365, nome: frase('One year') }
]

/**
 * Il nome del ruolo com'e' scritto nell'elenco degli inviti.
 *
 * Il server manda 'ospite', 'membro', 'admin', e prima si stampavano cosi'
 * com'erano: parole italiane arrivate da un'altra parte, che nessun pacchetto
 * poteva coprire perche' non comparivano in nessun sorgente.
 */
const RUOLO: Record<string, string> = {
  ospite: frase('guest'),
  membro: frase('member'),
  admin: frase('admin')
}

/**
 * Far entrare qualcuno, da qui invece che da SSH.
 *
 * Il codice si vede **una volta sola**, esattamente come dalla riga di
 * comando: il server ne conserva l'impronta, non il valore. Non e' una
 * scomodita' da aggirare, e' il motivo per cui una copia rubata del database
 * non apre nessuna porta. Per questo appena creato viene mostrato in grande
 * con un pulsante per copiarlo, e l'elenco qui sotto mostra che *esiste* un
 * invito ma non puo' ripescarlo.
 *
 * Vive dentro alle impostazioni del server e non in una finestra sua. Chi
 * crea un invito sta amministrando l'istanza — decide chi ci entra e con quali
 * poteri — ed e' la stessa materia delle chiavi dei servizi, non un accessorio
 * del proprio account. Sotto "Account" ci era finito perche' li' c'era spazio.
 */
export function ContenutoInviti({
  api,
  /** L'indirizzo pubblico: serve a comporre il link pronto da mandare. */
  server
}: {
  api: Api
  server: string
}): React.JSX.Element {
  const [ruolo, setRuolo] = useState<Utente['ruolo']>('membro')
  const [giorni, setGiorni] = useState(14)
  const [usi, setUsi] = useState(1)

  const [nato, setNato] = useState<{ codice: string; usi: number } | null>(null)
  const [aperti, setAperti] = useState<InvitoAperto[] | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [inCorso, setInCorso] = useState(false)
  const [copiato, setCopiato] = useState<string | null>(null)
  const { t, codice: lingua } = usaT()

  const carica = (): void => {
    void api
      .inviti()
      .then(({ inviti }) => setAperti(inviti))
      .catch((e) => setErrore((e as Error).message))
  }

  useEffect(carica, [api])

  const crea = async (): Promise<void> => {
    setErrore(null)
    setInCorso(true)
    try {
      const esito = await api.creaInvito({ ruolo, giorni, usi })
      setNato({ codice: esito.codice, usi: esito.usi })
      carica()
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  const link = nato ? `${server}/?invito=${encodeURIComponent(nato.codice)}` : ''

  const copia = async (testo: string, cosa: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(testo)
      setCopiato(cosa)
      setTimeout(() => setCopiato(null), 2000)
    } catch {
      setErrore(
        t('The system would not let me write to the clipboard: select it and copy it by hand.')
      )
    }
  }

  // La data si scrive nella lingua accesa, non in italiano: «5 marzo» e
  // «5 March» sono la stessa data detta a due persone diverse. Il parametro
  // si chiamava `t`, che adesso e' il nome della traduzione.
  const quando = (istante: number): string =>
    new Date(istante * 1000).toLocaleDateString(lingua, { day: 'numeric', month: 'long' })

  return (
    <>
      <Sezione
        titolo={t('An invite key')}
        sotto={t('Whoever holds one gets into this server and picks their own username and password. Without one, nobody gets in.'
        )}
      >
        {nato ? (
          <div className="space-y-4">
            <Avviso tono="neutro">
              {/* Due frasi intere, non una spezzata in tre attorno al grassetto:
                  «Questo codice si vede» da solo non e' una frase che qualcuno
                  possa tradurre, perche' non si sa cosa gli venga dopo. Il
                  grassetto si prende la prima per intero. */}
              <strong>{t('You can see this code now and never again.')}</strong>{' '}
              {t('The server only keeps its fingerprint: if you lose it, make another one.')}
            </Avviso>

            <div className="rounded-lg border border-vivo/40 bg-vivo/5 p-4 text-center">
              <p className="numeri text-lg font-medium break-all select-all">{nato.codice}</p>
              <p className="mt-1 text-xs text-testo-3">
                {nato.usi === 1
                  ? t('for one person')
                  : t('for {quante} people', { quante: nato.usi })}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Bottone tono="vivo" onClick={() => void copia(nato.codice, 'codice')}>
                {copiato === 'codice' ? t('copied') : t('Copy the code')}
              </Bottone>
              <Bottone onClick={() => void copia(link, 'link')}>
                {copiato === 'link' ? t('copied') : t('Copy the ready-made link')}
              </Bottone>
            </div>

            <p className="text-xs leading-relaxed text-testo-3">
              {t('The link opens PulseTalk in the browser with the code already filled in: whoever gets it only has to pick a username and password. The bare code is for people who have the app installed.'
              )}
            </p>

            <Bottone tono="fantasma" onClick={() => setNato(null)}>
              {t('Make another one')}
            </Bottone>
          </div>
        ) : (
          <div className="space-y-4">
            <Campo etichetta={t('What they will be able to do')}>
              <Tendina
                className={classiInput}
                valore={ruolo}
                cambia={(v) => setRuolo(v as Utente['ruolo'])}
              >
                <option value="ospite">{t('Guest — comes in and listens, does not broadcast')}</option>
                <option value="membro">{t('Member — voice, camera and screen')}</option>
                <option value="admin">{t('Admin — creates rooms, moderates, invites')}</option>
              </Tendina>
            </Campo>

            <div className="grid grid-cols-2 gap-3">
              <Campo etichetta={t('For how many people')}>
                <input
                  type="number"
                  className={classiInput}
                  min={1}
                  max={50}
                  value={usi}
                  onChange={(e) => setUsi(Math.max(1, Number(e.target.value) || 1))}
                />
              </Campo>
              <Campo etichetta={t('Valid for')}>
                <Tendina
                  className={classiInput}
                  valore={giorni}
                  cambia={(v) => setGiorni(Number(v))}
                >
                  {DURATE.map((d) => (
                    <option key={d.giorni} value={d.giorni}>
                      {t(d.nome)}
                    </option>
                  ))}
                </Tendina>
              </Campo>
            </div>

            {giorni === 0 && (
              <Avviso tono="attenzione">
                {t('A code with no expiry stays good until it runs out of uses or until you cancel it: once it is out there, it is out there for good. The list below is where you close it when it has done its job.'
                )}
              </Avviso>
            )}

            {usi > 1 && (
              <Avviso tono="attenzione">
                {/* Due frasi intere e non una con un pezzo appiccicato: «o scade»
                    e' una subordinata, e in un'altra lingua puo' cadere altrove
                    nel periodo. Chi traduce deve avere la frase davanti tutta. */}
                {giorni === 0
                  ? t('A code for several people lets in anyone who holds it, until it runs out. Forwarded into a group chat, the group comes in.'
                    )
                  : t('A code for several people lets in anyone who holds it, until it runs out or expires. Forwarded into a group chat, the group comes in.'
                    )}
              </Avviso>
            )}

            {errore && <Avviso>{t(errore)}</Avviso>}

            <Bottone tono="vivo" disabled={inCorso} onClick={() => void crea()}>
              {inCorso ? t('one moment…') : t('Create the code')}
            </Bottone>
          </div>
        )}
      </Sezione>

      {/* -- Quelli ancora aperti ------------------------------------------- */}
      {aperti && aperti.length > 0 && (
        <Sezione
          titolo={t('Invites still valid')}
          sotto={t('The code is not shown: the server does not have it. Cancelling one makes it useless straight away, even for someone who already received it.'
          )}
        >
          <div className="space-y-1.5">
            {aperti.map((invito) => (
              <div
                key={invito.id}
                className="flex items-center gap-3 rounded-lg border border-bordo bg-fondo px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">
                  {t(RUOLO[invito.ruolo] ?? invito.ruolo)}
                  <span className="numeri text-testo-3">
                    {' · '}
                    {t('{usati}/{massimo} used', { usati: invito.usi, massimo: invito.usiMax })}
                    {' · '}
                    {invito.scade === 0
                      ? t('never expires')
                      : t('expires on {quando}', { quando: quando(invito.scade) })}
                  </span>
                </span>
                <button
                  className="shrink-0 text-xs text-male hover:underline"
                  onClick={() => {
                    void api
                      .eliminaInvito(invito.id)
                      .then(carica)
                      .catch((e) => setErrore((e as Error).message))
                  }}
                >
                  {t('cancel')}
                </button>
              </div>
            ))}
          </div>
        </Sezione>
      )}
    </>
  )
}
