import { useEffect, useRef, useState } from 'react'
import type { StatoUtente, Utente } from '@shared/tipi'
import { coloreDi, inizialiDi } from './lib/avatar'
import { Giu, Persona, Utenti } from './icone'
import { frase, usaT } from './lib/usaLingua'
import { Didascalia } from './ui'

/**
 * Il colore del pallino di stato, e come si chiama a parole.
 *
 * Due di questi cinque non si scelgono e stanno qui solo per essere disegnati:
 * `offline` e' cio' che gli altri vedono al posto di `invisibile` o di chi ha
 * chiuso l'applicazione, e `inattivo` lo decide il microfono dopo dieci minuti
 * di silenzio (vedi lib/usaInattivita.ts). Sceglierlo a mano non aveva senso —
 * dire "non sono davanti allo schermo" premendo un pulsante e' una
 * contraddizione — ed era anche una bugia comoda: restava li' anche mentre si
 * parlava.
 */
export const STATI: Record<StatoUtente, { nome: string; sotto?: string; colore: string }> = {
  online: { nome: frase('Online'), colore: 'var(--color-ok)' },
  inattivo: {
    nome: frase('Idle'),
    sotto: frase('Ten minutes without speaking. The app sets it on its own.'),
    colore: 'var(--color-attenzione)'
  },
  occupato: {
    nome: frase('Do not disturb'),
    sotto: frase('Notifications stay quiet.'),
    colore: 'var(--color-male)'
  },
  invisibile: {
    nome: frase('Invisible'),
    sotto: frase('Everyone sees you as offline, but you see and hear everything.'),
    colore: 'var(--color-testo-3)'
  },
  offline: { nome: frase('Offline'), colore: 'var(--color-testo-3)' }
}

/** I tre che si possono scegliere. Gli altri due li mette l'applicazione. */
const SCEGLIBILI: StatoUtente[] = ['online', 'occupato', 'invisibile']

/**
 * Per quanto tempo, e le stesse voci che offre Discord.
 *
 * Non e' imitazione per pigrizia: sono i tagli che corrispondono a cose vere —
 * una riunione, un pomeriggio, una giornata, un fine settimana lungo — e
 * chiunque arrivi qui da un'altra applicazione le riconosce senza leggerle.
 *
 * `null` e' «per sempre», che vuol dire finche' non lo si cambia: e' cio' che
 * si e' sempre fatto, e resta la prima voce da premere per chi non vuole
 * pensarci.
 */
export const DURATE: { minuti: number | null; nome: string }[] = [
  { minuti: null, nome: frase('Forever') },
  { minuti: 15, nome: frase('For 15 minutes') },
  { minuti: 60, nome: frase('For 1 hour') },
  { minuti: 8 * 60, nome: frase('For 8 hours') },
  { minuti: 24 * 60, nome: frase('For 24 hours') },
  { minuti: 3 * 24 * 60, nome: frase('For 3 days') }
]

/**
 * Gli stati a cui si puo' dare una scadenza.
 *
 * `online` no, e non e' una dimenticanza: e' il posto in cui si torna quando
 * un altro stato scade, e «online per un'ora, poi online» non vuol dire
 * niente. E' anche cio' che fa Discord, dove la freccetta del sottomenu sta
 * sugli altri tre e non sul primo.
 */
export const A_TEMPO = new Set<StatoUtente>(['occupato', 'invisibile'])

/** La `t` di `usaT`, per chi la riceve invece di prendersela da solo. */
export type Traduci = ReturnType<typeof usaT>['t']

/** Quanto manca, detto come lo direbbe una persona. */
/**
 * Quanto manca alla scadenza dello stato, gia' scritto.
 *
 * `t` arriva da fuori invece di essere preso qui dentro: `usaT` e' un hook, e
 * questa e' una funzione qualunque che due componenti diversi chiamano mentre
 * disegnano. Chiedendolo come argomento, chi la chiama e' per forza un
 * componente iscritto ai cambi di lingua — che e' esattamente la garanzia che
 * `usaT` esiste per dare.
 *
 * Singolare e plurale sono due frasi intere e non un pezzo scelto a parte:
 * ci sono lingue in cui a cambiare non e' solo il sostantivo.
 */
export function quantoManca(fino: number, t: Traduci): string {
  const minuti = Math.round((fino - Date.now()) / 60_000)
  if (minuti <= 0) return t('about to expire')
  if (minuti < 60) return t('{quanti} min left', { quanti: minuti })
  const ore = Math.round(minuti / 60)
  if (ore < 24) {
    return ore === 1 ? t('1 hour left') : t('{quante} hours left', { quante: ore })
  }
  const giorni = Math.round(ore / 24)
  return giorni === 1 ? t('1 day left') : t('{quanti} days left', { quanti: giorni })
}

/**
 * Il pallino di stato, da mettere sopra a un'icona.
 *
 * Ha un bordo del colore dello sfondo e non un margine: sovrapposto a una foto
 * chiara, un pallino senza stacco si confonde con l'immagine sotto.
 */
