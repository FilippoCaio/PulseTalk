import { useState } from 'react'
import type { Api, Membro } from '../../lib/api'
import type { Spazio, Utente } from '@shared/tipi'
import { puo } from '@shared/permessi'
import {
  Avviso,
  Bottone,
  Campo,
  classiInput,
  Conferma,
  Interruttore,
  Sezione,
  Tendina
} from '../../ui'
import { usaT } from '../../lib/usaLingua'

/**
 * Nome, icona, descrizione, regole e le preferenze del server.
 *
 * Un modulo solo con un unico "Salva" invece di dieci campi che si scrivono da
 * soli: qui dentro si scrive un testo lungo — le regole — e un salvataggio a
 * ogni tasto premuto vorrebbe dire una richiesta ogni lettera, piu' il rischio
 * di pubblicare mezza frase a chi sta leggendo in quel momento.
 */
export default function Panoramica({
  api,
  spazio,
  io,
  membri,
  ricarica,
  eliminaSpazio
}: {
  api: Api
  spazio: Spazio
  io: Utente
  membri: Membro[] | null
  ricarica: () => void
  eliminaSpazio: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const [nome, setNome] = useState(spazio.nome)
  const [icona, setIcona] = useState(spazio.icona ?? '')
  const [descrizione, setDescrizione] = useState(spazio.descrizione ?? '')
  const [regole, setRegole] = useState(spazio.regole ?? '')
  const [impostazioni, setImpostazioni] = useState(spazio.impostazioni)

  const [salvando, setSalvando] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [fatto, setFatto] = useState(false)
  const [confermaElimina, setConfermaElimina] = useState(false)
  const [passaggio, setPassaggio] = useState<number | null>(null)

  const sonoProprietario = spazio.proprietario === io.id
  const cambiato =
    nome !== spazio.nome ||
    icona !== (spazio.icona ?? '') ||
    descrizione !== (spazio.descrizione ?? '') ||
    regole !== (spazio.regole ?? '') ||
    JSON.stringify(impostazioni) !== JSON.stringify(spazio.impostazioni)

  const salva = async (): Promise<void> => {
    setSalvando(true)
    setErrore(null)
    setFatto(false)
    try {
      await api.aggiornaSpazio(spazio.id, {
        nome: nome.trim() || spazio.nome,
        icona: icona.trim() || null,
        descrizione,
        regole,
        impostazioni
      })
      setFatto(true)
      ricarica()
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <Sezione titolo={t('Identity')} sotto={t('What this place is called, and what it is for.')}>
        <div className="flex gap-2">
          {/* Il campo dell'icona e' largo quanto un'emoji: cosi' si capisce da
              solo che li' non ci va una parola. */}
          <label className="shrink-0">
            <span className="mb-1.5 block text-xs font-medium tracking-wide text-testo-2 uppercase">
              {t('Icon')}
            </span>
            <input
              value={icona}
              onChange={(e) => setIcona(e.target.value)}
              placeholder="🏠"
              maxLength={8}
              aria-label={t('Server icon')}
              className="w-14 rounded-lg border border-bordo bg-fondo px-1 py-2 text-center text-lg"
            />
          </label>

          <div className="min-w-0 flex-1">
            <Campo etichetta={t('Name')}>
              <input
                className={classiInput}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                maxLength={60}
              />
            </Campo>
          </div>
        </div>

        <Campo
          etichetta={t('Description')}
          aiuto={t('A line or two. Whoever opens an invite sees it, before deciding whether to come in.')}
        >
          <textarea
            className={`${classiInput} min-h-16 resize-y`}
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            maxLength={1000}
          />
        </Campo>
      </Sezione>

      <Sezione
        titolo={t('Rules')}
        sotto={t('What can and cannot be done in here. Newcomers read them, and they stay available.')}
      >
        <textarea
          className={`${classiInput} min-h-40 resize-y font-[inherit]`}
          value={regole}
          onChange={(e) => setRegole(e.target.value)}
          maxLength={8000}
          placeholder={`${t('1. No shouting.')}\n${t('2. Links go in the right channel.')}`}
        />
      </Sezione>

      <Sezione titolo={t('Preferences')} sotto={t('Switches, not permissions: those live in the roles.')}>
        <Interruttore
          acceso={impostazioni.apertoATutti}
          cambia={(v) => setImpostazioni({ ...impostazioni, apertoATutti: v })}
          titolo={t('Open to anyone with an account')}
          sotto={t('On, whoever signs up on this server comes in here by themselves. Off, you only get in with an invite — and whoever is already here stays.')}
        />

        <Interruttore
          acceso={impostazioni.invitiAperti}
          cambia={(v) => setImpostazioni({ ...impostazioni, invitiAperti: v })}
          titolo={t('Members can invite')}
          sotto={t('Off, invites are made only by whoever administers. The «Create invites» permission is needed either way: this switch narrows it, it does not replace it.')}
        />

        <Interruttore
          acceso={impostazioni.invitiUsoSingolo}
          cambia={(v) => setImpostazioni({ ...impostazioni, invitiUsoSingolo: v })}
          titolo={t('Member invites work once only')}
          sotto={t('One code for one person. Admins can still make multi-use ones.')}
          disabilitato={!impostazioni.invitiAperti}
        />

        <Campo
          etichetta={t('How long member invites last')}
          aiuto={t('Admins pick the duration each time; for everyone else it is this one.')}
        >
          <Tendina
            className={classiInput}
            valore={impostazioni.invitiGiorni}
            cambia={(v) =>
              setImpostazioni({ ...impostazioni, invitiGiorni: Number(v) })
            }
          >
            {[1, 3, 7, 14, 30].map((g) => (
              <option key={g} value={g}>
                {g === 1 ? t('One day') : t('{quanti} days', { quanti: g })}
              </option>
            ))}
          </Tendina>
        </Campo>

        <Interruttore
          acceso={impostazioni.eventiAperti}
          cambia={(v) => setImpostazioni({ ...impostazioni, eventiAperti: v })}
          titolo={t('Anyone with the permission can create events on their own')}
          sotto={t('Off, only whoever manages events can create them.')}
        />

        <Campo
          etichetta={t('Default notifications')}
          aiuto={t('What whoever joins gets before choosing anything. Everyone can change it from the menu next to the server name.')}
        >
          <Tendina
            className={classiInput}
            valore={impostazioni.notifichePredefinite}
            cambia={(v) =>
              setImpostazioni({
                ...impostazioni,
                notifichePredefinite: v as typeof impostazioni.notifichePredefinite
              })
            }
          >
            <option value="tutto">{t('All messages')}</option>
            <option value="menzioni">{t('Only when I am mentioned')}</option>
            <option value="niente">{t('Nothing')}</option>
          </Tendina>
        </Campo>
      </Sezione>

      <div className="flex items-center gap-3">
        <Bottone tono="vivo" disabled={!cambiato || salvando} onClick={() => void salva()}>
          {salvando ? t('Saving…') : t('Save')}
        </Bottone>
        {fatto && !cambiato && <span className="text-xs text-ok">{t('Saved.')}</span>}
        {errore && <span className="text-xs text-male">{t(errore)}</span>}
      </div>

      {sonoProprietario && (
        <Sezione
          titolo={t('Ownership')}
          sotto={t('The owner is the only one no permission can stop. There is always exactly one.')}
        >
          <Campo
            etichetta={t('Hand over ownership')}
            aiuto={t('Whoever receives it becomes Admin and cannot be kicked. You stay Admin, but from then on the permissions can stop you like everyone else.')}
          >
            <div className="flex gap-2">
              <Tendina
                className={classiInput}
                valore={passaggio ?? ''}
                cambia={(v) => setPassaggio(v ? Number(v) : null)}
              >
                <option value="">{t('Pick a person…')}</option>
                {(membri ?? [])
                  .filter((m) => m.id !== io.id && m.amico)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
              </Tendina>
              <Bottone
                tono="normale"
                disabled={!passaggio}
                onClick={() => {
                  if (!passaggio) return
                  void api
                    .aggiornaSpazio(spazio.id, { proprietario: passaggio })
                    .then(() => {
                      setPassaggio(null)
                      ricarica()
                    })
                    .catch((e) => setErrore((e as Error).message))
                }}
              >
                {t('Hand over')}
              </Bottone>
            </div>
            {(membri ?? []).filter((m) => m.id !== io.id && m.amico).length === 0 && (
              <p className="mt-2 text-xs text-testo-3">
                {t('You can only hand ownership to a member who is also a friend of yours.')}
              </p>
            )}
          </Campo>
        </Sezione>
      )}

      {puo(spazio.permessiMiei, 'manageServer') && (
        <Sezione titolo={t('Danger zone')} sotto={t('There is no coming back from here.')}>
          <Avviso tono="attenzione">
            {t('Deleting the server erases channels, messages, attachments, roles and events. There is no bin: what goes, goes.'
            )}
          </Avviso>
          <Bottone tono="male" onClick={() => setConfermaElimina(true)}>
            {t('Delete this server')}
          </Bottone>
        </Sezione>
      )}

      {confermaElimina && (
        <Conferma
          titolo={t('Delete {nome}?', { nome: spazio.nome })}
          testo={
            <>
              {t('Every channel, every message and every attachment goes. The people inside will find it gone from their left bar, with no warning.'
              )}
            </>
          }
          azione={t('Delete')}
          tono="male"
          conferma={() => {
            setConfermaElimina(false)
            eliminaSpazio()
          }}
          chiudi={() => setConfermaElimina(false)}
        />
      )}
    </>
  )
}
