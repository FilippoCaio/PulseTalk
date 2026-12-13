import { useEffect, useState } from 'react'
import {
  anelloOverlay,
  MISURE_OVERLAY,
  type DimensioneOverlay,
  type Impostazioni,
  type NomiOverlay,
  type UtentiOverlay,
  type Utente
} from '@shared/tipi'
import { coloreDi, inizialiDi } from './lib/avatar'
import { ponte } from './ponte'
import { Avviso, Bottone, Campo, Interruttore, Sezione, Tendina, classiInput } from './ui'
import { usaT } from './lib/usaLingua'

/**
 * Come e' fatto l'overlay, e la sua anteprima.
 *
 * L'anteprima non e' decorazione: le quattro scelte qui sotto cambiano una
 * cosa che si vede **solo quando la finestra e' ridotta a icona**, cioe' nel
 * momento esatto in cui questo pannello non e' sullo schermo. Senza un
 * riquadro che mostri il risultato, l'unico modo di regolarle sarebbe
 * scegliere alla cieca, ridurre a icona, guardare, riaprire — quattro volte
 * per quattro impostazioni.
 *
 * Il fondo a scacchi dell'anteprima dice l'altra meta': dietro all'overlay non
 * c'e' PulseTalk, c'e' qualunque cosa si stia guardando. E' il motivo per cui
 * ogni faccia ha la sua ombra invece di stare dentro a un riquadro comune.
 */
export default function ImpostazioniOverlay({
  impostazioni,
  utente,
  salva
}: {
  impostazioni: Impostazioni
  utente: Utente
  salva: (modifiche: Partial<Impostazioni>) => Promise<Impostazioni>
}): React.JSX.Element {
  const { t } = usaT()
  const spento = !impostazioni.overlay

  return (
    <>
      <Sezione
        titolo={t('Overlay')}
        sotto={t('The faces of whoever is in the call, above everything else, while PulseTalk is minimised.')}
      >
        <Interruttore
          acceso={impostazioni.overlay}
          cambia={(v) => void salva({ overlay: v })}
          titolo={t('Show the overlay during calls')}
          sotto={t('It appears when you minimise the window while in a voice channel, and goes away as soon as you come back. Drag it wherever you like and it stays there.')}
        />

        {!ponte.elettrone && (
          <Avviso tono="neutro">
            {t("In the browser there is no overlay: a page cannot draw over other programs' windows. These settings are for the installed application."
            )}
          </Avviso>
        )}
      </Sezione>

      <Sezione titolo={t('Preview')} sotto={t('This is how it will look over whatever you are doing.')}>
        <Anteprima impostazioni={impostazioni} utente={utente} />
      </Sezione>

      <Sezione titolo={t('How it looks')}>
        <Scelta
          etichetta={t('Avatar size')}
          aiuto={t('How big the faces are. Small sits in a corner without drawing attention; large reads out of the corner of your eye from across the room.')}
          valore={impostazioni.overlayAvatar}
          voci={[
            ['piccolo', t('Small')],
            ['medio', t('Medium')],
            ['grande', t('Large')]
          ]}
          cambia={(v) => void salva({ overlayAvatar: v as DimensioneOverlay })}
          disabilitato={spento}
        />

        <Scelta
          etichetta={t('Show names')}
          aiuto={t('The name next to the face. With «only whoever is speaking» the overlay stays a column of circles until somebody opens their mouth.')}
          valore={impostazioni.overlayNomi}
          voci={[
            ['sempre', t('Always')],
            ['parlando', t('Only whoever is speaking')],
            ['mai', t('Never')]
          ]}
          cambia={(v) => void salva({ overlayNomi: v as NomiOverlay })}
          disabilitato={spento}
        />

        <Scelta
          etichetta={t('Show the people')}
          aiuto={t('Who shows up. With «only whoever is speaking» the overlay is empty when nobody speaks, and takes up no screen at all.')}
          valore={impostazioni.overlayUtenti}
          voci={[
            ['sempre', t('Always')],
            ['parlando', t('Only whoever is speaking')]
          ]}
          cambia={(v) => void salva({ overlayUtenti: v as UtentiOverlay })}
          disabilitato={spento}
        />

        <CursoreInteri
          etichetta={t('Most people shown')}
          aiuto={t('The cap on the column. Past that number, the faces left are those who spoke most recently, which is what you are trying to find out. Off: everyone is there, even twenty of them.')}
          valore={impostazioni.overlayMassimo}
          massimo={25}
          cambia={(v) => void salva({ overlayMassimo: v })}
          disabilitato={spento}
        />
      </Sezione>

      <Sezione titolo={t('Position')}>
        <p className="text-sm text-testo-2">
          {impostazioni.overlayX == null || impostazioni.overlayY == null ? (
            <>
              {t('The overlay sits in the top right of the main screen. Drag it wherever you like: it remembers where you left it.'
              )}
            </>
          ) : (
            <>
              {t('You left it at {x}, {y}.', {
                x: impostazioni.overlayX,
                y: impostazioni.overlayY
              })}{' '}
              {t('If you unplugged the monitor it was on, it moves itself back onto one that is there.')}
            </>
          )}
        </p>

        <Bottone
          tono="fantasma"
          disabled={impostazioni.overlayX == null && impostazioni.overlayY == null}
          onClick={() => void salva({ overlayX: null, overlayY: null })}
        >
          {t('Put it back in the top right')}
        </Bottone>
      </Sezione>
    </>
  )
}

