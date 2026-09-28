import { useEffect, useRef, useState } from 'react'
import type { ModoAudioSistema, Sorgente, Stereo } from '@shared/tipi'
import { PRESET_SCHERMO, type PresetSchermo } from '@shared/qualita'
import { ponte } from '../ponte'
import { usaDispositivi } from '../lib/usaDispositivi'
import { missaggioFraLeUscite, vociNellaCondivisione } from '../lib/loopbackSporco'
import { Avviso, Bottone, Didascalia, Numero } from '../ui'
import { Altoparlante, Giu, Lente, SchermoCondividi, Spunta, Video } from '../icone'
import { frase, usaT } from '../lib/usaLingua'

type Categoria = 'schermi' | 'applicazioni' | 'dispositivi'
export type ModalitaSceltaSorgente = 'nuova' | 'cambia-video' | 'cambia-audio'

const CATEGORIE: [Categoria, string][] = [
  ['schermi', frase('Screens')],
  ['applicazioni', frase('Applications')],
  ['dispositivi', frase('Devices')]
]

/**
 * Le tre disposizioni possibili dei due occhi.
 *
 * Lo si dichiara perche' non si vede: un fotogramma side-by-side e due
 * finestre affiancate sono la stessa immagine, e nessun programma puo'
 * distinguerle. Da qui esce l'attributo che leggono gli altri.
 */
const STEREO: [Stereo, string, string][] = [
  [
    'no',
    frase('Normal'),
    frase(frase('A video like any other. It is the right answer for a screen, a window or a webcam.'))
  ],
  [
    'sbs',
    frase('Side by side'),
    frase('The two eyes next to each other inside the same frame — which is how a headset almost always outputs. Anyone watching on a monitor will see just one, full screen, instead of the double.')
  ],
  [
    'ou',
    frase('Over and under'),
    frase('The two eyes stacked: left on top, right below. Less common than side-by-side, some capture cards and some games use it.')
  ]
]

const AUDIO: [ModoAudioSistema, string, string][] = [
  ['niente', frase('None'), frase('Only the video goes: whatever plays on your computer stays with you.')],
  ['condiviso', frase('Along with the video'), frase('They hear it and you keep hearing it too.')],
  [
    'soloRemoto',
    frase('To them only'),
    // Il prezzo di questa voce, scritto dove si sceglie e non dopo: e' l'unica
    // che passa ancora dal loopback di tutto il sistema, perche' e' l'unico che
    // sa anche mutare il suono qui. Vedi `lib/audioProcesso.ts`.
    frase(
      frase('They hear it, on your side it stays muted. It does take all of the computer’s audio, PulseTalk included.')
    )
  ]
]

const BITRATE_AUDIO: [number, string, string][] = [
  [510_000, frase('Highest'), frase('510 kbit/s stereo. Music, no compromises.')],
  [256_000, frase('Higher'), frase(frase('256 kbit/s. Near indistinguishable, half the bandwidth.'))],
  [128_000, frase('Lightest'), frase('128 kbit/s. For slow lines.')]
]

/**
 * Cosa condividere, e come.
 *
 * Le anteprime prendono tutta l'altezza che c'e', e i settaggi stanno su una
 * riga sola in fondo. Prima era il contrario — mezza finestra di riquadri
 * descrittivi e una feritoia per le anteprime — e la scelta vera, cioe' quale
 * schermo, era quella che si vedeva peggio. I dettagli non sono spariti: sono
 * dentro alle tendine, e compaiono passandoci sopra col cursore.
 */
