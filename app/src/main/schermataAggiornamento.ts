import { app, BrowserWindow } from 'electron'
import { BORDO, CHIARO, FONDO, PROFILO, TESTO, VIVO, VOCE } from './marchio'
import { testo } from './lingua'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * La finestrella che copre il buco dell'aggiornamento.
 *
 * Installare un aggiornamento vuol dire chiudere l'applicazione, far girare
 * l'installer e riaprirla. Chi guarda vede la finestra sparire di colpo e poi,
 * qualche secondo dopo, ricomparire: dal di fuori e' indistinguibile da un
 * crash, ed e' il momento in cui qualcuno riapre a mano l'app che si stava gia'
 * riaprendo da sola.
 *
 * ## Cosa copre davvero, e cosa no
 *
 * Copre l'uscita: dal clic su «installa» fino a quando questo processo muore.
 * E' poco tempo, ed e' voluto dirlo — la parte in cui l'installer NSIS lavora
 * e l'applicazione non esiste **non si puo' coprire da qui**, perche' per
 * disegnare una finestra serve un processo vivo e in quel momento non ce n'e'
 * nessuno. Quel pezzo lo si potrebbe coprire solo con un secondo programma che
 * sopravvive all'aggiornamento, che e' un'altra cosa e va decisa a parte.
 *
 * Quello che si guadagna comunque e' la differenza fra «e' sparito tutto» e
 * «sta installando, si riapre da solo»: la finestra principale se ne va e al
 * suo posto resta una frase che dice cosa sta succedendo.
 *
 * ## Perche' una barra che non misura niente
 *
 * A questo punto lo scaricamento e' gia' finito — l'avanzamento vero c'era
 * durante quello, e lo mostra il pannello degli aggiornamenti. Dell'installer
 * silenzioso non arriva nessun evento: non sappiamo se ci mettera' due secondi
 * o dieci. Una barra che si riempie su un tempo inventato direbbe una cosa che
 * non sa, e le barre che mentono si riconoscono — sono quelle che arrivano al
 * 99% e restano li'. Questa scorre e basta: dice «sta succedendo», che e'
 * l'unica cosa vera che si possa dire.
 *
 * ## Il disegno: una targa, non un dialogo
 *
 * E' fatta come le schermate d'avvio dei programmi che ci mettono un po' ad
 * aprirsi — larga, orizzontale, con il marchio grande a sinistra, il nome e la
 * versione a destra, e in fondo una riga sola che dice a che punto e'. Non ha
 * pulsanti e non chiede niente: non e' un dialogo, e non deve sembrarlo. Un
 * riquadro piccolo e centrato con dentro una frase somigliava troppo a un
 * messaggio d'errore, che e' l'ultima cosa da mostrare a chi sta aggiornando.
 *
 * ## Si sposta
 *
 * Sta sopra a tutto e al centro dello schermo, cioe' esattamente dove uno
 * potrebbe avere qualcosa da guardare mentre aspetta. Tutta la superficie e'
 * una presa (`-webkit-app-region: drag`): la si prende da qualunque punto e la
 * si porta in un angolo. Il posto in cui viene lasciata non si ricorda —
 * l'aggiornamento dura meno del tempo che ci vorrebbe a fargliela imparare.
 *
 * ## Il marchio
 *
 * Il logo e' lo stesso di `scripts/make-icon.mjs`, in SVG invece che in pixel:
 * gli stessi vertici del profilo e le stesse tre lineette. Ripetuti qui e non
 * importati perche' quello script disegna riempiendo una griglia di pixel — non
 * ha un tracciato da esportare — e perche' questo file finisce nel processo
 * principale, che non puo' tirarsi dentro uno script di build.
 *
 * Le tre lineette escono dalla bocca a tre velocita' diverse e mai in fase: le
 * durate non sono multiple l'una dell'altra, quindi il gruppo non ritorna mai
 * allo stesso allineamento e non si vede il punto in cui il ciclo ricomincia.
 * Tre durate uguali avrebbero fatto tre trattini che marciano insieme, cioe'
 * una cosa sola che si muove invece di una voce che esce.
 */

