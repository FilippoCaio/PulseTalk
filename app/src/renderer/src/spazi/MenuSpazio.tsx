import { useEffect, useRef, useState } from 'react'
import type { Impostazioni, Spazio } from '@shared/tipi'
import { PERMESSI_DI_GESTIONE, puo, puoQualcosa } from '@shared/permessi'
import {
  Calendario,
  Campanella,
  CampanellaSpenta,
  Catena,
  Chevron,
  Esci,
  Ingranaggio,
  Letto,
  Piu
} from '../icone'
import { frase, usaT } from '../lib/usaLingua'
import { Didascalia } from '../ui'

/**
 * Il menu accanto al nome del server.
 *
 * C'e' per tutti, e mostra cose diverse a persone diverse. Non e' una tendina
 * "da amministratore" che gli altri non vedono: le voci di tutti — silenzia,
 * segna come letto, abbandona — sono le stesse che servono a chi in quel server
 * e' solo di passaggio, e nasconderle a chi non amministra vorrebbe dire non
 * avere nessun posto in cui metterle.
 *
 * Cio' che compare dipende dai permessi risolti dal server e arrivati insieme
 * allo spazio. Nascondere un pulsante e' cortesia: chi lo premesse lo stesso —
 * con un client modificato, o con una fetch scritta a mano — troverebbe
 * comunque un 403 dall'altra parte.
 */

/** Le durate del silenzio, in minuti. Null: finche' non lo riattivo. */
const DURATE: { minuti: number | null; testo: string }[] = [
  { minuti: 15, testo: frase('For 15 minutes') },
  { minuti: 60, testo: frase('For an hour') },
  { minuti: 180, testo: frase('For 3 hours') },
  { minuti: 480, testo: frase('For 8 hours') },
  { minuti: 1440, testo: frase('For 24 hours') },
  { minuti: null, testo: frase('Until I turn it back on') }
]

