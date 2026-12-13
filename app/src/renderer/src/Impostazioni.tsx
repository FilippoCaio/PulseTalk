import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  Impostazioni,
  ModoAudioSistema,
  SoppressioneRumore,
  PosizioneStriscia,
  Sessione,
  StatoEmail,
  StatoAggiornamento,
  StatoUtente,
  Utente
} from '@shared/tipi'
import {
  bitrateLeggibile,
  PRESET_CAMERA,
  PRESET_SCHERMO,
  unDecimale,
  PROFILI_AUDIO,
  type ModoAudio
} from '@shared/qualita'
import { nomeDaIndirizzo, stessoServer, trovaServer } from '@shared/collegamenti'
import type { Api } from './lib/api'
import { coloreDi, inizialiDi } from './lib/avatar'
import { ponte } from './ponte'
import { fraseAggiornamento } from './lib/usaAggiornamenti'
import { A_TEMPO, DURATE, quantoManca, STATI } from './PopupProfilo'
import { frase, usaT } from './lib/usaLingua'
import { usaMisuratore } from './lib/misuratoreMicrofono'
import { soppressoreAttivo, suCambioCatena, type SoppressoreAttivo } from './lib/microfono'
import { nomeTasto } from './lib/usaPremiPerParlare'
import { PASSO_BOCCA_MS, passoBocca } from './lib/vociAttive'
import { SUONI_DI_SERIE } from './lib/bocche'
import Personaggio from './sala/Personaggio'
import SchedaBrowserSource from './BrowserSource'
import type { Sorgenti } from './lib/usaBrowserSource'
import BancoDiProva from './BancoDiProva'
import { scegli, usaDispositivi, vociTendina } from './lib/usaDispositivi'
import { usaPulseMixer, usaSovrapposte } from './lib/usaPulseMixer'
import {
  Avviso,
  Bottone,
  BottoneIcona,
  Campo,
  Didascalia,
  Etichetta,
  Interruttore,
  Numero,
  Sezione,
  Tendina,
  classiInput
} from './ui'
import {
  Altoparlante,
  Camera,
  Catena,
  Chiudi,
  Esci,
  Ingranaggio,
  Matita,
  Persona,
  Calendario,
  Scintille,
  Scudo,
  Occhio,
  Tavolozza,
  Torna,
  Utenti
} from './icone'
import ImpostazioniOverlay from './ImpostazioniOverlay'
import { MieOre } from './Ore'
import { ImpostazioniServer, MiaAi } from './ChiaviAi'
import Aspetto from './Aspetto'
import Accessibilita from './Accessibilita'
import ScegliLingua from './atrio/ScegliLingua'
import { modelloCsv } from './lib/modelloLingua'
import { MAC } from './lib/sistema'
import { dizionarioAcceso } from './lib/usaLingua'
import { configuraSuoni, suona } from './lib/suoni'

/**
 * Le impostazioni.
 *
 * Si apre anche durante una chiamata, e i cambiamenti che si possono applicare
 * a caldo si applicano subito; quelli che vogliono una riaccensione lo dicono,
 * invece di far credere che siano attivi.
 */
