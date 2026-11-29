import { useCallback, useEffect, useRef, useState } from 'react'
import type { Impostazioni, Utente } from '@shared/tipi'
import Personaggio from './sala/Personaggio'
import { avviaProva, type Prova } from './lib/provaMicrofono'
import { PASSO_BOCCA_MS, SOGLIA_BOCCA, boccaDaMisura, passoBocca, type Rapporti } from './lib/vociAttive'
import {
  ASSI,
  BOCCA_ZITTA,
  distanze,
  tabella,
  tarataDaVecchio,
  type Bocca,
  type SuonoBocca
} from './lib/bocche'
import { MINIMO_FOTOGRAMMI, preparaPresa, taraSuono, verificaTaratura } from './lib/taraturaVoce'
import { SUONI, suona, type Suono } from './lib/suoni'
import { Avviso, Bottone, Didascalia, Etichetta, Numero, Sezione } from './ui'
import AtlanteBocche from './AtlanteBocche'
import { frase, usaT } from './lib/usaLingua'

/**
 * Il banco di prova: i suoni della propria voce, e la bocca che ognuno fa.
 *
 * ## Perche' esiste
 *
 * Per un pezzo la bocca era ricavata da tre assi con delle formule scritte da
 * me, tarate sulle formanti di una voce maschile adulta. Ogni volta che una
 * vocale non tornava la correzione era spostare una banda di frequenza, il che
 * salvava quella vocale e ne rompeva un'altra — tre volte di fila, sempre allo
 * stesso modo. Il difetto non erano le bande: era l'idea che una bocca si possa
 * dedurre.
 *
 * Adesso non si deduce, si **misura e si disegna**. Qui dentro si dice un suono
 * e se ne registra l'impronta nella propria voce; poi si disegna la bocca che
 * quel suono deve fare. Parlando, il rilevatore fonde fra le bocche dei suoni
 * piu' vicini a cio' che sente (vedi `lib/bocche.ts`).
 *
 * ## Perche' non e' nascosto dietro a un interruttore da sviluppatore
 *
 * Perche' non fa niente di pericoloso e serve a chi usa l'applicazione tanto
 * quanto a chi la scrive: qui si sceglie il proprio aspetto vedendolo, e si
 * capisce come suona una notifica prima di trovarsela addosso in chiamata.
 */

/** I nomi per esteso dei suoni, nell'ordine in cui ha senso provarli. */
const NOMI_SUONI: Record<Suono, string> = {
  microfonoAcceso: frase('Microphone on'),
  microfonoSpento: frase('Microphone off'),
  cameraAccesa: frase('Camera on'),
  cameraSpenta: frase('Camera off'),
  condivisioneIniziata: frase('Sharing started'),
  condivisioneFinita: frase('Sharing ended'),
  insiemeIniziato: frase('Watch together started'),
  insiemeFinito: frase('Watch together ended'),
  entrato: frase('You came in'),
  uscito: frase('You left'),
  altroEntrato: frase('Somebody came in'),
  altroUscito: frase('Somebody left'),
  sordinaAccesa: frase('Deafened on'),
  sordinaSpenta: frase('Deafened off'),
  registrazioneIniziata: frase('Recording started'),
  registrazioneFinita: frase('Recording ended'),
  applauso: frase('Applause')
}

/** Due emissioni con il tempo di separarle, dopo aver misurato il fondo. */
const TARATURA_MS = 3000
const MODI = [
  { nome: 'normale', dice: frase('in your normal voice') },
  { nome: 'forte', dice: frase('in a slightly higher voice, without shouting') },
  { nome: 'piano', dice: frase('in a lower voice, without whispering') }
]

/** I limiti dei cursori della bocca, nella griglia del disegno. */
/**
 * I due cursori della forma vanno da zero a uno, perche' adesso sono ratei.
 *
 * Erano unita' del disegno — ventiquattro e venti — e con quelle il cursore
 * chiedeva «quanto grande», che e' la domanda sbagliata: la grandezza la
 * decide il volume. Qui si sceglie la **forma**, e una forma non ha misura.
 */
const RATEO_MAX = 1
const VERSO_MAX = 0.3

/**
 * Di quanto una lettera puo' spostare gli occhi, in piu' o in meno.
 *
 * Sei unita' sono tre quarti dell'occhio socchiuso: abbastanza perche' una
 * lettera si veda, poco abbastanza perche' non possa da sola spalancarli o
 * chiuderli del tutto. Quello lo decide la curva del volume, ed e' giusto che
 * resti l'ultima parola.
 */
