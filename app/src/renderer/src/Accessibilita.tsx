import { useMemo } from 'react'
import type { Impostazioni } from '@shared/tipi'
import { Avviso, Campo, Didascalia, Interruttore, Sezione } from './ui'
import { usaT } from './lib/usaLingua'
import { contrasto, leggiEsadecimale, paletteVista, type Colori } from './lib/tema'
import {
  GAMMA_MAX,
  GAMMA_MIN,
  SATURAZIONE_MAX,
  SATURAZIONE_MIN
} from './lib/accessibilita'

/**
 * La pagina dell'accessibilita': otto manopole e nessun interruttore unico.
 *
 * «Accessibile» non e' uno stato che si accende. Chi vede poco vuole il testo
 * grande e non gli importa niente della densita'; chi lavora su un portatile da
 * tredici pollici vuole il contrario; chi non separa il verde dal rosso vede
 * benissimo e chiede solo che due pallini non siano lo stesso pallino. Un
 * interruttore «modo accessibile» avrebbe dato a tutti e tre le impostazioni
 * degli altri due.
 *
 * ## Ogni manopola si vede mentre si gira
 *
 * Le prime tre hanno un riquadro di prova che cambia sotto le mani, come la
 * pagina dell'overlay. Non e' decorazione: «120%» non vuol dire niente finche'
 * non lo si vede, e la strada per vederlo — chiudere le impostazioni, guardare
 * l'app, riaprirle — e' abbastanza lunga da far desistere.
 *
 * Le altre invece agiscono su **tutta** l'applicazione mentre si premono,
 * questa pagina compresa: un contorno che compare intorno a ogni pulsante si
 * vede senza bisogno di un riquadro che lo imiti.
 *
 * ## Il daltonismo e i suoi due cursori
 *
 * L'ultima sezione fa eccezione e tiene lo stesso un riquadro di prova, ed e'
 * la sola che ne ha davvero bisogno: li' dentro si sceglie una tavolozza fra
 * cinque e la si carica con due manopole, e la domanda a cui si risponde non
 * e' «mi piace» ma «questi due colori li distinguo». A quella domanda non si
 * risponde guardando l'applicazione intorno — la carenza di chi guarda glieli
 * fa vedere gia' fusi — e allora accanto ai colori ci sono i numeri.
 */