export default function SceltaSorgente({
  presetIniziale,
  audioIniziale,
  altoparlanteScelto,
  modalita = 'nuova',
  conferma,
  chiudi
}: {
  presetIniziale: string
  audioIniziale: ModoAudioSistema
  /**
   * Su quale uscita suona PulseTalk, se qualcuno l'ha scelta.
   *
   * Serve a sapere se le voci degli altri finiranno nella condivisione: vedi
   * `vociNellaCondivisione`. Vuoto vuol dire «quella predefinita di Windows»,
   * che e' esattamente quella che il loopback cattura.
   */
  altoparlanteScelto: string | null
  modalita?: ModalitaSceltaSorgente
  conferma: (
    sorgente: Sorgente | null,
    preset: PresetSchermo,
    audio: ModoAudioSistema,
    soloAudio: boolean,
    bitrateAudio: number,
    permettiInterazione: boolean,
    stereo: Stereo
  ) => void
  chiudi: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const [sorgenti, setSorgenti] = useState<Sorgente[] | null>(null)
  const [scelta, setScelta] = useState<string | null>(null)
  const [presetId, setPresetId] = useState(presetIniziale)
  const [audio, setAudio] = useState<ModoAudioSistema>(audioIniziale)
  const [categoria, setCategoria] = useState<Categoria>('schermi')

  /**
   * Solo l'audio, senza immagine.
   *
   * Per la musica il video non e' un di piu': e' un danno. Trenta megabit al
   * secondo per mostrare la finestra ferma di un lettore, mentre quello che
   * conta sono i 510 kbit dell'audio.
   */
  const [soloAudio, setSoloAudio] = useState(modalita === 'cambia-audio')
  const [bitrateAudio, setBitrateAudio] = useState(510_000)

  /**
   * Se gli altri possono indicare punti su questa condivisione.
   *
   * Acceso di partenza, perche' e' il motivo per cui la condivisione esiste:
   * si mostra qualcosa per parlarne insieme. Si toglie quando si mostra una
   * cosa e basta, e gli aloni sopra sarebbero solo un disturbo.
   */
  const [permettiInterazione, setPermettiInterazione] = useState(true)

  /**
   * Due occhi dentro allo stesso fotogramma: la condivisione di un visore.
   *
   * Spento quasi sempre, e non si puo' indovinare: un fotogramma side-by-side e
   * due finestre affiancate hanno la stessa forma, quindi lo deve dire chi
   * condivide. Serve a chi guarda da un monitor — che vedra' un occhio solo
   * invece del doppione — e alla pagina per il visore, che senza questa riga
   * non saprebbe dove tagliare.
   */
  const [stereo, setStereo] = useState<Stereo>('no')

  const { per, tutti } = usaDispositivi()
  /**
   * L'uscita da cui il loopback prende e' un missaggio, se lo e'.
   *
   * Vale la pena dirlo prima e non dopo: chi condivide non si sente mai da
   * solo — la sua voce esce dal suo microfono e torna dentro alla condivisione
   * senza passare dalle sue casse — quindi l'unico modo di accorgersene e' che
   * qualcuno dall'altra parte lo dica. Quando succede, di solito e' passata
   * mezz'ora.
   */
  const missaggio = missaggioFraLeUscite(tutti)
  const dispositivi: Sorgente[] = per('videoinput').map((d) => ({
    id: d.deviceId,
    nome: d.label || t('Unnamed device'),
    tipo: 'dispositivo' as const,
    anteprima: '',
    icona: null,
    schermoId: null,
    larghezza: 0,
    altezza: 0
  }))

  useEffect(() => {
    void ponte.sorgenti().then(setSorgenti)
  }, [])

  const preset = PRESET_SCHERMO.find((p) => p.id === presetId) ?? PRESET_SCHERMO[0]

  // Nel browser il selettore e' quello di Chrome: qui si sceglie solo la
  // qualita', e la sorgente la chiede il browser un istante dopo.
  const nelBrowser = !ponte.elettrone
  const catturaWebDisponibile =
    ponte.android || typeof navigator.mediaDevices?.getDisplayMedia === 'function'

  const diCategoria = (id: Categoria): Sorgente[] =>
    id === 'dispositivi'
      ? dispositivi
      : (sorgenti?.filter((s) => (id === 'schermi' ? s.tipo === 'schermo' : s.tipo === 'finestra')) ??
        [])

  const parti = (): void => {
    if (nelBrowser && !catturaWebDisponibile) return
    const sorgente = nelBrowser
      ? null
      : (sorgenti?.find((s) => s.id === scelta) ?? dispositivi.find((d) => d.id === scelta) ?? null)
    if (!nelBrowser && !sorgente) return
    conferma(sorgente, preset, audio, soloAudio, bitrateAudio, permettiInterazione, stereo)
  }

  const elenco = diCategoria(categoria)

  /**
   * Cosa e' stato scelto adesso: serve a dire *cosa* verra' mandato.
   *
   * Con la cattura per processo la risposta cambia da riquadro a riquadro -
   * l'audio di quell'applicazione, oppure quello del computer meno il nostro -
   * e sono due cose abbastanza diverse da doverle scrivere prima e non dopo.
   */
  const sceltaCorrente = sorgenti?.find((s) => s.id === scelta) ?? null

  return (
    // `fixed` e non `absolute`: la scelta di cosa condividere copre tutta
    // l'applicazione, non solo il riquadro della chiamata. Ancorata al primo
    // antenato posizionato — che e' la superficie dei riquadri — restava
    // schiacciata fra le colonne, con le anteprime grandi come francobolli
    // proprio nel momento in cui bisogna riconoscere una finestra fra venti.
    <div
      className="velo fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-0 backdrop-blur-sm sm:p-6"
      onClick={chiudi}
    >
      {/* Largo 72rem e non 64: e' la larghezza che serve alla riga dei
          settaggi per stare su una riga sola. A 64rem mancavano una decina di
          pixel, e Annulla e Condividi finivano a capo da soli mentre le
          tendine restavano sopra — due righe per un pannello mezzo vuoto. Il
          soprappiu' non e' sprecato: se lo prendono le anteprime, che sono la
          scelta vera. */}
      <div
        className="pannello flex h-full max-h-[46rem] w-full max-w-6xl flex-col overflow-hidden border border-bordo bg-fondo-2 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Titolo e schede sulla stessa riga: due righe separate costavano
            quaranta pixel di altezza che servono alle anteprime. */}
        <header className="flex shrink-0 items-center gap-5 border-b border-bordo px-5">
          <h2 className="py-4 font-semibold">
            {modalita === 'nuova'
              ? t('Share')
              : modalita === 'cambia-audio'
                ? t('Change the audio source')
                : t('Change window or screen')}
          </h2>

          {!nelBrowser && (
            <nav className="flex gap-1">
              {CATEGORIE.map(([id, nome]) => (
                <button
                  key={id}
                  onClick={() => setCategoria(id)}
                  className={`-mb-px border-b-2 px-3 py-4 text-sm transition-colors ${
                    categoria === id
                      ? 'border-vivo text-testo'
                      : 'border-transparent text-testo-3 hover:text-testo-2'
                  }`}
                >
                  {t(nome)}
                  <Numero className="ml-1.5">
                    {diCategoria(id).length}
                  </Numero>
                </button>
              ))}
            </nav>
          )}
        </header>

        {/* Le anteprime: tutta l'altezza che resta. */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {nelBrowser ? (
            <Avviso tono="neutro">
              {ponte.android
                ? t('Android will show its own confirmation after you press Share. The screen video is sent; the audio of other apps is not included.')
                : t('In the browser, Chrome decides what to show, a moment after you press Share. System audio is only there if you tick it in its window, and on Windows only when sharing a whole screen.')}
            </Avviso>
          ) : sorgenti === null ? (
            <p className="respiro text-testo-3">{t('looking at what is open…')}</p>
          ) : elenco.length === 0 ? (
            <Avviso tono="neutro">
              {categoria === 'dispositivi'
                ? t('No camera or capture card connected. Capture cards and webcams show up here, so you can show a console or an external camera as if it were a screen.')
                : categoria === 'schermi'
                  ? t('Windows returned no screens.')
                  : t('No open window to share.')}
            </Avviso>
          ) : (
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
              {elenco.map((s) => (
                <Riquadro key={s.id} sorgente={s} scelto={s.id === scelta} scegli={setScelta} />
              ))}
            </div>
          )}
        </div>

        {/* L'audio di sistema non e' "l'audio di questa finestra": e' cio' che
            esce dalle casse. Quando le casse sono un missaggio, dentro ci
            finisce anche il microfono, e dall'altra parte si sente chi parla
            due volte — una dalla sua traccia, una dentro alla condivisione,
            leggermente in ritardo. */}
        {/* Le voci degli altri dentro alla condivisione.

            Capita molto piu' spesso del missaggio, e per una ragione banale:
            basta non aver mai scelto un'uscita a mano. Si dice solo quando e'
            certo - con un'uscita scelta non si puo' sapere da qui se sia anche
            quella predefinita - perche' un avviso che compare a caso e' un
            avviso che si impara a chiudere senza leggere. */}
        {vociNellaCondivisione(altoparlanteScelto) &&
          ponte.audioDiSistema &&
          audio !== 'niente' &&
          // Con la cattura per processo le voci non ci finiscono mai, e
          // l'avviso sarebbe una bugia. Resta per «Solo a loro», che passa
          // ancora dal loopback di tutto il sistema perche' e' l'unico che sa
          // anche mutare il suono qui.
          !(ponte.audioPerApplicazione && audio === 'condiviso') && (
            <div className="shrink-0 border-t border-bordo px-5 pt-3">
              <Avviso tono="attenzione">
                {t('PulseTalk is playing on the Windows default output, which is exactly what this share captures: the voices of everyone in the call will end up in it, whoever is watching will hear their own come back, and everyone will hear each other twice. This capture takes the stream going to the default output — headphones have nothing to do with it, it is not an echo travelling through the air.'
                )}
                {ponte.audioPerApplicazione ? (
                  <>
                    {' '}
                    {t('With «Together with the video» this does not happen: there the audio is taken from the shared application, and PulseTalk stays out of it.')}
                  </>
                ) : (
                  <>
                    {' '}
                    {t('To avoid it, make PulseTalk play on an output')}{' '}
                    <strong>{t('different from the Windows default')}</strong>
                    {t(', from Settings › Audio. Or set the audio here to «None».')}
                  </>
                )}
              </Avviso>
            </div>
          )}

        {missaggio &&
          ponte.audioDiSistema &&
          audio !== 'niente' &&
          // Il missaggio e' un fatto dell'uscita audio, e la cattura per
          // processo dall'uscita non passa: prende il suono dove nasce.
          !(ponte.audioPerApplicazione && audio === 'condiviso') && (
          <div className="shrink-0 border-t border-bordo px-5 pt-3">
            <Avviso tono="attenzione">
              {t('The default audio output is')} <strong>{missaggio}</strong>
              {t(', which is a mix: your microphone will end up in the share too, and whoever listens will hear you twice. Pick a real output in Windows, or set the audio to «None» and let only the microphone speak. The same happens with «Listen to this device» switched on for the microphone, or with the sound card’s monitoring: those cannot be seen from here.')}
            </Avviso>
          </div>
        )}

        {/* Cosa verra' mandato, detto prima.

            Non e' un avviso di pericolo, e' il contrario: e' la riga che
            toglie la domanda «ma allora sentiranno anche le mie notifiche?».
            Compare solo quando la risposta e' certa, cioe' quando una sorgente
            e' gia' stata scelta. */}
        {ponte.audioPerApplicazione && audio === 'condiviso' && sceltaCorrente && (
          <div className="shrink-0 border-t border-bordo px-5 pt-3">
            <Avviso tono="neutro">
              {sceltaCorrente.tipo === 'finestra' ? (
                <>
                  <strong>{t('Only the audio from {cosa} will go out.', { cosa: sceltaCorrente.nome })}</strong>{' '}
                  {t('Notifications, other programs and the voices in this call stay out of it.')}
                </>
              ) : (
                <>
                  <strong>{t("The computer's audio will go out, except PulseTalk's own.")}</strong>{' '}
                  {t('The voices of people in the call do not enter the share, and nobody will hear themselves come back.'
                  )}
                </>
              )}
            </Avviso>
          </div>
        )}

        {/* I settaggi: tendine e interruttori a sinistra, i due pulsanti a
            destra. Il dettaglio sta dentro, e nel titolo che compare
            passandoci sopra.

            **Due gruppi e non una lista sola**, ed e' la differenza fra una
            riga e due. Con tutto dentro allo stesso `flex-wrap`, i pulsanti
            erano l'ultimo elemento della fila: bastava una tendina larga
            perche' Annulla e Condividi finissero a capo da soli sotto a un
            pannello mezzo vuoto — che e' esattamente cio' che succedeva. Adesso
            i pulsanti stanno in una scatola `shrink-0` fuori dal ritmo della
            fila, e a capo — quando lo schermo e' troppo stretto — vanno le
            tendine, dentro al loro gruppo, dove andare a capo non sposta
            niente. */}
        <div className="flex shrink-0 items-center gap-3 border-t border-bordo px-5 py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {!soloAudio && (
              <TendinaSorgente
                icona={<Lente />}
                etichetta={t('Quality')}
                valore={preset.nome}
                titolo={preset.spiegazione}
                voci={PRESET_SCHERMO.map((p) => ({
                  id: p.id,
                  nome: p.nome,
                  sotto: p.spiegazione,
                  scelto: p.id === presetId
                }))}
                scegli={setPresetId}
              />
            )}

            {ponte.audioDiSistema && !soloAudio && (
              <TendinaSorgente
                icona={<Altoparlante />}
                etichetta={t('System audio')}
                valore={t(AUDIO.find(([id]) => id === audio)?.[1] ?? '')}
                titolo={t(AUDIO.find(([id]) => id === audio)?.[2] ?? '')}
                voci={AUDIO.map(([id, nome, sotto]) => ({
                  id,
                  nome: t(nome),
                  sotto: t(sotto),
                  scelto: id === audio
                }))}
                scegli={(id) => setAudio(id as ModoAudioSistema)}
              />
            )}

            {soloAudio && (
              <TendinaSorgente
                icona={<Altoparlante />}
                etichetta={t('Audio quality')}
                valore={t(BITRATE_AUDIO.find(([v]) => v === bitrateAudio)?.[1] ?? '')}
                titolo={t(BITRATE_AUDIO.find(([v]) => v === bitrateAudio)?.[2] ?? '')}
                voci={BITRATE_AUDIO.map(([v, nome, sotto]) => ({
                  id: String(v),
                  nome: t(nome),
                  sotto: t(sotto),
                  scelto: v === bitrateAudio
                }))}
                scegli={(id) => setBitrateAudio(Number(id))}
              />
            )}

            {ponte.audioDiSistema && modalita === 'nuova' && (
              <Interruttore
                acceso={soloAudio}
                premi={() => setSoloAudio((v) => !v)}
                icona={<Altoparlante />}
                etichetta={t('Audio only')}
                titolo={t('Share the audio only, no picture. For music: nothing to look at on the other side, and the whole bandwidth goes to the sound instead of a still window.')}
              />
            )}

            {!soloAudio && (
              <TendinaSorgente
                icona={<Video />}
                etichetta="3D"
                valore={t(STEREO.find(([id]) => id === stereo)?.[1] ?? '')}
                titolo={t(STEREO.find(([id]) => id === stereo)?.[2] ?? '')}
                voci={STEREO.map(([id, nome, sotto]) => ({
                  id,
                  nome: t(nome),
                  sotto: t(sotto),
                  scelto: id === stereo
                }))}
                scegli={(id) => setStereo(id as Stereo)}
              />
            )}

            {!soloAudio && modalita === 'nuova' && (
              <Interruttore
                acceso={permettiInterazione}
                premi={() => setPermettiInterazione((v) => !v)}
                icona={<SchermoCondividi />}
                etichetta={t('They can point')}
                titolo={t('Whoever is watching can mark a spot on your share, and you see it appear on the real monitor. Turn it off and it goes back to being something to look at, nothing more.')}
              />
            )}

          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Bottone tono="fantasma" onClick={chiudi}>
              {t('Cancel')}
            </Bottone>
            <Bottone
              onClick={parti}
              disabled={(!nelBrowser && !scelta) || (nelBrowser && !catturaWebDisponibile)}
            >
              {modalita === 'nuova' ? t('Share') : t('Change')}
            </Bottone>
          </div>
        </div>
      </div>
    </div>
  )
}

