import { Conferma } from '../ui'
import { Pallino } from '../ui'
import { Fumetto } from '../icone'
import type { Sussurro } from '../lib/usaSussurro'
import { usaT } from '../lib/usaLingua'

/**
 * La voce del sussurro nel menu di una persona.
 *
 * Una funzione sola perche' i menu sono due — il riquadro nella sala e la riga
 * nella colonna dei canali — e la domanda e' la stessa. Mentre se ne ha gia'
 * uno aperto, o se ne aspetta uno, la voce resta ma spenta: cosi' si legge che
 * il posto e' occupato invece di sembrare che sia sparita.
 *
 * Sulla propria riga non va messa, e a saperlo e' chi apre il menu: non ci si
 * sussurra da soli.
 */
export function voceSussurro(
  sussurro: Sussurro,
  identita: string,
  nome: string,
  t: ReturnType<typeof usaT>['t']
): { icona: React.ReactNode; testo: string; fai: () => void; spento?: boolean } {
  const icona = <Fumetto />
  if (sussurro.con === identita) {
    return { icona, testo: t('Close the whisper'), fai: sussurro.chiudi }
  }
  if (sussurro.con) {
    return {
      icona,
      testo: t('You are already whispering with someone else'),
      spento: true,
      fai: () => {}
    }
  }
  if (sussurro.inAttesa) {
    return { icona, testo: t('Waiting for an answer...'), spento: true, fai: () => {} }
  }
  return {
    icona,
    testo: t('Whisper to {nome}', { nome }),
    fai: () => sussurro.chiedi(identita)
  }
}

/**
 * «Ti vorrei dire una cosa»: l'invito a sussurrare.
 *
 * La piu' piccola delle tre domande che questa stanza sa fare. Quella della
 * registrazione e quella della browser source chiedono di **prendere**
 * qualcosa — la tua voce, la tua faccia — e devono dire dove va a finire e per
 * quanto. Questa non prende niente: chiede se hai voglia di parlare, e la
 * risposta giusta puo' benissimo essere no perche' adesso stai ascoltando.
 *
 * Per questo dice poco. Le due cose che servono sono chi ha chiesto e cosa
 * cambia accettando — il microfono smette di andare alla stanza e va a lui —
 * perche' la seconda e' l'unica che non si puo' indovinare, ed e' quella per
 * cui uno potrebbe dire di no.
 *
 * Chiudere senza scegliere vale NO, come sempre. E il no e' silenzioso: chi ha
 * chiesto lo sa, nessun altro sa che gli e' stato chiesto qualcosa.
 */
export function InvitoSussurro({ sussurro }: { sussurro: Sussurro }): React.JSX.Element | null {
  const { t } = usaT()
  if (!sussurro.invito) return null
  const d = sussurro.invito

  return (
    <div className="fixed inset-0 z-[90]">
      <Conferma
        titolo={t('Someone wants to tell you something')}
        testo={
          <>
            <b className="text-testo">{d.nome}</b>{' '}
            {t('wants to talk to you privately, while staying in the call. You both keep hearing everything said in here; your microphones, though, only go to each other, and to everyone else you show as muted.')}
            <br />
            <span className="text-testo-3">{t('It closes whenever you like, from its own tile.')}</span>
          </>
        }
        azione={t('Let’s talk')}
        conferma={() => sussurro.rispondi(true)}
        chiudi={() => sussurro.rispondi(false)}
      />
    </div>
  )
}

/**
 * La riga che dice che si sta aspettando, e quella che dice che e' andata male.
 *
 * Sta in cima alla sala insieme alle altre due barre, e non e' un vezzo: fra
 * il «sussurra a Marco» e il si' di Marco passano dei secondi, e in quei
 * secondi l'unica cosa che si vede e' un menu che si e' chiuso. Un pulsante
 * premuto che non produce niente si legge come un pulsante rotto — e' successo
 * con la registrazione, e la soluzione era la stessa: dire che si sta
 * aspettando.
 */
export function BarraSussurro({ sussurro }: { sussurro: Sussurro }): React.JSX.Element | null {
  const { t } = usaT()
  if (sussurro.errore) {
    return (
      <div className="pointer-events-auto w-full">
        <div className="flex items-center gap-2 rounded-xl border border-bordo bg-fondo-2/95 px-3 py-2.5 shadow-lg shadow-black/40 backdrop-blur">
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-testo-2">
            {t(sussurro.errore)}
          </span>
        </div>
      </div>
    )
  }

  if (!sussurro.inAttesa) return null

  return (
    <div className="pointer-events-auto w-full">
      <div className="flex items-center gap-2 rounded-xl border border-bordo bg-fondo-2/95 px-3 py-2.5 shadow-lg shadow-black/40 backdrop-blur">
        <span className="respiro flex h-2.5 w-2.5 shrink-0 items-center justify-center">
          <Pallino colore="var(--color-testo-3)" />
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-testo-2">
          {t('Waiting for them to answer…')}
        </span>
        <button
          onClick={sussurro.chiudi}
          className="shrink-0 rounded-lg px-2 py-1 text-xs text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
        >
          {t('Never mind')}
        </button>
      </div>
    </div>
  )
}
