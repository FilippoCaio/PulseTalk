import { Conferma } from '../ui'
import type { Sorgenti } from '../lib/usaBrowserSource'
import { usaT } from '../lib/usaLingua'

/**
 * La domanda che arriva a chi qualcuno vuole riprendere.
 *
 * Sta davanti a tutto, come quella della registrazione e per la stessa
 * ragione: dall'altra parte c'e' qualcuno fermo che aspetta, e una domanda che
 * aspetta dentro a un pannello da aprire non e' una domanda. Stesso strato,
 * `fixed inset-0`, fuori da qualunque involucro che lasci passare i clic —
 * quella lezione l'abbiamo gia' pagata una volta.
 *
 * ## Cosa dice, e cosa non puo' permettersi di tacere
 *
 * Tre cose che chi risponde non puo' dedurre, e che cambiano la risposta:
 *
 *   1. **cosa si vede**: non un riquadro qualunque, ma cio' che quella persona
 *      sta mostrando davvero — la camera se e' accesa. Chi immagina di stare
 *      concedendo un personaggio disegnato e si ritrova la faccia in diretta
 *      non ha acconsentito a quello;
 *   2. **dove finisce**: in una diretta, cioe' potenzialmente davanti a
 *      chiunque. E' la differenza fra questa e la registrazione, dove il file
 *      resta sul computer di chi registra;
 *   3. **quanto dura**: il pomeriggio, non per sempre. Uscendo dalla chiamata
 *      il permesso se ne va con gli attributi, e la chiave scade da sola.
 *
 * Chiudere senza scegliere — Escape, un clic fuori — vale NO, come sempre: chi
 * non ha detto di si' non ha detto di si'.
 */
export function ChiedePermessoSorgente({
  sorgenti
}: {
  sorgenti: Sorgenti
}): React.JSX.Element | null {
  const { t } = usaT()
  const d = sorgenti.domanda
  if (!d) return null

  return (
    <div className="fixed inset-0 z-[90]">
      <Conferma
        titolo={t('Someone wants you in a live call')}
        testo={
          <>
            <b className="text-testo">{d.da}</b>{' '}
            {t('is getting a broadcast ready and asks to put a window on you inside it. What goes in is whatever you are showing right now: your camera if you have it on, otherwise your picture or your character.'
            )}
            <br />
            <span className="text-testo-3">
              {t('It holds for this call and expires on its own. Leave here and the permission ends.')}
            </span>
          </>
        }
        azione={t('Allow')}
        conferma={() => void sorgenti.rispondi(true)}
        chiudi={() => void sorgenti.rispondi(false)}
      />
    </div>
  )
}