// -- I pezzi ------------------------------------------------------------------

function Riquadro({
  sorgente,
  scelto,
  scegli
}: {
  sorgente: Sorgente
  scelto: boolean
  scegli: (id: string) => void
}): React.JSX.Element {
  const { t } = usaT()
  const misura =
    sorgente.larghezza && sorgente.altezza ? `${sorgente.larghezza}×${sorgente.altezza}` : null

  return (
    <button
      onClick={() => scegli(sorgente.id)}
      title={misura ? t('{nome} — {misura} real pixels', { nome: sorgente.nome, misura }) : sorgente.nome}
      className={`overflow-hidden rounded-xl border text-left transition-colors ${
        scelto ? 'border-vivo ring-1 ring-vivo' : 'border-bordo hover:border-fondo-3'
      }`}
    >
      {sorgente.anteprima ? (
        <img
          src={sorgente.anteprima}
          alt=""
          className="aspect-video w-full bg-black object-contain"
        />
      ) : (
        // I dispositivi non hanno un'anteprima da desktopCapturer: aprirla
        // vorrebbe dire accendere la camera solo per mostrarne il riquadro.
        <span className="flex aspect-video w-full items-center justify-center bg-fondo text-testo-3">
          <SchermoCondividi className="h-7 w-7" />
        </span>
      )}
      <span className="flex items-center gap-2 px-3 py-2">
        {sorgente.icona && <img src={sorgente.icona} alt="" className="h-4 w-4 shrink-0" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs">{sorgente.nome}</span>
          {misura && <Numero misura={10} className="block">{misura}</Numero>}
        </span>
        {scelto && <Spunta className="h-4 w-4 shrink-0 text-vivo" />}
      </span>
    </button>
  )
}

/**
 * Una tendina che si apre verso l'alto.
 *
 * Verso l'alto perche' vive in fondo alla finestra: aperta verso il basso
 * finirebbe fuori dal pannello.
 */
function TendinaSorgente({
  icona,
  etichetta,
  valore,
  titolo,
  voci,
  scegli
}: {
  icona: React.ReactNode
  etichetta: string
  valore: string
  titolo: string
  voci: { id: string; nome: string; sotto: string; scelto: boolean }[]
  scegli: (id: string) => void
}): React.JSX.Element {
  const [aperta, setAperta] = useState(false)
  const scatola = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aperta) return
    const fuori = (e: MouseEvent): void => {
      if (!scatola.current?.contains(e.target as Node)) setAperta(false)
    }
    window.addEventListener('mousedown', fuori)
    return () => window.removeEventListener('mousedown', fuori)
  }, [aperta])

  return (
    <div ref={scatola} className="relative">
      <button
        onClick={() => setAperta((v) => !v)}
        title={`${etichetta}: ${titolo}`}
        className={`flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-sm transition-colors ${
          aperta ? 'border-vivo bg-vivo/10' : 'border-bordo bg-fondo hover:border-fondo-3'
        }`}
      >
        <span className="shrink-0 text-testo-3 [&>svg]:h-4 [&>svg]:w-4">{icona}</span>
        {/* L'etichetta e' la prima cosa che si sacrifica quando la finestra e'
            stretta: dice la categoria, che l'icona gia' suggerisce e il titolo
            ripete per esteso. Il valore invece e' l'unica cosa che non si
            deduce da niente, e resta sempre. */}
        <span className="hidden text-testo-3 xl:inline">{etichetta}</span>
        <span className="text-testo">{valore}</span>
        <Giu className={`h-3.5 w-3.5 shrink-0 text-testo-3 ${aperta ? 'rotate-180' : ''}`} />
      </button>

      {aperta && (
        <div className="absolute bottom-full left-0 z-10 mb-1 w-80 rounded-xl border border-bordo bg-fondo-2 p-1 shadow-xl shadow-black/50">
          {voci.map((v) => (
            <button
              key={v.id}
              onClick={() => {
                scegli(v.id)
                setAperta(false)
              }}
              className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                v.scelto ? 'bg-fondo-3' : 'hover:bg-fondo-3/60'
              }`}
            >
              <span className="mt-0.5 w-4 shrink-0">
                {v.scelto && <Spunta className="h-4 w-4 text-vivo" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm text-testo">{v.nome}</span>
                <Didascalia className="block leading-snug">{v.sotto}</Didascalia>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Interruttore({
  acceso,
  premi,
  icona,
  etichetta,
  titolo
}: {
  acceso: boolean
  premi: () => void
  icona: React.ReactNode
  etichetta: string
  titolo: string
}): React.JSX.Element {
  return (
    <button
      onClick={premi}
      title={titolo}
      aria-pressed={acceso}
      className={`flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-sm transition-colors ${
        acceso ? 'border-vivo bg-vivo/10 text-testo' : 'border-bordo bg-fondo text-testo-3 hover:border-fondo-3'
      }`}
    >
      <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icona}</span>
      {etichetta}
    </button>
  )
}
