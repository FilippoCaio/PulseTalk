import { useEffect, useState } from 'react'
import type { Conversazione, Profilo } from '@shared/tipi'
import type { Api } from '../lib/api'
import { coloreDi, inizialiDi } from '../lib/avatar'
import { PallinoStato } from '../PopupProfilo'
import { Pastiglia, classiInput } from '../ui'
import { Piu, Utenti } from '../icone'
import { usaT } from '../lib/usaLingua'

/**
 * L'elenco delle conversazioni, al posto della colonna dei canali.
 *
 * In ordine di ultimo messaggio, non di quando la conversazione e' nata: la
 * domanda vera aprendo questa colonna e' "con chi stavo parlando", non "chi ho
 * conosciuto per primo".
 *
 * Quelle senza nemmeno un messaggio restano in fondo invece di sparire: una
 * conversazione appena aperta e ancora vuota deve restare visibile, o si
 * perderebbe proprio nel momento in cui si sta per scrivere.
 */
export default function ColonnaDiretti({
  api,
  conversazioni,
  apertaId,
  scegli,
  apriAmici,
  quandoApre
}: {
  api: Api
  conversazioni: Conversazione[]
  apertaId: number | null
  scegli: (conversazione: Conversazione) => void
  apriAmici: () => void
  /** Apre (o riapre) la conversazione con questa persona. */
  quandoApre: (utente: number) => void
}): React.JSX.Element {
  const [cercando, setCercando] = useState(false)
  const [filtro, setFiltro] = useState('')
  const [amici, setAmici] = useState<(Profilo & { stato?: string })[] | null>(null)
  const { t } = usaT()

  /**
   * Gli amici, e non tutti quelli che hanno un account qui.
   *
   * `api.utenti()` restituisce il registro intero del server, e con quello il
   * `+` era un elenco di sconosciuti: su un server con cento iscritti,
   * scrivere alla persona giusta voleva dire riconoscerne il nome fra cento
   * che non si conoscono, e chiunque poteva aprire una conversazione con
   * chiunque senza esserselo detto prima. L'amicizia e' il permesso che
   * qualcuno ha gia' dato, ed e' quello il filtro giusto.
   *
   * Si ricarica a ogni apertura invece di una volta sola: un amico accettato
   * mentre la colonna era li' aperta deve comparire, e l'elenco e' corto.
   */
  useEffect(() => {
    if (!cercando) return
    let vivo = true
    void api
      .amici()
      .then((r) => vivo && setAmici(r.amici))
      .catch(() => vivo && setAmici([]))
    return () => {
      vivo = false
    }
  }, [api, cercando])

  const gia = new Set(conversazioni.map((c) => c.con.id))
  const trovati = (amici ?? []).filter(
    (u) =>
      !gia.has(u.id) &&
      (!filtro.trim() ||
        `${u.nome} ${u.utente ?? ''}`.toLowerCase().includes(filtro.trim().toLowerCase()))
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-bordo px-4 py-3">
        <h2 className="min-w-0 truncate font-medium">{t('Direct messages')}</h2>
        <button
          onClick={() => setCercando((v) => !v)}
          title={t('Write to a friend')}
          aria-label={t('Write to a friend')}
          className="shrink-0 text-testo-3 hover:text-testo"
        >
          <Piu className="h-4 w-4" />
        </button>
      </header>

      {cercando && (
        <div className="space-y-1 border-b border-bordo p-2">
          <input
            className={classiInput}
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder={t('Search your friends')}
            autoFocus
          />
          <div className="max-h-56 overflow-y-auto">
            {amici === null ? (
              <p className="respiro px-2 py-2 text-xs text-testo-3">{t('loading…')}</p>
            ) : trovati.length === 0 ? (
              <p className="px-2 py-2 text-xs text-testo-3">
                {amici.length === 0
                  ? t('You have no friends yet: you write to people who have accepted you.')
                  : t('You already have a conversation open with every one of your friends.')}
              </p>
            ) : (
              trovati.map((u) => (
                <button
                  key={u.id}
                  onClick={() => {
                    quandoApre(u.id)
                    setCercando(false)
                    setFiltro('')
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-testo-2 hover:bg-fondo-3 hover:text-testo"
                >
                  <Faccia id={u.id} nome={u.nome} avatar={u.avatar} />
                  <span className="min-w-0 flex-1 truncate">{u.nome}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {conversazioni.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
            <Utenti className="h-6 w-6 text-testo-3" />
            <p className="text-sm text-testo-2">{t('No conversations.')}</p>
            <p className="text-xs text-testo-3">{t('The + above is how you write to your friends.')}</p>
            <button className="text-xs text-vivo underline" onClick={apriAmici}>
              {t('See your friends')}
            </button>
          </div>
        ) : (
          conversazioni.map((c) => (
            <button
              key={c.id}
              onClick={() => scegli(c)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                c.id === apertaId ? 'bg-fondo-3 text-testo' : 'text-testo-2 hover:bg-fondo-3/60'
              }`}
            >
              <span className="relative shrink-0">
                <Faccia id={c.con.id} nome={c.con.nome} avatar={c.con.avatar} grande />
                <PallinoStato stato={c.con.stato ?? 'offline'} className="h-3 w-3" fondo="var(--color-fondo-2)" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{c.con.nome}</span>
                {c.ultimo && (
                  <span className="block truncate text-xs text-testo-3">
                    {c.ultimo.eliminato
                      ? t('message removed')
                      : c.ultimo.testo || t('attachment')}
                  </span>
                )}
              </span>

              {c.nonLetti > 0 && (
                <Pastiglia className="shrink-0 px-1.5 py-0.5">
                  {c.nonLetti > 99 ? '99+' : c.nonLetti}
                </Pastiglia>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  )
}

function Faccia({
  id,
  nome,
  avatar,
  grande = false
}: {
  id: number
  nome: string
  avatar: string | null
  grande?: boolean
}): React.JSX.Element {
  const misura = grande ? 'h-8 w-8 text-xs' : 'h-6 w-6 text-[calc(10px*var(--pt-testo-scala))]'
  return avatar ? (
    <img src={avatar} alt="" className={`${misura} rounded-full object-cover`} />
  ) : (
    <span
      className={`${misura} flex items-center justify-center rounded-full font-semibold text-black/75`}
      style={{ background: coloreDi(`u${id}`) }}
    >
      {inizialiDi(nome)}
    </span>
  )
}
