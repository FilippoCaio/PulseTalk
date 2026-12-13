import {
  app,
  BrowserWindow,
  crashReporter,
  globalShortcut,
  ipcMain,
  Notification,
  session,
  shell,
  systemPreferences
} from 'electron'
import { appendFileSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { agganciaCattura, elencaSorgenti, ricordaScelta } from './cattura'
import {
  chiudiOverlay,
  impostazioniOverlay,
  personeOverlay,
  preparaOverlay,
  vociOverlay
} from './overlay'
import {
  audioDiProcessoDisponibile,
  avviaAudioProcesso,
  fermaAudioProcesso,
  fermaTuttiGliAudioProcesso
} from './audioProcesso'
import {
  collegaServer,
  dimenticaToken,
  leggiImpostazioni,
  passaAServer,
  scollegaServer,
  scriviImpostazioni,
  scriviToken
} from './impostazioni'
import { chiudiPuntatori, mostraPuntatore } from './puntatore'
import { chiudiAvvisiDiretti, mostraAvvisoDiretto } from './avvisoDiretto'
import { preparaAggiornamenti } from './aggiorna'
import { avviaSito, type Sito } from './sito'
import { frase } from '@shared/lingue'
import { coloriDi } from '@shared/tema'
import {
  chiudiSchermataAggiornamento,
  mostraSchermataAggiornamento,
  tornaDaAggiornamento
} from './schermataAggiornamento'
import { fermaTargaEsterna, targaEsternaViva } from './targaEsterna'
import { creaClientePulseMixer } from './pulseMixer'
import type { StatoPerMixer } from '@shared/pulseMixer'
import {
  IPC,
  type AvvisoDiretto,
  type Impostazioni,
  type PersonaOverlay,
  type Puntata,
  type SceltaCattura,
  type Scorciatoia
} from '@shared/tipi'

/**
 * Il processo principale.
 *
 * Fa poco, e il poco che fa non si potrebbe fare da nessun'altra parte: dare
 * alla finestra l'elenco degli schermi, agganciare l'audio di sistema alla
 * cattura, tenere il token cifrato, e ascoltare due tasti anche quando l'app e'
 * dietro a tutto il resto.
 *
 * Le chiamate no: quelle vivono interamente nella finestra, che e' Chromium e
 * quindi ha gia' dentro tutto WebRTC. Nessun pacchetto audio passa di qui.
 */

const DEV = !!process.env.ELECTRON_RENDERER_URL

let finestra: BrowserWindow | null = null

/**
 * Il servitore di loopback che da' un'origine vera all'interfaccia.
 *
 * Esiste solo in produzione: in sviluppo ci pensa Vite, che gia' serve la
 * pagina da http://localhost. Vedi sito.ts per il perche' non basta file://.
 */
let sito: Sito | null = null

/**
 * Quante volte la pagina e' stata rianimata dopo un crollo.
 *
 * Serve a non entrare in un giro infinito: se muore subito ogni volta,
 * ricaricarla all'infinito e' peggio che fermarsi e dirlo.
 */
let rianimazioni = 0

/** Dove finiscono le morti del renderer, per poterle leggere il giorno dopo. */
function registraGuasto(testo: string): void {
  const riga = `[${new Date().toISOString()}] ${testo}
`
  try {
    appendFileSync(join(app.getPath('userData'), 'guasti.log'), riga)
  } catch {
    // Se non si puo' scrivere non si puo' fare altro: almeno resta a schermo.
  }
  console.error(riga.trim())
}

/**
 * Le distorsioni audio intermittenti spariscono prima che si possa aprire un
 * pannello di diagnostica. Queste righe restano in `%APPDATA%/PulseTalk/audio.log`
 * e contengono solo misure WebRTC: niente nomi, dispositivi o contenuto audio.
 */
function registraDiagnosticaAudio(testo: string): void {
  const pulito = String(testo).replace(/[\r\n\t]+/g, ' ').slice(0, 1200)
  if (!pulito) return
  const riga = `[${new Date().toISOString()}] ${pulito}\n`
  try {
    appendFileSync(join(app.getPath('userData'), 'audio.log'), riga)
  } catch {
    // La diagnosi non deve mai interrompere una chiamata.
  }
  console.warn(riga.trim())
}

/**
 * I crolli nativi finiscono su disco, e non in una finestra di Windows.
 *
 * Senza un gestore, un controllo interno di Chromium che fallisce - e' cio' che
 * Windows chiama «unknown software exception 0x80000003», un breakpoint messo
 * li' apposta - passa a Windows, che apre la sua finestra «Errore di
 * applicazione» e aspetta un OK. Allo spegnimento del computer quella finestra
 * e' il vero guaio: e' lei, non il crollo, a comparire come «questa app
 * impedisce l'arresto del sistema».
 *
 * Con Crashpad acceso il processo che crolla scrive un minidump e muore in
 * silenzio. Niente viaggia in rete (`uploadToServer: false`): i file restano in
 * `%APPDATA%/pulse-talk/Crashpad/reports`, e all'avvio dopo se ne lascia una
 * riga in `guasti.log`, per sapere che c'e' qualcosa da guardare.
 */
crashReporter.start({ uploadToServer: false, ignoreSystemCrashHandler: true, compress: true })

/** Quanti minidump tenere: bastano a confrontare un crollo con quello prima. */
const DUMP_TENUTI = 8

/** Scrive in `guasti.log` i crolli nuovi, e butta i dump piu' vecchi. */
function contaCrolli(): void {
  const cartella = join(app.getPath('crashDumps'), 'reports')
  const segno = join(app.getPath('userData'), 'crolli-visti')
  let dump: { nome: string; quando: number }[]
  try {
    dump = readdirSync(cartella)
      .filter((nome) => nome.endsWith('.dmp'))
      .map((nome) => ({ nome, quando: statSync(join(cartella, nome)).mtimeMs }))
      .sort((a, b) => b.quando - a.quando)
  } catch {
    // Nessuna cartella vuol dire nessun crollo: il caso normale.
    return
  }

  let ultimoVisto = 0
  try {
    ultimoVisto = statSync(segno).mtimeMs
  } catch {
    // Primo avvio con Crashpad: tutto cio' che c'e' e' nuovo.
  }
  const nuovi = dump.filter((d) => d.quando > ultimoVisto)
  if (nuovi.length) {
    registraGuasto(
      `${nuovi.length} crollo/i nativo/i dall'ultimo avvio: ${nuovi.map((d) => d.nome).join(', ')} in ${cartella}`
    )
  }
  try {
    // Il segno e' un file vuoto: conta solo la sua data.
    appendFileSync(segno, '')
    const adesso = new Date()
    utimesSync(segno, adesso, adesso)
  } catch {
    // Senza segno si riscrive la stessa riga al prossimo avvio: fastidio, non danno.
  }

  for (const vecchio of dump.slice(DUMP_TENUTI)) {
    rmSync(join(cartella, vecchio.nome), { force: true })
  }
}

/**
 * Chi sta mangiando memoria, scritto prima che se ne accorga Windows.
 *
 * Il 18 settembre 2026 Windows ha segnalato PulseTalk.exe per memoria che
 * cresceva senza tornare giu' (`RADAR_PRE_LEAK_64` nel registro eventi), e
 * quella segnalazione non dice quale dei processi fosse: la finestra, la GPU,
 * il servizio audio o la rete si chiamano tutti PulseTalk.exe. Qui ogni dieci
 * minuti si guarda ciascuno, e chi supera la soglia finisce in `guasti.log`
 * con tipo e misura — al massimo una volta l'ora per tipo, perche' una riga
 * utile ripetuta ogni dieci minuti diventa rumore.
 */
const SOGLIA_MEMORIA_MB = 1500
const MEMORIA_OGNI_MS = 10 * 60_000
const ultimaSegnalazione = new Map<string, number>()

function guardaMemoria(): void {
  for (const processo of app.getAppMetrics()) {
    const mb = Math.round(processo.memory.workingSetSize / 1024)
    if (mb < SOGLIA_MEMORIA_MB) continue
    const tipo = processo.serviceName ? `${processo.type} (${processo.serviceName})` : processo.type
    const prima = ultimaSegnalazione.get(tipo) ?? 0
    if (Date.now() - prima < 60 * 60_000) continue
    ultimaSegnalazione.set(tipo, Date.now())
    registraGuasto(`memoria alta: ${tipo} pid ${processo.pid} usa ${mb} MB`)
  }
}

/**
 * Vero da quando Windows ha detto che la sessione finisce.
 *
 * Da li' in poi niente si rianima e niente si riapre: i processi figli stanno
 * morendo per mano del sistema, e rifarli sarebbe proprio la mossa che porta
 * Chromium a fermarsi da solo.
 */
let fineSessione = false

/**
 * Spegnimento, riavvio o disconnessione: si esce subito, come fa Chrome.
 *
 * Windows, dopo `WM_ENDSESSION`, i processi li termina lui, e in un ordine che
 * non sceglie nessuno: puo' sparire prima il processo della GPU, poi quello
 * dell'audio, e il processo principale — ancora vivo — vede morire i figli uno
 * dopo l'altro. Chromium prova a rifarli; durante uno spegnimento un processo
 * nuovo non parte, e dopo qualche tentativo si ferma da solo con un
 * breakpoint. E' il dialogo 0x80000003 sulla schermata di arresto.
 *
 * Chrome non fa lo smontaggio ordinato in questo momento: salva quello che
 * deve e termina il processo sul posto (`SessionEnding` in Chromium). Qui lo
 * stesso: si spengono le catture audio, che sono processi nostri, si chiede a
 * Chromium di scrivere `localStorage` e i cookie, e poi si termina. Le
 * impostazioni sono gia' su disco: `scriviImpostazioni` scrive in modo sincrono.
 */
function esciPerFineSessione(motivi: string[]): void {
  if (fineSessione) return
  fineSessione = true
  registraGuasto(`sessione di Windows finita (${motivi.join(', ')}): esco subito`)

  fermaTuttiGliAudioProcesso()
  globalShortcut.unregisterAll()

  const termina = (): void => {
    // TerminateProcess su se stessi: nessun distruttore, nessun controllo di
    // Chromium che possa fallire a meta' strada.
    process.kill(process.pid, 'SIGKILL')
  }
  try {
    session.defaultSession.flushStorageData()
  } catch {
    // Se non si puo' scrivere, si esce lo stesso: Windows non aspetta.
  }
  const attesa = new Promise<void>((risolvi) => setTimeout(risolvi, 400))
  Promise.race([session.defaultSession.cookies.flushStore().catch(() => {}), attesa])
    .then(() => setTimeout(termina, 100))
    .catch(termina)
}

// Su una macchina con due schede video, la finestra che codifica un 4K60 vuole
// quella vera. Senza, Windows la lascia sulla integrata "per risparmiare".
app.commandLine.appendSwitch('force_high_performance_gpu')

// Il guadagno automatico di WebRTC, su Windows, non si limita a scalare i
// campioni: gira proprio il volume del microfono nel mixer di sistema. Con
// l'automute acceso e' un guasto silenzioso: dopo qualche minuto di voce forte
// Chromium ha abbassato il cursore di Windows, la voce scende sotto la soglia
// tarata guardando il misuratore, e il cancello comincia a mangiare le parole
// senza che nessuno abbia toccato niente in PulseTalk. E il cursore resta
// abbassato anche dopo aver chiuso l'app, in ogni altro programma.
//
// Spento il ritocco del volume di sistema, il guadagno automatico (quando e'
// acceso, cioe' senza automute) lavora solo sui campioni, come ci si aspetta.
// Un solo `disable-features`: Chromium tiene l'ultimo, e una seconda riga
// altrove cancellerebbe questa. Se ne serve un altro, si aggiunge qui con una
// virgola.
app.commandLine.appendSwitch('disable-features', 'WebRtcAllowInputVolumeAdjustment')

async function creaFinestra(): Promise<void> {
  /**
   * Si sta riaprendo dopo un aggiornamento? Allora si dice.
   *
   * Il segnale l'ha lasciato il processo di prima, un istante prima di
   * morire, e leggerlo lo consuma: vale per questa apertura e basta. Un avvio
   * normale non mostra niente, perche' chi apre l'applicazione la sta aprendo
   * e lo sa gia'.
   *
   * Questa e' la meta' della finestra di aggiornamento che si vede davvero.
   * L'altra - quella all'uscita - dura il tempo di un battito, perche' subito
   * dopo il processo muore; e in mezzo, mentre l'installer lavora, non c'e'
   * nessun processo nostro che possa disegnare qualcosa. Coprire la riapertura
   * e' cio' che toglie il silenzio piu' lungo: quello in cui si aspetta senza
   * sapere se sta tornando su.
   */
  const dopoAggiornamento = tornaDaAggiornamento()
  /*
   * Se il guardiano di fuori e' ancora a schermo, qui non si apre niente.
   *
   * Quello copre da quando si e' premuto «installa» fino a adesso, ed e' gia'
   * al centro dello schermo sopra a tutto. Aprirgli sotto una seconda targa
   * identica non aggiungerebbe niente e si vedrebbe nel passaggio: due
   * riquadri uguali, uno che si chiude e uno che resta. Lo si congeda piu'
   * avanti, quando c'e' la finestra vera a prendere il suo posto.
   */
  const guardianoFuori = targaEsternaViva()
  if (dopoAggiornamento && !guardianoFuori) await mostraSchermataAggiornamento('rientra')
  // Un avvio normale con il file di guardia ancora sul disco vuol dire che
  // l'aggiornamento non e' mai partito: il guardiano se ne andrebbe comunque
  // alla sua scadenza, ma lasciargli il file voleva dire che al prossimo
  // aggiornamento vero si trovava gia' li' quello vecchio.
  if (!dopoAggiornamento) fermaTargaEsterna()
  finestra = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    // All'avvio normale la finestra si apre, punto: un programma che mette solo
    // un'icona nella barra e' un programma che l'utente dimentica di avere.
    //
    // Tornando da un aggiornamento no. Li' c'e' gia' la targa sopra a tutto, e
    // una finestra grande e ancora vuota che le compare intorno per un paio di
    // decimi disfa proprio la cosa che la targa stava dicendo — che
    // l'applicazione sta tornando su intera. Si apre quando ha finito di
    // caricare, un istante prima che la targa se ne vada.
    show: !dopoAggiornamento,
    // Il fondo del tema salvato, non un nero scritto qui.
    //
    // E' il colore che Chromium dipinge prima che la pagina esista, cioe' per
    // i due o tre decimi che passano fra l'apertura della finestra e il primo
    // fotogramma. Con un tema chiaro, un nero fisso qui sarebbe un lampo scuro
    // a tutto schermo a ogni avvio — lo stesso difetto che nel renderer cura
    // la copia in `localStorage`, curato dall'altro lato.
    backgroundColor: coloriDi(leggiImpostazioni().tema).fondo,
    autoHideMenuBar: true,
    title: 'PulseTalk',
    icon: join(import.meta.dirname, '../../build/icona.png'),
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.mjs'),
      // Se su questa macchina si puo' prendere l'audio di una sola
      // applicazione. La pagina lo deve sapere subito - lo chiede il selettore
      // delle sorgenti per scrivere l'avviso giusto, e `catturaSchermo` per
      // decidere che strada prendere - e passarlo cosi' evita un giro di IPC
      // per una risposta che non cambia mai finche' l'applicazione e' accesa.
      additionalArguments: audioDiProcessoDisponibile() ? ['--audio-per-applicazione'] : [],
      // I tre interruttori che tengono la pagina dentro la sua scatola. La
      // pagina e' nostra, ma la stessa pagina gira anche nel browser e non
      // deve maturare l'abitudine a poteri che li' non avrebbe.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // Serve al vero: la cattura dello schermo produce blob: URL, e le
      // riproduzioni partono da sole senza che nessuno abbia cliccato.
      autoplayPolicy: 'no-user-gesture-required',
      // Senza questo Chromium sospende i timer delle finestre in secondo
      // piano, e una chiamata minimizzata comincia a perdere pacchetti.
      backgroundThrottling: false
    }
  })

  finestra.on('closed', () => {
    finestra = null
  })

  // `close-app` da solo non e' uno spegnimento: e' il Restart Manager che
  // chiede di chiudere perche' un installer deve sostituire dei file. Li'
  // l'uscita normale va benissimo, ed e' quella che lascia partire
  // l'aggiornamento scaricato.
  finestra.on('session-end', (evento) => {
    const motivi = evento.reasons.filter((motivo) => motivo !== 'close-app')
    if (motivi.length) esciPerFineSessione(motivi)
    else app.quit()
  })

  // L'overlay vive attaccato a questa finestra: e' lei a dire quando e'
  // ridotta a icona, che e' la meta' della condizione perche' compaia. L'altra
  // meta' - chi c'e' in chiamata - arriva dal renderer.
  preparaOverlay(finestra, {
    leggi: leggiImpostazioni,
    scrivi: (modifiche) => {
      const aggiornate = scriviImpostazioni(modifiche)
      // Anche la finestra deve saperlo: il pannello delle impostazioni ha un
      // riquadro con la posizione, e trascinando l'overlay quella cambia.
      finestra?.webContents.send(IPC.impostazioniCambiate, aggiornate)
    }
  })

  // F11 allarga la finestra e basta: quello che c'e' dentro resta com'era.
  //
  // Prima da qui partiva un avviso al renderer, che ritirava le due colonne di
  // sinistra — un tutto schermo del sistema che si portava dietro un cambio di
  // interfaccia mai chiesto, e senza niente da premere per rimetterle a posto.
  // Adesso le colonne si chiudono e si riaprono solo dalla linguetta sul loro
  // bordo, che e' dove uno la cerca.

  // Un link nella chat apre il browser, non sostituisce l'applicazione con una
  // pagina qualunque da cui non si torna indietro.
  finestra.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  // La schermata se ne va quando c'e' qualcosa che la sostituisce, non
  // quando il caricamento e' *partito*: chiuderla prima lascerebbe scoperto
  // proprio l'ultimo pezzo di attesa, che e' quello che si nota.
  if (dopoAggiornamento) {
    // In quest'ordine: prima si mostra cio' che sostituisce, poi si toglie cio'
    // che copriva - la targa di dentro e il guardiano di fuori, quale che sia
    // stato. Al contrario resterebbe scoperto un fotogramma di scrivania, che
    // e' esattamente il buco che tutto questo evita.
    const scopri = (): void => {
      if (finestra && !finestra.isDestroyed()) finestra.show()
      chiudiSchermataAggiornamento()
      fermaTargaEsterna()
    }
    finestra.webContents.once('did-finish-load', scopri)
    // Rete di sicurezza: se il caricamento non arriva mai in fondo, la
    // finestrella non deve restare li' sopra a tutto per sempre.
    setTimeout(scopri, 20_000)
  }

  if (DEV) {
    await finestra.loadURL(process.env.ELECTRON_RENDERER_URL!)
    return
  }

  // Da qui in poi la pagina ha un'origine vera (http://127.0.0.1:<porta>)
  // invece di quella opaca di file://. Se il servitore non parte si ricade
  // sul caricamento da file: l'applicazione funziona lo stesso, e a non
  // funzionare sara' solo il player di YouTube — meglio di una finestra vuota.
  try {
    sito ??= await avviaSito(join(import.meta.dirname, '../renderer'))
    await finestra.loadURL(sito.url)
  } catch (errore) {
    registraGuasto(`servitore locale non partito: ${(errore as Error).message}`)
    await finestra.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

/**
 * Se un indirizzo e' una pagina di PulseTalk, e non roba di terzi.
 *
 * Sono i due posti da cui l'interfaccia puo' arrivare: il servitore di
 * loopback quando parte (il caso normale) e `file://` quando non parte. Tutto
 * il resto — l'iframe di YouTube e cio' che si tira dietro — e' di qualcun
 * altro, gira in un'origine sua, e le nostre regole non lo riguardano.
 */
function nostra(indirizzo: string): boolean {
  if (indirizzo.startsWith('file://')) return true
  if (!sito) return false
  try {
    return new URL(indirizzo).origin === new URL(sito.url).origin
  } catch {
    // Un indirizzo che non si riesce nemmeno a leggere non e' una nostra
    // pagina: nel dubbio non gli si scrive addosso niente.
    return false
  }
}

/**
 * Microfono e camera su macOS, dove a decidere e' il sistema.
 *
 * Va chiesto prima di aprire il dispositivo: senza, la prima cattura parte
 * mentre la domanda e' ancora a schermo e consegna silenzio invece di un
 * errore. Chi ha gia' risposto non rivede niente.
 */
async function permessoDiMacOS(tipi: ('audio' | 'video')[]): Promise<boolean> {
  for (const tipo of tipi) {
    const concesso = await systemPreferences.askForMediaAccess(
      tipo === 'audio' ? 'microphone' : 'camera'
    )
    if (!concesso) return false
  }
  return true
}

/**
 * I permessi che la finestra puo' chiedere, e nessun altro.
 *
 * Chromium chiederebbe all'utente; qui l'utente ha gia' risposto installando il
 * programma. Ma la lista resta corta: `notifications` o `geolocation` non
 * hanno niente a che fare con una chiamata, e concederli "tanto e' la nostra
 * pagina" e' il modo in cui si accumulano poteri che nessuno ha mai voluto.
 */
function agganciaPermessi(): void {
  const concessi = new Set(['media', 'display-capture', 'audioCapture', 'videoCapture'])

  session.defaultSession.setPermissionRequestHandler((_contenuti, permesso, rispondi, dettagli) => {
    if (process.platform === 'darwin' && permesso === 'media') {
      const tipi = 'mediaTypes' in dettagli ? (dettagli.mediaTypes ?? []) : []
      void permessoDiMacOS(tipi).then(rispondi, () => rispondi(false))
      return
    }
    rispondi(concessi.has(permesso))
  })
  session.defaultSession.setPermissionCheckHandler((_contenuti, permesso) => concessi.has(permesso))

  agganciaCattura(session.defaultSession)

  // In sviluppo niente CSP: Vite ha bisogno di eval per il ricaricamento a
  // caldo, e una CSP severa trasformerebbe ogni salvataggio in una pagina
  // bianca.
  if (DEV) return

  // Qui prima c'era un `Referer` scritto a mano verso YouTube, per farsi
  // riconoscere da una pagina file:// che origine non ne ha. Non bastava — il
  // player rispondeva comunque errore 153 — e per giunta cuciva un dominio
  // fisso dentro alla build di chiunque. Adesso l'interfaccia arriva da
  // http://127.0.0.1 e si identifica da sola: vedi sito.ts.

  session.defaultSession.webRequest.onHeadersReceived((dettagli, continua) => {
    // La CSP vale per le NOSTRE pagine, e solo per quelle.
    //
    // Questo gancio vede ogni risposta della sessione, comprese quelle che
    // caricano l'iframe di YouTube — che ha un'origine sua e una CSP sua.
    // Sovrascrivergliela voleva dire imporre al player di YouTube le regole
    // scritte per PulseTalk: dentro a quel documento `'self'` e'
    // youtube-nocookie.com, e `script-src` senza `'unsafe-inline'` fermava lo
    // script in linea con cui la pagina si avvia. Il risultato era un iframe
    // che rispondeva, si caricava, e restava nero per sempre — sia con il
    // player sincronizzato sia con quello standard, perche' la causa non era
    // in nessuno dei due.
    //
    // Delle regole qui sotto nessuna serve a difendersi da YouTube: servono a
    // tenere stretta la pagina di PulseTalk, che e' l'unica che esegue codice
    // nostro. Fuori da quella non hanno niente da proteggere.
    if (!nostra(dettagli.url)) {
      continua({})
      return
    }

    continua({
      responseHeaders: {
        ...dettagli.responseHeaders,
        'Content-Security-Policy': [
          [
            "default-src 'self'",
            // Qualunque schema, e non e' una resa.
            //
            // L'indirizzo del server lo sceglie l'utente, ed e' legittimo che
            // sia `http://192.168.0.50:8080` — un NAS in rete locale, senza
            // certificato perche' non gli serve. La prima stesura consentiva
            // solo https e localhost, e quel caso lo bloccava: Chromium
            // tagliava la richiesta prima che partisse, e l'app diceva "non
            // riesco a raggiungere il server" indicando il posto sbagliato.
            //
            // Restringere lo schema qui non proteggeva granche' comunque: chi
            // riuscisse a eseguire codice in questa pagina potrebbe mandare
            // dati a qualunque host https gli pare. Cio' che conta davvero e'
            // che quel codice non arrivi a eseguirsi, ed e' il lavoro di
            // `script-src 'self'` e `object-src 'none'` qui sotto.
            "connect-src 'self' https: wss: http: ws:",
            // I video arrivano come blob: dalle tracce WebRTC.
            //
            // `http:` e `https:` ci sono per la biblioteca musicale: i brani si
            // scaricano dal server di PulseTalk, che per questa pagina non e'
            // `'self'` — puo' essere `http://192.168.0.50:8080`, lo stesso caso
            // gia' discusso per `connect-src` qui sopra. Un `<audio>` vuole un
            // URL vero e non un blob, o si perde il Range: senza, trascinare la
            // barra di avanzamento riscaricherebbe il brano dall'inizio.
            //
            // Lo scarto rispetto a `img-src`, che resta stretto, e' che qui
            // nessun indirizzo arriva da fuori: gli URL dei media li costruisce
            // solo il nostro codice a partire dall'indirizzo del server. In
            // `img-src` invece finirebbe un'immagine remota scritta dentro a un
            // messaggio da qualcun altro, e quella e' la differenza.
            "media-src 'self' blob: https: http:",
            // Le anteprime dei video e le copertine dei dischi arrivano dai
            // due host che le servono, e da nessun altro: `https:` intero
            // permetterebbe a un messaggio con dentro un'immagine remota di
            // fare da segnale di lettura verso un server qualunque.
            // GIPHY serve da media0..media4.giphy.com e cambia numero a ogni
            // risultato, quindi qui ci vuole il carattere jolly: elencarli a
            // mano vorrebbe dire scoprire il sesto il giorno in cui compare.
            // Resta comunque una famiglia di domini sola, non `https:` intero.
            "img-src 'self' data: blob: https://i.ytimg.com https://i.scdn.co https://media.tenor.com https://*.giphy.com https://images.unsplash.com",
            // Tailwind scrive gli stili nel documento.
            "style-src 'self' 'unsafe-inline'",
            // Il player di YouTube, e nient'altro.
            //
            // Guardare un video insieme vuol dire che ogni computer lo
            // riproduce per conto suo con il player ufficiale: PulseTalk
            // sincronizza solo lo stato. Il player si comanda con l'IFrame
            // Player API, che e' uno script servito da YouTube e che gira in
            // questa pagina — e' il prezzo della strada ufficiale, e va
            // scritto invece che nascosto.
            //
            // Cio' che lo tiene stretto e' che sono due host precisi, non
            // `https:`: uno script iniettato da un'altra parte resta bloccato
            // come prima. Il video vero sta dentro all'iframe, che ha
            // un'origine sua e non vede niente di questa pagina.
            //
            // `'wasm-unsafe-eval'` e' il soppressore del rumore: RNNoise e' un
            // modulo WebAssembly compilato dentro all'AudioWorklet del
            // microfono, e senza questa parola Chromium rifiuta di compilarlo.
            // Non apre `eval` ne' script in linea: consente solo di compilare
            // WebAssembly, e il binario arriva da `'self'` come ogni altro file
            // dell'interfaccia. Il worklet eredita la politica della pagina e
            // `worker-src` ricade su `script-src`: non serve altro.
            "script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com https://s.ytimg.com",
            "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
            "object-src 'none'",
            "base-uri 'none'"
          ].join('; ')
        ]
      }
    })
  })
}

/**
 * Le due scorciatoie globali.
 *
 * Globali perche' il momento in cui serve zittirsi e' quello in cui la finestra
 * di PulseTalk non e' quella davanti: si sta guardando il codice, si tossisce,
 * e non si vuole cercare l'applicazione per farlo.
 */
let registrate: string[] = []

function agganciaScorciatoie(impostazioni: Impostazioni): void {
  for (const combinazione of registrate) globalShortcut.unregister(combinazione)
  registrate = []

  const mappa: [string, Scorciatoia][] = [
    [impostazioni.scorciatoiaMuto, 'muto'],
    [impostazioni.scorciatoiaSordina, 'sordina']
  ]

  for (const [combinazione, quale] of mappa) {
    if (!combinazione) continue
    // Un'altra applicazione puo' avere gia' preso la combinazione. Non e' un
    // errore da mostrare: e' un tasto che non risponde, e l'unica cosa utile
    // e' che il resto del programma parta lo stesso.
    const presa = globalShortcut.register(combinazione, () => {
      finestra?.webContents.send(IPC.scorciatoia, quale)
    })
    if (presa) registrate.push(combinazione)
  }
}

/** Il filo con Pulse Mixer. Esiste solo su Windows, come il mixer. */
const pulseMixer = creaClientePulseMixer({
  quandoCambia: (stato) => finestra?.webContents.send(IPC.pulseMixer, stato)
})

function accendiPulseMixer(impostazioni: Impostazioni): void {
  pulseMixer.accendi(impostazioni.usaPulseMixer && process.platform === 'win32')
}

function agganciaCanali(): void {
  ipcMain.handle(IPC.sorgenti, () => elencaSorgenti())

  ipcMain.handle(IPC.preparaCattura, (_evento, scelta: SceltaCattura) => {
    ricordaScelta(scelta)
  })

  // Electron lo sa senza cercare: e' la stessa finestra che sta chiedendo.
  ipcMain.handle(IPC.sorgenteFinestra, () => finestra?.getMediaSourceId() ?? null)

  // L'overlay. Due canali senza risposta - `send` e non `invoke` - perche' sono
  // notizie, non domande: la finestra racconta com'e' la chiamata e non ha
  // niente da aspettare indietro.
  ipcMain.on(IPC.overlayPersone, (_evento, elenco: PersonaOverlay[]) => {
    personeOverlay(Array.isArray(elenco) ? elenco : [])
  })

  ipcMain.on(IPC.overlayVoci, (_evento, ids: string[]) => {
    vociOverlay(Array.isArray(ids) ? ids : [])
  })

  // L'audio della condivisione preso dal processo invece che dalle casse.
  // Senza finestra non c'e' nessuno a cui mandare i campioni, e la cattura non
  // ha motivo di partire.
  ipcMain.handle(IPC.audioProcessoAvvia, (_evento, sorgenteId: string) =>
    finestra
      ? avviaAudioProcesso(finestra, sorgenteId)
      : { errore: frase('No window to send the audio to.') }
  )

  ipcMain.on(IPC.audioProcessoFerma, (_evento, id: string) => {
    fermaAudioProcesso(id)
  })

  ipcMain.handle(IPC.pulseMixerStato, () => pulseMixer.stato())

  ipcMain.on(IPC.pulseMixerManda, (_evento, mio: StatoPerMixer) => pulseMixer.manda(mio))

  ipcMain.handle(IPC.leggiImpostazioni, () => leggiImpostazioni())

  ipcMain.handle(IPC.scriviImpostazioni, (_evento, modifiche: Partial<Impostazioni>) => {
    // Il token ha una strada sua: arriva insieme alle altre modifiche perche'
    // dalla finestra e' comodo cosi', ma non finisce nello stesso file.
    let errore: string | undefined
    if (modifiche.token !== undefined) {
      if (modifiche.token === null) dimenticaToken()
      else {
        const esito = scriviToken(modifiche.token)
        if (!esito.ok) errore = esito.errore
      }
    }

    const { token: _ignorato, ...resto } = modifiche
    const impostazioni = scriviImpostazioni(resto)

    if (modifiche.scorciatoiaMuto !== undefined || modifiche.scorciatoiaSordina !== undefined) {
      agganciaScorciatoie(impostazioni)
    }

    // L'overlay legge le sue: misura delle facce, nomi, tetto, e
    // l'interruttore che lo accende. Cambiate qui, si vedono subito la'.
    impostazioniOverlay(impostazioni)
    accendiPulseMixer(impostazioni)

    finestra?.webContents.send(IPC.impostazioniCambiate, impostazioni)
    return { impostazioni, errore }
  })

  /**
   * Collegarsi a un server, e passarci sopra.
   *
   * Una chiamata sola con dentro indirizzo e token, e non due passaggi da
   * `scriviImpostazioni`: fra un passaggio e l'altro l'indirizzo attivo e il
   * token sarebbero stati per un istante di due server diversi, ed e' proprio
   * la coppia sbagliata che poi si salva sul disco.
   */
  ipcMain.handle(
    IPC.collegaServer,
    (
      _evento,
      dati: {
        indirizzo: string
        token?: string | null
        nome?: string | null
        utente?: string | null
        nomeVisibile?: string | null
      }
    ) => {
      const esito = collegaServer(dati)
      finestra?.webContents.send(IPC.impostazioniCambiate, esito.impostazioni)
      return esito
    }
  )

  ipcMain.handle(IPC.passaAServer, (_evento, indirizzo: string) => {
    const impostazioni = passaAServer(indirizzo)
    finestra?.webContents.send(IPC.impostazioniCambiate, impostazioni)
    return { impostazioni }
  })

  ipcMain.handle(IPC.scollegaServer, (_evento, indirizzo: string) => {
    const impostazioni = scollegaServer(indirizzo)
    finestra?.webContents.send(IPC.impostazioniCambiate, impostazioni)
    return { impostazioni }
  })

  ipcMain.handle(IPC.versione, () => ({
    app: app.getVersion(),
    elettrone: process.versions.electron,
    chrome: process.versions.chrome,
    piattaforma: process.platform,
    architettura: process.arch
  }))

  ipcMain.on(IPC.apriEsterno, (_evento, url: string) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
  })

  // Il "guarda qui" degli altri, disegnato sul monitor vero invece che dentro
  // alla finestra: chi condivide sta guardando il suo schermo, non noi.
  ipcMain.on(IPC.puntatore, (_evento, punta: Puntata) => {
    mostraPuntatore(punta)
  })

  ipcMain.on(IPC.diagnosticaAudio, (_evento, testo: string) => {
    registraDiagnosticaAudio(testo)
  })

  /**
   * Il riquadro di un messaggio diretto, e il clic che riporta dentro.
   *
   * Il modulo decide da solo se mostrarlo: la regola — «solo con PulseTalk
   * fuori vista» — dipende da dove sta la finestra e da quali monitor ci sono,
   * cioe' da due cose che il renderer non puo' sapere.
   */
  ipcMain.on(IPC.avvisoDiretto, (_evento, avviso: AvvisoDiretto) => {
    mostraAvvisoDiretto(avviso, finestra, (conversazione) => {
      finestra?.webContents.send(IPC.apriDiretto, conversazione)
    })
  })

  /**
   * Lo zoom della pagina, quello vero.
   *
   * `setZoomFactor` e non un ingrandimento in CSS: questa applicazione ha
   * centinaia di misure scritte in pixel, e un CSS che ingrandisce le lascia
   * tutte indietro. Chromium invece scala sotto a tutto, e non gli sfugge
   * niente — e' lo stesso effetto di Ctrl+rotellina.
   */
  ipcMain.on(IPC.zoomInterfaccia, (_evento, fattore: number) => {
    const numero = Number(fattore)
    if (!Number.isFinite(numero)) return
    finestra?.webContents.setZoomFactor(Math.min(1.5, Math.max(0.7, numero)))
  })

  ipcMain.on(IPC.notifica, (_evento, avviso: { titolo: string; corpo: string }) => {
    // Le notifiche di Windows passano da qui e non dall'API del browser: la
    // pagina non ha il permesso `notifications`, e non deve prenderlo per una
    // cosa che il processo principale sa gia' fare.
    if (!Notification.isSupported()) return
    const notifica = new Notification({
      title: String(avviso.titolo).slice(0, 80),
      body: String(avviso.corpo).slice(0, 200),
      silent: true
    })
    notifica.on('click', () => {
      if (!finestra) return
      if (finestra.isMinimized()) finestra.restore()
      finestra.focus()
    })
    notifica.show()
  })
}