export function PallinoStato({
  stato,
  className = 'h-3.5 w-3.5',
  fondo = 'var(--pt-fondo-2)'
}: {
  stato: StatoUtente
  className?: string
  fondo?: string
}): React.JSX.Element {
  const { t } = usaT()
  return (
    <span
      title={t(STATI[stato].nome)}
      className={`absolute right-0 bottom-0 rounded-full ${className}`}
      style={{ background: STATI[stato].colore, boxShadow: `0 0 0 2.5px ${fondo}` }}
    />
  )
}

/**
 * Il pannello che si apre dall'icona in basso a sinistra.
 *
 * Prima quel pulsante portava dritto alle impostazioni, che e' un salto
 * sproporzionato: nove volte su dieci lo si preme per cambiare stato o per
 * guardarsi il nome, non per aprire un pannello a tutta pagina. Le
 * impostazioni restano, in fondo, come una voce fra le altre.
 */
export default function PopupProfilo({
  utente,
  cambiaStato,
  apriAmici,
  apriProfilo,
  chiudi
}: {
  utente: Utente
  /** `minuti` nullo vuol dire per sempre, cioe' finche' non lo si cambia. */
  cambiaStato: (stato: StatoUtente, minuti: number | null) => void
  apriAmici: () => void
  apriProfilo: () => void
  chiudi: () => void
}): React.JSX.Element {
  const scatola = useRef<HTMLDivElement>(null)
  // Quale riga ha il sottomenu aperto. Uno solo per volta: due elenchi di
  // durate aperti insieme sono due elenchi uguali che si coprono a vicenda.
  const [conDurate, setConDurate] = useState<StatoUtente | null>(null)
  const { t } = usaT()

  useEffect(() => {
    const tasto = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') chiudi()
    }
    const fuori = (e: MouseEvent): void => {
      const bersaglio = e.target
      if (scatola.current?.contains(bersaglio as Node)) return
      // Il ritratto nella barra e' parte di questo pannello anche se nel DOM
      // ne e' lontano: da li' lo si apre e da li' lo si richiude. Se contasse
      // come clic esterno, il `mousedown` chiuderebbe e il `click` subito dopo
      // riaprirebbe - un pannello che dal suo stesso pulsante non si chiude
      // mai. L'ultima parola al pulsante, che sa se sta aprendo o chiudendo.
      if (bersaglio instanceof Element && bersaglio.closest('[data-apre-profilo]')) return
      chiudi()
    }
    window.addEventListener('keydown', tasto)
    // In cattura: senza, il clic sul pulsante che ha aperto il pannello
    // arriverebbe prima qui e lo richiuderebbe subito dopo averlo aperto.
    window.addEventListener('mousedown', fuori, true)
    return () => {
      window.removeEventListener('keydown', tasto)
      window.removeEventListener('mousedown', fuori, true)
    }
  }, [chiudi])

  const stato = utente.stato ?? 'online'

  return (
    <div
      ref={scatola}
      // In alto a sinistra, sotto al proprio ritratto: e' li' che si e'
      // premuto, ed e' li' che si guarda mentre si sceglie. Stava in basso
      // finche' il ritratto stava in fondo alla colonna dei server; adesso
      // quella colonna e' una riga in cima, e un pannellino che compare
      // all'angolo opposto dello schermo rispetto al dito che l'ha chiamato e'
      // un pannellino che sembra comparso da solo.
      //
      // Combacia con la colonna dei canali che sta sotto: stesso angolo in
      // alto a sinistra, stessa larghezza. Sfalsato di qualche pixel - com'era
      // con `left-3`, `w-64` e 4.5rem - la colonna spuntava da sopra e da
      // sinistra, e due lastre quasi sovrapposte si leggono come un errore.
      // La riga degli spazi e' `h-16` e il guscio dei pannelli ha `p-2`: 18
      // unita' dall'alto, 2 da sinistra, e la colonna e' `w-60`. In unita' di
      // spaziatura e non in rem, cosi' seguono la densita' come la colonna.
      className="menu-comparsa absolute top-3 right-3 left-3 z-50 rounded-xl border border-bordo bg-fondo-2 p-3 shadow-xl shadow-black/50 sm:top-[calc(var(--spacing)*18)] sm:right-auto sm:left-2 sm:w-60"
    >
      <div className="flex items-center gap-3 pb-3">
        <span className="relative shrink-0">
          {utente.avatar ? (
            <img src={utente.avatar} alt="" className="h-12 w-12 rounded-full object-cover" />
          ) : (
            <span
              className="flex h-12 w-12 items-center justify-center rounded-full text-base font-semibold text-black/75"
              style={{ background: coloreDi(`u${utente.id}`) }}
            >
              {inizialiDi(utente.nome)}
            </span>
          )}
          <PallinoStato stato={stato} />
        </span>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-testo">{utente.nome}</p>
          {utente.utente && <p className="truncate text-xs text-testo-3">{utente.utente}</p>}
        </div>
      </div>

      <div className="border-t border-bordo pt-2">
        {SCEGLIBILI.map((quale) => (
          <RigaStato
            key={quale}
            quale={quale}
            scelto={quale === stato}
            fino={quale === stato ? (utente.statoFino ?? null) : null}
            aperta={conDurate === quale}
            apri={(si) => setConDurate(si ? quale : null)}
            scegli={(minuti) => {
              cambiaStato(quale, minuti)
              chiudi()
            }}
          />
        ))}
      </div>

      <div className="mt-2 border-t border-bordo pt-2">
        <Voce icona={<Utenti />} testo={t('Friends')} fai={apriAmici} chiudi={chiudi} />
        {/* Niente «Impostazioni» qui: l'ingranaggio sta due centimetri piu' in
            la' nella stessa riga, e una voce che ripete un pulsante visibile
            allunga l'elenco senza aggiungere una strada. «Il tuo profilo»
            resta perche' porta a una pagina precisa dentro alle impostazioni,
            non alle impostazioni. */}
        <Voce icona={<Persona />} testo={t('Your profile')} fai={apriProfilo} chiudi={chiudi} />
      </div>
    </div>
  )
}

