import { useRef, useState } from 'react'
import type { AtlanteBocca, Impostazioni } from '@shared/tipi'
import { Avviso, Campo, Didascalia, Numero, Sezione, classiInput } from './ui'
import { Cestino, Immagine } from './icone'
import {
  atlanteNuovo,
  CHIAVI_ATLANTE,
  dovEla,
  leggiAtlante,
  NOMI_CHIAVI,
  quanteCelle,
  TroppoGrossa
} from './lib/atlante'
import { usaT } from './lib/usaLingua'

/**
 * Il pannello dell'atlante: si porta un'immagine, si dice com'e' fatta la
 * griglia, e si assegna una casella a ogni suono.
 *
 * ## Il gesto, in una riga
 *
 * Si sceglie un suono in alto e si preme la sua casella nella griglia. Poi il
 * pannello passa da solo al suono successivo ancora da assegnare: con otto
 * suoni da decidere, tornare a scegliere l'etichetta fra un clic e l'altro
 * raddoppierebbe il numero dei gesti per niente.
 *
 * ## Perche' le caselle si vedono davvero
 *
 * La griglia non e' un elenco di numeri: e' l'immagine, ritagliata. Assegnare
 * «la bocca larga con i denti» al suono «i» chiede di **vedere** quella bocca,
 * e un menu a tendina con scritto «casella 7» chiederebbe di contarle a mano
 * ogni volta.
 *
 * Il ritaglio e' la stessa aritmetica del disegno vero (`lib/atlante.ts`),
 * scritta pero' in CSS invece che in SVG: uno sfondo grande quanto tutta la
 * griglia, spostato in percentuale. E' la ricetta degli sprite CSS, e non
 * chiede ne' canvas ne' ritagli veri.
 */
