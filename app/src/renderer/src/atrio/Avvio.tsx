import Marchio from './Marchio'
import { Avviso, Bottone } from '../ui'
import { usaT } from '../lib/usaLingua'

/**
 * La schermata che si vede per prima, sempre.
 *
 * Esiste per un difetto preciso: fino a ieri, chi era gia' entrato vedeva per
 * un istante il modulo dell'accesso: le impostazioni arrivavano, il token
 * c'era, ma la verifica col server non era ancora tornata e l'applicazione
 * disegnava intanto la schermata di chi non ha un token. Un lampo di mezzo
 * secondo che raccontava una bugia — "devi entrare" — a chi era gia' dentro.
 *
 * Adesso la sequenza e' una sola: si parte da qui, si guarda se la sessione
 * regge, e da qui si esce in una direzione sola. Chi non ha una sessione va
 * all'accesso; chi ce l'ha resta qui a guardare la stessa schermata mentre
 * arrivano profilo, spazi e flusso degli eventi, ed entra quando c'e' tutto.
 */
export default function Avvio({
  passo,
  errore,
  riprova,
  vaiAllAccesso
}: {
  /** Cosa si sta aspettando adesso. Una riga, sotto al nome. */
  passo: string
  /** Se il caricamento si e' fermato: cosa e' andato storto. */
  errore?: string | null
  riprova?: () => void
  /** Sbloccarsi entrando con un altro account, quando il resto non va. */
  vaiAllAccesso?: () => void
}): React.JSX.Element {
  const { t } = usaT()
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 bg-fondo p-6">
      <div className="flex flex-col items-center gap-3">
        {/* Fermo e rosso quando il caricamento si e' piantato: il respiro
            dice "sto aspettando", e continuare a respirare sopra a un errore
            direbbe che c'e' ancora speranza. */}
        <Marchio className={`h-14 w-14 ${errore ? 'text-male' : 'respiro text-vivo'}`} />
        <h1 className="text-lg font-semibold tracking-wide">PulseTalk</h1>
      </div>

      {errore ? (
        <div className="w-full max-w-sm space-y-3">
          <Avviso tono="attenzione">{t(errore)}</Avviso>
          <div className="flex justify-center gap-2">
            {riprova && (
              <Bottone tono="vivo" onClick={riprova}>
                {t('Try again')}
              </Bottone>
            )}
            {vaiAllAccesso && (
              <Bottone tono="fantasma" onClick={vaiAllAccesso}>
                {t('Sign in with another account')}
              </Bottone>
            )}
          </div>
        </div>
      ) : (
        <p className="respiro text-sm text-testo-3">{passo}</p>
      )}
    </div>
  )
}