const OCCHI_SCARTO_MAX = 6

/** Il tremore piu' forte che si puo' chiedere con un pin. */
const TREMORE_MASSIMO = 4

/** E l'occhio piu' aperto: sopra c'e' la frangia, che comincia a 58. */
const OCCHI_MASSIMO = 18

/** Le due curve di serie, per i pulsanti che rimettono le cose com'erano. */
const TREMORE_DI_SERIE = [0, 0.1, 0.38, 0.84, 1.5]
const OCCHI_DI_SERIE = [8.5, 8.75, 9.85, 12.15, 16]

/**
 * Una curva: cinque pin da trascinare, uno ogni quarto di volume.
 *
 * Un cursore solo avrebbe risposto a «quanto» e non a «quando», e le due
 * domande sono diverse: c'e' chi vuole la faccia ferma fino a meta' scala e
 * scossa solo gridando, e chi la vuole viva sempre. Con cinque punti si
 * disegna la risposta invece di sceglierla fra due.
 *
 * Una sola per tutte e due — il tremore e gli occhi — perche' l'asse
 * orizzontale e' lo stesso: il volume della voce. Cambia solo cosa misura
 * l'altezza, e quello lo dice `massimo`.
 */
function Curva({
  punti,
  massimo,
  descrizione,
  cambia
}: {
  punti: number[]
  massimo: number
  descrizione: string
  cambia: (nuovi: number[]) => void
}): React.JSX.Element {
  const { t } = usaT()
  const tela = useRef<SVGSVGElement>(null)
  const [preso, setPreso] = useState<number | null>(null)

  const LARGO = 260
  const ALTO = 120
  const BORDO = 14
  const ascissa = (i: number): number => BORDO + (i / (punti.length - 1)) * (LARGO - BORDO * 2)
  const ordinata = (v: number): number => ALTO - BORDO - (v / massimo) * (ALTO - BORDO * 2)

  /*
   * Il valore si ricava dalla posizione vera del puntatore, non da quella
   * dentro al viewBox: l'SVG e' disegnato su una griglia da 260 e a schermo
   * puo' essere largo qualunque cosa.
   */
  const trascina = (evento: React.PointerEvent): void => {
    if (preso === null || !tela.current) return
    const scatola = tela.current.getBoundingClientRect()
    const dove = ((evento.clientY - scatola.top) / scatola.height) * ALTO
    const valore = ((ALTO - BORDO - dove) / (ALTO - BORDO * 2)) * massimo
    const nuovi = [...punti]
    nuovi[preso] = Math.max(0, Math.min(massimo, Math.round(valore * 20) / 20))
    cambia(nuovi)
  }

  return (
    <div className="space-y-1.5">
      <svg
        ref={tela}
        viewBox={'0 0 ' + LARGO + ' ' + ALTO}
        className="w-full max-w-md touch-none select-none rounded-xl border border-bordo bg-fondo"
        onPointerMove={trascina}
        onPointerUp={() => setPreso(null)}
        onPointerLeave={() => setPreso(null)}
        role="img"
        aria-label={descrizione}
      >
        {punti.map((_, i) => (
          <line
            key={'riga' + i}
            x1={ascissa(i)}
            y1={BORDO}
            x2={ascissa(i)}
            y2={ALTO - BORDO}
            stroke="var(--color-bordo)"
            strokeWidth="1"
          />
        ))}
        <polyline
          points={punti.map((v, i) => ascissa(i) + ',' + ordinata(v)).join(' ')}
          fill="none"
          stroke="var(--color-vivo)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {punti.map((v, i) => (
          <circle
            key={i}
            cx={ascissa(i)}
            cy={ordinata(v)}
            r={preso === i ? 8 : 6}
            fill="var(--color-vivo)"
            stroke="var(--color-fondo)"
            strokeWidth="2"
            className="cursor-ns-resize"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              setPreso(i)
            }}
          />
        ))}
      </svg>
      <Didascalia come="div" className="flex max-w-md justify-between">
        {punti.map((v, i) => (
          <span key={i} className="numeri">
            {v.toFixed(2)}
          </span>
        ))}
      </Didascalia>
      <Didascalia come="div" className="flex max-w-md justify-between">
        <span>{t('silent')}</span>
        <span>{t('half voice')}</span>
        <span>{t('full voice')}</span>
      </Didascalia>
    </div>
  )
}

