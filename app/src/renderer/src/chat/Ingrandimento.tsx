import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Chiudi, Giu, Globo } from '../icone'
import { ponte } from '../ponte'
import { usaT } from '../lib/usaLingua'

/**
 * Un'immagine guardata in grande.
 *
 * Nella conversazione una foto e' alta al massimo trecentottantaquattro pixel,
 * ed e' giusto: mille messaggi con dentro mille foto a grandezza naturale non
 * sarebbero piu' una conversazione. Ma una foto si manda perche' qualcuno la
 * guardi, e finora l'unico modo per guardarla era una `window.open` su un
 * indirizzo `blob:` — che nell'app installata non apre niente, perche' il
 * gestore delle finestre nuove lascia passare soltanto `http` e `https`. Il
 * clic c'era, il puntatore diventava una lente, e non succedeva nulla.
 *
 * Quindi il grande sta qui dentro, appeso al `body`: la chat vive dentro a
 * colonne che tagliano cio' che esce, e un pannello a tutto schermo disegnato
 * li' dentro sarebbe grande quanto la colonna. Attaccato al documento non c'e'
 * piu' niente sopra che possa ritagliarlo o spostargli il riferimento — la
 * stessa ragione per cui ci sta il menu di un riquadro.
 */
export default function Ingrandimento({
  url,
  nome,
  chiudi
}: {
  url: string
  nome: string
  chiudi: () => void
}): React.JSX.Element {
  const { t } = usaT()
  useEffect(() => {
    const tasto = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return
      /*
       * In cattura, e fermando la corsa dell'evento.
       *
       * Esc e' il tasto piu' affollato dell'applicazione: la sala lo ascolta
       * per rimettere tutti nella griglia, App per uscire dalla chiamata a
       * tutto schermo, e tutti e due sulla stessa finestra. Guardando una foto
       * dentro a una chiamata, un Esc solo avrebbe chiuso la foto *e* smontato
       * la stanza intorno. In cattura si arriva prima di loro, e
       * `stopPropagation` fa in modo che non tocchi a nessun altro: chiude
       * l'ultima cosa che si e' aperta, che e' cio' che chiede la mano.
       */
      evento.stopPropagation()
      chiudi()
    }
    window.addEventListener('keydown', tasto, true)
    return () => window.removeEventListener('keydown', tasto, true)
  }, [chiudi])

  /*
   * Un allegato e' gia' stato scaricato e vive in memoria come `blob:`; una GIF
   * o un'immagine trovata sul web sono un indirizzo vero che sta altrove. Sono
   * due cose diverse anche quando le si vuole tenere: la prima si salva su
   * disco — e il nome del file ce l'ha gia' — la seconda si apre nel browser,
   * dove c'e' anche la pagina da cui viene. `download` su un indirizzo di un
   * altro dominio il browser lo ignora comunque.
   */
  const locale = url.startsWith('blob:')

  const tieni = (): void => {
    if (!locale) return ponte.apriEsterno(url)
    const collegamento = document.createElement('a')
    collegamento.href = url
    collegamento.download = nome
    collegamento.click()
  }

  return createPortal(
    <div
      className="velo fixed inset-0 z-[80] flex flex-col bg-black/85 p-3 backdrop-blur-sm sm:p-6"
      onClick={chiudi}
      role="dialog"
      aria-modal="true"
      aria-label={nome}
    >
      <div className="flex shrink-0 items-center gap-2 pb-3">
        <span className="min-w-0 flex-1 truncate text-sm text-white/70">{nome}</span>
        <button
          type="button"
          onClick={(evento) => {
            evento.stopPropagation()
            tieni()
          }}
          title={locale ? t('Save the image') : t('Open in the browser')}
          aria-label={locale ? t('Save the image') : t('Open in the browser')}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-bordo bg-fondo-2/95 text-testo-3 backdrop-blur transition-colors hover:text-testo"
        >
          {locale ? <Giu className="h-4 w-4" /> : <Globo className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={chiudi}
          title={t('Close')}
          aria-label={t('Close')}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-bordo bg-fondo-2/95 text-testo-3 backdrop-blur transition-colors hover:text-testo"
        >
          <Chiudi className="h-4 w-4" />
        </button>
      </div>

      {/* Il clic sul velo chiude, quello sull'immagine no: si cerca di
          guardarla, non di farla sparire. */}
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <img
          src={url}
          alt={nome}
          onClick={(evento) => evento.stopPropagation()}
          className="pannello max-h-full max-w-full rounded-lg object-contain shadow-2xl"
        />
      </div>
    </div>,
    document.body
  )
}