function pagina(titolo: string, sotto: string, versione: string): string {
  const punti = PROFILO.map(([x, y]) => `${(x * 100).toFixed(1)},${(y * 100).toFixed(1)}`).join(' ')

  const lineette = VOCE.map((v, i) => {
    const y = (v.y * 100).toFixed(1)
    const da = (v.da * 100).toFixed(1)
    const a = (v.a * 100).toFixed(1)
    return `<line class="onda o${i}" x1="${da}" y1="${y}" x2="${a}" y2="${y}" />`
  }).join('')

  const passi = VOCE.map(
    (v, i) => `.o${i}{animation-duration:${v.durata}s}`
  ).join('')

  return `<!doctype html>
<meta charset="utf-8">
<style>
  html,body{margin:0;height:100%;background:${FONDO};overflow:hidden;
    font-family:'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;
    -webkit-user-select:none;user-select:none}
  /* Tutta la superficie e' una presa: la finestra non ha cornice, quindi non
     c'e' una barra da cui tirarla. Niente qui dentro si preme, percio' non
     serve nessuna zona esclusa. */
  html,body{-webkit-app-region:drag;cursor:default}
  /* La finestra e' senza cornice: il bordo lo disegna la pagina, altrimenti
     su uno sfondo scuro si perderebbe il confine con cio' che ha dietro.
     Il chiarore in alto a sinistra e' la sola profondita' concessa: da' un
     verso alla luce, e senza di quello un rettangolo nero su uno sfondo
     qualunque sembra un buco invece che una targa appoggiata sopra. */
  .telaio{box-sizing:border-box;height:100%;display:flex;flex-direction:column;
    padding:30px 32px 24px;gap:0;
    border:1px solid ${BORDO};border-radius:16px;
    background:
      radial-gradient(120% 140% at 8% 0%, #16203a 0%, rgba(22,32,58,0) 62%),
      ${FONDO}}
  .corpo{flex:1;display:flex;align-items:center;gap:26px}
  .testi{min-width:0}
  .nome{margin:0;color:${CHIARO};font-size:30px;font-weight:600;
    letter-spacing:.14em;text-transform:uppercase;line-height:1}
  /* La versione sotto al nome, in cifre e in piccolo: e' la risposta alla sola
     domanda che uno si fa guardando una schermata d'aggiornamento — «quale mi
     sta arrivando». */
  .versione{margin:9px 0 0;color:${VIVO};font-size:12px;letter-spacing:.08em;
    font-variant-numeric:tabular-nums}
  svg{width:104px;height:104px;overflow:visible;flex:none}
  .profilo{fill:none;stroke:${VIVO};stroke-width:5.2;
    stroke-linecap:round;stroke-linejoin:round}
  .onda{stroke:${VIVO};stroke-width:5.2;stroke-linecap:round;
    animation-name:esce;animation-timing-function:cubic-bezier(.3,0,.5,1);
    animation-iteration-count:infinite}
  ${passi}
  /* Esce dalla bocca, corre in avanti e si dissolve arrivando in fondo.
     L'opacita' non cala dall'inizio: una lineetta che sbiadisce mentre parte
     sembra spenta, non in viaggio. Sta piena per meta' corsa e se ne va
     nell'ultimo terzo. */
  @keyframes esce{
    0%{transform:translateX(0);opacity:0}
    12%{opacity:1}
    62%{opacity:1}
    100%{transform:translateX(26px);opacity:0}
  }
  /* Il fondo e' una riga sola: cosa sta succedendo, e la barra. In quest'ordine
     perche' si legge da sopra a sotto, e la barra non ha niente da dire. */
  .fondo{display:flex;flex-direction:column;gap:10px}
  p{margin:0;color:${TESTO};font-size:12.5px;line-height:1.45}
  p b{color:${CHIARO};font-weight:600;display:block;margin-bottom:2px;
    font-size:13px}
  /* La barra scorre invece di riempirsi: vedi il commento nel modulo. */
  .binario{width:100%;height:3px;border-radius:999px;background:#1a2030;
    overflow:hidden}
  .corsa{height:100%;width:26%;border-radius:999px;background:${VIVO};
    animation:scorre 1.5s cubic-bezier(.5,0,.5,1) infinite}
  @keyframes scorre{
    0%{transform:translateX(-100%)}
    100%{transform:translateX(485%)}
  }
  @media (prefers-reduced-motion:reduce){
    .onda,.corsa{animation:none}
    .onda{opacity:1}
    .corsa{width:100%}
  }
</style>
<div class="telaio">
  <div class="corpo">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <polyline class="profilo" points="${punti}" />
      ${lineette}
    </svg>
    <div class="testi">
      <p class="nome">PulseTalk</p>
      <p class="versione">${versione}</p>
    </div>
  </div>
  <div class="fondo">
    <p><b>${titolo}</b>${sotto}</p>
    <div class="binario"><div class="corsa"></div></div>
  </div>
</div>`
}

/**
 * Il segnale che sopravvive al riavvio.
 *
 * Un file vuoto in `userData`, e non una variabile: fra il momento in cui si
 * chiede l'aggiornamento e quello in cui l'applicazione torna su c'e' un
 * processo che muore e uno che nasce, e l'unica cosa che passa da uno all'altro
 * e' il disco.
 *
 * Serve a sapere **perche'** si sta aprendo. Un avvio normale non deve
 * mostrare niente: chi apre l'app la sta aprendo e lo sa. Chi invece se la
 * vede tornare su da sola dopo un aggiornamento non ha chiesto niente in quel
 * momento, e senza una riga che lo dica quella finestra che compare da sola
 * e' solo una finestra che compare da sola.
 */
function segnale(): string {
  return join(app.getPath('userData'), 'aggiornamento-in-corso')
}

/** Lasciato prima di uscire, letto e cancellato al ritorno. */
export function segnaAggiornamentoInCorso(): void {
  try {
    writeFileSync(segnale(), String(Date.now()))
  } catch {
    // Se non si riesce a scrivere si perde la schermata al ritorno, non
    // l'aggiornamento: non c'e' niente da riferire a nessuno.
  }
}