export default function Accessibilita({
  impostazioni,
  salva
}: {
  impostazioni: Impostazioni
  salva: (modifiche: Partial<Impostazioni>) => Promise<unknown>
}): React.JSX.Element {
  const { t } = usaT()
  const testo = impostazioni.scalaTesto ?? 100
  const zoom = impostazioni.zoomInterfaccia ?? 100
  const densita = impostazioni.densitaVisiva ?? 'normale'
  const daltonismo = impostazioni.daltonismo ?? 'nessuno'
  const saturazione = impostazioni.saturazione ?? 100
  const gamma = impostazioni.gamma ?? 100

  const correzione = useMemo(() => ({ saturazione, gamma }), [saturazione, gamma])
  /**
   * La tavolozza come uscira' davvero: tema, poi carenza, poi i due cursori.
   *
   * Ricalcolata qui e non letta dalle variabili del documento perche' questa
   * pagina deve mostrare anche i casi **non** scelti — i quattro pallini
   * accanto a ogni preset — e li' dentro c'e' solo quello acceso. La catena e'
   * la stessa che dipinge l'app, chiesta a `lib/tema.ts` un passo prima del
   * documento: due conti separati divergerebbero al primo ritocco, e a
   * divergere sarebbe proprio l'anteprima su cui qualcuno sceglie.
   */
  const visti = useMemo(
    () => paletteVista(impostazioni.tema, daltonismo, correzione),
    [impostazioni.tema, daltonismo, correzione]
  )

  return (
    <>
      <Sezione
        titolo={t('Text readability')}
        sotto={t('How big the words are. Only the words: the panels stay where they are, and the screen still holds what it held.')}
      >
        <Percentuale
          etichetta={t('Text size')}
          valore={testo}
          minimo={80}
          massimo={160}
          passo={5}
          cambia={(v) => void salva({ scalaTesto: v })}
        />

        {/* Il riquadro di prova non usa le classi dell'app, usa lo stesso
            fattore in una misura scritta a mano: cosi' mostra la scala scelta
            anche prima che venga salvata, cioe' mentre si trascina il cursore.
            Con le classi normali mostrerebbe la scala *precedente* finche' il
            salvataggio non torna indietro, e il cursore sembrerebbe rotto. */}
        <div
          className="rounded-xl border border-bordo bg-fondo p-3"
          style={{ fontSize: `${14 * (testo / 100)}px`, lineHeight: 1.5 }}
        >
          <p className="font-semibold text-testo">{t('How it reads right now')}</p>
          <p className="mt-1 text-testo-2" style={{ fontSize: '0.86em' }}>
            {t('This is a chat line, with a name and a time in it.')}
          </p>
          <p className="mt-1 text-testo-3" style={{ fontSize: '0.78em' }}>
            {t('And this is small print, the kind under the buttons.')}
          </p>
        </div>
      </Sezione>

      <Sezione
        titolo={t('Zoom')}
        sotto={t('How big everything else is: panels, icons, tiles, labels. Lower it and you see more; raise it and you see better what is there.')}
      >
        <Percentuale
          etichetta={t('Interface size')}
          valore={zoom}
          minimo={70}
          massimo={150}
          passo={5}
          cambia={(v) => void salva({ zoomInterfaccia: v })}
        />
        <p className="text-xs leading-relaxed text-testo-3">
          {t('It is the page zoom, the same as Ctrl and the wheel: the engine underneath does it, so nothing escapes it. There is no preview box here because the box would be the whole window — move the slider and you watch it change.'
          )}
        </p>
      </Sezione>

      <Sezione
        titolo={t('Visual density')}
        sotto={t('How much room there is between one thing and the next. Compact fits more on screen, roomy lets it breathe.')}
      >
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['compatta', t('Compact'), t('More on screen.')],
              ['normale', t('Normal'), t('The way it has always been.')],
              ['comoda', t('Roomy'), t('More air between things.')]
            ] as [Impostazioni['densitaVisiva'], string, string][]
          ).map(([valore, nome, sotto]) => (
            <button
              key={valore}
              onClick={() => void salva({ densitaVisiva: valore })}
              className={`rounded-lg border p-3 text-left transition-colors ${
                densita === valore
                  ? 'border-vivo bg-vivo/10'
                  : 'border-bordo bg-fondo hover:border-fondo-3'
              }`}
            >
              <span className="block text-sm font-medium">{nome}</span>
              <Didascalia className="mt-1 block leading-snug">
                {sotto}
              </Didascalia>
            </button>
          ))}
        </div>

        {/* Tre righe finte con la spaziatura scelta. Il valore e' scritto a
            mano per lo stesso motivo del testo qui sopra: mostra la scelta
            adesso, non quella di prima. */}
        <ProvaDensita densita={densita} />

        <p className="text-xs leading-relaxed text-testo-3">
          {t('Density moves the size of the boxes too, not just the gaps between them: a button that stays the same size while the space around it tightens does not make a more compact interface, it makes the same interface narrower.'
          )}
        </p>
      </Sezione>

      <Sezione
        titolo={t('Colours and outlines')}
        sotto={t('What to do when colour alone is not enough to tell things apart.')}
      >
        <Interruttore
          acceso={impostazioni.sottolineaLink === true}
          cambia={(v) => void salva({ sottolineaLink: v })}
          titolo={t('Underline the links')}
          sotto={t('In messages, a link is recognised by its colour. Whoever cannot tell that colour from the text around it has no other sign: this gives them one.')}
        />

        <Interruttore
          acceso={impostazioni.contrastoElevato === true}
          cambia={(v) => void salva({ contrastoElevato: v })}
          titolo={t('High contrast')}
          sotto={t('A visible outline around every button, panel and menu. It is an outline and not a border: it is drawn on top, so nothing moves when you turn it on.')}
        />
      </Sezione>

      <Sezione
        titolo={t('Colour blindness')}
        sotto={t('A palette for each deficiency, and two knobs on top of it: how loaded the colours are, and how much light they carry.')}
      >
        <Campo etichetta={t('What kind')}>
          <div className="space-y-2">
            {(
              [
                ['nessuno', t('None'), t('The theme’s colours, as they are.')],
                [
                  'deuteranopia',
                  t('Deuteranopia'),
                  t('The most common one. Green and red become teal and amber, one light and one dark, so they never land on the same colour.'
                  )
                ],
                [
                  'protanopia',
                  t('Protanopia'),
                  t('The other red-green one. Same hues as deuteranopia: the axis that survives is the same.'
                  )
                ],
                [
                  'tritanopia',
                  t('Tritanopia'),
                  t('Blue and yellow. Green and red are left alone; blue turns violet, and amber goes pale so it stays clear of red.'
                  )
                ],
                [
                  'acromatopsia',
                  t('Achromatopsia'),
                  t('No hue arrives at all. The four become four widely spaced brightnesses, on the opposite side from the background.'
                  )
                ]
              ] as [Impostazioni['daltonismo'], string, string][]
            ).map(([valore, nome, sotto]) => (
              <button
                key={valore}
                onClick={() => void salva({ daltonismo: valore })}
                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                  daltonismo === valore
                    ? 'border-vivo bg-vivo/10'
                    : 'border-bordo bg-fondo hover:border-fondo-3'
                }`}
              >
                <Assaggio colori={paletteVista(impostazioni.tema, valore ?? 'nessuno', correzione)} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-testo">{nome}</span>
                  <Didascalia className="mt-0.5 block leading-snug">
                    {sotto}
                  </Didascalia>
                </span>
              </button>
            ))}
          </div>
        </Campo>

        {/* La prova sta in mezzo, fra i preset e i due cursori, perche' e'
            l'unica cosa che risponde a tutti e tre: spostare un cursore con la
            prova fuori dallo schermo vorrebbe dire girare una manopola al buio,
            e quello che si sta regolando qui e' proprio cio' che si vede. */}
        <ProvaColori colori={visti} />

        <Percentuale
          etichetta={t('Saturation')}
          valore={saturazione}
          minimo={SATURAZIONE_MIN}
          massimo={SATURAZIONE_MAX}
          passo={5}
          cambia={(v) => void salva({ saturazione: v })}
        />
        <p className="text-xs leading-relaxed text-testo-3">
          {t('How loaded the colours are. At zero only brightness is left, which is what achromatopsia needs; upwards the four shades that carry meaning pull away from one another — and that is the knob that helps when the deficiency is partial and the hues do arrive, only faded.'
          )}
        </p>

        <Percentuale
          etichetta={t('Gamma')}
          valore={gamma}
          minimo={GAMMA_MIN}
          massimo={GAMMA_MAX}
          passo={5}
          cambia={(v) => void salva({ gamma: v })}
        />
        <p className="text-xs leading-relaxed text-testo-3">
          {t('The curve of the light. Above 100 it lifts the mid tones and leaves black and white where they are: it is the knob for glare — on a glossy panel in daylight a dark background sinks into the reflection, and this is what brings it back.'
          )}
        </p>

        <Avviso tono="neutro">
          {t('It is not a filter that mimics colour blindness: it is a palette chosen to stay distinguishable. With achromatopsia colour does not arrive at all, and the only thing that helps is brightness — together with the high contrast above.'
          )}
        </Avviso>

        <Avviso tono="neutro">
          {t('The two knobs work on the twelve colours of the theme and on nothing else: faces, shared screens and images stay as they are sent. A camera is not the interface, and washing it out would hide what somebody is showing.'
          )}
        </Avviso>
      </Sezione>
    </>
  )
}

/** Un cursore con la sua percentuale accanto e il tasto per tornare a 100. */
function Percentuale({
  etichetta,
  valore,
  minimo,
  massimo,
  passo,
  cambia
}: {
  etichetta: string
  valore: number
  minimo: number
  massimo: number
  passo: number
  cambia: (valore: number) => void
}): React.JSX.Element {
  const { t } = usaT()
  return (
    <Campo etichetta={etichetta}>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={minimo}
          max={massimo}
          step={passo}
          value={valore}
          onChange={(e) => cambia(Number(e.target.value))}
          className="h-1 min-w-0 flex-1 accent-vivo"
        />
        <span className="numeri w-12 shrink-0 text-right text-xs text-testo-2">{valore}%</span>
        {/* Cento e' il posto da cui si e' partiti, e va sempre raggiungibile in
            un colpo: con un cursore a passi di cinque ritrovarlo a mano e'
            facile, ma con il testo gia' ingrandito il cursore stesso e' piu'
            difficile da prendere. */}
        <button
          type="button"
          onClick={() => cambia(100)}
          disabled={valore === 100}
          title={t('Back to 100%')}
          className="shrink-0 rounded-lg border border-bordo px-2 py-1 text-[calc(11px*var(--pt-testo-scala))] text-testo-3 transition-colors hover:text-testo disabled:opacity-40"
        >
          100%
        </button>
      </div>
    </Campo>
  )
}

/** Tre righe finte, distanziate come sarebbe l'applicazione. */
function ProvaDensita({
  densita
}: {
  densita: Impostazioni['densitaVisiva']
}): React.JSX.Element {
  const { t } = usaT()
  const passo = densita === 'compatta' ? 0.85 : densita === 'comoda' ? 1.2 : 1

  return (
    <div
      className="rounded-xl border border-bordo bg-fondo"
      style={{ padding: `${12 * passo}px`, display: 'grid', gap: `${8 * passo}px` }}
    >
      {[t('Projects'), t('General'), t('Music')].map((nome) => (
        <div
          key={nome}
          className="flex items-center rounded-lg bg-fondo-3 text-sm text-testo-2"
          style={{ gap: `${10 * passo}px`, padding: `${6 * passo}px ${10 * passo}px` }}
        >
          <span
            className="shrink-0 rounded-full bg-vivo/60"
            style={{ width: `${18 * passo}px`, height: `${18 * passo}px` }}
          />
          {nome}
        </div>
      ))}
    </div>
  )
}

/** Le quattro tinte che portano un significato, nell'ordine in cui si mostrano. */
const PARLANTI = ['vivo', 'ok', 'attenzione', 'male'] as const

/**
 * I quattro pallini che mostrano cosa cambia, per ogni tipo.
 *
 * Sono i colori veri della tavolozza aggiustata, chiesti a `lib/tema.ts`:
 * leggerli dalle variabili del documento mostrerebbe quattro volte la stessa
 * riga — quella attiva — invece di far vedere in che cosa i cinque casi
 * differiscono, e riscriverli qui a mano vorrebbe dire che al primo ritocco
 * l'anteprima mente proprio a chi la sta guardando per scegliere.
 *
 * Il verso e i due cursori li porta dentro gia' la tavolozza che arriva: ogni
 * carenza ha due tinte per ogni ruolo, e far vedere quella dei fondi scuri a
 * chi ha il tema chiaro sarebbe far vedere dei colori che non arriveranno.
 */
function Assaggio({ colori }: { colori: Colori }): React.JSX.Element {
  return (
    <span className="mt-0.5 flex shrink-0 gap-1">
      {PARLANTI.map((chiave) => (
        <span
          key={chiave}
          className="h-4 w-4 rounded-full ring-1 ring-black/25"
          style={{ background: colori[chiave] }}
        />
      ))}
    </span>
  )
}

/** Il rapporto di contrasto fra due colori scritti in esadecimale. */
function fra(a: string, b: string): number {
  const primo = leggiEsadecimale(a)
  const secondo = leggiEsadecimale(b)
  if (!primo || !secondo) return 1
  return contrasto(primo, secondo)
}

/**
 * Cosa esce da tutto questo, mentre lo si regola.
 *
 * Due cose insieme, e servono a due domande diverse.
 *
 * Sopra ci sono i **pezzi veri** dell'applicazione — il microfono acceso, il
 * microfono zittito, un avviso, un pulsante — dipinti con la tavolozza che
 * uscira' davvero. Quattro pastiglie in fila direbbero quali colori ci sono e
 * non direbbero niente di cio' che conta, che e' come quei colori stanno
 * addosso a un bordo e a un fondo: un verde che su un fondo sollevato sparisce
 * lo si vede solo dentro alla cosa che dovrebbe dipingere.
 *
 * Sotto ci sono i **numeri delle coppie**, ed e' l'unica parte che non si
 * giudica a occhio: la domanda del daltonismo non e' «questo colore mi piace»
 * ma «questi due li distinguo», e chi sta regolando i cursori non puo'
 * rispondere guardando, perche' la sua carenza gliela fa vedere gia' fusa. Le
 * tre coppie sono quelle che nell'applicazione si trovano davvero una accanto
 * all'altra, e il numero e' il rapporto di contrasto WCAG fra le due tinte:
 * sotto a 3 a 1 restano due colori che si somigliano anche a chi ci vede.
 *
 * L'ultima riga guarda invece ogni tinta contro il fondo, perche' e' il modo
 * in cui questi due cursori si rompono da soli: la saturazione a zero e il
 * gamma tutto da una parte portano i colori addosso al fondo, e li' non si
 * tratta piu' di distinguerli fra loro — non si vedono e basta.
 */
function ProvaColori({ colori }: { colori: Colori }): React.JSX.Element {
  const { t } = usaT()

  const coppie: { a: keyof Colori; b: keyof Colori; dice: string }[] = [
    { a: 'ok', b: 'male', dice: `${t('Fine')} / ${t('Not fine')}` },
    { a: 'attenzione', b: 'male', dice: `${t('Careful')} / ${t('Not fine')}` },
    { a: 'vivo', b: 'ok', dice: `${t('Action')} / ${t('Fine')}` }
  ]

  const suFondo = Math.min(...PARLANTI.map((chiave) => fra(colori[chiave], colori.fondo)))

  return (
    <div
      className="space-y-3 overflow-hidden rounded-xl border p-3"
      style={{ background: colori.fondo, borderColor: colori.bordo }}
    >
      <span className="block text-xs font-semibold" style={{ color: colori.testo }}>
        {t('How they come out')}
      </span>

      {/* I pezzi veri, con i fondi e i bordi trasparenti scritti a mano: le
          classi dell'app leggerebbero il tema *acceso*, cioe' mostrerebbero
          la regolazione di prima finche' il salvataggio non torna indietro. */}
      <div className="flex flex-wrap items-center gap-2">
        <Pastiglia colore={colori.ok} fondo={colori.fondo} testo={t('Microphone on')} />
        <Pastiglia colore={colori.male} fondo={colori.fondo} testo={t('Muted')} />
        <Pastiglia colore={colori.attenzione} fondo={colori.fondo} testo={t('Weak connection')} />
        <span
          className="rounded-lg px-2.5 py-1 text-xs font-semibold"
          style={{ background: colori.vivo, color: colori.fondo }}
        >
          {t('Join')}
        </span>
      </div>

      <div className="space-y-1.5">
        <span className="block text-[calc(11px*var(--pt-testo-scala))]" style={{ color: colori['testo-3'] }}>
          {t('Pairs that must never land on the same colour')}
        </span>

        {coppie.map(({ a, b, dice }) => {
          const quanto = fra(colori[a], colori[b])
          return (
            <div key={`${a}-${b}`} className="flex items-center gap-2">
              <span className="flex shrink-0 overflow-hidden rounded" style={{ border: `1px solid ${colori.bordo}` }}>
                <span className="h-4 w-7" style={{ background: colori[a] }} />
                <span className="h-4 w-7" style={{ background: colori[b] }} />
              </span>
              <span className="min-w-0 flex-1 truncate text-xs" style={{ color: colori['testo-2'] }}>
                {dice}
              </span>
              <span
                className="numeri shrink-0 text-xs"
                style={{ color: quanto < 3 ? colori.attenzione : colori['testo-3'] }}
              >
                {quanto.toFixed(1)}
              </span>
            </div>
          )
        })}
      </div>

      <span className="block text-[calc(11px*var(--pt-testo-scala))]" style={{ color: suFondo < 4.5 ? colori.attenzione : colori['testo-3'] }}>
        {t('The weakest of the four against the background: {quanto} to 1', {
          quanto: suFondo.toFixed(1)
        })}
      </span>
    </div>
  )
}

/** Una pastiglia come quelle dei comandi: la tinta fa da fondo, bordo e testo. */
function Pastiglia({
  colore,
  fondo,
  testo
}: {
  colore: string
  fondo: string
  testo: string
}): React.JSX.Element {
  return (
    <span
      className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs"
      style={{ background: `${colore}1f`, border: `1px solid ${colore}55`, color: colore }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: colore, outline: `1px solid ${fondo}` }} />
      {testo}
    </span>
  )
}