/** Una tendina con l'etichetta sopra e la riga di spiegazione sotto. */
function Scelta({
  etichetta,
  aiuto,
  valore,
  voci,
  cambia,
  disabilitato
}: {
  etichetta: string
  aiuto: string
  valore: string
  voci: [string, string][]
  cambia: (valore: string) => void
  disabilitato: boolean
}): React.JSX.Element {
  return (
    <Campo etichetta={etichetta} aiuto={aiuto}>
      <Tendina
        valore={valore}
        disabilitato={disabilitato}
        cambia={cambia}
        className={`${classiInput} disabled:opacity-40`}
      >
        {voci.map(([id, nome]) => (
          <option key={id} value={id}>
            {nome}
          </option>
        ))}
      </Tendina>
    </Campo>
  )
}

/**
 * Un cursore che conta cose, non percentuali.
 *
 * Zero non e' "nessuno": e' il limite spento. Un tetto a zero facce sarebbe un
 * overlay vuoto, cioe' un modo involontario di spegnerlo dalla parte
 * sbagliata del pannello — e chi trascina un cursore fino in fondo a sinistra
 * si aspetta di togliere il limite, non la funzione.
 */
function CursoreInteri({
  etichetta,
  aiuto,
  valore,
  massimo,
  cambia,
  disabilitato
}: {
  etichetta: string
  aiuto: string
  valore: number
  massimo: number
  cambia: (valore: number) => void
  disabilitato: boolean
}): React.JSX.Element {
  const { t } = usaT()
  const [locale, setLocale] = useState(valore)
  useEffect(() => setLocale(valore), [valore])

  const posa = (): void => {
    if (locale !== valore) cambia(locale)
  }

  return (
    <Campo etichetta={etichetta} aiuto={aiuto}>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={massimo}
          step={1}
          value={locale}
          disabled={disabilitato}
          onChange={(e) => setLocale(Number(e.target.value))}
          onPointerUp={posa}
          onKeyUp={posa}
          onBlur={posa}
          className="h-1 min-w-0 flex-1 accent-vivo disabled:opacity-40"
        />
        <span className="numeri w-20 shrink-0 text-right text-xs text-testo-3">
          {locale === 0 ? t('Disabled') : locale}
        </span>
      </div>
    </Campo>
  )
}