/** Un cursore con il suo numero: meta' del valore di questa pagina sta qui. */
function Manopola({
  nome,
  valore,
  minimo,
  massimo,
  cambia,
  spento = false
}: {
  nome: string
  valore: number
  minimo: number
  massimo: number
  cambia: (v: number) => void
  spento?: boolean
}): React.JSX.Element {
  return (
    <label className={'block ' + (spento ? 'opacity-50' : '')}>
      <span className="mb-1 flex items-baseline justify-between text-xs text-testo-2">
        {nome}
        <span className="numeri text-testo-3">{valore.toFixed(2)}</span>
      </span>
      <input
        type="range"
        min={Math.round(minimo * 100)}
        max={Math.round(massimo * 100)}
        value={Math.round(valore * 100)}
        disabled={spento}
        onChange={(e) => cambia(Number(e.target.value) / 100)}
        className="h-1 w-full accent-vivo"
      />
    </label>
  )
}

export default function BancoDiProva({
  impostazioni,
  utente,
  salva
}: {
  impostazioni: Impostazioni
  utente: Utente
  salva: (modifiche: Partial<Impostazioni>) => Promise<Impostazioni>
}): React.JSX.Element {
  const { t } = usaT()
  const voci: SuonoBocca[] = tabella(impostazioni.vociTarate as SuonoBocca[] | null)
  /** Avvisa se mancano i profili spettrali della nuova taratura. */
  const vecchia = tarataDaVecchio(impostazioni.vociTarate as SuonoBocca[] | null)

  const vociRef = useRef(voci)
  vociRef.current = voci
  const puliziaPresa = useRef<(() => void) | null>(null)

  const [scelto, setScelto] = useState('u')
  const [voce, setVoce] = useState(0.8)
  const [dalVivo, setDalVivo] = useState(false)
  const [zittito, setZittito] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  const suono = voci.find((s) => s.chiave === scelto) ?? voci[0]

  /*
   * Cio' che il personaggio legge sta in un ref, non nello stato.
   *
   * Il disegno lo rilegge sessanta volte al secondo dentro al suo
   * `requestAnimationFrame`: passandolo come stato, ogni fotogramma del
   * microfono dal vivo ridisegnerebbe l'intera pagina delle impostazioni.
   */
  const vivi = useRef({ voce: 0.8, bocca: BOCCA_ZITTA as Bocca })
  // La chiave viaggia insieme alla bocca: senza, l'atlante mostrerebbe sempre
  // la stessa casella mentre si passa da una lettera all'altra qui accanto.
  if (!dalVivo) vivi.current = { voce, bocca: { ...suono.bocca, chiave: suono.chiave } }

  const battuta = useRef(0)
  const leggiVoce = useCallback(() => vivi.current.voce, [])
  const leggiBocca = useCallback(() => vivi.current.bocca, [])
  const leggiApplauso = useCallback(() => {
    if (!battuta.current) return 0
    const passato = performance.now() - battuta.current
    if (passato < 50) return passato / 50
    if (passato < 400) return 1 - (passato - 50) / 350
    return 0
  }, [])

  /** Cambia la bocca di un suono e la salva: la tabella e' una sola cosa. */
  const cambiaBocca = (dentro: Partial<Bocca>): void => {
    void salva({
      vociTarate: voci.map((s) =>
        s.chiave === scelto ? { ...s, bocca: { ...s.bocca, ...dentro } } : s
      )
    })
  }

  /*
   * Il microfono dal vivo, con la stessa elaborazione della chiamata.
   *
   * Si accende premendo, e mai da solo: aprire il microfono perche' qualcuno e'
   * entrato in una pagina sarebbe una sorpresa, e le sorprese di questa specie
   * sono le peggiori.
   */
  const [letta, setLetta] = useState<Bocca>(BOCCA_ZITTA)
  /**
   * Cosa sta misurando adesso, e a che distanza sta da ogni lettera.
   *
   * E' la finestra sul meccanismo, e senza di lei una taratura che non
   * funziona non si puo' aggiustare: si vede che la bocca sbaglia e non si sa
   * se sbaglia perche' il punto misurato finisce lontano dall'impronta, o
   * perche' due impronte sono finite una sopra all'altra. Sono due guasti
   * diversi con due rimedi diversi, e dall'esterno si somigliano.
   */
  const [misura, setMisura] = useState<{
    rapporti: Rapporti
    vicini: { chiave: string; distanza: number }[]
  } | null>(null)
  const provaRef = useRef<Prova | null>(null)
  // L'automute acceso spegne il guadagno automatico, che si sceglie aprendo:
  // accenderlo o spegnerlo riapre la prova, muoverne la soglia no.
  const automuteAcceso = (impostazioni.sogliaMicrofono ?? 0) > 0
  useEffect(() => {
    if (!dalVivo) return
    let vivo = true
    let aperta: Prova | null = null
    let giro = 0

    // Con la **stessa** elaborazione della chiamata: la taratura registra
    // com'e' fatto uno spettro in questa voce, e uno spettro pulito non e' lo
    // stesso spettro di uno passato per la soppressione del rumore. Vedi
    // `Elaborazione` in `lib/provaMicrofono.ts`. Adesso e' davvero la stessa:
    // gli stessi vincoli della catena (`vincoliMicrofono`, con la regola del
    // guadagno automatico spento sotto l'automute) e lo stesso RNNoise davanti
    // all'analizzatore quando la soppressione e' quella forte. Prima qui il
    // conto era rifatto a mano, e il guadagno automatico restava acceso anche
    // con l'automute: si tarava una voce che in chiamata non esisteva.
    void avviaProva(impostazioni.microfonoId ?? null, impostazioni.microfonoNome ?? null, {
      modo: impostazioni.modoAudio ?? 'voce',
      eco: impostazioni.cancellazioneEco ?? 'auto',
      rumore: impostazioni.soppressioneRumore ?? 'auto',
      soglia: impostazioni.sogliaMicrofono ?? 0
    })
      .then((prova) => {
        if (!vivo) return void prova.chiudi()
        aperta = prova
        provaRef.current = prova
        setErrore(null)
        giro = window.setInterval(() => {
          const grezzo = prova.livello()
          const rapporti = prova.rapporti()
          const bocca = boccaDaMisura(rapporti, grezzo, vociRef.current)
          vivi.current = { voce: passoBocca(vivi.current.voce, grezzo), bocca }
          setLetta(bocca)
          setMisura(grezzo >= SOGLIA_BOCCA
            ? { rapporti, vicini: distanze(rapporti, vociRef.current) } : null)
        }, PASSO_BOCCA_MS)
      })
      .catch((e) => vivo && setErrore((e as Error).message))

    return () => {
      vivo = false
      window.clearInterval(giro)
      puliziaPresa.current?.()
      provaRef.current = null
      void aperta?.chiudi()
    }
    // Cambiando modo audio o cancellazione dell'eco il microfono va riaperto:
    // l'elaborazione e' decisa all'apertura, e una taratura fatta con l'altra
    // registrerebbe uno spettro che in chiamata non si sentira' mai.
  }, [
    dalVivo,
    impostazioni.microfonoId,
    impostazioni.microfonoNome,
    impostazioni.modoAudio,
    impostazioni.cancellazioneEco,
    impostazioni.soppressioneRumore,
    automuteAcceso
  ])

  // -- La taratura ------------------------------------------------------------

  /**
   * A che punto sta la taratura: quale lettera, e quale dei tre modi.
   *
   * Un numero solo e non due: `passo` conta le prese tutte in fila — lettera
   * per lettera, modo per modo — e le due coordinate si ricavano dividendo.
   * Con due contatori ci sarebbero due modi di essere fuori sincrono.
   */
  const [passo, setPasso] = useState<number | null>(null)
  /** I fotogrammi buoni di ogni presa, per chiave: `preso['a'][1]` e' la seconda. */
  const [preso, setPreso] = useState<Record<string, Rapporti[][]>>({})
  const [inPresa, setInPresa] = useState(false)
  const [guaio, setGuaio] = useState<string | null>(null)

  const [preparazione, setPreparazione] = useState(false)
  const [solo, setSolo] = useState<string | null>(null)
  const [esitoTaratura, setEsitoTaratura] = useState<string | null>(null)

  useEffect(() => {
    puliziaPresa.current?.()
    setInPresa(false)
    setPreparazione(false)
    setPasso(null)
    setPreso({})
  }, [dalVivo, impostazioni.microfonoId, impostazioni.microfonoNome,
    impostazioni.modoAudio, impostazioni.cancellazioneEco, impostazioni.soppressioneRumore,
    automuteAcceso])

  const registra = (): void => {
    const prova = provaRef.current
    if (!prova || passo === null || inPresa) return
    setInPresa(true)
    setPreparazione(true)
    setGuaio(null)
    const chiave = voci[Math.floor(passo / MODI.length)].chiave
    const quale = passo % MODI.length
    const fondo: number[] = []
    const fotogrammi: (Rapporti | null)[] = []
    let annullata = false
    let soglia = SOGLIA_BOCCA
    let pronta = false
    const giro = window.setInterval(() => {
      const livello = prova.livello()
      if (!pronta) fondo.push(livello)
      else fotogrammi.push(livello >= soglia ? prova.rapporti() : null)
    }, PASSO_BOCCA_MS)
    const avvio = window.setTimeout(() => {
      fondo.sort((a, b) => a - b)
      soglia = Math.max(SOGLIA_BOCCA, (fondo[Math.floor(fondo.length / 2)] ?? 0) * 2.5)
      pronta = true
      setPreparazione(false)
    }, 700)
    const fine = window.setTimeout(() => {
      window.clearInterval(giro)
      const buoni = preparaPresa(fotogrammi)
      if (buoni.length < MINIMO_FOTOGRAMMI) {
        setInPresa(false)
        setGuaio(
          t('I did not pick up enough clean sound. Wait for «Listening», then repeat the sound twice for about a second; move closer to the microphone if your voice is faint.'
          )
        )
        return
      }
      const sue = [...(preso[chiave] ?? [])]
      sue[quale] = buoni
      const raccolta = { ...preso, [chiave]: sue }
      setPreso(raccolta)
      const finita = solo ? quale === MODI.length - 1 : passo === voci.length * MODI.length - 1
      if (!finita) {
        setPasso(passo + 1)
        setInPresa(false)
        return
      }
      const nuove = vociRef.current.map((s) => raccolta[s.chiave]?.length === MODI.length
        ? taraSuono(s, raccolta[s.chiave]) : s)
      const avvisi = verificaTaratura(nuove, raccolta)
      void salva({ vociTarate: nuove }).then(() => {
        if (annullata) return
        setEsitoTaratura(avvisi.length
          ? t('Calibration saved. Worth redoing: {quali}. You can redo single letters below.', {
              quali: avvisi.join('; ')
            })
          : t('Calibration saved. The check takes tell the recorded letters apart; now try speaking normally.'))
        setPasso(null)
        setPreso({})
        setSolo(null)
        setInPresa(false)
      }).catch((e: Error) => {
        if (annullata) return
        setGuaio(
          t('Saving failed: {perche’}. Press Record to try the last take again.', {
            'perche’': e.message
          })
        )
        setInPresa(false)
      })
    }, 700 + TARATURA_MS)
    puliziaPresa.current = () => {
      annullata = true
      window.clearInterval(giro)
      window.clearTimeout(avvio)
      window.clearTimeout(fine)
    }
  }

  return (
    <>
      <Sezione
        titolo={t('The face, one sound at a time')}
        sotto={t('Every sound has a mouth, and you draw it. While you speak, the character blends between the mouths of the sounds closest to what it hears: no formula in between.')}
      >
        <div className="flex flex-wrap items-start gap-5">
          <div className="flex h-52 w-52 shrink-0 items-center justify-center rounded-xl border border-bordo bg-fondo">
            <div className="aspect-square h-[88%]">
              <Personaggio
                identita={'u' + utente.id}
                zittito={zittito}
                livello={leggiVoce}
                bocca={leggiBocca}
                applauso={leggiApplauso}
                curva={impostazioni.tremoreCorpo}
                curvaOcchi={impostazioni.aperturaOcchi}
                atlante={
                  impostazioni.boccaStile === 'atlante'
                    ? (impostazioni.atlanteBocca ?? null)
                    : null
                }
              />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {voci.map((s) => (
                <button
                  key={s.chiave}
                  type="button"
                  disabled={dalVivo}
                  onClick={() => setScelto(s.chiave)}
                  className={
                    'h-9 w-9 rounded-lg border text-sm transition-colors disabled:opacity-40 ' +
                    (s.chiave === scelto
                      ? 'border-vivo bg-vivo/15 text-vivo'
                      : 'border-bordo bg-fondo-2 text-testo-2 hover:border-fondo-3 hover:text-testo')
                  }
                >
                  {s.chiave}
                </button>
              ))}
            </div>

            <Manopola
              nome={t('Voice volume')}
              valore={voce}
              minimo={0}
              massimo={1.5}
              cambia={setVoce}
              spento={dalVivo}
            />
            {/* I due ratei della forma. Il volume li moltiplica tutti e due
                per lo stesso numero, quindi qui si decide che **bocca** e' la
                lettera e mai quanto e' grande: tirando il cursore del volume
                qui sopra, la forma scelta non cambia — cambia la misura. */}
            <Manopola
              nome={t('Width of «{suono}»', { suono: suono.chiave })}
              valore={dalVivo ? letta.larga : suono.bocca.larga}
              minimo={0}
              massimo={RATEO_MAX}
              cambia={(v) => cambiaBocca({ larga: v })}
              spento={dalVivo}
            />
            <Manopola
              nome={t('Height of «{suono}»', { suono: suono.chiave })}
              valore={dalVivo ? letta.alta : suono.bocca.alta}
              minimo={0}
              massimo={RATEO_MAX}
              cambia={(v) => cambiaBocca({ alta: v })}
              spento={dalVivo}
            />
            <Manopola
              nome={t('Grows upward ↔ towards the chin')}
              valore={dalVivo ? letta.verso : suono.bocca.verso}
              minimo={-VERSO_MAX}
              massimo={VERSO_MAX}
              cambia={(v) => cambiaBocca({ verso: v })}
              spento={dalVivo}
            />
            {/* Il quarto, che bocca non e'. Sta qui perche' e' la stessa
                domanda degli altri tre — «cosa fa la faccia dicendo questa
                lettera» — e perche' e' qui che si vede la risposta: si sceglie
                la lettera, si tira il cursore, e l'occhio accanto cambia. */}
            <Manopola
              nome={t('Eyes on «{suono}»: more closed ↔ more open', {
                suono: suono.chiave
              })}
              valore={dalVivo ? letta.occhi : suono.bocca.occhi}
              minimo={-OCCHI_SCARTO_MAX}
              massimo={OCCHI_SCARTO_MAX}
              cambia={(v) => cambiaBocca({ occhi: v })}
              spento={dalVivo}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Bottone tono="fantasma" onClick={() => (battuta.current = performance.now())}>
            {t('Clap')}
          </Bottone>
          <Bottone tono="fantasma" onClick={() => setZittito(!zittito)}>
            {zittito ? t('Unmute') : t('Mute them')}
          </Bottone>
          <Bottone tono={dalVivo ? 'vivo' : 'fantasma'} onClick={() => setDalVivo(!dalVivo)}>
            {dalVivo ? t('Close the microphone') : t('Speak into the microphone')}
          </Bottone>
          <Bottone tono="fantasma" onClick={() => void salva({ vociTarate: null })}>
            {t('Put everything back as it was')}
          </Bottone>
        </div>

        {errore && <p className="text-xs text-male">{t(errore)}</p>}

        {dalVivo && (
          <p className="text-xs leading-relaxed text-testo-3">
            {t('The three sliders show the mouth the detector is picking right now, blended between the calibrated sounds. Say «u», «a», «i»: if the mouth does not look like the one you drew for that sound, the fault is in the fingerprint — and it gets fixed with the calibration below, not by moving the sliders.'
            )}
          </p>
        )}
      </Sezione>

      {/* L'atlante sta **dopo** la bocca disegnata e prima della taratura, ed
          e' l'ordine in cui si lavora: prima si guarda come viene, poi si
          decide con che cosa disegnarla, e alla fine si tara la voce — che e'
          l'unico passo che vale per tutti e due i sistemi. */}
      <AtlanteBocche impostazioni={impostazioni} salva={salva} />

      <Sezione
        titolo={t('The calibration')}
        sotto={t('Repeat the sound, not the name of the letter, in three takes. Wait for the signal and make two roughly one-second sounds with a short pause between. Use your normal voice, then a little higher and a little lower, without shouting or whispering. At the end we check which letters are still being confused.')}
      >
        {!dalVivo && (
          <p className="text-xs leading-relaxed text-testo-3">
            {t('The microphone is needed: turn it on above with <<Speak into the microphone>>.')}
          </p>
        )}

        {/* La taratura vecchia non e' rotta — le bocche restano, e le impronte
            di serie funzionano come hanno sempre funzionato — ma e' meta' del
            lavoro buttato, e chi l'ha fatto ha il diritto di saperlo invece di
            chiedersi perche' la sua voce non venga riconosciuta meglio. */}
        {/* La finestra sul meccanismo: cosa si sta misurando adesso, e quanto
            dista da ogni lettera. Uno vuol dire «lontano un bersaglio»: sotto
            a uno e' dentro, sopra a due e' un'altra lettera.

            Serve a distinguere i due guasti che da fuori si somigliano — il
            punto misurato che finisce lontano da tutto, e due impronte finite
            una sopra all'altra — perche' hanno due rimedi diversi. */}
        {dalVivo && passo === null && (
          <div className="rounded-xl border border-bordo bg-fondo p-3">
            <div className="flex items-center justify-between gap-2">
              <Etichetta>
                {t('What I am hearing')}
              </Etichetta>
              <Numero>
                {misura
                  ? ASSI.map((asse) => `${asse.slice(0, 3)} ${misura.rapporti[asse].toFixed(2)}`).join(
                      ' · '
                    )
                  : t('silence')}
              </Numero>
            </div>

            <div className="mt-2 space-y-1">
              {(misura?.vicini ?? []).slice(0, 4).map((v, posto) => (
                <div key={v.chiave} className="flex items-center gap-2">
                  <span
                    className={`w-6 shrink-0 text-sm ${posto === 0 ? 'text-vivo' : 'text-testo-3'}`}
                  >
                    {v.chiave}
                  </span>
                  {/* La barra si accorcia allontanandosi: piena e' addosso
                      all'impronta, vuota e' a tre bersagli di distanza. */}
                  <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-fondo-3">
                    <span
                      className={`block h-full rounded-full ${posto === 0 ? 'bg-vivo' : 'bg-testo-3'}`}
                      style={{ width: `${Math.max(0, 100 - (v.distanza / 3) * 100).toFixed(0)}%` }}
                    />
                  </span>
                  <Numero misura={10} className="w-10 shrink-0 text-right">
                    {v.distanza.toFixed(2)}
                  </Numero>
                </div>
              ))}
              {!misura && (
                <p className="text-xs leading-relaxed text-testo-3">
                  {t('Say a vowel and hold it: the letter at the top is the one the detector is picking. If it is not the one you are saying, the calibration below is the cure.'
                  )}
                </p>
              )}
            </div>
          </div>
        )}

        {vecchia && (
          <Avviso tono="attenzione">
            {t('The recogniser has been updated and the saved calibration has to be redone. Do all the letters again to sharpen the difference between similar sounds. The mouths you drew stay saved.'
            )}
          </Avviso>
        )}

        {dalVivo && passo === null && (
          <div className="flex flex-wrap items-center gap-2">
            <Bottone tono="vivo" onClick={() => { setPreso({}); setSolo(null); setEsitoTaratura(null); setGuaio(null); setPasso(0) }}>
              {impostazioni.vociTarate ? t('Redo the calibration') : t('Start the calibration')}
            </Bottone>
            <span className="text-xs text-testo-3">
              {!impostazioni.vociTarate
                ? t('It is using the default one.')
                : vecchia
                  ? t('Calibrated, but with the old system.')
                  : t('Calibrated on your voice: {quante} takes per letter.', { quante: MODI.length })}
            </span>
          </div>
        )}

        {dalVivo && passo !== null && (
          <div className="space-y-2 rounded-xl border border-bordo bg-fondo p-4">
            <p className="text-sm text-testo">
              {t(voci[Math.floor(passo / MODI.length)].dice)} —{' '}
              <strong>{t(MODI[passo % MODI.length].dice)}</strong>
            </p>
            <p className="text-xs text-testo-3">
              {t('Letter {lettera} of {lettere}, take {presa} of {prese}. Wait for «Listening», then say only the sound shown. For F, M and L do not add vowels.', {
                lettera: Math.floor(passo / MODI.length) + 1,
                lettere: voci.length,
                presa: (passo % MODI.length) + 1,
                prese: MODI.length
              })}
            </p>
            {/* La barra di quanto manca: ventisette prese sono tante, e senza
                un segno di avanzamento sembrano infinite. */}
            <span className="block h-1 w-full overflow-hidden rounded-full bg-fondo-3">
              <span
                className="block h-full rounded-full bg-vivo transition-all"
                style={{ width: `${((passo / (voci.length * MODI.length)) * 100).toFixed(1)}%` }}
              />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Bottone tono="vivo" disabled={inPresa} onClick={registra}>
                {inPresa ? (preparazione ? t('A moment of silence...') : t('Listening...')) : t('Record')}
              </Bottone>
              <Bottone
                tono="fantasma"
                disabled={inPresa}
                onClick={() => { setPasso(null); setPreso({}); setSolo(null) }}
              >
                {t('Cancel')}
              </Bottone>
            </div>
          </div>
        )}

        {dalVivo && passo === null && !vecchia && impostazioni.vociTarate && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-testo-3">{t('Redo only:')}</span>
            {voci.map((s, i) => (
              <Bottone key={s.chiave} tono="fantasma" onClick={() => {
                setPreso({}); setSolo(s.chiave); setGuaio(null); setEsitoTaratura(null)
                setPasso(i * MODI.length)
              }}>{s.chiave.toUpperCase()}</Bottone>
            ))}
          </div>
        )}
        {esitoTaratura && <p role="status" className="mt-3 text-xs leading-relaxed text-testo-2">{esitoTaratura}</p>}
        {guaio && <p className="text-xs leading-relaxed text-attenzione">{t(guaio)}</p>}
      </Sezione>

      <Sezione
        titolo={t('The eyes')}
        sotto={t('How open they are at each volume. Drag the points: silence on the left, full voice on the right. Each letter then shifts them its own way, and that gets calibrated above, one sound at a time.')}
      >
        <Curva
          punti={impostazioni.aperturaOcchi ?? OCCHI_DI_SERIE}
          massimo={OCCHI_MASSIMO}
          descrizione={t('How open the eyes are: five points to drag')}
          cambia={(punti) => void salva({ aperturaOcchi: punti })}
        />
        <div className="flex flex-wrap gap-2">
          <Bottone tono="fantasma" onClick={() => void salva({ aperturaOcchi: [...OCCHI_DI_SERIE] })}>
            {t('Put it back as it was')}
          </Bottone>
          {/* Una riga piatta all'altezza del riposo: gli occhi restano quelli
              di chi ascolta, qualunque cosa esca dal microfono. E' la risposta
              a «voglio poter alzare la voce senza spalancare gli occhi», ed e'
              un pulsante e non tre trascinamenti. */}
          <Bottone
            tono="fantasma"
            onClick={() => void salva({ aperturaOcchi: [8.5, 8.5, 8.5, 8.5, 8.5] })}
          >
            {t('Always the same')}
          </Bottone>
          <Bottone
            tono="fantasma"
            onClick={() => void salva({ aperturaOcchi: [8.5, 10, 12, 14, 16] })}
          >
            {t('They grow slowly')}
          </Bottone>
        </div>
        <p className="text-xs leading-relaxed text-testo-3">
          {t('The eyes do not shake on their own: what you see at full voice is the whole face shaking, and that is the curve below. To speak loudly without anything vibrating, pull it down on the right.'
          )}
        </p>
      </Sezione>

      <Sezione
        titolo={t('The shiver')}
        sotto={t('How much the character shakes at each volume. Drag the points: silence on the left, full voice on the right. It applies to every character you see, and changes nothing for anyone else.')}
      >
        <Curva
          punti={impostazioni.tremoreCorpo ?? TREMORE_DI_SERIE}
          massimo={TREMORE_MASSIMO}
          descrizione={t('The shiver curve: five points to drag')}
          cambia={(punti) => void salva({ tremoreCorpo: punti })}
        />
        <div className="flex flex-wrap gap-2">
          <Bottone tono="fantasma" onClick={() => void salva({ tremoreCorpo: [...TREMORE_DI_SERIE] })}>
            {t('Put it back as it was')}
          </Bottone>
          <Bottone tono="fantasma" onClick={() => void salva({ tremoreCorpo: [0, 0, 0, 0, 0] })}>
            {t('Completely still')}
          </Bottone>
        </div>
        <p className="text-xs leading-relaxed text-testo-3">
          {t('The mouth’s one is something else and does not go through here: it only starts above a certain threshold — when shouting — and it is four times stronger.')}
        </p>
      </Sezione>

      <Sezione
        titolo={t('The sounds')}
        sotto={t('Every one the app can make. They follow the volume knobs in the Audio settings: at zero you hear nothing.')}
      >
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {SUONI.map((quale) => (
            <button
              key={quale}
              type="button"
              onClick={() => suona(quale)}
              className="rounded-lg border border-bordo bg-fondo-2 px-3 py-2 text-left text-xs text-testo-2 transition-colors hover:border-vivo hover:text-testo"
            >
              {t(NOMI_SUONI[quale])}
            </button>
          ))}
        </div>
      </Sezione>
    </>
  )
}
