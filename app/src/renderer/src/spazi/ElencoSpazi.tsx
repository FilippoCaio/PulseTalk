import { useState } from 'react'
import type { CartellaSpazi, Spazio } from '@shared/tipi'
import { coloreDi, inizialiDi } from '../lib/avatar'
import { disponi } from '../lib/cartelleSpazi'
import { usaT } from '../lib/usaLingua'
import { Bottone, Campo, classiInput } from '../ui'
import { Chiudi, Piu } from '../icone'

/**
 * Gli spazi in colonna, a tutta pagina. Solo telefono.
 *
 * Sul telefono la fila orizzontale della barra in alto restava larga quello
 * che avanzava dopo ritratto, amici, diretti e impostazioni: un centinaio di
 * pixel, cioe' due icone e mezza, e il resto andava cercato scorrendo di lato
 * senza vedere i nomi. Qui ogni spazio ha una riga intera, con il nome scritto.
 *
 * Questo pannello non decide niente da solo: sceglie (`scegli`) o si chiude
 * (`chiudi`), e cosa vuol dire tornare indietro lo sa `App` — che si e'
 * annotata dov'eravamo prima di aprirlo, e ci torna se non si sceglie un
 * canale.
 *
 * Le cartelle qui sono sempre aperte: sono un modo di raggruppare le icone in
 * una fila che non basta mai, e in una colonna che scorre non c'e' niente da
 * risparmiare. Diventano un'intestazione col loro colore e basta.
 */
export default function ElencoSpazi({
  spazi,
  cartelle,
  aperto,
  inVoce,
  scegli,
  crea,
  chiudi
}: {
  spazi: Spazio[]
  cartelle: CartellaSpazi[]
  /** Lo spazio aperto adesso, se si sta guardando uno spazio. */
  aperto: number | null
  /** Il canale vocale in cui si sta parlando, se c'e'. */
  inVoce: number | null
  scegli: (id: number) => void
  crea: (nome: string) => Promise<void>
  chiudi: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const [creando, setCreando] = useState(false)
  const [nome, setNome] = useState('')
  const [inCorso, setInCorso] = useState(false)

  const elementi = disponi(spazi, cartelle)

  const conferma = async (): Promise<void> => {
    const pulito = nome.trim()
    if (!pulito || inCorso) return
    setInCorso(true)
    try {
      await crea(pulito)
      setNome('')
      setCreando(false)
    } finally {
      setInCorso(false)
    }
  }

  const riga = (spazio: Spazio): React.JSX.Element => {
    const attivo = spazio.id === aperto
    const daLeggere = spazio.canali.reduce((somma, c) => somma + c.nonLetti, 0)
    const vocale = spazio.canali.find((c) => c.id === inVoce && c.tipo === 'voce') ?? null
    return (
      <button
        key={spazio.id}
        type="button"
        onClick={() => scegli(spazio.id)}
        aria-current={attivo || undefined}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
          attivo ? 'bg-fondo-3 text-testo' : 'text-testo-2 active:bg-fondo-3 hover:bg-fondo-3/60'
        }`}
      >
        <span
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-base font-semibold"
          style={{ background: coloreDi(`s${spazio.id}`), color: 'var(--pt-fondo)' }}
        >
          {spazio.icona || inizialiDi(spazio.nome)}
          {vocale && (
            <span className="pointer-events-none absolute inset-0 rounded-[12px] border-2 border-ok" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate ${attivo ? 'font-semibold' : 'font-medium'}`}>
            {spazio.nome}
          </span>
          {vocale && (
            <span className="block truncate text-xs text-ok">
              {t('In the call · {canale}', { canale: vocale.nome })}
            </span>
          )}
        </span>
        {/* Sullo spazio aperto niente conto, come nella barra: quello lo si
            sta gia' guardando. */}
        {daLeggere > 0 && !attivo && (
          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-testo px-1.5 text-xs font-semibold text-fondo">
            {daLeggere > 99 ? '99+' : daLeggere}
          </span>
        )}
        {attivo && <span className="h-2 w-2 shrink-0 rounded-full bg-vivo" />}
      </button>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-fondo md:hidden"
      // Fuori da `#radice`, quindi gli inset del telefono li deve consumare
      // da se': senza, l'intestazione finirebbe sotto all'orologio.
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)'
      }}
      role="dialog"
      aria-label={t('Spaces')}
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-bordo bg-fondo-2 pr-2 pl-4">
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{t('Spaces')}</h2>
        <button
          type="button"
          onClick={chiudi}
          title={t('Close')}
          aria-label={t('Close')}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
        >
          <Chiudi className="h-5 w-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {elementi.map((elemento) =>
          elemento.tipo === 'spazio' ? (
            riga(elemento.spazio)
          ) : (
            <section key={elemento.cartella.id} className="pt-2">
              <h3 className="flex items-center gap-2 px-3 pb-1 text-xs font-semibold tracking-wide text-testo-3 uppercase">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: elemento.cartella.colore }}
                />
                <span className="truncate">{elemento.cartella.nome || t('Folder')}</span>
              </h3>
              <div
                className="ml-3 space-y-1 border-l-2 pl-1"
                style={{
                  borderColor: `color-mix(in srgb, ${elemento.cartella.colore} 60%, transparent)`
                }}
              >
                {elemento.spazi.map((spazio) => riga(spazio))}
              </div>
            </section>
          )
        )}

        {spazi.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-testo-3">{t('No spaces yet.')}</p>
        )}

        <div className="pt-2">
          {creando ? (
            <div className="space-y-3 rounded-xl border border-bordo bg-fondo-2 p-3">
              <Campo etichetta={t('Name')}>
                <input
                  className={classiInput}
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void conferma()}
                  placeholder={t('Music')}
                  autoFocus
                />
              </Campo>
              <div className="flex gap-2">
                <Bottone tono="vivo" disabled={inCorso || !nome.trim()} onClick={() => void conferma()}>
                  {t('Create')}
                </Bottone>
                <Bottone tono="fantasma" onClick={() => setCreando(false)}>
                  {t('Cancel')}
                </Bottone>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreando(true)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-testo-3 transition-colors hover:bg-fondo-3/60 hover:text-testo active:bg-fondo-3"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border-2 border-dashed border-bordo">
                <Piu />
              </span>
              <span className="font-medium">{t('New space')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