/**
 * Una riga di stato, con l'elenco delle durate appeso di fianco.
 *
 * **Premere la riga vale «per sempre»**, ed e' voluto: nove volte su dieci si
 * cambia stato e basta, e obbligare a scegliere anche una durata vorrebbe dire
 * due gesti al posto di uno per la cosa piu' comune. La durata sta dietro alla
 * freccetta, dove la cerca chi la vuole — che e' esattamente dove la mette
 * Discord, e chi arriva da li' non deve imparare niente.
 *
 * Il sottomenu si apre **col cursore sopra e anche col clic sulla freccetta**.
 * Solo l'uno o solo l'altro non basterebbero: senza il passaggio del cursore
 * non si scoprirebbe, e senza il clic non si aprirebbe su un telefono, dove il
 * cursore non esiste. Li' esce sotto alla riga invece che di fianco — un
 * pannello largo quanto lo schermo non ha un «di fianco».
 */
function RigaStato({
  quale,
  scelto,
  fino,
  aperta,
  apri,
  scegli
}: {
  quale: StatoUtente
  scelto: boolean
  /** La scadenza in corso, se questo e' lo stato di adesso. */
  fino: number | null
  aperta: boolean
  apri: (si: boolean) => void
  scegli: (minuti: number | null) => void
}): React.JSX.Element {
  const { t } = usaT()
  const aTempo = A_TEMPO.has(quale)

  return (
    <div
      className="relative"
      onMouseEnter={() => aTempo && apri(true)}
      onMouseLeave={() => aTempo && apri(false)}
    >
      <div
        className={`flex items-start gap-2.5 rounded-lg pr-1 transition-colors ${
          scelto ? 'bg-fondo-3' : 'hover:bg-fondo-3/60'
        }`}
      >
        <button
          onClick={() => scegli(null)}
          className="flex min-w-0 flex-1 items-start gap-2.5 px-2 py-1.5 text-left"
        >
          <span
            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: STATI[quale].colore }}
          />
          <span className="min-w-0">
            <span className="block text-sm text-testo">{t(STATI[quale].nome)}</span>
            {/* Quanto manca prende il posto della spiegazione: chi ha gia'
                scelto questo stato sa cosa fa, e la cosa che non sa e' fino a
                quando. */}
            {scelto && fino ? (
              <Didascalia className="block">
                {quantoManca(fino, t)}
              </Didascalia>
            ) : (
              STATI[quale].sotto && (
                <Didascalia className="block">
                  {t(STATI[quale].sotto)}
                </Didascalia>
              )
            )}
          </span>
        </button>

        {aTempo && (
          <button
            onClick={() => apri(!aperta)}
            title={t('For how long')}
            aria-label={t('For how long')}
            className="mt-1.5 shrink-0 rounded p-0.5 text-testo-3 transition-colors hover:text-testo"
          >
            <Giu className={`h-3.5 w-3.5 ${aperta ? 'rotate-180' : '-rotate-90'}`} />
          </button>
        )}
      </div>

      {aTempo && aperta && (
        <div className="z-10 rounded-xl border border-bordo bg-fondo-2 p-1 shadow-xl shadow-black/50 max-sm:mt-1 max-sm:ml-6 sm:absolute sm:top-0 sm:left-full sm:ml-1 sm:w-44">
          {DURATE.map((d) => (
            <button
              key={d.nome}
              onClick={() => scegli(d.minuti)}
              className="block w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
            >
              {t(d.nome)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Voce({
  icona,
  testo,
  fai,
  chiudi
}: {
  icona: React.ReactNode
  testo: string
  fai: () => void
  chiudi: () => void
}): React.JSX.Element {
  return (
    <button
      onClick={() => {
        fai()
        chiudi()
      }}
      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
    >
      <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icona}</span>
      {testo}
    </button>
  )
}