export default function PannelloImpostazioni({
  api,
  impostazioni,
  utente,
  salva,
  inChiamata,
  sorgentiObs,
  personeInChiamata,
  chiudi,
  esciDallAccount,
  quandoCambiaUtente,
  apriServer,
  paginaIniziale
}: {
  api: Api
  impostazioni: Impostazioni
  utente: Utente
  salva: (modifiche: Partial<Impostazioni>) => Promise<Impostazioni>
  inChiamata: boolean
  /** Le browser source: nascono nell'applicazione, perche' le guarda anche la sala. */
  sorgentiObs: Sorgenti
  /** Chi c'e' in chiamata adesso, per la scheda delle browser source. */
  personeInChiamata: { identita: string; nome: string; locale: boolean }[]
  chiudi: () => void
  esciDallAccount: () => Promise<void>
  quandoCambiaUtente: (utente: Utente) => void
  /** Apre l'elenco dei server veri. Il pannello vive fuori da qui. */
  apriServer?: () => void
  /** Con quale sezione aprirsi. Senza, quella di sempre. */
  paginaIniziale?: Pagina
}): React.JSX.Element {
  const { t, codice } = usaT()
  // L'elenco arriva dall'hook, che ne teneva gia' una copia identica per la
  // barra della chiamata — con in piu' l'ascolto di `devicechange`, che qui
  // mancava: le cuffie attaccate a pannello aperto adesso compaiono da sole.
  const { tutti } = usaDispositivi()
  const [confermaUscita, setConfermaUscita] = useState(false)

  // Chi arriva da "Il tuo profilo" nel pannellino in basso a sinistra deve
  // trovarsi gia' sulla sua pagina: farlo atterrare sull'audio e poi cercare
  // e' esattamente il passaggio in piu' che quel pannellino esiste per
  // togliere.
  const [pagina, setPagina] = useState<Pagina>(paginaIniziale ?? 'audio')

  /**
   * Se su questo server si contano le ore.
   *
   * Decide se «Le mie ore» esiste. Si chiede al server invece di dedurlo dal
   * ruolo o dalle impostazioni locali, perche' e' una cosa che riguarda
   * l'istanza e che chi amministra puo' spegnere mentre il pannello e' aperto.
   *
   * Comincia da `false`: una voce che compare mezzo secondo dopo e' meglio di
   * una che c'e' e poi sparisce sotto al dito di chi la stava per premere.
   */
  const [contaLeOre, setContaLeOre] = useState(false)
  useEffect(() => {
    let vivo = true
    void api
      .servizi()
      .then((s) => vivo && setContaLeOre(s.lavoro?.attivo === true))
      // Un server piu' vecchio non conosce questo campo e non conta le ore:
      // sono la stessa risposta, e nessuna delle due e' un guasto da mostrare.
      .catch(() => undefined)
    return () => {
      vivo = false
    }
  }, [api])

  /**
   * Le voci del menu, divise in due gruppi che non si mescolano.
   *
   * Sopra le pagine di chi usa l'applicazione, sotto quelle che cambiano il
   * server per tutti. Erano una fila sola, con «Server» in coda: in coda a un
   * elenco vuol dire «l'ultima di quelle», e questa non e' l'ultima di quelle
   * — e' un'altra cosa. Il gruppo di sotto sta appoggiato al fondo della
   * colonna, con una riga sopra, e quella distanza dice cio' che l'ordine da
   * solo non diceva.
   */
  const mie = PAGINE.filter((p) => !p.soloAdmin && (!p.soloLavoro || contaLeOre))
  const daAdmin = utente.ruolo === 'admin' ? PAGINE.filter((p) => p.soloAdmin) : []

  // Se il registro delle ore si spegne mentre si sta guardando quella pagina,
  // si torna dove si entra sempre invece di restare su una voce che non c'e'
  // piu' nel menu.
  useEffect(() => {
    if (pagina === 'ore' && !contaLeOre) setPagina('audio')
  }, [contaLeOre, pagina])

  /** Una voce del menu. Una sola volta, perche' i due gruppi devono essere identici. */
  const voce = ({ id, nome, Icona }: (typeof PAGINE)[number]): React.JSX.Element => (
    <button
      key={id}
      onClick={() => setPagina(id)}
      className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors sm:w-full ${
        pagina === id ? 'bg-fondo-3 text-testo' : 'text-testo-2 hover:bg-fondo-3/60 hover:text-testo'
      }`}
    >
      <Icona className="h-4 w-4 shrink-0 text-testo-3" />
      {t(nome)}
    </button>
  )

  // Cio' che decide Pulse Mixer si mostra col suo valore e non con quello
  // salvato: un cursore fermo all'80% mentre la voce esce al 120% sarebbe una
  // bugia, e uno che si muove senza che succeda niente lo sarebbe di piu'.
  const mixer = usaPulseMixer()
  const { efficaci, comandate, introvabili } = usaSovrapposte(impostazioni)
  const decisoDalMixer = t('Pulse Mixer decides this.')

  const profilo = PROFILI_AUDIO[impostazioni.modoAudio]
  const soppressore = usaSoppressoreAttivo()
  const eco = efficaci.cancellazioneEco ?? 'auto'
  const rumore: SoppressioneRumore = efficaci.soppressioneRumore ?? 'auto'
  // Cosa fa davvero adesso, con `auto` risolto dal modo: e' cio' che la riga
  // «adesso:» deve dire, non il nome dell'interruttore.
  // Con un ingresso solo il filtro del browser non si puo' usare: vedi `vincoliMicrofono`.
  const unIngresso = Boolean(efficaci.microfonoCanale)
  const rumoreVoluto: Exclude<SoppressioneRumore, 'auto'> =
    rumore === 'auto'
      ? profilo.soppressioneRumore ? 'forte' : 'spenta'
      : rumore === 'standard' && unIngresso ? 'forte' : rumore
  // E con un microfono aperto, quello che e' partito davvero: RNNoise puo' non
  // caricarsi e lasciare il posto al filtro standard, e la riga deve dire
  // quello che sentono gli altri, non quello che si e' chiesto. Senza catena
  // resta la previsione.
  const rumoreAdesso: Exclude<SoppressioneRumore, 'auto'> =
    soppressore === 'rnnoise'
      ? 'forte'
      : soppressore === 'chromium'
        ? 'standard'
        : soppressore === 'nessuno'
          ? 'spenta'
          : rumoreVoluto

  return (
    <div
      className="velo absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-0 backdrop-blur-sm sm:p-6"
      onClick={chiudi}
    >
      <div
        className="pannello flex h-full w-full max-w-4xl flex-col overflow-hidden border border-bordo bg-fondo-2 sm:h-[min(46rem,88vh)] sm:flex-row sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* La colonna delle sezioni.
            Qui le parole restano parole: un elenco di sezioni fatto di sole
            icone si impara a memoria, e le impostazioni si aprono una volta al
            mese — il tempo esatto per dimenticarsele. */}
        <nav className="flex w-full shrink-0 gap-1 overflow-x-auto border-b border-bordo bg-fondo p-2 sm:w-52 sm:flex-col sm:gap-0.5 sm:overflow-y-auto sm:border-r sm:border-b-0">
          {mie.map(voce)}

          {/* Cio' che cambia il server per tutti, staccato e in fondo.
              Il `mt-auto` lo spinge contro al fondo della colonna invece di
              lasciarlo appeso sotto all'ultima voce: fra le due cose ci sta
              tutto lo spazio che avanza, ed e' quello spazio — piu' della riga
              — a dire che si sta passando da una parte all'altra.

              Sul telefono la barra e' una fila orizzontale e la stessa riga
              diventa verticale, che li' e' il modo in cui una fila si divide.
              La riga c'e' in tutti e due i casi: cambia il verso, non il
              mestiere. */}
          {daAdmin.length > 0 && (
            <div className="flex shrink-0 items-stretch gap-1 sm:mt-auto sm:flex-col sm:gap-0.5 sm:pt-2">
              <span className="w-px shrink-0 self-stretch bg-bordo sm:mb-2 sm:h-px sm:w-full sm:self-auto" />
              {daAdmin.map(voce)}
            </div>
          )}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between gap-2 border-b border-bordo px-5 py-4">
            <span className="flex min-w-0 items-center gap-2">
              {/* La freccia c'e' solo dentro alle pagine che non stanno nel
                  menu: da li' non si torna indietro cliccando una voce, perche'
                  la voce non esiste. Il banco di prova e' l'unica per ora. */}
              {pagina === 'prova' && (
                <BottoneIcona
                  tono="fantasma"
                  onClick={() => setPagina('video')}
                  title={t('Back to the video settings')}
                >
                  <Torna />
                </BottoneIcona>
              )}
              <h2 className="truncate font-semibold">
                {pagina === 'prova'
                  ? t('Test bench')
                  : t(PAGINE.find((p) => p.id === pagina)?.nome ?? '')}
              </h2>
            </span>
            <BottoneIcona tono="fantasma" onClick={chiudi} title={t('Close the settings')}>
              <Chiudi />
            </BottoneIcona>
          </header>

          <div className="min-h-0 flex-1 space-y-7 overflow-y-auto p-4 sm:p-5">
            {pagina === 'audio' && (
              <>
                {comandate.size > 0 && (
                  <Avviso tono="neutro">
                    {t('Pulse Mixer is deciding some of the values on this page: they are greyed out here, and they change from there. To decide here again, turn off “Follow Pulse Mixer” at the bottom of the page.')}
                  </Avviso>
                )}

                <Sezione
                  titolo={t('Input')}
                  sotto={t('Your microphone: which one, and how loud it comes out of you.')}
                >
                  <Campo
                    etichetta={t('Microphone')}
                    aiuto={comandate.has('microfono') ? decisoDalMixer : undefined}
                  >
                    <Tendina
                      className={`${classiInput} disabled:opacity-50`}
                      disabilitato={comandate.has('microfono')}
                      valore={efficaci.microfonoId ?? ''}
                      cambia={(v) => void salva(scegli('microfono', tutti, v))}
                    >
                      <option value="">{MAC ? t('System default') : t('Windows default')}</option>
                      {vociTendina('microfono', tutti, efficaci).map((voce) => (
                        <option key={voce.id} value={voce.id} disabled={voce.assente}>
                          {voce.nome}
                        </option>
                      ))}
                    </Tendina>
                  </Campo>

                  <Cursore
                    etichetta={t('Input volume')}
                    aiuto={t('A real gain, applied before the voice leaves. Above 100% it really does go up — it is the only way for a weak microphone — but beyond 150% the hiss rises along with the voice. It can be moved during a call, with no interruption.')}
                    disabilitato={comandate.has('guadagno') ? decisoDalMixer : undefined}
                    valore={efficaci.volumeMicrofono ?? 1}
                    minimo={0}
                    massimo={2}
                    passo={0.05}
                    cambia={(v) => void salva({ volumeMicrofono: v })}
                  />

                  <ProvaMicrofono
                    dispositivoId={efficaci.microfonoId ?? null}
                    dispositivoNome={efficaci.microfonoNome ?? null}
                    soglia={efficaci.sogliaMicrofono ?? 0}
                    sogliaDecisa={comandate.has('soglia') ? decisoDalMixer : undefined}
                    cambiaSoglia={(v) => void salva({ sogliaMicrofono: v })}
                    inChiamata={inChiamata}
                    come={{
                      modo: impostazioni.modoAudio,
                      eco,
                      rumore,
                      canale: efficaci.microfonoCanale,
                      guadagno: efficaci.volumeMicrofono ?? 1
                    }}
                  />

                  <Interruttore
                    acceso={impostazioni.microfonoAllIngresso}
                    cambia={(v) => void salva({ microfonoAllIngresso: v })}
                    titolo={t('Join with the microphone on')}
                    sotto={MAC ? t('On, you join talking. Off, the microphone is still prepared but stays muted: nothing goes out, and at the first click you talk without waiting for the device to open.') : t('On, you join talking. Off, the microphone is still prepared but stays muted: nothing goes out, and at the first click you talk without waiting for Windows to open the device.')}
                  />

                  <Interruttore
                    acceso={impostazioni.disattivaMediaCambioCanale ?? false}
                    cambia={(v) => void salva({ disattivaMediaCambioCanale: v })}
                    titolo={t('Turn audio and video off when I switch channel')}
                    sotto={t('When switching straight from one voice channel to another, the new channel always starts with microphone and camera off. It does not change the chosen devices or plain browsing between text channels.')}
                  />

                  <Interruttore
                    acceso={impostazioni.mostraAnteprimeLink ?? true}
                    cambia={(v) => void salva({ mostraAnteprimeLink: v })}
                    titolo={t('Load link previews automatically')}
                    sotto={t('The server reads the title and image with private-network protection. Switched off, the link stays plain and the preview is only fetched on hover.')}
                  />
                </Sezione>

                <Sezione titolo={t('Output')} sotto={t('What comes in from other people, and where it comes out.')}>
                  <Campo
                    etichetta={t('Speakers')}
                    aiuto={comandate.has('altoparlante') ? decisoDalMixer : undefined}
                  >
                    <Tendina
                      className={`${classiInput} disabled:opacity-50`}
                      disabilitato={comandate.has('altoparlante')}
                      valore={efficaci.altoparlanteId ?? ''}
                      cambia={(v) => void salva(scegli('altoparlante', tutti, v))}
                    >
                      <option value="">{MAC ? t('System defaults') : t('Windows defaults')}</option>
                      {vociTendina('altoparlante', tutti, efficaci).map((voce) => (
                        <option key={voce.id} value={voce.id} disabled={voce.assente}>
                          {voce.nome}
                        </option>
                      ))}
                    </Tendina>
                  </Campo>

                  <Cursore
                    etichetta={t('Output volume')}
                    aiuto={t('It applies to everyone together, and multiplies with each person’s volume. It stops at 100%: an audio element does not accept more, and going higher would mean passing every voice through an AudioContext — with Chrome’s echo starting to come back.')}
                    disabilitato={comandate.has('volumeUscita') ? decisoDalMixer : undefined}
                    valore={efficaci.volumeUscita ?? 1}
                    minimo={0}
                    massimo={1}
                    passo={0.02}
                    cambia={(v) => void salva({ volumeUscita: v })}
                  />
                </Sezione>

                {ponte.audioPerApplicazione && (
                  <Sezione
                    titolo={t('Application audio')}
                    sotto={t('What goes out with a share. It is a separate track from your microphone: muting one never touches the other, and nothing on this page about the voice applies to it.')}
                  >
                    <Campo
                      etichetta={t('When sharing')}
                      aiuto={t('A window sends the audio of its application, as it comes from the Windows volume mixer. A whole screen sends every application except PulseTalk.')}
                    >
                      <Tendina
                        className={classiInput}
                        valore={impostazioni.audioSistema}
                        cambia={(v) => void salva({ audioSistema: v as ModoAudioSistema })}
                      >
                        <option value="condiviso">{t('Along with the video')}</option>
                        <option value="niente">{t('None')}</option>
                      </Tendina>
                    </Campo>
                  </Sezione>
                )}

                <Sezione
                  titolo={t('How it sounds')}
                  sotto={t('The difference between speaking and playing, and they really are two different trades.')}
                >
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['voce', frase('Voice'), frase('Echo cancelled, noise suppressed. For meetings.')],
                        [
                          'musica',
                          frase('Music'),
                          frase('Everything off, stereo, 510 kbit/s. It wants headphones.')
                        ]
                      ] as [ModoAudio, string, string][]
                    ).map(([valore, nome, sotto]) => (
                      <button
                        key={valore}
                        onClick={() => void salva({ modoAudio: valore })}
                        className={`rounded-lg border p-3 text-left transition-colors ${
                          impostazioni.modoAudio === valore
                            ? 'border-vivo bg-vivo/10'
                            : 'border-bordo bg-fondo hover:border-fondo-3'
                        }`}
                      >
                        <span className="block text-sm font-medium">{t(nome)}</span>
                        <Didascalia className="mt-1 block leading-snug">
                          {t(sotto)}
                        </Didascalia>
                      </button>
                    ))}
                  </div>

                  {/* La cancellazione dell'eco fuori dal modo, perche' e'
                      l'unica delle tre che ha un motivo chiaro per essere
                      girata al contrario di cio' che il modo decide: cuffie
                      chiuse in riunione (spenta), casse accese mentre si suona
                      (accesa). Il guadagno resta dentro al modo. */}
                  <Campo
                    etichetta={t('Echo cancellation')}
                    aiuto={
                      comandate.has('eco')
                        ? decisoDalMixer
                        : eco === 'auto'
                        ? profilo.cancellazioneEco
                          ? t('The mode decides: on right now. Turn it off if you have closed headphones and the filter eats your consonants; turn it on if you play through speakers and hear yourself come back.'
                            )
                          : t('The mode decides: off right now. Turn it off if you have closed headphones and the filter eats your consonants; turn it on if you play through speakers and hear yourself come back.'
                            )
                        : eco === 'accesa'
                          ? t('Always on, even in music mode. For people playing through speakers instead of headphones.'
                            )
                          : t('Always off, even in voice mode. With speakers on, other people will hear themselves come back.'
                            )
                    }
                  >
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['auto', frase('As the mode says')],
                          ['accesa', frase('Always on')],
                          ['spenta', frase('Always off')]
                        ] as [Impostazioni['cancellazioneEco'], string][]
                      ).map(([valore, nome]) => (
                        <button
                          key={valore}
                          onClick={() => void salva({ cancellazioneEco: valore })}
                          disabled={comandate.has('eco')}
                          className={`rounded-lg border px-2 py-2 text-xs transition-colors disabled:pointer-events-none disabled:opacity-50 ${
                            eco === valore
                              ? 'border-vivo bg-vivo/10 text-testo'
                              : 'border-bordo bg-fondo text-testo-2 hover:border-fondo-3'
                          }`}
                        >
                          {t(nome)}
                        </button>
                      ))}
                    </div>
                  </Campo>

                  {/* La soppressione del rumore fuori dal modo anche lei, e
                      per una ragione sola: prima c'era solo il filtro di
                      Chromium, che toglie la ventola e lascia passare intera la
                      tastiera, e chi se ne lamentava non aveva niente da
                      girare. Quattro scelte e non due perche' i due filtri
                      sono davvero diversi: quello forte toglie di piu' e costa
                      un po' di processore, quello standard e' quello di
                      sempre. */}
                  <Campo
                    etichetta={t('Noise suppression')}
                    aiuto={
                      comandate.has('rumore')
                        ? decisoDalMixer
                        : rumore === 'auto'
                        ? profilo.soppressioneRumore
                          ? t('The mode decides: strong right now. It removes keyboard, mouse, fans and voices in the background, and leaves yours.')
                          : t('The mode decides: off right now, because a filter built for voices takes an instrument for noise.')
                        : rumore === 'forte'
                          ? t('A small neural network (RNNoise) cleans the voice before it leaves: it also removes the noises that come and go, like typing. If it cannot start, the standard filter takes over.')
                          : rumore === 'standard' && unIngresso
                          ? t('Pulse Mixer is keeping a single input, and the browser filter would mix the two: the strong one is used instead.')
                          : rumore === 'standard'
                            ? t('The browser filter: good on steady noise such as fans and hiss, it lets typing and clicks through.')
                            : t('Nothing removed: the microphone as it is. For instruments, or for a microphone that is already clean.')
                    }
                  >
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          ['auto', frase('Automatic')],
                          ['forte', frase('Strong (AI)')],
                          ['standard', frase('Standard')],
                          ['spenta', frase('Off')]
                        ] as [SoppressioneRumore, string][]
                      ).map(([valore, nome]) => (
                        <button
                          key={valore}
                          onClick={() => void salva({ soppressioneRumore: valore })}
                          disabled={comandate.has('rumore')}
                          className={`rounded-lg border px-2 py-2 text-xs transition-colors disabled:pointer-events-none disabled:opacity-50 ${
                            rumore === valore
                              ? 'border-vivo bg-vivo/10 text-testo'
                              : 'border-bordo bg-fondo text-testo-2 hover:border-fondo-3'
                          }`}
                        >
                          {t(nome)}
                        </button>
                      ))}
                    </div>
                  </Campo>

                  <Numero come="p">
                    {t('now:')} {bitrateLeggibile(profilo.bitrate, codice)} ·{' '}
                    {profilo.stereo && !unIngresso ? t('stereo') : t('mono')} ·{' '}
                    {rumoreAdesso === 'forte'
                      ? t('noise removed by AI')
                      : rumoreAdesso === 'standard'
                        ? t('noise suppressed')
                        : t('no filter')}{' '}
                    ·{' '}
                    {(eco === 'auto' ? profilo.cancellazioneEco : eco === 'accesa')
                      ? t('echo cancelled')
                      : t('echo untouched')}
                  </Numero>

                  {/* Qui c'era un avviso: «il modo vale dalla prossima
                      accensione del microfono». Non e' piu' vero: la sessione
                      porta in onda i cambi da sola, infilando la catena nuova
                      nella stessa traccia (vedi `aggiornaMicrofono`). */}
                  {inChiamata && (
                    <Didascalia className="block leading-snug">
                      {t('Changes apply right away, even during a call.')}
                    </Didascalia>
                  )}
                </Sezione>

                <Sezione
                  titolo={t('Push to talk')}
                  sotto={t('The microphone open only while you hold a key down.')}
                >
                  <Interruttore
                    acceso={impostazioni.premiPerParlare === true}
                    cambia={(v) => void salva({ premiPerParlare: v })}
                    titolo={t('Push to talk')}
                    sotto={t('On, the microphone starts closed and opens while you hold the key down. Off, it stays as you leave it.')}
                  />

                  {impostazioni.premiPerParlare && (
                    <>
                      <Campo
                        etichetta={t('Keyboard key')}
                        aiuto={t('Press the key you want to use. Ctrl, Shift and Alt work even while you type in the chat; a letter, instead, just gets typed, and there the microphone stays closed.')}
                      >
                        <ScegliTasto
                          tasto={impostazioni.tastoPremiPerParlare ?? t('ControlLeft')}
                          cambia={(code) => void salva({ tastoPremiPerParlare: code })}
                        />
                      </Campo>

                      <Cursore
                        etichetta={t('Tail after release')}
                        aiuto={t('How long it stays open after you let go of the key. It is not a courtesy: the key always gets released while the last word is still finishing.')}
                        valore={impostazioni.codaPremiPerParlare ?? 250}
                        minimo={0}
                        massimo={1000}
                        passo={50}
                        cambia={(v) => void salva({ codaPremiPerParlare: Math.round(v) })}
                      />

                      <Avviso tono="neutro">
                        {t('It works with the PulseTalk window in front. With the app behind other windows you still have the global mute shortcut, which the system does hear from anywhere.'
                        )}
                      </Avviso>
                    </>
                  )}
                </Sezione>

                <Sezione
                  titolo={t('Replay')}
                  sotto={t('The answer to ’what did you say?’, which no other app has.')}
                >
                  <Interruttore
                    acceso={impostazioni.riascolto !== false}
                    cambia={(v) => void salva({ riascolto: v })}
                    titolo={t('Keep the last few seconds of voice in memory')}
                    sotto={t('A ring of sound that overwrites itself: no file, no disk, no server, and it vanishes when you leave the room. Ctrl+Shift+R plays it back, even while you are reading a chat. It is still other people’s voice: while it is on, the room says so at the top.')}
                  />

                  <Campo
                    etichetta={t('How far back')}
                    aiuto={t('How far back you can go. The memory is the computer’s, not the disk’s, and it is freed when you leave the room. Changing it during a call starts again from empty: it applies to the sentences to come, not to those already said.')}
                  >
                    <Tendina
                      className={classiInput}
                      valore={impostazioni.secondiRiascolto || 30}
                      cambia={(v) => void salva({ secondiRiascolto: Number(v) })}
                    >
                      {DURATE_RIASCOLTO.map(({ secondi, nome }) => (
                        <option key={secondi} value={secondi}>
                          {t(nome)} — {memoria(secondi, codice)}
                        </option>
                      ))}
                    </Tendina>
                  </Campo>
                </Sezione>

                <Sezione
                  titolo={t('Sounds')}
                  sotto={t('They rise when something opens, and fall when it closes.')}
                >
                  <Interruttore
                    acceso={impostazioni.suoni !== false}
                    cambia={(v) => void salva({ suoni: v })}
                    titolo={t('Sound the actions')}
                    sotto={t('Mute, camera, sharing, people coming and going. What other people do sounds an octave lower and at half volume: your own action confirms, theirs notifies.'
                    )}
                  />

                  <Cursore
                    etichetta={t('Sound volume')}
                    valore={impostazioni.volumeSuoni ?? 0.6}
                    minimo={0}
                    massimo={1}
                    passo={0.05}
                    cambia={(v) => {
                      void salva({ volumeSuoni: v })
                      configuraSuoni({ acceso: impostazioni.suoni !== false, volume: v })
                      suona('entrato')
                    }}
                  />
                </Sezione>

                {/* In fondo, e non in cima accanto a cio' che comanda: quasi
                    nessuno ha Pulse Mixer, e la prima cosa di questa pagina
                    deve restare il microfono. Chi ce l'ha trova l'avviso in
                    cima, che manda qui. */}
                {ponte.pulseMixer && (
                  <Sezione
                    titolo={t('Pulse Mixer')}
                    sotto={t('The app that manages every audio device on this computer.')}
                  >
                    <Interruttore
                      acceso={impostazioni.usaPulseMixer}
                      cambia={(v) => void salva({ usaPulseMixer: v })}
                      titolo={t('Follow Pulse Mixer')}
                      sotto={t('While Pulse Mixer is running and has been told to drive PulseTalk, its microphone, output, volumes, filters and mute apply to calls. What you chose here stays saved, and comes back when it closes.')}
                    />
                    {impostazioni.usaPulseMixer && (
                      <Avviso tono="neutro">
                        {!mixer.collegato
                          ? t('Pulse Mixer is not running: what you chose here applies.')
                          : comandate.size > 0 || introvabili.length > 0 || mixer.muto !== null
                            ? t('Connected: Pulse Mixer is driving PulseTalk.')
                            : t('Connected, but Pulse Mixer is not driving PulseTalk: what you chose here applies.')}
                      </Avviso>
                    )}
                    {introvabili.map((nome) => (
                      <Avviso key={nome} tono="attenzione">
                        {t('Pulse Mixer asks for «{nome}», which PulseTalk cannot tell apart or does not see: the device chosen here applies.', { nome })}
                      </Avviso>
                    ))}
                  </Sezione>
                )}
              </>
            )}

            {pagina === 'video' && (
              <>
                <Sezione titolo={t('Camera')}>
                  <Campo etichetta={t('Device')}>
                    <Tendina
                      className={classiInput}
                      valore={impostazioni.cameraId ?? ''}
                      cambia={(v) => void salva(scegli('camera', tutti, v))}
                    >
                      <option value="">{t('Default')}</option>
                      {vociTendina('camera', tutti, impostazioni).map((voce) => (
                        <option key={voce.id} value={voce.id} disabled={voce.assente}>
                          {voce.nome}
                        </option>
                      ))}
                    </Tendina>
                  </Campo>

                  <Campo etichetta={t('Quality')}>
                    <Tendina
                      className={classiInput}
                      valore={impostazioni.presetCamera}
                      cambia={(v) => void salva({ presetCamera: v })}
                    >
                      {PRESET_CAMERA.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} — {bitrateLeggibile(p.bitrate, codice)}
                        </option>
                      ))}
                    </Tendina>
                  </Campo>
                </Sezione>

                <Sezione
                  titolo={t('When the camera is off')}
                  sotto={t('What other people see instead of your video. It is a choice about how you show yourself, so it applies to everyone in the room and not just to you.')}
                >
                  <div className="flex flex-wrap items-start gap-5">
                    <AnteprimaAspetto
                      quale={impostazioni.aspettoSenzaCamera ?? 'immagine'}
                      utente={utente}
                    />
                    <div className="min-w-0 flex-1 space-y-3">
                      <Campo etichetta={t('Instead of the camera')}>
                        <Tendina
                          className={classiInput}
                          valore={impostazioni.aspettoSenzaCamera ?? 'immagine'}
                          cambia={(v) =>
                            void salva({
                              aspettoSenzaCamera: v as 'immagine' | 'personaggio'
                            })
                          }
                        >
                          <option value="immagine">{t('The profile photo')}</option>
                          <option value="personaggio">{t('A character that speaks')}</option>
                        </Tendina>
                      </Campo>
                      <p className="text-xs leading-relaxed text-testo-3">
                        {t("The character opens its mouth on your voice, and turns its eyes towards whoever is speaking closest to you in the grid. The viewer's own computer draws it, using audio it is already receiving: no extra video goes out and it costs nobody any bandwidth."
                        )}
                      </p>

                      {/* Si apre solo con il personaggio scelto, e non e' una
                          gentilezza: il banco di prova regola bocche, occhi e
                          colori di quel personaggio li'. Con la foto del profilo
                          non c'e' niente da tarare, e un pulsante che apre una
                          pagina di comandi che non toccano niente e' peggio di
                          un pulsante che non c'e'. */}
                      {(impostazioni.aspettoSenzaCamera ?? 'immagine') === 'personaggio' && (
                        <Bottone tono="fantasma" onClick={() => setPagina('prova')}>
                          <Matita className="h-4 w-4" />
                          {t('Edit the character')}
                        </Bottone>
                      )}
                    </div>
                  </div>
                </Sezione>

                <Sezione
                  titolo={t('Layout')}
                  sotto={t('Where the tiles go when one of them is in the foreground.')}
                >
                  <Campo
                    etichetta={t('The other tiles sit')}
                    aiuto={t('On a wide screen the strip at the side leaves all the height to what you are watching. Inside the room you can also drag one tile onto another to swap them.')}
                  >
                    <Tendina
                      className={classiInput}
                      valore={impostazioni.posizioneStriscia ?? 'sotto'}
                      cambia={(v) =>
                        void salva({ posizioneStriscia: v as PosizioneStriscia })
                      }
                    >
                      <option value="sotto">{t('below')}</option>
                      <option value="sopra">{t('above')}</option>
                      <option value="sinistra">{t('on the left')}</option>
                      <option value="destra">{t('on the right')}</option>
                    </Tendina>
                  </Campo>
                </Sezione>

                <Sezione titolo={t('Shared screen')}>
                  <Campo
                    etichetta={t('Default quality')}
                    aiuto={t('It can also be changed on the fly, every time you share.')}
                  >
                    <Tendina
                      className={classiInput}
                      valore={impostazioni.presetSchermo}
                      cambia={(v) => void salva({ presetSchermo: v })}
                    >
                      {PRESET_SCHERMO.map((p) => (
                        <option key={p.id} value={p.id}>
                          {t(p.nome)} — {p.altezza === 0 ? t('native') : `${p.altezza}p`} {p.fps},{' '}
                          {bitrateLeggibile(p.bitrate, codice)}, {p.codec.toUpperCase()}
                        </option>
                      ))}
                    </Tendina>
                  </Campo>

                  <Interruttore
                    acceso={impostazioni.adattaAllaFinestra}
                    cambia={(v) => void salva({ adattaAllaFinestra: v })}
                    titolo={t('Match quality to the tile size')}
                    sotto={t('Off, what you receive stays at the quality the sender puts out, even in a small tile. On, you save bandwidth and text in a corner becomes unreadable — which is exactly what Discord does. It takes effect in the next room.'
                    )}
                  />

                  <Interruttore
                    acceso={impostazioni.mostraStatistiche}
                    cambia={(v) => void salva({ mostraStatistiche: v })}
                    titolo={t('Show the real numbers on the tiles')}
                    sotto={t('Resolution, frames, bitrate and codec measured on the connection, when you move the pointer over a tile. It is the only way to know whether you are really sending what you asked for.')}
                  />

                  <Interruttore
                    acceso={impostazioni.specchiaCamera ?? true}
                    cambia={(v) => void salva({ specchiaCamera: v })}
                    titolo={t('Mirror my video preview')}
                    sotto={t('It only changes how you see your webcam on this device. The others always receive the original track.')}
                  />
                </Sezione>
              </>
            )}

            {pagina === 'profilo' && (
              <>
                <Profilo api={api} utente={utente} quandoCambia={quandoCambiaUtente} />
                <StatoDiProfilo api={api} utente={utente} quandoCambia={quandoCambiaUtente} />
                <CambioPassword api={api} />
                <Email api={api} />
              </>
            )}

            {pagina === 'app' && (
              <>
                <Sezione
                  titolo={t('Language')}
                  sotto={t('The app ships with English and Italian. Anything else is added by whoever runs the server, without waiting for a new version.')}
                >
                  <ScegliLingua server={impostazioni.server || null} />
                  <ModelloDiTraduzione />
                </Sezione>

                <SezioneAggiornamenti inChiamata={inChiamata} />

                {ponte.elettrone ? (
                  <Sezione titolo={t('Application')}>
                    <Interruttore
                      acceso={impostazioni.avvioAutomatico}
                      cambia={(v) => void salva({ avvioAutomatico: v })}
                      titolo={MAC ? t('Open at login') : t('Start with Windows')}
                      sotto={t('The window opens on its own at sign-in, instead of leaving just an icon in the tray.'
                      )}
                    />

                    <Interruttore
                      acceso={impostazioni.avvisiDiretti !== false}
                      cambia={(v) => void salva({ avvisiDiretti: v })}
                      titolo={t('Direct message tiles')}
                      sotto={t('A tile on the main screen for every direct message, above everything. It only shows up when PulseTalk is minimised or on another monitor: in front of your eyes the message is already visible in its column.')}
                    />

                    <div className="grid grid-cols-2 gap-3">
                      <Campo
                        etichetta={t('Muted')}
                        aiuto={t('It works even with the app behind other windows.')}
                      >
                        <input
                          className={classiInput}
                          value={impostazioni.scorciatoiaMuto}
                          onChange={(e) => void salva({ scorciatoiaMuto: e.target.value })}
                          spellCheck={false}
                        />
                      </Campo>
                      <Campo etichetta={t('Deafened')}>
                        <input
                          className={classiInput}
                          value={impostazioni.scorciatoiaSordina}
                          onChange={(e) => void salva({ scorciatoiaSordina: e.target.value })}
                          spellCheck={false}
                        />
                      </Campo>
                    </div>
                  </Sezione>
                ) : (
                  <Sezione titolo={t('Application')}>
                    <Avviso tono="neutro">
                      {t('Auto-start and global shortcuts only exist in the installed app: they are the two things a web page cannot do, and rightly so.'
                      )}
                    </Avviso>
                  </Sezione>
                )}
              </>
            )}

            {pagina === 'overlay' && (
              <ImpostazioniOverlay impostazioni={impostazioni} utente={utente} salva={salva} />
            )}

            {pagina === 'aspetto' && <Aspetto impostazioni={impostazioni} salva={salva} />}

            {pagina === 'accessibilita' && (
              <Accessibilita impostazioni={impostazioni} salva={salva} />
            )}

            {pagina === 'ai' && <MiaAi api={api} />}

            {pagina === 'ore' && <MieOre api={api} />}

            {pagina === 'prova' && (
              <BancoDiProva impostazioni={efficaci} utente={utente} salva={salva} />
            )}

            {pagina === 'obs' && (
              <SchedaBrowserSource
                accesa={impostazioni.browserSource ?? false}
                cambia={(v) => void salva({ browserSource: v })}
                sorgenti={sorgentiObs}
                persone={personeInChiamata}
                inChiamata={inChiamata}
              />
            )}

            {pagina === 'server' && utente.ruolo === 'admin' && (
              <ImpostazioniServer api={api} server={impostazioni.server} />
            )}

            {pagina === 'account' && (
              <>
                <Sessioni api={api} />
                <CodiceDispositivo api={api} />

                <Sezione titolo={t('Sign-in')}>
                  {/* Chi sei, e **dove**.

                      Prima qui c'era solo l'indirizzo, e un indirizzo non e' il
                      nome di un posto: `192.168.1.10:8080` non dice «casa», lo
                      dice solo a chi se lo ricorda a memoria. Il nome — quello
                      scelto nell'elenco dei server — sta davanti, e l'indirizzo
                      resta sotto perche' serve comunque: e' l'unica cosa che
                      distingue due server chiamati uguale. */}
                  <p className="text-sm text-testo-2">
                    {utente.utente ? `@${utente.utente}` : utente.nome} · {utente.ruolo}
                    <span className="mt-0.5 block text-xs text-testo-3">
                      {t('on')}{' '}
                      <span className="text-testo-2">
                        {trovaServer(impostazioni.serverCollegati, impostazioni.server)?.nome ??
                          nomeDaIndirizzo(impostazioni.server)}
                      </span>{' '}
                      · {impostazioni.server}
                    </span>
                  </p>

                  {/* Tutti i server collegati, non solo quello in cui si sta.

                      Sono account separati con credenziali separate — vedi
                      `shared/collegamenti.ts` — e questa scheda parla di
                      credenziali: sapere quali altri ce ne sono, e con che nome
                      utente ci si sta dentro, e' esattamente cio' che serve
                      prima di premere «esci». Si cambia server dal pulsante
                      sotto, che apre l'elenco vero: due posti che ci passano
                      sarebbero due elenchi da tenere d'accordo. */}
                  {impostazioni.serverCollegati.length > 0 && (
                    <div className="space-y-1.5">
                      {impostazioni.serverCollegati.map((collegato) => {
                        const qui = stessoServer(collegato.indirizzo, impostazioni.server)
                        return (
                          <div
                            key={collegato.indirizzo}
                            className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                              qui ? 'border-vivo/40 bg-vivo/10' : 'border-bordo bg-fondo-2'
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm text-testo">
                                {collegato.nome}
                              </span>
                              <span className="block truncate text-xs text-testo-3">
                                {collegato.indirizzo}
                                {collegato.utente && ` · @${collegato.utente}`}
                              </span>
                            </span>
                            {qui && (
                              <Etichetta tono="vivo" className="shrink-0">
                                {t('here')}
                              </Etichetta>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Le credenziali qui sopra valgono per questo server e per
                      nessun altro: e' il posto giusto per ricordare che ce ne
                      possono essere altri, e per andarci. */}
                  {apriServer && (
                    <div className="flex items-center gap-2">
                      <Bottone tono="fantasma" onClick={apriServer}>
                        {impostazioni.serverCollegati.length > 1
                          ? t('Switch server ({quanti} connected)', { quanti: impostazioni.serverCollegati.length })
                          : t('Connect another server')}
                      </Bottone>
                    </div>
                  )}

                  {confermaUscita ? (
                    <div className="space-y-2">
                      <Avviso tono="attenzione">
                        {t('On the way out, this session is closed on the server and the token forgotten here. To come back your username and password are enough — no new code.'
                        )}
                      </Avviso>
                      <div className="flex gap-2">
                        <Bottone tono="male" onClick={() => void esciDallAccount()}>
                          {t('Sign out')}
                        </Bottone>
                        <Bottone tono="fantasma" onClick={() => setConfermaUscita(false)}>
                          {t('Cancel')}
                        </Bottone>
                      </div>
                    </div>
                  ) : (
                    <Bottone tono="fantasma" onClick={() => setConfermaUscita(true)}>
                      {t('Sign out of this device')}
                    </Bottone>
                  )}
                </Sezione>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Quanto indietro puo' arrivare il riascolto.
 *
 * Da una frase a un quarto d'ora. Il costo e' scritto accanto a ogni voce
 * perche' e' l'unica cosa che serve sapere per scegliere: sono megabyte di
 * memoria che restano occupati per tutta la chiamata, e a un quarto d'ora
 * diventano abbastanza da volerlo decidere invece di scoprirlo.
 */
const DURATE_RIASCOLTO = [
  { secondi: 15, nome: frase('15 seconds -- one sentence') },
  { secondi: 30, nome: frase('30 seconds -- an exchange') },
  { secondi: 60, nome: frase('1 minute -- a whole speech') },
  { secondi: 120, nome: frase('2 minutes') },
  { secondi: 300, nome: frase('5 minutes') },
  { secondi: 600, nome: frase('10 minutes') },
  { secondi: 900, nome: frase('15 minutes -- half a meeting') }
]

/**
 * Quanta memoria costa tenere quei secondi.
 *
 * Un campione da due byte a 48 kHz, un canale solo: e' esattamente cio' che
 * alloca `creaRiascolto`. La frequenza vera la decide la scheda audio e puo'
 * essere 44,1 kHz — allora e' un po' meno di cosi', mai di piu'.
 */
function memoria(secondi: number, lingua: string): string {
  const mb = (secondi * 48000 * 2) / (1024 * 1024)
  return mb < 10 ? `${unDecimale(mb, lingua)} MB` : `${Math.round(mb)} MB`
}

type Pagina =
  | 'audio'
  | 'video'
  | 'overlay'
  | 'aspetto'
  | 'accessibilita'
  | 'profilo'
  | 'app'
  | 'account'
  | 'ai'
  | 'ore'
  | 'prova'
  | 'obs'
  | 'server'

const PAGINE: {
  id: Pagina
  nome: string
  Icona: (p: { className?: string }) => React.JSX.Element
  /** Non compare a chi non amministra l'istanza. */
  soloAdmin?: boolean
  /** Non compare dove il registro delle ore e' spento, cioe' quasi ovunque. */
  soloLavoro?: boolean
}[] = [
  { id: 'audio', nome: frase('Audio'), Icona: Altoparlante },
  { id: 'video', nome: frase('Video'), Icona: Camera },
  // Subito dopo le due che parlano di come si vede e si sente: l'overlay e'
  // la terza faccia della stessa domanda - cosa si vede della chiamata, e
  // dove - solo che riguarda i minuti in cui la finestra non si guarda.
  //
  // Il banco di prova non e' piu' una voce di questo elenco: e' una pagina
  // sola dentro al Video, e ci si arriva dalla matita accanto al personaggio.
  // Una voce di menu permanente per una cosa che si apre due volte in tutto
  // costava una riga a chiunque non l'avesse mai aperta, e per giunta a due
  // righe di distanza dal posto in cui si sceglie il personaggio.
  { id: 'overlay', nome: frase('Overlay'), Icona: Utenti },
  // Accanto all'overlay perche' e' la stessa domanda: come questa chiamata si
  // vede da fuori. Sempre presente e non solo a chi trasmette — l'interruttore
  // sta dentro, e una pagina che compare solo dopo aver acceso qualcosa che si
  // accende da dentro quella pagina non si trova piu'.
  { id: 'obs', nome: frase('Browser source'), Icona: Catena },
  // Fra le due che parlano di come si vede e si sente, e prima di quelle che
  // parlano di chi si e': i colori riguardano lo schermo, non l'account.
  { id: 'aspetto', nome: frase('Appearance'), Icona: Tavolozza },
  // Subito dopo l'Aspetto, e non in fondo con le cose rare: e' la stessa
  // domanda vista dall'altra parte. L'Aspetto decide di che colore e'
  // l'applicazione, l'Accessibilita' decide se si riesce a leggerla — e chi ha
  // bisogno della seconda la cerca accanto alla prima, non dopo l'Account.
  { id: 'accessibilita', nome: frase('Accessibility'), Icona: Occhio },
  { id: 'profilo', nome: frase('Profile'), Icona: Persona },
  { id: 'app', nome: frase('Application'), Icona: Ingranaggio },
  { id: 'ai', nome: frase('My AI'), Icona: Scintille },
  // Le proprie ore stanno fra le pagine di tutti i giorni e non fra quelle di
  // chi amministra: sono i propri numeri, e chi lavora qui dentro deve poterli
  // leggere senza chiedere niente a nessuno. Ma esistono solo dove qualcuno
  // conta le ore: altrove sarebbero una pagina che parla di un lavoro che qui
  // non si fa.
  //
  // Prima dell'Account e non dopo: le ore si guardano ogni giorno, l'Account e'
  // la pagina da cui si esce e si cambia password — una cosa che si fa due
  // volte l'anno. L'elenco va dal quotidiano al definitivo.
  { id: 'ore', nome: frase('My hours'), Icona: Calendario, soloLavoro: true },
  { id: 'account', nome: frase('Account'), Icona: Esci },

  // In fondo, staccata, e solo per chi amministra: e' la pagina da cui si
  // spegne un servizio per tutti, e non deve stare a un pixel da quelle di
  // tutti i giorni.
  { id: 'server', nome: frase('Servers'), Icona: Scudo, soloAdmin: true }
]

/**
 * Come ti vedranno, disegnato qui accanto alla scelta.
 *
 * La bocca si muove su una voce finta e non sul microfono vero, ed e' una
 * decisione e non una scorciatoia: aprire il microfono perche' qualcuno e'
 * passato dalle impostazioni del **video** sarebbe una sorpresa, e delle
 * sorprese quella e' la specie peggiore. Il movimento e' lo stesso — passa per
 * la stessa formula che usa la chiamata, vedi `passoBocca` — cambia solo da
 * dove arriva il numero.
 *
 * Gli occhi restano dritti: guardano verso chi parla, e qui dentro non c'e'
 * nessuno. Fingere anche quello vorrebbe dire mostrare un movimento che nella
 * stanza vera non succede mai.
 */
function AnteprimaAspetto({
  quale,
  utente
}: {
  quale: 'immagine' | 'personaggio'
  utente: Utente
}): React.JSX.Element {
  const finta = useRef(0)
  const applausoFinto = useRef(0)
  const boccaFinta = useRef(SUONI_DI_SERIE[0].bocca)
  const leggi = useCallback(() => finta.current, [])
  const leggiApplauso = useCallback(() => applausoFinto.current, [])
  const leggiBocca = useCallback(() => boccaFinta.current, [])

  useEffect(() => {
    if (quale !== 'personaggio') return
    let quando = 0
    const giro = window.setInterval(() => {
      quando += PASSO_BOCCA_MS / 1000

      // Ogni tanto applaude, cosi' le mani si vedono senza dover battere le
      // proprie davanti al microfono — che qui dentro non e' nemmeno acceso.
      // Nove secondi di giro: due di applauso e sette di parlato, che e'
      // grosso modo la proporzione con cui succede davvero.
      const dentroAlGiro = quando % 9
      applausoFinto.current = dentroAlGiro > 6.6 && dentroAlGiro < 8.6 ? 1 : 0

      // E gira fra i suoni, uno ogni secondo e mezzo: cosi' l'anteprima fa
      // vedere tutte le bocche invece di una sola. E' finta e non ha bisogno
      // di fondere niente — a fondere ci pensa la voce vera.
      boccaFinta.current = SUONI_DI_SERIE[Math.floor(quando / 1.5) % SUONI_DI_SERIE.length].bocca
      // Due sinusoidi che non vanno d'accordo: una sola darebbe un pesce, e le
      // pause fra una parola e l'altra sono meta' di cio' che fa sembrare che
      // qualcuno stia parlando.
      const grezza = Math.max(
        0,
        Math.abs(Math.sin(quando * 3.1)) * 0.17 + Math.abs(Math.sin(quando * 7.7)) * 0.12 - 0.04
      )
      finta.current = passoBocca(finta.current, grezza)
    }, PASSO_BOCCA_MS)
    return () => window.clearInterval(giro)
  }, [quale])

  const identita = `u${utente.id}`

  return (
    <div className="flex h-32 w-44 shrink-0 items-center justify-center rounded-xl border border-bordo bg-fondo">
      {quale === 'personaggio' ? (
        <div className="aspect-square h-[86%]">
          <Personaggio
            identita={identita}
            livello={leggi}
            bocca={leggiBocca}
            applauso={leggiApplauso}
          />
        </div>
      ) : (
        <div className="aspect-square h-[56%]">
          {utente.avatar ? (
            <img src={utente.avatar} alt="" className="h-full w-full rounded-full object-cover" />
          ) : (
            <span
              className="flex h-full w-full items-center justify-center rounded-full text-lg font-semibold text-black/75"
              style={{ background: coloreDi(identita) }}
            >
              {inizialiDi(utente.nome)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Un cursore che scrive su disco solo quando lo lasci.
 *
 * Un `range` manda un evento ogni pixel: legato dritto al salvataggio,
 * trascinarlo da zero a cento vorrebbe dire cento scritture del file delle
 * impostazioni e cento messaggi verso il processo principale. Qui il valore
 * vive nello stato locale mentre lo si muove, e si posa quando si molla.
 */
/**
 * Il campo che si compila premendo un tasto invece che scrivendone il nome.
 *
 * Scriverlo a mano vorrebbe dire conoscere i nomi di `KeyboardEvent.code` —
 * «ControlLeft», «Backquote» — che non li sa nessuno e che sbagliati non danno
 * nessun errore: il push-to-talk semplicemente non risponderebbe, e non ci
 * sarebbe niente da guardare per capire perche'.
 *
 * In ascolto solo mentre aspetta: un ascoltatore sempre acceso su `keydown`
 * ruberebbe ogni tasto premuto nella pagina delle impostazioni.
 */
function ScegliTasto({
  tasto,
  cambia
}: {
  tasto: string
  cambia: (code: string) => void
}): React.JSX.Element {
  const { t } = usaT()
  const [inAscolto, setInAscolto] = useState(false)

  useEffect(() => {
    if (!inAscolto) return
    const premuto = (e: KeyboardEvent): void => {
      e.preventDefault()
      // Escape esce senza cambiare niente: e' l'unica via d'uscita per chi ha
      // premuto il pulsante per sbaglio, e come tasto per parlare non lo
      // vorrebbe nessuno.
      if (e.code !== 'Escape' && e.code) cambia(e.code)
      setInAscolto(false)
    }
    window.addEventListener('keydown', premuto, true)
    return () => window.removeEventListener('keydown', premuto, true)
  }, [cambia, inAscolto])

  return (
    <button
      type="button"
      onClick={() => setInAscolto((v) => !v)}
      className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
        inAscolto ? 'border-vivo bg-vivo/10 text-testo' : 'border-bordo bg-fondo text-testo'
      }`}
    >
      {inAscolto ? t('Press a key...') : t(nomeTasto(tasto))}
    </button>
  )
}