// Una seconda copia non deve aprire una seconda finestra: chi rilancia l'app
// dalla barra vuole tornare a quella che sta gia' parlando.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (fineSessione) return
    // Se la finestra non c'e' piu' ma il processo e' rimasto in piedi, si
    // rifa'. Senza questo ramo il doppio clic muore in silenzio contro il
    // lucchetto: l'app risulta gia' aperta, non ha niente da mostrare, e
    // l'unico modo di riaverla e' il Task Manager. E' il genere di guasto che
    // l'utente descrive come "non compare nulla", perche' e' esattamente cio'
    // che vede.
    if (!finestra || finestra.isDestroyed()) {
      void creaFinestra().catch((e) => registraGuasto(`finestra non riaperta: ${(e as Error).message}`))
      return
    }
    if (finestra.isMinimized()) finestra.restore()
    finestra.show()
    finestra.focus()
  })

  // Un renderer che muore lascia una finestra grigia e nient'altro: nessun
  // errore, nessuna traccia, e l'utente che scrive "non compare nulla". Qui la
  // morte viene scritta su file e la pagina viene rianimata una volta sola.
  app.on('render-process-gone', (_evento, contenuti, dettagli) => {
    if (fineSessione) return
    registraGuasto(
      `renderer morto: motivo=${dettagli.reason} codice=${dettagli.exitCode ?? '?'}`
    )
    if (rianimazioni >= 2) {
      registraGuasto('gia rianimato due volte: mi fermo, sarebbe un giro infinito')
      return
    }
    rianimazioni++
    // Un giro di orologio: ricaricare dentro al gestore stesso non funziona.
    setTimeout(() => {
      if (!contenuti.isDestroyed()) contenuti.reload()
    }, 300)
  })

  // La GPU, il servizio audio, la rete: processi che Chromium rifa' da solo e
  // di cui l'utente vede al massimo uno scatto. Sono pero' gli indizi di un
  // crollo che arriva dopo — un processo della GPU che muore tre volte di fila
  // porta Chromium a fermarsi — e senza questa riga non ne resterebbe traccia.
  app.on('child-process-gone', (_evento, dettagli) => {
    if (fineSessione || dettagli.reason === 'clean-exit') return
    registraGuasto(
      `processo ${dettagli.type}${dettagli.serviceName ? ` (${dettagli.serviceName})` : ''} morto: ` +
        `motivo=${dettagli.reason} codice=${dettagli.exitCode}`
    )
  })

  app.whenReady().then(() => {
    // Dopo, e non durante: la finestra ha la precedenza su un elenco di file.
    setTimeout(contaCrolli, 5000)
    setInterval(guardaMemoria, MEMORIA_OGNI_MS).unref()
    agganciaPermessi()
    agganciaCanali()
    agganciaScorciatoie(leggiImpostazioni())
    accendiPulseMixer(leggiImpostazioni())
    const aggiornamenti = preparaAggiornamenti()
    void creaFinestra()
      .then(() => {
        // Il controllo all'avvio parte quando la finestra c'e', non prima: lo
        // stato viaggia con `webContents.send`, e mandato a una finestra che
        // non esiste ancora non lo riceverebbe nessuno. E' anche il motivo per
        // cui non basta chiamarlo dentro a `preparaAggiornamenti`.
        aggiornamenti.allAvvio()
      })
      .catch((e) => registraGuasto(`finestra non creata: ${(e as Error).message}`))

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void creaFinestra().catch((e) => registraGuasto(`finestra non creata: ${(e as Error).message}`))
      }
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    chiudiPuntatori()
    chiudiAvvisiDiretti()
    chiudiOverlay()
    pulseMixer.accendi(false)
    // Le catture audio sono processi separati: senza questa riga una
    // condivisione interrotta dalla chiusura dell'applicazione lascerebbe in
    // giro un eseguibile che registra l'audio di qualcuno.
    fermaTuttiGliAudioProcesso()
    void sito?.chiudi()
  })
}
