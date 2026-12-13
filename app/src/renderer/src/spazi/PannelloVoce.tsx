import { useState } from 'react'
import { ConnectionState } from 'livekit-client'
import type { Impostazioni } from '@shared/tipi'
import ControlliAudio from '../ControlliAudio'
import { scriviTempoInsieme } from '../lib/usaTempoInsieme'
import {
  Altoparlante,
  Camera,
  CameraSpenta,
  Cuffie,
  CuffieSpente,
  Esci,
  Giu,
  Microfono,
  MicrofonoSpento,
  SchermoCondividi
} from '../icone'
import { usaT } from '../lib/usaLingua'
import { usaSovrapposte } from '../lib/usaPulseMixer'
import { Didascalia, Numero } from '../ui'
import { Vetro } from '../Vetro'

/**
 * Il pannello della chiamata, in fondo alla colonna di sinistra.
 *
 * E' largo quanto quella colonna, e vale sopra a tutto quello che ci si
 * sfoglia dentro: la chiamata continua qualunque spazio si stia guardando.
 * Copriva anche la colonna degli spazi, quando gli spazi erano una colonna.
 *
 * Dentro ci sono due cose e basta: dove si sta parlando - con il ritardo e il
 * pulsante rosso per uscire - e i cinque comandi in una riga.
 *
 * Chi si e' non c'e' piu': ritratto, nome e stato stanno in cima a sinistra,
 * nella riga degli spazi, e tenerli anche qui sotto voleva dire la stessa
 * faccia due volte a venti pixel di distanza. Con il nome se n'e' andata anche
 * la ragione per cui i comandi stavano su due file: la prima portava il nome,
 * ed era il nome a dire che quei tre - microfono, ascolto, impostazioni -
 * riguardavano la persona e non la stanza. Senza, erano due file di quadrati
 * identici divise da un confine che non si vedeva piu'.
 *
 * Le cuffie che silenziano tutto adesso stanno anche nella barra della
 * chiamata. Erano solo qui, e la regola era buona - due pulsanti per lo stesso
 * stato sono due posti da tenere d'accordo - ma il prezzo era peggiore del
 * rischio: per spegnere l'ascolto mentre si guardava la chiamata bisognava
 * andare a cercarlo in un pannello che nel frattempo si e' anche messo a
 * comparire e sparire. I due pulsanti non tengono niente di proprio: leggono e
 * scrivono lo stesso `sordina`, quindi non c'e' niente che possa divergere.
 */