/** Le finte facce dell'anteprima: una parla, una e' muta, una sta zitta. */
const FINTI = [
  { id: 'anteprima-1', nome: 'Kovanth', parla: true, muto: false },
  { id: 'anteprima-2', nome: 'Acetaminophen', parla: false, muto: true },
  { id: 'anteprima-3', nome: 'Scynder', parla: false, muto: false }
]

function Anteprima({
  impostazioni,
  utente
}: {
  impostazioni: Impostazioni
  utente: Utente
}): React.JSX.Element {
  const { t } = usaT()
  const lato = MISURE_OVERLAY[impostazioni.overlayAvatar]
  // Le stesse misure dell'overlay vero, dalla stessa funzione: un'anteprima
  // con l'anello di uno spessore diverso direbbe una bugia proprio sulla cosa
  // che si sta scegliendo.
  const anello = anelloOverlay(lato)

  const tutte = [
    { id: `u${utente.id}`, nome: utente.nome, parla: false, muto: false, avatar: utente.avatar },
    ...FINTI.map((f) => ({ ...f, avatar: null as string | null }))
  ]

  const inScena = tutte
    .filter((f) => impostazioni.overlayUtenti !== 'parlando' || f.parla)
    .slice(0, impostazioni.overlayMassimo > 0 ? impostazioni.overlayMassimo : undefined)

  return (
    <div
      className="flex min-h-44 items-center justify-center rounded-xl border border-bordo p-5"
      // Gli scacchi dicono cio' che nessuna parola direbbe meglio: dietro
      // all'overlay non c'e' PulseTalk, c'e' quello che stai guardando.
      style={{
        backgroundColor: '#2a2f3a',
        backgroundImage:
          'linear-gradient(45deg,#333846 25%,transparent 25%,transparent 75%,#333846 75%),' +
          'linear-gradient(45deg,#333846 25%,transparent 25%,transparent 75%,#333846 75%)',
        backgroundSize: '22px 22px',
        backgroundPosition: '0 0,11px 11px'
      }}
    >
      {inScena.length === 0 ? (
        <p className="text-xs text-testo-3">
          {t('With these settings nothing shows until someone speaks.')}
        </p>
      ) : (
        <div
          className="flex flex-col items-start"
          style={{ gap: 6 + anello.tutto, padding: anello.tutto }}
        >
          {inScena.map((f) => {
            const nome =
              impostazioni.overlayNomi === 'sempre' ||
              (impostazioni.overlayNomi === 'parlando' && f.parla)

            return (
              <div key={f.id} className="flex max-w-full items-center gap-2">
                <span
                  className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white"
                  style={{
                    width: lato,
                    height: lato,
                    fontSize: Math.round(lato * 0.36),
                    background: f.avatar ? '#1a2030' : coloreDi(f.id),
                    boxShadow: f.parla
                      ? `0 0 0 ${anello.scuro}px #0b0e14, 0 0 0 ${
                          anello.scuro + anello.verde
                        }px #3ecf8e, 0 3px 10px rgba(0,0,0,.55)`
                      : '0 3px 10px rgba(0,0,0,.55), 0 0 0 1px rgba(0,0,0,.35)'
                  }}
                >
                  {f.avatar ? (
                    <img src={f.avatar} alt="" className="h-full w-full object-cover" />
                  ) : (
                    inizialiDi(f.nome)
                  )}
                  {f.muto && (
                    <span
                      className="absolute right-0 bottom-0 rounded-full bg-male"
                      style={{
                        width: lato * 0.42,
                        height: lato * 0.42,
                        boxShadow: '0 0 0 2px rgba(0,0,0,.5)'
                      }}
                    />
                  )}
                </span>

                {nome && (
                  <span
                    className="max-w-42 truncate rounded-full px-2.5 py-1 text-[calc(13px*var(--pt-testo-scala))] text-testo"
                    style={{
                      background: 'rgba(20,24,34,.92)',
                      boxShadow: '0 3px 10px rgba(0,0,0,.55)'
                    }}
                  >
                    {f.nome}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