function Cursore({
  etichetta,
  aiuto,
  valore,
  minimo,
  massimo,
  passo,
  cambia,
  disabilitato
}: {
  etichetta: string
  aiuto?: string
  valore: number
  minimo: number
  massimo: number
  passo: number
  cambia: (valore: number) => void
  /** Perche' non si muove. Prende il posto dell'aiuto: un cursore spento senza un motivo sembra rotto. */
  disabilitato?: string
}): React.JSX.Element {
  const [locale, setLocale] = useState(valore)

  // Se il valore cambia da fuori — l'altra finestra, un altro pannello — il
  // cursore deve seguirlo invece di restare dov'era.
  useEffect(() => setLocale(valore), [valore])

  const posa = (): void => {
    if (locale !== valore) cambia(locale)
  }

  return (
    <Campo etichetta={etichetta} aiuto={disabilitato ?? aiuto}>
      <div className={`flex items-center gap-3 ${disabilitato ? 'opacity-50' : ''}`}>
        <input
          type="range"
          disabled={disabilitato !== undefined}
          min={minimo}
          max={massimo}
          step={passo}
          value={locale}
          onChange={(e) => setLocale(Number(e.target.value))}
          onPointerUp={posa}
          onKeyUp={posa}
          onBlur={posa}
          className="h-1 min-w-0 flex-1 accent-vivo"
        />
        <span className="numeri w-12 shrink-0 text-right text-xs text-testo-3">
          {Math.round(locale * 100)}%
        </span>
      </div>
    </Campo>
  )
}