export default function PannelloVoce({
  canale,
  secondiInChiamata,
  spazio,
  stato,
  latenza,
  microfonoAcceso,
  cameraAccesa,
  sordina,
  condivide,
  guardando,
  alternaMicrofono,
  alternaCamera,
  alternaSordina,
  apriCondivisione,
  torna,
  esci,
  impostazioni,
  salva,
  apriImpostazioni
}: {
  canale: string
  /** Da quanti secondi si e' in questa chiamata. Nullo finche' non si sa. */
  secondiInChiamata: number | null
  /**
   * Dove sta quel canale: il nome dello spazio, o "Messaggi diretti".
   *
   * Il nome del canale da solo non basta a ritrovare la strada. Con quattro
   * server aperti "Salotto" ce l'hanno in tre, e chi legge la riga verde
   * sapeva di essere in chiamata ma non in quale casa: la riga diceva dove si
   * sta parlando senza dire dove guardare per tornarci.
   */
  spazio: string
  stato: ConnectionState
  latenza: number | null
  microfonoAcceso: boolean
  cameraAccesa: boolean
  sordina: boolean
  condivide: boolean
  /** Vero se si sta gia' guardando la stanza: allora "torna" non serve. */
  guardando: boolean
  alternaMicrofono: () => void
  alternaCamera: () => void
  alternaSordina: () => void
  apriCondivisione: () => void
  torna: () => void
  esci: () => void
  impostazioni: Impostazioni
  salva: (modifiche: Partial<Impostazioni>) => void
  apriImpostazioni: () => void
}): React.JSX.Element {
  const { t } = usaT()
  /**
   * Il volume d'entrata sta sotto la soglia, quindi il cancello non si aprira'
   * mai. Il conto e' spiegato per esteso in `pubblica.ts`, accanto a
   * `microfonoStrozzato`.
   */
  const { efficaci } = usaSovrapposte(impostazioni)
  const strozzato =
    efficaci.sogliaMicrofono > 0 && efficaci.volumeMicrofono < efficaci.sogliaMicrofono

  const [menuMicrofono, setMenuMicrofono] = useState(false)
  // Due tendine e non una condivisa: aprendone una si chiude l'altra (vedi i
  // due `premi`), ma tenerle in due stati separati e' cio' che permette alla
  // freccetta di ciascuna di sapere se e' la sua a essere aperta.
  const [menuUscita, setMenuUscita] = useState(false)
  const chiudiMenu = (): void => {
    setMenuMicrofono(false)
    setMenuUscita(false)
  }
  const collegando = stato === ConnectionState.Reconnecting
  const entrando = stato === ConnectionState.Connecting

  return (
    // `@container` e non un breakpoint della finestra: questo pannello e' largo
    // 19rem quando c'e' uno spazio aperto e 64 pixel quando non c'e', e la
    // finestra non cambia di un pixel fra i due casi. Cio' che sta dentro deve
    // guardare il proprio contenitore, non lo schermo.
    //
    // Il verde e' il pannello, non una riga dentro al pannello. Prima erano due
    // scatole annidate — un riquadro neutro con dentro il riquadro verde — cioe'
    // due bordi e due angoli a sei pixel di distanza per una cosa sola: in fondo
    // a una colonna stretta si legge come una cornice attorno a una cornice.
    //
    // Il fondo mescola il verde al fondo dei pannelli invece di velarlo sopra.
    // Velato, la trasparenza del verde si sarebbe sommata a quella del pannello
    // e da sotto sarebbe passata la sala; mescolato, il colore e' lo stesso che
    // si vedeva prima — un velo verde su `fondo-2` — ma l'opacita' resta quella
    // di tutti gli altri pannelli.
    // `rounded-xl` come le due colonne accanto: adesso che questo e' un pannello
    // fra pannelli, e non piu' un riquadro dentro a uno, il raggio e' una cosa
    // che si legge in fila con gli altri. Con `2xl` era l'unico piu' morbido dei
    // suoi vicini, e in fondo alla colonna la differenza si vedeva.
    <Vetro
      raggio={15}
      className="@container relative rounded-xl border border-ok/25 bg-[color-mix(in_srgb,var(--pt-ok)_8%,var(--color-fondo-2))] p-1"
    >
      {/* La tendina dei dispositivi sta qui, alla radice del pannello, e non
          accanto al pulsante che la apre.

          Accanto al pulsante era dentro alla striscia che si ritira, e quella
          striscia ha `overflow-hidden` — le serve per poter essere tagliata
          mentre si chiude. Un menu che si apre verso l'alto da li' dentro
          veniva tagliato al bordo della striscia: ne restava visibile una
          fetta di dieci pixel sopra ai pulsanti, e sembrava che il pannello
          sopra lo coprisse. Da qui esce dal pannello e sale libero.

          Una sola tendina per due pulsanti: `lato` dice quale meta' dei
          controlli mostrare, e i due stati restano separati perche' e' da
          quelli che ogni freccetta sa se e' la sua a essere aperta. */}
      {(menuMicrofono || menuUscita) && (
        <MenuRapido
          lato={menuMicrofono ? 'entrata' : 'uscita'}
          impostazioni={impostazioni}
          salva={salva}
          chiudi={chiudiMenu}
          apriImpostazioni={() => {
            chiudiMenu()
            apriImpostazioni()
          }}
        />
      )}

      {/* Dove si sta parlando, e come si torna a guardarlo.

          Due righe e non una: il canale in grande, lo spazio sotto in piccolo.
          Tutto il blocco e' il pulsante che riporta dentro — non "dentro alla
          chiamata", che non si e' mai usciti, ma alla pagina di quella
          chiamata, nel server giusto. */}
      <div className="flex flex-wrap items-center gap-1">
        {/* Il nome e i millisecondi stanno insieme, a sinistra, e il vuoto
            resta fra loro e l'uscita.

            La latenza prima galleggiava all'altro capo della riga, appiccicata
            al pulsante rosso: la si leggeva come un pezzo dell'uscita, e per
            capire se il numero riguardava questa chiamata bisognava ricordarsi
            che di chiamate ce n'e' una sola. Attaccata al nome del canale non
            c'e' niente da ricordare — dice il ritardo *di quel canale li'*,
            e si legge nello stesso colpo d'occhio.

            Per questo il pulsante del ritorno non e' piu' `flex-1`: cresceva
            fino a riempire la riga e spingeva il numero fuori dalla vista del
            nome. Adesso e' largo quanto il testo che porta, si stringe se il
            nome e' lungo, e lo spazio che avanza sta dopo. */}
        <div className="flex min-w-0 flex-1 basis-24 items-start gap-1">
          <button
            onClick={torna}
            disabled={guardando}
            title={guardando ? `${canale} — ${spazio}` : t('Back to {canale} — {spazio}', { canale, spazio })}
            className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors disabled:cursor-default enabled:hover:bg-ok/10"
          >
            <Altoparlante className="h-4 w-4 shrink-0 text-ok" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-xs font-semibold text-ok">{canale}</span>
              {entrando ? (
                <Didascalia misura={10} className="respiro block truncate">
                  {t('joining…')}
                </Didascalia>
              ) : (
                <Didascalia misura={10} className="block truncate">{spazio}</Didascalia>
              )}
            </span>
          </button>

          {/* I millisecondi in cima, allineati al nome del canale, e sotto da
              quanto si e' in chiamata.

              Prima la latenza era centrata sulla riga, cioe' a meta' fra le due
              righe del nome: un numero che galleggia fra due testi sembra
              appartenere a tutti e due e a nessuno. In cima e' alla stessa
              altezza del nome del canale, e si legge come una cosa **di quel
              canale li'**.

              Il cronometro sotto risponde all'altra domanda che ci si fa
              guardando quel riquadro mentre si sta leggendo altrove: non «come
              va la linea» ma «da quanto sono qui». */}
          {/* `py-1.5`, cioe' l'imbottitura del pulsante qui accanto.

              Senza, questa colonna partiva dal bordo della riga mentre il nome
              del canale parte sei pixel piu' sotto — dentro all'imbottitura del
              suo pulsante — e i millisecondi restavano sfalsati in alto rispetto
              al nome, con il cronometro sfalsato allo stesso modo rispetto al
              nome dello spazio. Due colonne che devono leggersi in riga vanno
              allineate al testo, non alla scatola che lo contiene. */}
          <div className="flex shrink-0 flex-col items-end py-1.5">
            <Latenza
              valore={latenza}
              collegando={collegando}
              statistiche={impostazioni.mostraStatistiche}
              alterna={() => salva({ mostraStatistiche: !impostazioni.mostraStatistiche })}
            />
            {secondiInChiamata !== null && (
              <Numero misura={10} className="px-1 leading-tight" title={t('How long you have been in this call')}>
                {scriviTempoInsieme(secondiInChiamata)}
              </Numero>
            )}
          </div>
        </div>

        {/* Quadrato, come tutti gli altri comandi.

            Portava addosso le classi della `Scatola`, che nella fila qui sotto
            deve crescere per dividersi la riga con le altre cinque — e qui,
            dove di scatole ce n'e' una sola, quella crescita se la prendeva
            tutta: un rettangolo lungo un terzo del pannello per un'icona da
            diciotto pixel. Un pulsante largo cosi' si legge come il comando
            principale della riga, mentre e' quello che si preme una volta per
            chiamata, alla fine.

            `rounded-lg` come le scatole della fila sotto: con `xl` su trentasei
            pixel era quasi un cerchio, e l'unico pulsante tondo in mezzo a
            tanti quadrati si leggeva come un'altra famiglia di comandi. */}
        <button
          onClick={esci}
          title={t('Leave the call')}
          aria-label={t('Leave the call')}
          className="mx-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-male/40 bg-male/10 text-male transition-colors hover:border-male/70 hover:bg-male/25 [&>svg]:h-[18px] [&>svg]:w-[18px]"
        >
          <Esci />
        </button>
      </div>

      {/* I cinque comandi, in una riga sola.

          Qui sopra c'era anche chi si e': ritratto, nome e pallino dello
          stato, con accanto i tre comandi che riguardano la persona e sotto
          quelli che riguardano la stanza. Adesso l'utente sta in cima a
          sinistra, nella riga degli spazi, e ripeterlo qui sotto vorrebbe dire
          due volte la stessa faccia a venti pixel di distanza.

          Restano i cinque comandi, tutti sulla stessa riga e tutti larghi
          uguali: microfono, ascolto, camera, condivisione, impostazioni. La
          divisione fra «cose mie» e «cose di questa stanza» - due file
          separate - aveva senso finche' la prima fila portava anche il nome:
          era il nome a dire di chi fossero quei tre. Senza, erano due file di
          quadrati identici divise da un confine che non si vedeva piu'.

          Alti trentadue pixel e non trentasei, con l'icona a sedici: qui non
          sono i comandi principali della chiamata — quelli stanno in fondo
          alla sala, e sono grandi apposta — ma il ripiego che si preme mentre
          si sta guardando altro. A trentasei riempivano meta' del pannello e
          se ne prendevano il peso.

          `basis-8` e non `basis-0`: la base e' la misura che avevano da sole,
          ed e' quella che `flex-wrap` guarda per decidere quando andare a
          capo. Con base zero nessuno supera mai la larghezza disponibile,
          quindi non si andrebbe a capo mai - e nella colonna stretta le cinque
          scatole si schiaccerebbero in fessure da pochi pixel invece di
          impilarsi. */}
      {/* I comandi si ritirano quando si torna a guardare la chiamata.

          Una griglia da una riga sola che passa da `0fr` a `1fr`: e' l'unico
          modo di far scorrere un'altezza che non si conosce - il numero di
          pulsanti cambia con i permessi, e una `max-height` scritta a mano o
          taglia o lascia un vuoto. Il figlio con `overflow-hidden` e' cio' che
          rende la riga tagliabile mentre si chiude.

          Lo stacco dalla riga verde sta dentro alla parte che si chiude
          (`pt-1.5` sul figlio): fuori resterebbe un gradino di sei pixel sotto
          alla riga verde anche a comandi ritirati.

          E stanno dentro al verde, sotto al nome del canale. Erano fuori, in
          una scatola loro con bordo e fondo propri, e da li' si leggevano come
          un secondo attrezzo appoggiato sotto alla chiamata invece che come i
          comandi *di quella chiamata li'*. Al posto della scatola divide una
          riga sottile dello stesso verde: separa senza recintare, e sparisce
          insieme ai pulsanti quando si torna a guardare la stanza. */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          guardando ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
        }`}
        inert={guardando}
      >
        <div className="overflow-hidden">
          <div className="mt-1 flex flex-wrap items-center gap-1.5 border-t border-ok/15 pt-1.5">
            <span className="relative flex grow basis-8">
              {/* Lo stesso giallo della barra della chiamata, e per la stessa
                  ragione: sono due pulsanti per un microfono solo, e uno dei due
                  che tace mentre l'altro avverte e' peggio di nessuno dei due. */}
              <Scatola
                tono={!microfonoAcceso ? 'male' : strozzato ? 'attenzione' : 'normale'}
                titolo={
                  !microfonoAcceso
                    ? t('Turn the microphone back on')
                    : strozzato
                      ? t('The microphone volume is below the threshold: nobody can hear you')
                      : t('Mute the microphone')
                }
                premi={alternaMicrofono}
                secondario={{
                  titolo: t('Microphone: device and input volume'),
                  premi: () => {
                    setMenuUscita(false)
                    setMenuMicrofono((v) => !v)
                  }
                }}
              >
                {microfonoAcceso ? <Microfono /> : <MicrofonoSpento />}
              </Scatola>
            </span>

            {/* L'unico posto in cui si spegne l'ascolto, e anche quello in cui si
                sceglie da dove esce. La freccetta e' la stessa del microfono
                perche' la domanda e' la stessa, dall'altro lato: prima
                l'altoparlante stava dentro alla tendina del microfono, cioe'
                l'ultimo posto in cui uno va a cercarlo. */}
            <span className="relative flex grow basis-8">
              <Scatola
                tono={sordina ? 'male' : 'normale'}
                titolo={sordina ? t('Unmute everything') : t('Silence everything: you do not hear and are not heard')}
                premi={alternaSordina}
                secondario={{
                  titolo: t('Listening: output device and volume'),
                  premi: () => {
                    setMenuMicrofono(false)
                    setMenuUscita((v) => !v)
                  }
                }}
              >
                {sordina ? <CuffieSpente /> : <Cuffie />}
              </Scatola>
            </span>

            <Scatola
              acceso={cameraAccesa}
              titolo={cameraAccesa ? t('Turn the camera off') : t('Turn the camera on')}
              premi={alternaCamera}
            >
              {cameraAccesa ? <Camera /> : <CameraSpenta />}
            </Scatola>

            <Scatola
              acceso={condivide}
              titolo={
                condivide
                  ? t('You are sharing: open the choice of what to show again')
                  : t('Share a screen, a window or some audio')
              }
              premi={apriCondivisione}
            >
              <SchermoCondividi />
            </Scatola>

          </div>
        </div>
      </div>
    </Vetro>
  )
}

/**
 * I millisecondi verso il server, e l'interruttore dei numeri sui riquadri.
 *
 * Il numero si vede sempre, e a tenerlo tranquillo ci pensa la larghezza fissa
 * delle cifre invece della sua assenza: `numeri` e' tabulare, quindi 9 ms e
 * 148 ms occupano lo stesso posto e niente si sposta quando la misura cambia.
 *
 * ## Il comando e' tornato, ma con lo stato addosso
 *
 * Premendolo si accendono e si spengono le statistiche sopra ai riquadri. Era
 * cosi', poi e' diventato «apri le impostazioni» perche' qualcuno le aveva
 * spente per sbaglio senza capire cosa avesse premuto, e adesso e' di nuovo un
 * interruttore - ma il difetto di allora non era il comando, era che **non si
 * vedeva in che stato fosse**.
 *
 * Da spento il riquadro era identico a un'etichetta qualunque, quindi non
 * c'era niente che dicesse «c'e' una cosa spenta qui, e l'hai spenta tu». Ora
 * i due stati si distinguono senza leggere: acceso ha il fondo e il bordo del
 * verde di sistema e le cifre piene; spento e' smorto e ha le cifre a meta'
 * opacita'. Uno che si ritrova le statistiche sparite guarda li' e vede che
 * quel riquadro e' cambiato.
 */
function Latenza({
  valore,
  collegando,
  statistiche,
  alterna
}: {
  valore: number | null
  collegando: boolean
  /** Se i numeri sopra ai riquadri sono accesi adesso. */
  statistiche: boolean
  alterna: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const colore = collegando
    ? 'text-attenzione'
    : valore === null
      ? 'text-testo-3'
      : valore < 60
        ? 'text-ok'
        : valore < 150
          ? 'text-attenzione'
          : 'text-male'

  const misura = collegando
    ? t('Picking the line back up')
    : valore === null
      ? t('Latency not measured yet')
      : t('{ms} ms to the server', { ms: valore })

  const titolo = `${misura} — ${
    statistiche
      ? t('the numbers on the tiles are on: press to turn them off')
      : t('the numbers on the tiles are off: press to turn them on')
  }`

  return (
    <button
      onClick={alterna}
      title={titolo}
      aria-label={titolo}
      aria-pressed={statistiche}
      className={`hidden shrink-0 items-center gap-1.5 rounded-lg border px-1.5 py-0.5 transition-colors @min-[11rem]:flex ${
        statistiche
          ? 'border-ok/40 bg-ok/10 hover:bg-ok/20'
          : 'border-bordo/60 bg-fondo/40 opacity-60 hover:border-bordo hover:opacity-100'
      } ${colore}`}
    >
      <span className="numeri text-[calc(10px*var(--pt-testo-scala))] leading-none tabular-nums">
        {collegando ? '•••' : valore === null ? '—' : `${valore}ms`}
      </span>
      <span className="flex items-end gap-px" aria-hidden="true">
        {[3, 5, 7].map((altezza, i) => (
          <span
            key={altezza}
            className="w-[3px] rounded-sm bg-current"
            style={{
              height: altezza,
              opacity: valore === null ? 0.25 : i < tacche(valore) ? 1 : 0.25
            }}
          />
        ))}
      </span>
    </button>
  )
}

function tacche(ms: number): number {
  if (ms < 60) return 3
  if (ms < 150) return 2
  return 1
}

/**
 * Un comando dentro alla sua scatola.
 *
 * La scatola non e' decorazione: e' cio' che rende mirabile un pulsante da
 * trentasei pixel in fondo a una colonna. Sei icone appoggiate sullo stesso
 * fondo si leggono come una striscia unica — si vede il gruppo, non i singoli
 * — e in una chiamata il pulsante che si sbaglia e' quello che spegne il
 * microfono mentre si voleva la camera.
 *
 * Il colore dice lo stato prima del simbolo: rosso cio' che e' spento e non
 * dovrebbe, verde cio' che sta uscendo da qui, neutro il resto.
 *
 * E ognuna ha la sua ombra. Da quando la fila sta dentro al pannello verde, il
 * grigio del passaggio del mouse (`fondo-3`) e il verde del fondo cadono a
 * distanza troppo corta: il bordo da solo non bastava a dire dove finisce il
 * pulsante e comincia il pannello, e in una chiamata quello che si sbaglia e'
 * il pulsante accanto a quello che si voleva. L'ombra stacca la scatola dal
 * fondo qualunque sia il colore sotto, e cresce di un gradino sotto al mouse:
 * il pulsante puntato si solleva, invece di limitarsi a schiarirsi.
 *
 * Anche lo schiarirsi pero' deve vedersi. Il passaggio da `fondo` a `fondo-3`
 * era un gradino di pochi punti, dentro a un pannello che ha gia' il suo
 * velo verde: col mouse sopra il pulsante restava quasi identico ai vicini.
 * Adesso sale fino al colore dei bordi e il contorno si accende col grigio
 * del testo secondario, e le scatole colorate fanno lo stesso col loro tono:
 * il fondo raddoppia e il contorno si fa pieno.
 */
function Scatola({
  children,
  titolo,
  premi,
  acceso = false,
  spento = false,
  tono = 'normale',
  cresce = true,
  secondario
}: {
  children: React.ReactNode
  titolo: string
  premi: () => void
  acceso?: boolean
  /** Presente ma disattivato: si vede che esiste, e il titolo dice perche'. */
  spento?: boolean
  /** `male` e' spento, `attenzione` e' acceso ma inutile. */
  tono?: 'normale' | 'male' | 'attenzione'
  /**
   * Se allargarsi per riempire la riga.
   *
   * Vero nella fila dei comandi della stanza, dove tre scatole si dividono
   * tutta la larghezza. Falso accanto al nome, dove a crescere deve essere il
   * nome: li' queste restano quadrate, e un quadrato che si stira per
   * riempire un vuoto smette di sembrare un pulsante e comincia a sembrare
   * una barra.
   */
  cresce?: boolean
  /** La freccetta accanto, per chi ne ha una. */
  secondario?: { titolo: string; premi: () => void }
}): React.JSX.Element {
  const colore = spento
    ? 'border-bordo/60 bg-fondo/40 text-testo-3/60 hover:border-bordo hover:text-testo-3'
    : tono === 'male'
      ? 'border-male/40 bg-male/10 text-male hover:border-male/70 hover:bg-male/25'
      : tono === 'attenzione'
        ? // Il bordo pieno e non velato come quello del rosso: il rosso lo si
          // e' scelto, il giallo lo si deve notare, e a parita' di fondo e'
          // il contorno a fare la differenza fra i due.
          'border-attenzione bg-attenzione/10 text-attenzione hover:bg-attenzione/25'
      : acceso
        ? 'border-ok/40 bg-ok/10 text-ok hover:border-ok/70 hover:bg-ok/25'
        : 'border-bordo bg-fondo text-testo-2 hover:border-testo-3/60 hover:bg-bordo hover:text-testo'

  return (
    <span
      className={`relative inline-flex shrink-0 ${cresce ? 'w-full grow basis-8' : 'w-8'}`}
    >
      <button
        onClick={premi}
        title={titolo}
        aria-label={titolo}
        className={`flex h-8 w-full items-center justify-center border shadow-md shadow-black/45 transition-[color,background-color,border-color,box-shadow] hover:shadow-lg hover:shadow-black/55 ${
          secondario ? 'rounded-l-lg' : 'rounded-lg'
        } ${colore} [&>svg]:h-4 [&>svg]:w-4`}
      >
        {children}
      </button>
      {/* La freccetta e' la seconda meta' dello stesso pulsante, separata da
          una riga, e non un quadratino appeso all'angolo.

          Appesa all'angolo era larga quattordici pixel, usciva per meta' dal
          riquadro - e la striscia dei comandi, che ha `overflow-hidden`, gliene
          tagliava un pezzo - e si sovrapponeva al pulsante accanto: due cose
          che si compenetrano non si leggono come due comandi. Qui ha la sua
          altezza piena, il bordo in comune e una freccia vera, e la fila resta
          di scatole tutte uguali. */}
      {secondario && (
        <button
          onClick={secondario.premi}
          title={secondario.titolo}
          aria-label={secondario.titolo}
          className={`flex h-8 w-5 shrink-0 items-center justify-center rounded-r-lg border border-l-0 shadow-md shadow-black/45 transition-[color,background-color,border-color] ${colore}`}
        >
          <Giu className="h-3.5 w-3.5 opacity-80" />
        </button>
      )}
    </span>
  )
}

/**
 * Il menu della freccetta accanto al microfono.
 *
 * Contiene gli stessi controlli della barra sospesa della chiamata: sono lo
 * stesso componente, quindi dispositivi e volumi non possono divergere.
 *
 * Si ancora al pannello, non al pulsante: sale da sopra al bordo verde e non
 * da sopra alla freccetta. E' cio' che lo tiene fuori dalla striscia dei
 * comandi, che ha `overflow-hidden` e lo taglierebbe — vedi il commento alla
 * radice di `PannelloVoce`.
 */
function MenuRapido({
  lato,
  impostazioni,
  salva,
  chiudi,
  apriImpostazioni
}: {
  /** Quale meta' dei controlli: quella del microfono o quella dell'ascolto. */
  lato: 'entrata' | 'uscita'
  impostazioni: Impostazioni
  salva: (modifiche: Partial<Impostazioni>) => void
  chiudi: () => void
  apriImpostazioni: () => void
}): React.JSX.Element {
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={chiudi} />
      {/* Si apre verso destra, non verso sinistra.
          Ancorato a `right-0` il pannello cresceva di 18rem partendo dal bordo
          destro del pulsante — che sta in fondo alla colonna di sinistra, a
          meno di 18rem dal bordo della finestra: il menu usciva dallo schermo e
          i nomi dei dispositivi restavano tagliati a meta'. Da qui c'e' tutta
          la larghezza della chiamata davanti. */}
      <div className="absolute bottom-full left-0 z-50 mb-1 w-72 space-y-3 rounded-xl border border-bordo bg-fondo-2 p-3 shadow-xl shadow-black/40">
        <ControlliAudio
          lato={lato}
          impostazioni={impostazioni}
          salva={salva}
          apriImpostazioni={apriImpostazioni}
        />
      </div>
    </>
  )
}