export default function MenuSpazio({
  spazio,
  impostazioni,
  silenzia,
  riattiva,
  apriImpostazioniSpazio,
  apriInviti,
  apriEventi,
  creaEvento,
  segnaLetto,
  abbandona,
  chiudi
}: {
  spazio: Spazio
  impostazioni: Impostazioni
  silenzia: (minuti: number | null) => void
  riattiva: () => void
  apriImpostazioniSpazio: (sezione?: string) => void
  apriInviti: () => void
  apriEventi: () => void
  creaEvento: () => void
  segnaLetto: () => void
  abbandona: () => void
  chiudi: () => void
}): React.JSX.Element {
  const { t, codice } = usaT()
  const [sottoMenu, setSottoMenu] = useState<'silenzia' | null>(null)
  const riquadro = useRef<HTMLDivElement | null>(null)

  // Escape e clic fuori: sono i due gesti con cui si chiude un menu senza
  // pensarci. Il listener e' in fase di cattura per arrivare prima di chi sta
  // sotto — altrimenti il primo clic fuori aprirebbe anche quello che c'e' li'.
  useEffect(() => {
    const tasto = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        chiudi()
      }
    }
    const fuori = (e: MouseEvent): void => {
      const bersaglio = e.target
      if (!riquadro.current || !(bersaglio instanceof Node)) return
      if (riquadro.current.contains(bersaglio)) return

      // Il pulsante col nome del server e' parte del menu anche se, nel DOM,
      // ne e' un fratello. Se lo trattassimo come un clic esterno, il
      // `mousedown` chiuderebbe il menu e il successivo `click` lo riaprirebbe
      // subito: sembrerebbe impossibile richiuderlo dallo stesso pulsante.
      if (bersaglio instanceof Element && bersaglio.closest('[data-menu-spazio-trigger]')) return

      chiudi()
    }
    document.addEventListener('keydown', tasto, true)
    document.addEventListener('mousedown', fuori, true)
    return () => {
      document.removeEventListener('keydown', tasto, true)
      document.removeEventListener('mousedown', fuori, true)
    }
  }, [chiudi])

  const permessi = spazio.permessiMiei
  const amministra = puoQualcosa(permessi, PERMESSI_DI_GESTIONE)
  const puoInvitare =
    puo(permessi, 'createInvites') &&
    (spazio.impostazioni.invitiAperti || puo(permessi, 'manageServer'))

  const silenziato = (impostazioni.spaziSilenziati ?? []).find((s) => s.spazio === spazio.id)
  const ancoraSilenziato = !!silenziato && (silenziato.fino === null || silenziato.fino > Date.now())

  return (
    // Rientrato dai bordi della colonna e con un'imbottitura tutto intorno, come
    // le altre tendine. Largo quanto la colonna, il suo bordo correva sopra a
    // quello di lei, e le voci accese arrivavano dritte fin contro gli angoli
    // tondi: un rettangolo tagliato in un riquadro che tondo lo e' tutto.
    <div
      ref={riquadro}
      className="menu-comparsa absolute top-full right-1.5 left-1.5 z-30 mt-1.5 rounded-xl border border-bordo bg-fondo-2 p-1.5 shadow-xl shadow-black/50"
      role="menu"
    >
      {/* -- Per tutti ------------------------------------------------- */}

      {ancoraSilenziato ? (
        <Voce
          icona={<Campanella className="h-4 w-4" />}
          testo={t('Unmute notifications')}
          sotto={
            silenziato?.fino
              ? t('Muted until {ora}', {
                  ora: new Date(silenziato.fino).toLocaleTimeString(codice, { hour: '2-digit', minute: '2-digit' })
                })
              : t('Muted until you turn it back on')
          }
          premi={() => {
            riattiva()
            chiudi()
          }}
        />
      ) : (
        <>
          <Voce
            icona={<CampanellaSpenta className="h-4 w-4" />}
            testo={t('Mute notifications')}
            freccia
            aperto={sottoMenu === 'silenzia'}
            premi={() => setSottoMenu((quale) => (quale === 'silenzia' ? null : 'silenzia'))}
          />
          {sottoMenu === 'silenzia' && (
            // La riga a sinistra cade sotto al centro della campanella: dice da
            // quale voce vengono queste senza chiuderle in una fascia.
            <div className="my-1 ml-4 border-l border-bordo pl-2">
              {DURATE.map((durata) => (
                <button
                  key={durata.testo}
                  role="menuitem"
                  onClick={() => {
                    silenzia(durata.minuti)
                    chiudi()
                  }}
                  className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
                >
                  {t(durata.testo)}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {puoInvitare && (
        <Voce
          icona={<Catena className="h-4 w-4" />}
          testo={t('Invite people')}
          premi={() => {
            apriInviti()
            chiudi()
          }}
        />
      )}

      <Voce
        icona={<Letto className="h-4 w-4" />}
        testo={t('Mark as already read')}
        premi={() => {
          segnaLetto()
          chiudi()
        }}
      />

      <Voce
        icona={<Calendario className="h-4 w-4" />}
        testo={t('Events')}
        premi={() => {
          apriEventi()
          chiudi()
        }}
      />

      {puo(permessi, 'createEvents') && (
        <Voce
          icona={<Piu className="h-4 w-4" />}
          testo={t('Create an event')}
          premi={() => {
            creaEvento()
            chiudi()
          }}
        />
      )}

      {/* -- Per chi amministra ----------------------------------------- */}

      {amministra && (
        <>
          <Separatore />
          <Voce
            icona={<Ingranaggio className="h-4 w-4" />}
            testo={t('Server settings')}
            premi={() => {
              apriImpostazioniSpazio()
              chiudi()
            }}
          />
        </>
      )}

      {/* -- L'uscita ---------------------------------------------------- */}

      <Separatore />
      <Voce
        icona={<Esci className="h-4 w-4" />}
        testo={t('Leave the server')}
        tono="male"
        premi={() => {
          abbandona()
          chiudi()
        }}
      />
    </div>
  )
}

function Separatore(): React.JSX.Element {
  return <div className="mx-2 my-1.5 h-px bg-bordo" />
}

function Voce({
  icona,
  testo,
  sotto,
  tono = 'normale',
  freccia = false,
  aperto = false,
  premi
}: {
  icona: React.ReactNode
  testo: string
  sotto?: string
  tono?: 'normale' | 'male'
  freccia?: boolean
  aperto?: boolean
  premi: () => void
}): React.JSX.Element {
  return (
    <button
      role="menuitem"
      onClick={premi}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors ${
        tono === 'male'
          ? 'text-male hover:bg-male/10'
          : 'text-testo-2 hover:bg-fondo-3 hover:text-testo'
      }`}
    >
      <span className="shrink-0">{icona}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{testo}</span>
        {sotto && <Didascalia className="block truncate">{sotto}</Didascalia>}
      </span>
      {freccia && (
        <Chevron className={`h-3.5 w-3.5 shrink-0 transition-transform ${aperto ? '' : '-rotate-90'}`} />
      )}
    </button>
  )
}