/**
 * Nome visibile e foto.
 *
 * La foto viene ridimensionata **qui**, prima di partire: 256 pixel bastano
 * per un riquadro video, e mandare al server i dodici megapixel di una foto
 * del telefono per poi mostrarne una miniatura sarebbe una scortesia verso la
 * linea di tutti quelli che poi la scaricano.
 */
function Profilo({
  api,
  utente,
  quandoCambia
}: {
  api: Api
  utente: Utente
  quandoCambia: (utente: Utente) => void
}): React.JSX.Element {
  const { t } = usaT()
  const [nome, setNome] = useState(utente.nome)
  const [errore, setErrore] = useState<string | null>(null)
  const [inCorso, setInCorso] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const salva = async (modifiche: { nome?: string; avatar?: string | null }): Promise<void> => {
    setErrore(null)
    setInCorso(true)
    try {
      const { utente: aggiornato } = await api.profilo(modifiche)
      quandoCambia(aggiornato)
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  const scegliFoto = async (scelto: File): Promise<void> => {
    try {
      const ridotta = await riduci(scelto, 256)
      await salva({ avatar: ridotta })
    } catch {
      setErrore(frase('I could not read that image.'))
    }
  }

  return (
    <Sezione titolo={t('Profile')} sotto={t('How other people see you in the rooms.')}>
      <div className="flex items-center gap-4">
        {utente.avatar ? (
          <img
            src={utente.avatar}
            alt=""
            className="h-16 w-16 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-xl font-semibold text-black/75"
            style={{ background: coloreDi(`u${utente.id}`) }}
          >
            {inizialiDi(utente.nome)}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <input
            ref={file}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const scelto = e.target.files?.[0]
              if (scelto) void scegliFoto(scelto)
              e.target.value = ''
            }}
          />
          <Bottone disabled={inCorso} onClick={() => file.current?.click()}>
            {utente.avatar ? t('Change the photo') : t('Upload a photo')}
          </Bottone>
          {utente.avatar && (
            <Bottone tono="fantasma" disabled={inCorso} onClick={() => void salva({ avatar: null })}>
              {t('Remove')}
            </Bottone>
          )}
        </div>
      </div>

      <Campo etichetta={t('Display name')}>
        <div className="flex gap-2">
          <input
            className={classiInput}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void salva({ nome })}
          />
          <Bottone
            disabled={inCorso || !nome.trim() || nome === utente.nome}
            onClick={() => void salva({ nome })}
          >
            {t('Save')}
          </Bottone>
        </div>
      </Campo>

      {errore && <Avviso>{t(errore)}</Avviso>}
    </Sezione>
  )
}

/** Ridimensiona e ricomprime in JPEG, restituendo un data URL. */
function riduci(scelto: File, lato: number): Promise<string> {
  return new Promise((risolvi, rifiuta) => {
    const lettore = new FileReader()
    lettore.onerror = () => rifiuta(new Error('read failed'))
    lettore.onload = () => {
      const immagine = new Image()
      immagine.onerror = () => rifiuta(new Error('unreadable image'))
      immagine.onload = () => {
        // Ritaglio quadrato dal centro: un avatar sta dentro a un cerchio, e
        // schiacciare un rettangolo in un cerchio deforma le facce.
        const corto = Math.min(immagine.width, immagine.height)
        const tela = document.createElement('canvas')
        tela.width = lato
        tela.height = lato
        const pennello = tela.getContext('2d')
        // Non tradotto: e' un guasto del browser, non una frase detta a
        // qualcuno. Se compare, quello che serve e' il nome tecnico.
        if (!pennello) return rifiuta(new Error('canvas not available'))
        pennello.drawImage(
          immagine,
          (immagine.width - corto) / 2,
          (immagine.height - corto) / 2,
          corto,
          corto,
          0,
          0,
          lato,
          lato
        )
        risolvi(tela.toDataURL('image/jpeg', 0.85))
      }
      immagine.src = String(lettore.result)
    }
    lettore.readAsDataURL(scelto)
  })
}

function CambioPassword({ api }: { api: Api }): React.JSX.Element {
  const { t } = usaT()
  const [aperto, setAperto] = useState(false)
  const [vecchia, setVecchia] = useState('')
  const [nuova, setNuova] = useState('')
  const [conferma, setConferma] = useState('')
  const [esito, setEsito] = useState<string | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [inCorso, setInCorso] = useState(false)

  const cambia = async (): Promise<void> => {
    setErrore(null)
    setEsito(null)
    if (nuova !== conferma) return setErrore(t('The two passwords do not match.'))

    setInCorso(true)
    try {
      const { sessioniChiuse } = await api.cambiaPassword(vecchia, nuova)
      setEsito(
        sessioniChiuse === 0
          ? t('Password changed.')
          : t('Password changed. {quante} sessions on the other devices were closed.', { quante: sessioniChiuse })
      )
      setVecchia('')
      setNuova('')
      setConferma('')
      setAperto(false)
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <Sezione titolo={t('Password')}>
      {esito && <Avviso tono="neutro">{esito}</Avviso>}

      {!aperto ? (
        <Bottone tono="fantasma" onClick={() => setAperto(true)}>
          {t('Change the password')}
        </Bottone>
      ) : (
        <div className="space-y-3">
          <Campo etichetta={t('Current password')}>
            <input
              className={classiInput}
              type="password"
              value={vecchia}
              onChange={(e) => setVecchia(e.target.value)}
              autoComplete="current-password"
              autoFocus
            />
          </Campo>
          <Campo etichetta={t('New password')} aiuto={t('At least 10 characters.')}>
            <input
              className={classiInput}
              type="password"
              value={nuova}
              onChange={(e) => setNuova(e.target.value)}
              autoComplete="new-password"
            />
          </Campo>
          <Campo etichetta={t('Repeat the new password')}>
            <input
              className={classiInput}
              type="password"
              value={conferma}
              onChange={(e) => setConferma(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !inCorso && void cambia()}
              autoComplete="new-password"
            />
          </Campo>

          {errore && <Avviso>{t(errore)}</Avviso>}

          <Avviso tono="attenzione">
            {t('Changing the password closes the sessions on every other device. This one stays open.'
            )}
          </Avviso>

          <div className="flex gap-2">
            <Bottone tono="vivo" disabled={inCorso} onClick={() => void cambia()}>
              {t('Change')}
            </Bottone>
            <Bottone tono="fantasma" onClick={() => setAperto(false)}>
              {t('Cancel')}
            </Bottone>
          </div>
        </div>
      )}
    </Sezione>
  )
}

/**
 * Un codice da ribattere su un dispositivo nuovo.
 *
 * E' la risposta alla domanda che nasce quasi sempre col telefono in mano: "e
 * la mia password qual era?". Il server non la sa e non puo' saperla — ne
 * conserva solo l'impronta scrypt, che e' a senso unico — ma il problema vero
 * non era saperla: era entrare da li'. Cosi' non passa da nessuna tastiera di
 * vetro, che e' anche il motivo per cui le password sui telefoni diventano
 * corte.
 *
 * Il conto alla rovescia si vede, e non e' decorazione: due minuti sono pochi
 * apposta — un codice che apre un account e resta buono un pomeriggio e' un
 * codice che qualcuno legge da sopra la spalla e usa dopo — e chi lo sta
 * copiando deve sapere quanto tempo ha invece di scoprirlo fallendo.
 */
function CodiceDispositivo({ api }: { api: Api }): React.JSX.Element {
  const { t } = usaT()
  const [codice, setCodice] = useState<string | null>(null)
  const [restano, setRestano] = useState(0)
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    if (!codice) return
    if (restano <= 0) return setCodice(null)
    const t = setTimeout(() => setRestano((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [codice, restano])

  const chiedi = (): void => {
    setErrore(null)
    void api
      .codiceDispositivo()
      .then(({ codice, scade }) => {
        setCodice(codice)
        setRestano(Math.max(1, scade - Math.floor(Date.now() / 1000)))
      })
      .catch((e) => setErrore((e as Error).message))
  }

  return (
    <Sezione
      titolo={t('Connect a device')}
      sotto={t('To get in from a phone or another computer without typing the password again.')}
    >
      {errore && <Avviso>{t(errore)}</Avviso>}

      {codice ? (
        <div className="space-y-2">
          <p className="numeri rounded-lg border border-bordo bg-fondo px-4 py-3 text-center text-2xl tracking-[0.35em]">
            {codice}
          </p>
          <p className="text-center text-xs text-testo-3">
            {t('expires in {tempo} · it works once only', {
              tempo: `${Math.floor(restano / 60)}:${String(restano % 60).padStart(2, '0')}`
            })}
          </p>
          <p className="text-sm text-testo-2">
            {t('On the other device open PulseTalk, choose the same server and use')}{' '}
            <span className="text-testo">{t('I have a code from another device')}</span>.
          </p>
        </div>
      ) : (
        <Bottone tono="fantasma" onClick={chiedi}>
          {t('Show me a code')}
        </Bottone>
      )}
    </Sezione>
  )
}

/**
 * L'indirizzo di posta del proprio account.
 *
 * Facoltativo, e resta tale: questa e' un'istanza fra amici e c'e' chi non lo
 * dara'. Serve a una cosa sola, per adesso — rientrare avendo dimenticato la
 * password — e la schermata lo dice invece di chiederlo e basta: un campo che
 * non spiega a cosa serve e' un campo che si compila male o non si compila.
 *
 * I due stati che contano sono «scritto» e «dimostrato», e si vedono a colpo
 * d'occhio. Solo il secondo apre qualcosa: senza la conferma, un refuso
 * manderebbe la chiave di casa a uno sconosciuto.
 */
function Email({ api }: { api: Api }): React.JSX.Element | null {
  const { t } = usaT()
  const [stato, setStato] = useState<StatoEmail | null>(null)
  const [aperto, setAperto] = useState(false)
  const [indirizzo, setIndirizzo] = useState('')
  const [password, setPassword] = useState('')
  const [codice, setCodice] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const [esito, setEsito] = useState<string | null>(null)
  const [inCorso, setInCorso] = useState(false)

  useEffect(() => {
    void api
      .statoEmail()
      .then(setStato)
      .catch((e) => setErrore((e as Error).message))
  }, [api])

  const fai = async (cosa: () => Promise<StatoEmail>, detto: string): Promise<void> => {
    setErrore(null)
    setEsito(null)
    setInCorso(true)
    try {
      setStato(await cosa())
      setEsito(detto)
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  // Dove il server non sa spedire non si offre niente: un campo che promette
  // di far rientrare, su un server senza posta, promette una cosa che non
  // succedera'.
  if (!stato?.possibile) return null

  // Scritto ma non confermato: l'unica cosa da fare e' finire.
  const daConfermare = stato.indirizzo !== null && !stato.confermato

  return (
    <Sezione
      titolo={t('Email address')}
      sotto={t('It is good for two things: getting back in if you forget your password, and -- only if you switch it on -- knowing when somebody joins a voice channel while you are away. Nobody else sees it.')}
    >
      {esito && <Avviso tono="neutro">{esito}</Avviso>}
      {errore && <Avviso>{t(errore)}</Avviso>}

      {stato.indirizzo && (
        <div className="flex items-center gap-3 rounded-lg border border-bordo bg-fondo px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{stato.indirizzo}</p>
            <Didascalia come="p">
              {stato.confermato ? (
                <span className="text-ok">{t('confirmed')}</span>
              ) : (
                <span className="text-attenzione">
                  {t('the confirmation is missing: like this it is no use for getting back in')}
                </span>
              )}
            </Didascalia>
          </div>
          <button
            className="shrink-0 text-xs text-male hover:underline"
            onClick={() => void fai(() => api.togliEmail(), t('Address removed.'))}
          >
            {t('remove')}
          </button>
        </div>
      )}

      {daConfermare && (
        <div className="space-y-3">
          <Campo
            etichetta={t('The code you were given')}
            aiuto={t('Six characters. Good for fifteen minutes, and used once.')}
          >
            <input
              className={`${classiInput} numeri tracking-[0.3em] uppercase`}
              value={codice}
              maxLength={6}
              onChange={(e) => setCodice(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && !inCorso && void confermaOra()}
              autoFocus
            />
          </Campo>
          <Bottone tono="vivo" disabled={inCorso} onClick={() => void confermaOra()}>
            {t('Confirm')}
          </Bottone>
        </div>
      )}

      {/* Gli avvisi compaiono solo con un indirizzo dimostrato. Offrirli prima
          vorrebbe dire promettere di scrivere a una casella che potrebbe non
          essere di chi sta guardando. L'elenco arriva dal server insieme al
          valore, cosi' aggiungerne uno e' una riga in avvisi.mjs. */}
      {stato.confermato &&
        (stato.avvisi ?? []).map((avviso) => (
          <Interruttore
            key={avviso.chiave}
            acceso={stato.scelte?.[avviso.chiave] === true}
            cambia={(acceso) => {
              // Ottimismo sull'interruttore: aspettare il giro di rete per
              // vederlo muovere fa premere due volte.
              setStato({ ...stato, scelte: { ...stato.scelte, [avviso.chiave]: acceso } })
              void api
                .impostaAvvisi({ [avviso.chiave]: acceso })
                .then(({ scelte }) => setStato((s) => (s ? { ...s, scelte } : s)))
                .catch((e) => setErrore((e as Error).message))
            }}
            titolo={avviso.nome}
            sotto={avviso.sotto}
          />
        ))}

      {!aperto && !daConfermare && (
        <Bottone tono="fantasma" onClick={() => setAperto(true)}>
          {stato.indirizzo ? t('Change the address') : t('Add an address')}
        </Bottone>
      )}

      {aperto && !daConfermare && (
        <div className="space-y-3">
          <Campo etichetta={t('Address')}>
            <input
              className={classiInput}
              type="email"
              value={indirizzo}
              onChange={(e) => setIndirizzo(e.target.value)}
              autoComplete="email"
              autoFocus
            />
          </Campo>
          {/* La password attuale non e' un fastidio in piu': l'indirizzo e' la
              strada per rientrare, quindi cambiarlo vale quanto cambiare la
              password. Senza questa domanda, una sessione lasciata aperta su un
              computer altrui basterebbe a dirottare tutti i recuperi futuri. */}
          <Campo etichetta={t('Your password')} aiuto={t('It matters because this address is the way back in.')}>
            <input
              className={classiInput}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !inCorso && void scriviOra()}
              autoComplete="current-password"
            />
          </Campo>
          <div className="flex gap-2">
            <Bottone tono="vivo" disabled={inCorso} onClick={() => void scriviOra()}>
              {t('Send me the code')}
            </Bottone>
            <Bottone tono="fantasma" onClick={() => setAperto(false)}>
              {t('Cancel')}
            </Bottone>
          </div>
        </div>
      )}
    </Sezione>
  )

  async function scriviOra(): Promise<void> {
    await fai(() => api.scriviEmail(indirizzo, password), t('I sent you a code.'))
    setPassword('')
    setAperto(false)
  }

  async function confermaOra(): Promise<void> {
    await fai(() => api.confermaEmail(codice), t('Address confirmed.'))
    setCodice('')
  }
}

/**
 * I dispositivi da cui si e' entrati.
 *
 * Serve a una domanda sola, ed e' la piu' importante che si possa fare a un
 * sistema di account: "c'e' dentro qualcuno che non sono io?". Se la risposta
 * e' si', la si chiude da qui senza cambiare password a nessuno.
 */
function Sessioni({ api }: { api: Api }): React.JSX.Element {
  const { t, codice } = usaT()
  const [sessioni, setSessioni] = useState<Sessione[] | null>(null)
  const [errore, setErrore] = useState<string | null>(null)

  const carica = (): void => {
    void api
      .sessioni()
      .then(({ sessioni }) => setSessioni(sessioni))
      .catch((e) => setErrore((e as Error).message))
  }

  useEffect(carica, [api])

  const quando = (istante: number | null): string =>
    istante ? new Date(istante * 1000).toLocaleString(codice, { dateStyle: 'short', timeStyle: 'short' }) : '—'

  return (
    <Sezione titolo={t('Connected devices')}>
      {errore && <Avviso>{t(errore)}</Avviso>}
      {sessioni === null && <p className="respiro text-sm text-testo-3">{t('looking…')}</p>}

      <div className="space-y-1.5">
        {sessioni?.map((s) => (
          <div
            key={s.id}
            className="flex items-center gap-3 rounded-lg border border-bordo bg-fondo px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                {s.dispositivo ?? t('unknown device')}
                {s.questa && <span className="text-ok"> · {t('this one')}</span>}
              </p>
              <Numero come="p">{t('last used {quando}', { quando: quando(s.ultimoUso) })}</Numero>
            </div>
            {!s.questa && (
              <button
                className="shrink-0 text-xs text-male hover:underline"
                onClick={() => {
                  void api
                    .revocaSessione(s.id)
                    .then(carica)
                    .catch((e) => setErrore((e as Error).message))
                }}
              >
                {t('disconnect')}
              </button>
            )}
          </div>
        ))}
      </div>
    </Sezione>
  )
}

/**
 * Gli aggiornamenti.
 *
 * Tre stati e tre pulsanti, e mai piu' di un pulsante alla volta: cerca,
 * scarica, riavvia. Non parte niente da solo — il controllo all'avvio si',
 * ma trecento megabyte scaricati senza chiedere mentre uno e' in chiamata
 * sono un modo sicuro di far saltare la chiamata.
 */
/**
 * Il foglio da riempire per fare una lingua nuova.
 *
 * ## Perche' si scarica invece di essere gia' pronto
 *
 * Il modello contiene le frasi della **versione che si sta usando**. Uno
 * preparato in fabbrica invecchierebbe a ogni rilascio, e chi lo scarica non
 * avrebbe modo di accorgersene: si troverebbe righe che non servono piu' e
 * senza quelle nuove, e la lingua verrebbe fuori tradotta a meta' senza che
 * nessuno abbia sbagliato niente. Generandolo qui, il foglio e' sempre esatto.
 *
 * ## Perche' si riparte da cio' che c'e'
 *
 * La colonna della traduzione arriva gia' piena per la lingua scelta. Correggere
 * una riga e' il caso frequente — molto piu' che tradurre da zero — e ripartire
 * dal vuoto vorrebbe dire ritradurre milletrecento frasi per aggiustarne una.
 *
 * ## Il salvataggio
 *
 * Un `blob:` e un `<a download>`, che e' l'unico modo che funziona sia
 * nell'applicazione installata sia nel browser. L'indirizzo si revoca subito
 * dopo: e' un puntatore a milletrecento righe tenute in memoria, e non c'e'
 * ragione di tenerlo vivo per tutta la sessione.
 */
function ModelloDiTraduzione(): React.JSX.Element {
  const { t, codice } = usaT()

  const scarica = (): void => {
    const testo = modelloCsv(codice, dizionarioAcceso())
    const indirizzo = URL.createObjectURL(new Blob([testo], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = indirizzo
    link.download = `pulsetalk-${codice}.csv`
    link.click()
    URL.revokeObjectURL(indirizzo)
  }

  return (
    <div className="mt-3 space-y-2 border-t border-bordo pt-3">
      <p className="text-xs leading-relaxed text-testo-3">
        {t(
          'Want the app in a language that is not listed? Download the sheet, write your translation in the column next to each phrase, and leave the file in the server’s «lingue» folder. Nothing to compile, no new version to wait for.'
        )}
      </p>
      <Bottone tono="fantasma" className="h-8 px-3 text-xs" onClick={scarica}>
        {t('Download the translation sheet')}
      </Bottone>
    </div>
  )
}

function SezioneAggiornamenti({ inChiamata }: { inChiamata: boolean }): React.JSX.Element | null {
  const { t } = usaT()
  const aggiornamenti = ponte.aggiornamenti
  const [stato, setStato] = useState<StatoAggiornamento | null>(null)

  useEffect(() => {
    if (!aggiornamenti) return
    void aggiornamenti.stato().then(setStato)
    return aggiornamenti.ascolta(setStato)
  }, [aggiornamenti])

  // Nel browser la sezione non esiste proprio: non c'e' niente da aggiornare,
  // e una sezione che dice "qui non si puo'" e' solo una riga in piu' da
  // leggere per scoprire che non serviva.
  if (!aggiornamenti || !stato) return null

  const fase = stato.fase
  // L'installazione chiude l'applicazione. Chiederla a chi sta parlando vuol
  // dire buttarlo fuori a meta' frase, e un pulsante spento senza una riga che
  // dice perche' e' un pulsante che sembra rotto.
  const bloccato = inChiamata

  return (
    <Sezione titolo={t('Updates')} sotto={t('You are using version {versione}.', { versione: stato.versione })}>
      {/* Ogni fase ha la sua frase, e la frase e' la stessa che si legge
          nell'avviso in alto: due parole diverse per lo stesso stato fanno
          credere che siano due stati diversi. */}
      {fase === 'nonSupportato' || fase === 'senzaFeed' ? (
        // Nessuno dei due e' un guasto, e nessuno dei due ha un pulsante:
        // "controlla adesso" ricontrollerebbe una cosa che non cambia.
        <Avviso tono="neutro">{fraseAggiornamento(stato)}</Avviso>
      ) : (
        <>
          {fase === 'controllo' && <Avviso tono="neutro">{fraseAggiornamento(stato)}</Avviso>}
          {fase === 'disponibile' && (
            <Avviso tono="neutro">
              {fraseAggiornamento(stato)}
              {stato.note ? ` ${primaRiga(stato.note)}` : ''}
            </Avviso>
          )}
          {fase === 'aggiornato' && <Avviso tono="neutro">{fraseAggiornamento(stato)}</Avviso>}
          {fase === 'pronto' && (
            <Avviso tono="neutro">
              {fraseAggiornamento(stato)}{' '}
              {t('It installs by itself on restart: no screen to read, no confirmation to give.'
              )}
              {bloccato ? ' ' + t('First, though, you have to leave the voice room.') : ''}
            </Avviso>
          )}
          {fase === 'errore' && (
            <Avviso tono="attenzione">
              {t('I could not check:')} {fraseAggiornamento(stato)}
            </Avviso>
          )}

          {fase === 'scarico' && (
            <div className="space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-fondo-3">
                <div
                  className="h-full rounded-full bg-vivo transition-[width] duration-200"
                  style={{ width: `${stato.percento ?? 0}%` }}
                />
              </div>
              <p className="text-xs text-testo-3">{t('Downloading…')} {stato.percento ?? 0}%</p>
            </div>
          )}

          <div className="flex gap-2">
            {fase === 'disponibile' ? (
              <Bottone onClick={() => void aggiornamenti.scarica()}>
                {t('Download {versione}', { versione: stato.disponibile ?? '' })}
              </Bottone>
            ) : fase === 'pronto' ? (
              <Bottone
                disabled={bloccato}
                title={
                  bloccato
                    ? t('You are in a voice room: restarting would end the call.')
                    : undefined
                }
                onClick={() => void aggiornamenti.installa()}
              >
                {bloccato ? t('Leave the call to install') : t('Restart to use the new version')}
              </Bottone>
            ) : (
              <Bottone
                tono="fantasma"
                disabled={fase === 'controllo' || fase === 'scarico'}
                onClick={() => void aggiornamenti.controlla()}
              >
                {fase === 'controllo' ? t('Checking...') : t('Check now')}
              </Bottone>
            )}
          </div>
        </>
      )}
    </Sezione>
  )
}

/** Le note di rilascio in una riga: nel pannello non c'e' spazio per di piu'. */
function primaRiga(note: string): string {
  const pulite = note.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  return pulite.length > 120 ? pulite.slice(0, 117) + '…' : pulite
}

/**
 * Il microfono, la soglia, e il punto esatto in cui smetti di essere sentito.
 *
 * Le due cose stanno insieme perche' separate non servono a niente: una soglia
 * si regola guardando dove arriva la propria voce e dove arriva il proprio
 * silenzio, e un misuratore senza soglia dice solo che il microfono e' vivo.
 *
 * Tre segni sulla stessa barra, e ognuno risponde a una domanda diversa:
 *
 *   la barra piena     quanto forte stai parlando adesso
 *   il segno giallo    dove hai messo la soglia
 *   il colore          se in questo istante la voce esce o viene tagliata
 *
 * Il livello NON passa da uno stato React. Si legge a ogni fotogramma e si
 * scrive direttamente nello stile della barra: con un `setState` sessanta volte
 * al secondo si ridisegnerebbe tutto il pannello — cursori, tendine, sezioni —
 * per far allungare un rettangolo.
 *
 * Durante una chiamata non si apre nessun microfono nuovo: si legge quello che
 * sta gia' trasmettendo. Vedi lib/misuratoreMicrofono.ts.
 */
/**
 * Chi toglie il rumore nella catena in onda, tenuto al passo.
 *
 * `soppressoreAttivo` e' una lettura, non uno stato: senza riascoltarla a ogni
 * cambio di catena la riga «adesso:» resterebbe ferma su com'era all'apertura
 * del pannello. `null` fuori dalla chiamata.
 */
function usaSoppressoreAttivo(): SoppressoreAttivo | null {
  const [valore, setValore] = useState<SoppressoreAttivo | null>(() => soppressoreAttivo())
  useEffect(() => {
    setValore(soppressoreAttivo())
    return suCambioCatena(() => setValore(soppressoreAttivo()))
  }, [])
  return valore
}

function ProvaMicrofono({
  dispositivoId,
  dispositivoNome,
  soglia,
  sogliaDecisa,
  cambiaSoglia,
  inChiamata = false,
  come
}: {
  dispositivoId: string | null
  dispositivoNome: string | null
  soglia: number
  /** Chi la decide, se non si decide qui: la barra resta viva, il cursore no. */
  sogliaDecisa?: string
  cambiaSoglia: (valore: number) => void
  /** Con una chiamata aperta il misuratore parte da solo e non chiede niente. */
  inChiamata?: boolean
  /**
   * Come apre il microfono la chiamata: la prova fuori dalla chiamata lo apre
   * uguale, cosi' la soglia messa qui e' la soglia che vale di la'.
   */
  come?: Parameters<typeof usaMisuratore>[4]
}): React.JSX.Element {
  const { t } = usaT()
  const [acceso, setAcceso] = useState(inChiamata)
  const [ritorno, setRitorno] = useState(false)
  const barra = useRef<HTMLDivElement | null>(null)
  const spia = useRef<HTMLSpanElement | null>(null)

  const { misuratore, errore } = usaMisuratore(
    acceso,
    dispositivoId,
    dispositivoNome,
    soglia,
    come,
    inChiamata
  )

  // In chiamata il misuratore e' sempre acceso: il microfono e' gia' aperto,
  // e chiedere di premere "prova" per guardare una barra che potrebbe gia'
  // muoversi sarebbe un passaggio inventato.
  //
  // E una prova lasciata accesa quando la chiamata parte si chiude: il
  // misuratore passa alla catena della chiamata (vedi `usaMisuratore`), e il
  // ritorno in cuffia si spegne — da li' in poi ci si sentirebbe due volte.
  // Finita la chiamata la barra si spegne con lei, invece di riaprire da sola
  // un microfono di prova che nessuno ha chiesto.
  useEffect(() => {
    setAcceso(inChiamata)
    if (inChiamata) setRitorno(false)
  }, [inChiamata])

  /**
   * Il ritorno in cuffia, solo fuori dalla chiamata.
   *
   * Dentro una chiamata mandarsi il proprio microfono in cuffia vorrebbe dire
   * sentirsi due volte — e con le casse accese, fischiare.
   *
   * Dallo stesso microfono di prova della barra (`misuratore.sentiti`), e non
   * da un secondo getUserMedia aperto apposta come prima: due catture dello
   * stesso dispositivo, e il ritorno che si sentiva non era la voce che la
   * barra misurava. Il misuratore della chiamata non ha `sentiti`, e qui non
   * succede niente.
   */
  useEffect(() => {
    if (inChiamata) return
    misuratore?.sentiti?.(ritorno)
  }, [misuratore, ritorno, inChiamata])

  // La barra e' logaritmica: la voce parlata sta fra 0.02 e 0.2 di valore
  // efficace, e su una scala lineare quei numeri stanno tutti schiacciati
  // contro il bordo sinistro, dove non si distingue niente.
  const perCento = (v: number): number => Math.min(100, Math.max(0, (Math.sqrt(v) / 0.6) * 100))

  useEffect(() => {
    if (!misuratore) {
      if (barra.current) barra.current.style.width = '0%'
      return
    }

    let vivo = true
    let ultimoColore = ''

    const giro = (): void => {
      if (!vivo) return
      const elemento = barra.current
      if (elemento) {
        elemento.style.width = `${perCento(misuratore.livello())}%`

        // Il colore cambia poche volte al secondo, la larghezza sessanta:
        // toccare la classe solo quando serve evita di far ricalcolare lo stile
        // a ogni fotogramma.
        const colore = misuratore.passa() ? 'var(--color-ok)' : 'var(--color-testo-3)'
        if (colore !== ultimoColore) {
          elemento.style.background = colore
          if (spia.current) spia.current.style.background = colore
          ultimoColore = colore
        }
      }
      requestAnimationFrame(giro)
    }

    requestAnimationFrame(giro)
    return () => {
      vivo = false
    }
  }, [misuratore])

  return (
    <Campo
      etichetta={t('Level and auto-mute')}
      aiuto={sogliaDecisa ?? t('Talk and watch where the bar gets to. The mark is the threshold: below it the microphone does not transmit and the bar turns grey. Raise it until the silence stays left of the mark and the voice goes past it.')}
    >
      <div className="space-y-2">
        {/* La barra e la soglia sullo stesso righello: e' l'unico modo per
            vedere il punto esatto in cui la voce smette di uscire. */}
        <div className="relative h-2.5 overflow-hidden rounded-full bg-fondo-3">
          <div
            ref={barra}
            className="h-full rounded-full"
            style={{ width: '0%', background: 'var(--color-testo-3)' }}
          />
          {soglia > 0 && (
            <div
              className="absolute inset-y-0 w-0.5 bg-attenzione"
              style={{ left: `${perCento(soglia)}%` }}
              title={t('Auto-mute threshold')}
            />
          )}
        </div>

        <input
          type="range"
          min={0}
          max={0.35}
          step={0.005}
          value={soglia}
          disabled={sogliaDecisa !== undefined}
          onChange={(e) => cambiaSoglia(Number(e.target.value))}
          className="w-full disabled:opacity-50"
          aria-label={t('Auto-mute threshold')}
        />

        <div className="flex flex-wrap items-center gap-2">
          {!inChiamata && (
            <Bottone tono="fantasma" onClick={() => setAcceso((v) => !v)}>
              {acceso ? t('Stop the test') : t('Test the microphone')}
            </Bottone>
          )}

          {acceso && !inChiamata && (
            <Bottone tono="fantasma" onClick={() => setRitorno((v) => !v)}>
              {ritorno ? t('Stop hearing yourself') : t('Hear yourself')}
            </Bottone>
          )}

          <span className="flex items-center gap-1.5 text-xs text-testo-3">
            <span
              ref={spia}
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ background: 'var(--color-testo-3)' }}
            />
            {soglia <= 0 ? t('auto-mute off') : t('threshold {valore}', { valore: Math.round(soglia * 100) })}
          </span>

          {misuratore?.daChiamata && (
            <span className="text-xs text-testo-3">
              {t('— from the call microphone, without reopening it')}
            </span>
          )}
        </div>

        {ritorno && (
          <p className="text-xs text-attenzione">
            {t('With the speakers on this howls: it is a microphone hearing itself.')}
          </p>
        )}
        {errore && <Avviso tono="attenzione">{t('I cannot open the microphone:')} {t(errore)}</Avviso>}
      </div>
    </Campo>
  )
}

/**
 * Lo stato, anche da qui.
 *
 * Sta nel pannellino in basso a sinistra, dove serve di corsa, ma appartiene
 * al profilo: chi apre le impostazioni per sistemare nome e foto si aspetta di
 * trovarlo insieme a quelli, non di doverlo cercare in un altro posto.
 */
function StatoDiProfilo({
  api,
  utente,
  quandoCambia
}: {
  api: Api
  utente: Utente
  quandoCambia: (utente: Utente) => void
}): React.JSX.Element {
  const [errore, setErrore] = useState<string | null>(null)
  const { t } = usaT()
  const attuale = utente.stato ?? 'online'

  const scegli = async (stato: StatoUtente, minuti: number | null = null): Promise<void> => {
    setErrore(null)
    try {
      const { utente: nuovo } = await api.profilo({ stato, statoMinuti: minuti })
      quandoCambia(nuovo)
    } catch (e) {
      setErrore((e as Error).message)
    }
  }

  return (
    <Sezione
      titolo={t('Status')}
      sotto={t('It lasts as long as you say, then goes back online on its own. Idle is not here because you do not choose it: the app sets it after ten minutes without speaking.')}
    >
      <div className="grid grid-cols-2 gap-2">
        {(['online', 'occupato', 'invisibile'] as StatoUtente[]).map((quale) => (
          <button
            key={quale}
            onClick={() => void scegli(quale)}
            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
              quale === attuale
                ? 'border-vivo bg-vivo/10'
                : 'border-bordo bg-fondo hover:border-fondo-3'
            }`}
          >
            <span
              className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: STATI[quale].colore }}
            />
            <span className="min-w-0">
              <span className="block text-sm text-testo">{t(STATI[quale].nome)}</span>
              {STATI[quale].sotto && (
                <Didascalia className="block">{t(STATI[quale].sotto)}</Didascalia>
              )}
            </span>
          </button>
        ))}
      </div>

      {/* La durata sotto e non dentro alle sei caselle: sono due domande
          diverse — cosa sei, e per quanto — e mescolarle avrebbe voluto dire
          diciotto pulsanti per una scelta che ne vale due. Compare solo per gli
          stati che possono scadere: «online per un'ora, poi online» non vuol
          dire niente, ed e' anche il posto in cui si torna quando scade. */}
      {A_TEMPO.has(attuale) && (
        <Campo
          etichetta={t('How long for')}
          aiuto={
            utente.statoFino
              ? t('{quanto}, then you go back online on your own.', {
                  quanto: quantoManca(utente.statoFino, t)
                })
              : t('Until you change it. It is also the quickest way to forget it is on.')
          }
        >
          <div className="flex flex-wrap gap-2">
            {DURATE.map((d) => {
              // «Per sempre» e' acceso quando non c'e' nessuna scadenza; gli
              // altri non si possono confrontare al minuto — una scadenza gia'
              // partita non corrisponde piu' a nessuna delle durate scritte qui.
              const acceso = d.minuti === null && !utente.statoFino
              return (
                <button
                  key={d.nome}
                  onClick={() => void scegli(attuale, d.minuti)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                    acceso
                      ? 'border-vivo bg-vivo/10 text-testo'
                      : 'border-bordo bg-fondo text-testo-2 hover:border-fondo-3'
                  }`}
                >
                  {t(d.nome)}
                </button>
              )
            })}
          </div>
        </Campo>
      )}

      {errore && <Avviso tono="attenzione">{t(errore)}</Avviso>}
    </Sezione>
  )
}