/** Vero una volta sola: la lettura consuma il segnale. */
export function tornaDaAggiornamento(): boolean {
  try {
    if (!existsSync(segnale())) return false
    rmSync(segnale())
    return true
  } catch {
    return false
  }
}

let aperta: BrowserWindow | null = null

/**
 * La apre e torna quando ha davvero disegnato.
 *
 * Aspettare `ready-to-show` non e' pignoleria: `quitAndInstall` chiude tutto
 * subito dopo, e una finestra creata ma non ancora dipinta sarebbe un lampo
 * grigio - cioe' peggio di niente. Se per qualunque motivo non e' pronta entro
 * un secondo si va avanti lo stesso: l'aggiornamento non si ferma perche' non
 * si e' riusciti a mostrare un'animazione.
 */
export async function mostraSchermataAggiornamento(
  fase: 'esce' | 'rientra' = 'esce',
  /**
   * La versione da scrivere sulla targa.
   *
   * In uscita e' quella che **sta arrivando**, e va passata: qui `getVersion()`
   * risponde ancora la vecchia, cioe' proprio quella che si sta smettendo di
   * usare. In entrata non serve: la nuova e' gia' installata ed e' questa.
   */
  versione: string = app.getVersion()
): Promise<void> {
  if (aperta) return

  aperta = new BrowserWindow({
    width: 520,
    height: 268,
    frame: false,
    resizable: false,
    // Si sposta. Sta sopra a tutto e in mezzo allo schermo, cioe' proprio dove
    // uno puo' avere qualcosa da leggere mentre aspetta: `movable` e la presa
    // in CSS sono le due meta' della stessa cosa — senza il permesso qui,
    // `-webkit-app-region: drag` non muove niente.
    movable: true,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    center: true,
    show: false,
    backgroundColor: FONDO,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
  })

  aperta.on('closed', () => {
    aperta = null
  })

  const finestra = aperta
  const [titolo, sotto] =
    fase === 'esce'
      ? [testo('Installing the update'), testo('PulseTalk reopens by itself.')]
      : [testo('Update installed'), testo('Reopening PulseTalk.')]
  await finestra.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(pagina(titolo, sotto, versione))}`
  )

  await new Promise<void>((risolvi) => {
    /**
     * Si passa di qui una volta sola, e mai su una finestra morta.
     *
     * Le due strade - `ready-to-show` e il secondo di attesa - sono una la
     * rete dell'altra, quindi la seconda va spenta appena la prima arriva.
     * Prima non lo era, e quel timer rimasto acceso e' esattamente il difetto
     * che chiudeva l'applicazione con un errore subito dopo l'aggiornamento:
     * la finestrella compare, la finestra vera finisce di caricare in meno di
     * un secondo e la fa chiudere, poi il timer arriva a scadenza e chiama
     * `show()` su un oggetto che Electron ha gia' distrutto. Il tempo che ci
     * mette la finestra vera a caricare decide se succede o no, ed e' il
     * motivo per cui capitava su una macchina e non sull'altra.
     *
     * Il controllo su `isDestroyed` resta anche dopo lo spegnimento del
     * timer: fra `ready-to-show` e questa riga la finestra puo' essere morta
     * comunque, e da qui non si e' padroni di quel momento.
     */
    let ritardo: NodeJS.Timeout | null = null
    let fatta = false

    const vai = (): void => {
      if (fatta) return
      fatta = true
      if (ritardo) clearTimeout(ritardo)
      finestra.removeListener('ready-to-show', vai)
      if (!finestra.isDestroyed()) finestra.show()
      /*
       * L'applicazione se ne va nello stesso istante in cui compare la targa.
       *
       * Prima non se ne andava: restava li' intera, con la targa appoggiata
       * sopra, e spariva solo qualche decimo dopo insieme a tutto il resto.
       * Il racconto che ne usciva era «e' comparso un riquadro e poi e'
       * sparito tutto», che e' il contrario di quello che succede davvero.
       * Nascondendola qui la sequenza si legge come e': l'app si chiude, resta
       * la targa, e la targa dice cosa sta succedendo.
       *
       * Nascoste e non chiuse: chiuderle farebbe partire i loro `close`, e con
       * essi il salvataggio e le disconnessioni, mentre `quitAndInstall` sta
       * per fare la stessa cosa in ordine suo. Fra un attimo il processo muore
       * comunque.
       *
       * Solo in uscita: al rientro le altre finestre non ci sono ancora, e
       * quella vera deve poter comparire quando ha finito di caricare.
       */
      if (fase === 'esce') {
        for (const altra of BrowserWindow.getAllWindows()) {
          if (altra !== finestra && !altra.isDestroyed()) altra.hide()
        }
      }
      risolvi()
    }

    if (!finestra.isDestroyed() && finestra.webContents.isLoading()) {
      finestra.once('ready-to-show', vai)
      ritardo = setTimeout(vai, 1000)
    } else {
      vai()
    }
  })
}

/** La chiude, se c'e'. Chiamata quando la finestra vera ha finito di caricare. */
export function chiudiSchermataAggiornamento(): void {
  if (aperta && !aperta.isDestroyed()) aperta.close()
  aperta = null
}