export default function AtlanteBocche({
  impostazioni,
  salva
}: {
  impostazioni: Impostazioni
  salva: (modifiche: Partial<Impostazioni>) => Promise<Impostazioni>
}): React.JSX.Element {
  const { t } = usaT()
  const scelta = useRef<HTMLInputElement>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [inLettura, setInLettura] = useState(false)
  const [chiave, setChiave] = useState(CHIAVI_ATLANTE[0])

  const stile = impostazioni.boccaStile ?? 'disegnata'
  const atlante = impostazioni.atlanteBocca ?? null

  const cambia = (dentro: Partial<AtlanteBocca>): void => {
    if (!atlante) return
    void salva({ atlanteBocca: { ...atlante, ...dentro } })
  }

  const prendi = async (file: File | null | undefined): Promise<void> => {
    if (!file) return
    setErrore(null)
    setInLettura(true)
    try {
      const immagine = await leggiAtlante(file)
      // La griglia di prima si tiene: chi cambia immagine quasi sempre porta
      // la stessa griglia ridisegnata, e rimettere colonne e righe a ogni
      // ritocco sarebbe due campi da compilare per niente. Le assegnazioni
      // invece cadono: le caselle sono altre.
      void salva({
        atlanteBocca: atlanteNuovo(immagine, atlante?.colonne, atlante?.righe),
        boccaStile: 'atlante'
      })
      setChiave(CHIAVI_ATLANTE[0])
    } catch (e) {
      setErrore(e instanceof TroppoGrossa ? e.message : (e as Error).message)
    } finally {
      setInLettura(false)
    }
  }

  /** Assegna la casella al suono scelto, e passa al primo ancora vuoto. */
  const assegna = (cella: number): void => {
    if (!atlante) return
    const celle = { ...(atlante.celle ?? {}), [chiave]: cella }
    void salva({ atlanteBocca: { ...atlante, celle } })
    const prossimo = CHIAVI_ATLANTE.find((q) => celle[q] === undefined)
    if (prossimo) setChiave(prossimo)
  }

  return (
    <Sezione
      titolo={t('How the mouth is shaped')}
      sotto={t('Two systems, the same voice behind them. One draws it and makes it breathe; the other picks a face you drew yourself.')}
    >
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            [
              'disegnata',
              t('Drawn'),
              t('A shape that widens and rises. It passes through the positions in between, so it breathes instead of spelling out syllables.'
              )
            ],
            [
              'atlante',
              t('By atlas'),
              t('A grid of mouths drawn in advance: one is shown for each sound. It jumps instead of breathing, but you draw them yourself.'
              )
            ]
          ] as [Impostazioni['boccaStile'], string, string][]
        ).map(([valore, nome, sotto]) => (
          <button
            key={valore}
            onClick={() => void salva({ boccaStile: valore })}
            className={`rounded-lg border p-3 text-left transition-colors ${
              stile === valore ? 'border-vivo bg-vivo/10' : 'border-bordo bg-fondo hover:border-fondo-3'
            }`}
          >
            <span className="block text-sm font-medium">{nome}</span>
            <Didascalia className="mt-1 block leading-snug">
              {sotto}
            </Didascalia>
          </button>
        ))}
      </div>

      {stile === 'atlante' && (
        <>
          <input
            ref={scelta}
            type="file"
            accept="image/png,image/webp,image/gif,image/jpeg"
            className="hidden"
            onChange={(e) => {
              void prendi(e.target.files?.[0])
              e.target.value = ''
            }}
          />

          <div className="flex flex-wrap items-end gap-3">
            <button
              type="button"
              disabled={inLettura}
              onClick={() => scelta.current?.click()}
              className="flex items-center gap-2 rounded-lg border border-bordo bg-fondo-3 px-3 py-2 text-xs text-testo-2 transition-colors hover:bg-fondo-3/70 hover:text-testo disabled:opacity-40 [&>svg]:h-3.5 [&>svg]:w-3.5"
            >
              <Immagine />
              {inLettura
                ? t('Reading...')
                : atlante
                  ? t('Change the image')
                  : t('Pick the image')}
            </button>

            <Campo etichetta={t('Columns')}>
              <input
                type="number"
                min={1}
                max={16}
                value={atlante?.colonne ?? 5}
                disabled={!atlante}
                onChange={(e) => cambia({ colonne: Math.max(1, Math.min(16, Number(e.target.value))) })}
                className={`${classiInput} w-24`}
              />
            </Campo>

            <Campo etichetta={t('Rows')}>
              <input
                type="number"
                min={1}
                max={16}
                value={atlante?.righe ?? 2}
                disabled={!atlante}
                onChange={(e) => cambia({ righe: Math.max(1, Math.min(16, Number(e.target.value))) })}
                className={`${classiInput} w-24`}
              />
            </Campo>

            {atlante && (
              <button
                type="button"
                onClick={() => void salva({ atlanteBocca: null, boccaStile: 'disegnata' })}
                title={t('Drop the atlas and go back to the drawn mouth')}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-testo-3 transition-colors hover:text-male [&>svg]:h-3.5 [&>svg]:w-3.5"
              >
                <Cestino />
                {t('Remove')}
              </button>
            )}
          </div>

          {errore && <Avviso tono="attenzione">{t(errore)}</Avviso>}

          {!atlante ? (
            <Avviso tono="neutro">
              {t('It needs a single picture with every mouth in it, in a grid — like Unity atlases. Transparent background: the mouths sit on top of the face, and a PNG with the background in it would show up as a rectangle. On the way in it is shrunk to 1024 pixels wide: on screen that mouth is forty wide.')}
            </Avviso>
          ) : (
            <>
              <Campo
                etichetta={t('Which cell for which sound')}
                aiuto={t('Pick the sound below, then press its cell in the grid. After each assignment I move on by myself to the next empty one.')}
              >
                <div className="flex flex-wrap gap-1.5">
                  {CHIAVI_ATLANTE.map((q) => {
                    const messa = atlante.celle?.[q]
                    return (
                      <button
                        key={q}
                        onClick={() => setChiave(q)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          chiave === q
                            ? 'border-vivo bg-vivo/15 text-testo'
                            : messa === undefined
                              ? 'border-attenzione/40 bg-fondo text-testo-3'
                              : 'border-bordo bg-fondo text-testo-2 hover:border-fondo-3'
                        }`}
                      >
                        {NOMI_CHIAVI[q] ?? q}
                        <Numero misura={10} className="ml-1.5">
                          {messa === undefined ? '—' : messa + 1}
                        </Numero>
                      </button>
                    )
                  })}
                </div>
              </Campo>

              <Griglia atlante={atlante} chiave={chiave} assegna={assegna} />

              <Didascalia come="p" className="leading-relaxed">
                {t('It applies to all the faces you see, not just yours: the mouth is drawn by the computer showing it, so this atlas is a preference of yours like the tremor curve. To the others your face arrives as it always has, and in the OBS window it stays the drawn one.')}
              </Didascalia>
            </>
          )}
        </>
      )}
    </Sezione>
  )
}

/**
 * La griglia delle caselle, ritagliate dall'immagine con lo sfondo.
 *
 * Il conto della posizione e' quello degli sprite CSS, e ha una stranezza che
 * vale la pena scrivere: la percentuale non e' «quanto e' lontana la casella»,
 * e' «a che punto del percorso sta» — con cinque colonne, la quinta e' al 100%
 * e non al 125%. Da cui il `colonne - 1` al denominatore, e il caso della
 * griglia a una colonna sola, dove il denominatore sarebbe zero.
 */
function Griglia({
  atlante,
  chiave,
  assegna
}: {
  atlante: AtlanteBocca
  chiave: string
  assegna: (cella: number) => void
}): React.JSX.Element {
  const { t } = usaT()
  const quante = quanteCelle(atlante)
  const colonne = Math.max(1, atlante.colonne)
  const righe = Math.max(1, atlante.righe)

  /** Quali suoni sono gia' appesi a questa casella. Piu' d'uno si puo'. */
  const chiPunta = (cella: number): string[] =>
    CHIAVI_ATLANTE.filter((q) => atlante.celle?.[q] === cella)

  return (
    <div
      className="grid gap-1 rounded-xl border border-bordo bg-fondo p-2"
      style={{ gridTemplateColumns: `repeat(${colonne}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: quante }, (_, cella) => {
        const { colonna, riga } = dovEla(atlante, cella)
        const suoi = chiPunta(cella)
        const dellaScelta = atlante.celle?.[chiave] === cella

        return (
          <button
            key={cella}
            onClick={() => assegna(cella)}
            title={`${t('Cell {numero}', { numero: cella + 1 })}${suoi.length ? ` — ${suoi.map((q) => t(NOMI_CHIAVI[q] ?? q)).join(', ')}` : ''}`}
            className={`relative aspect-square rounded-lg border transition-colors ${
              dellaScelta
                ? 'border-vivo ring-2 ring-vivo'
                : suoi.length
                  ? 'border-bordo'
                  : 'border-transparent hover:border-fondo-3'
            }`}
            style={{
              backgroundImage: `url(${atlante.immagine})`,
              backgroundSize: `${colonne * 100}% ${righe * 100}%`,
              backgroundPosition: `${colonne > 1 ? (colonna / (colonne - 1)) * 100 : 0}% ${
                righe > 1 ? (riga / (righe - 1)) * 100 : 0
              }%`,
              backgroundRepeat: 'no-repeat'
            }}
          >
            {suoi.length > 0 && (
              <span className="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-0.5 rounded-b-lg bg-fondo/80 px-0.5 py-0.5">
                {suoi.map((q) => (
                  <span
                    key={q}
                    className="text-[calc(9px*var(--pt-testo-scala))] leading-none font-semibold text-testo"
                  >
                    {q === 'zitto' ? '—' : q}
                  </span>
                ))}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
