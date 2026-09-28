import { useEffect, useState } from 'react'
import { LINGUE, linguaDelSistema } from '@shared/lingue'
import { ponte } from '../ponte'
import { caricaLingua, tradotteDentro } from '../lib/pacchettiLingua'
import { usaT } from '../lib/usaLingua'
import { Tendina } from '../ui'

/**
 * La tendina della lingua.
 *
 * La `Tendina` di casa, come tutte le altre. Era un `select` di sistema, e la
 * ragione per tenerlo era buona - le frecce, la ricerca scrivendo e i lettori
 * di schermo li sapeva gia' fare - ma il prezzo era un rettangolo bianco di
 * Windows in mezzo a una schermata scura. Quelle tre cose adesso le sa fare
 * anche la nostra, ed e' li' che andavano messe una volta sola.
 *
 * Ogni lingua e' scritta **nel proprio nome**: chi cerca il tedesco cerca
 * «Deutsch», non «Tedesco». Una tendina che traduce i nomi delle lingue e'
 * leggibile solo da chi sa gia' la lingua in cui e' scritta, cioe' e' inutile
 * proprio a chi la sta aprendo.
 *
 * Le lingue senza pacchetto restano nell'elenco, segnate. Nasconderle
 * risparmierebbe una delusione e ne creerebbe una peggiore: chi cerca la
 * propria e non la trova non sa se manca o se ha guardato male, mentre
 * «non ancora tradotta» e' una risposta.
 */
export default function ScegliLingua({
  /** Da dove prendere i pacchetti aggiuntivi. Nella prima schermata non c'e' ancora. */
  server = null,
  className = ''
}: {
  server?: string | null
  className?: string
}): React.JSX.Element {
  const { t, codice } = usaT()
  const [scelta, setScelta] = useState(codice)
  const dentro = tradotteDentro()

  // La lingua puo' cambiare da fuori: da un'altra finestra, o al primo avvio
  // quando arriva quella del sistema. La tendina deve seguirla.
  useEffect(() => setScelta(codice), [codice])

  const cambia = (nuova: string): void => {
    setScelta(nuova)
    void caricaLingua(nuova, server)
    // Si scrive nelle impostazioni, che e' cio' che la rende una scelta invece
    // di una prova: senza, alla riapertura tornerebbe quella del sistema.
    void ponte.scriviImpostazioni({ lingua: nuova })
  }

  return (
    <label className={`flex items-center gap-2 ${className}`}>
      <span className="sr-only">{t('Language')}</span>
      <Tendina
        valore={scelta}
        cambia={cambia}
        aria-label={t('Language')}
        className="rounded-lg border border-bordo bg-fondo-2 px-2 py-1.5 text-xs text-testo-2 outline-none transition-colors hover:border-fondo-3 focus:border-vivo"
      >
        {LINGUE.map((l) => (
          <option key={l.codice} value={l.codice}>
            {l.bandiera} {l.nome}
            {dentro.includes(l.codice) ? '' : ` — ${t('not translated yet')}`}
          </option>
        ))}
      </Tendina>
    </label>
  )
}

/**
 * Che lingua accendere all'avvio.
 *
 * L'ordine e': quella scelta, poi quella del sistema. La distinzione fra le
 * due e' il motivo per cui l'impostazione parte vuota invece che da
 * `'it'` — vedi `Impostazioni.lingua`.
 */
export function linguaDaUsare(scelta: string | undefined): string {
  if (scelta) return scelta
  const dichiarate =
    typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : []
  return linguaDelSistema(dichiarate.filter(Boolean) as string[])
}
