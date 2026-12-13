import { BrowserWindow, screen } from 'electron'
import type { AvvisoDiretto } from '@shared/tipi'
import { testo } from './lingua'

/**
 * Il messaggio diretto che ti raggiunge dove stai guardando.
 *
 * ## Perche' non basta la notifica di Windows
 *
 * Ce n'e' gia' una — `IPC.notifica`, in `index.ts` — e fa il suo mestiere:
 * compare all'angolo, suona, sparisce. Il guaio e' *dove* compare. Windows le
 * mette sul monitor su cui sta la finestra attiva, che quasi sempre e' quello
 * in cui si sta lavorando: se PulseTalk e' ridotta a icona o parcheggiata sul
 * secondo schermo, la notifica esce li' o nel centro notifiche, cioe' nel
 * posto in cui non si sta guardando. Chi tiene la chat su un monitor laterale
 * scopre i messaggi mezz'ora dopo.
 *
 * Questi riquadri escono **sullo schermo principale**, sempre. Sono finestre
 * senza cornice, sopra a tutto, che si chiudono da sole — la stessa tecnica
 * dei puntatori (`puntatore.ts`), per le stesse ragioni: sopra a un gioco a
 * schermo intero esclusivo non si vedono, in tutto il resto si'.
 *
 * ## Quando compaiono, e quando no
 *
 * Solo se PulseTalk non e' **davanti sullo schermo principale**: ridotta a
 * icona, nascosta, oppure aperta su un altro monitor. Con la finestra sotto
 * agli occhi il messaggio si vede gia' nella sua colonna, e un riquadro che
 * ripete cio' che si sta leggendo e' solo una cosa che copre.
 *
 * ## Perche' un `data:` URL e non una pagina vera
 *
 * Non c'e' niente da eseguire: e' testo dentro a un riquadro. Una pagina vera
 * vorrebbe un file da servire, un preload e un canale IPC per un riquadro che
 * vive sette secondi. I clic tornano indietro per un'altra strada, che non ha
 * bisogno di niente di tutto questo: vedi `setWindowOpenHandler`.
 */

const LARGHEZZA = 360
const ALTEZZA = 96
/** Lo stacco dal bordo dello schermo, e fra un riquadro e l'altro. */
const MARGINE = 16
const PASSO = ALTEZZA + 10
/** Quanto resta a schermo. Sette secondi: il tempo di leggere due righe. */
const DURATA = 7000
/** Oltre a questi si smette di impilare: una torre di riquadri copre lo schermo. */
const INSIEME_MAX = 4

/** I riquadri vivi, dal piu' vecchio al piu' nuovo. */
const aperti: BrowserWindow[] = []

/**
 * La finestra principale e' davanti, sullo schermo principale?
 *
 * Tre condizioni e non una. Ridotta a icona non si vede; nascosta nemmeno; e
 * su un secondo monitor si vede ma non la si sta guardando — e' proprio il
 * caso che ha fatto nascere questa cosa.
 *
 * `getDisplayMatching` sceglie il monitor su cui la finestra sta *di piu'*, che
 * e' la risposta giusta per una finestra a cavallo di due schermi: conta dove
 * ne sta la maggior parte, non dove cade il suo angolo in alto a sinistra.
 */
function sottoGliOcchi(finestra: BrowserWindow | null): boolean {
  if (!finestra || finestra.isDestroyed()) return false
  if (finestra.isMinimized() || !finestra.isVisible()) return false

  const principale = screen.getPrimaryDisplay()
  const suo = screen.getDisplayMatching(finestra.getBounds())
  return suo.id === principale.id
}

/**
 * Mostra un riquadro, se serve mostrarlo.
 *
 * Torna `false` quando decide di non mostrarlo, cosi' chi chiama sa che il
 * messaggio non e' stato annunciato in questo modo — e puo' lasciarlo alla
 * notifica di sistema, che resta la strada per tutto il resto.
 */
export function mostraAvvisoDiretto(
  avviso: AvvisoDiretto,
  principale: BrowserWindow | null,
  apri: (conversazione: number | null) => void
): boolean {
  if (sottoGliOcchi(principale)) return false

  const display = screen.getPrimaryDisplay()
  const area = display.workArea

  // Il piu' vecchio se ne va per far posto: impilarne otto vorrebbe dire una
  // colonna di riquadri lunga mezzo schermo, e i primi non li leggerebbe
  // nessuno perche' sarebbero gia' scaduti.
  while (aperti.length >= INSIEME_MAX) {
    const vecchio = aperti.shift()
    if (vecchio && !vecchio.isDestroyed()) vecchio.close()
  }

  const finestra = new BrowserWindow({
    x: area.x + area.width - LARGHEZZA - MARGINE,
    y: area.y + area.height - ALTEZZA - MARGINE,
    width: LARGHEZZA,
    height: ALTEZZA,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    // Non prende il fuoco: chi sta scrivendo altrove non deve perdere una
    // lettera perche' e' arrivato un messaggio.
    focusable: false,
    hasShadow: false,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
  })

  finestra.setAlwaysOnTop(true, 'screen-saver')
  // Visibile anche sopra alle altre scrivanie virtuali: chi lavora su un
  // desktop diverso e' esattamente chi ha PulseTalk fuori vista.
  // `skipTransformProcessType` riguarda solo macOS: senza, a ogni messaggio
  // l'icona sparirebbe per un attimo dal Dock insieme alla finestra.
  finestra.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true
  })

  /**
   * I clic, senza IPC.
   *
   * Il riquadro e' una pagina `data:` in una sandbox senza preload: non ha
   * nessun canale per parlare col processo principale. Ne ha pero' uno che non
   * si puo' togliere — aprire una finestra — e Electron lo consegna qui prima
   * di aprire alcunche'. Si guarda l'indirizzo, si nega l'apertura, e si fa la
   * cosa giusta. Due `<a target="_blank">` bastano per due comandi.
   */
  finestra.webContents.setWindowOpenHandler(({ url }) => {
    if (url.includes('pulsetalk-avviso:apri')) {
      apri(avviso.conversazione ?? null)
      if (principale && !principale.isDestroyed()) {
        if (principale.isMinimized()) principale.restore()
        if (!principale.isVisible()) principale.show()
        principale.focus()
      }
    }
    chiudi(finestra)
    return { action: 'deny' as const }
  })

  void finestra.loadURL(pagina(avviso))
  finestra.once('ready-to-show', () => finestra.showInactive())

  aperti.push(finestra)
  finestra.on('closed', () => {
    const dove = aperti.indexOf(finestra)
    if (dove >= 0) aperti.splice(dove, 1)
    riordina()
  })

  riordina()
  setTimeout(() => chiudi(finestra), DURATA)
  return true
}

function chiudi(finestra: BrowserWindow): void {
  if (!finestra.isDestroyed()) finestra.close()
}

/**
 * Rimette i riquadri in colonna, il piu' nuovo in basso.
 *
 * Si richiama anche alla chiusura di uno qualunque: senza, la scomparsa del
 * riquadro di mezzo lascerebbe un buco nella colonna finche' non ne arriva un
 * altro.
 */
function riordina(): void {
  const area = screen.getPrimaryDisplay().workArea
  const vivi = aperti.filter((f) => !f.isDestroyed())
  vivi.forEach((finestra, indice) => {
    // Il piu' nuovo sta in fondo, gli altri salgono: il posto in basso a destra
    // e' quello che l'occhio guarda per primo, e va al messaggio appena
    // arrivato.
    const daSotto = vivi.length - 1 - indice
    finestra.setPosition(
      area.x + area.width - LARGHEZZA - MARGINE,
      area.y + area.height - ALTEZZA - MARGINE - daSotto * PASSO
    )
  })
}

export function chiudiAvvisiDiretti(): void {
  for (const finestra of [...aperti]) chiudi(finestra)
}

/** Il testo dentro all'HTML, senza poterlo diventare. */
function pulito(grezzo: string, quanto: number): string {
  return String(grezzo ?? '')
    .replace(/[<>&"']/g, '')
    .slice(0, quanto)
}

/**
 * Il riquadro, come pagina.
 *
 * Tutto in CSS: nessuno script, quindi niente da proteggere. I colori sono
 * quelli del tema scuro scritti a mano e non le variabili dell'app — questa
 * pagina non e' l'app, non ha il suo foglio di stile, e un riquadro che
 * comparisse trasparente perche' una variabile non c'e' sarebbe peggio di uno
 * di un colore leggermente diverso.
 */
function pagina(avviso: AvvisoDiretto): string {
  const nome = pulito(avviso.nome, 40) || testo('Someone')
  const riga = pulito(avviso.testo, 120) || testo('Wrote to you')
  const iniziale = nome.trim().charAt(0).toUpperCase() || '?'
  // L'avatar arriva come data URL gia' ridotto dal client. Si accetta solo
  // quella forma: un `src` qualunque sarebbe una richiesta di rete partita da
  // una finestra che non deve fare richieste.
  const avatar =
    typeof avviso.avatar === 'string' && /^data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+$/.test(avviso.avatar)
      ? avviso.avatar
      : null

  const html = `<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:transparent;overflow:hidden;
      font-family:'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;
      -webkit-user-select:none;user-select:none}
    a{text-decoration:none;color:inherit;display:block}
    .scatola{position:absolute;inset:4px;display:flex;align-items:center;gap:12px;
      padding:0 14px;border-radius:14px;border:1px solid #232b3d;background:#121722f2;
      box-shadow:0 10px 30px rgba(0,0,0,.55);animation:entra .18s ease-out}
    .scatola:hover{border-color:#4f9cf9}
    .faccia{width:44px;height:44px;border-radius:50%;flex:0 0 auto;object-fit:cover;
      display:flex;align-items:center;justify-content:center;background:#4f9cf9;
      color:#0b0e14;font-size:17px;font-weight:600}
    .testi{min-width:0;flex:1 1 auto}
    .nome{color:#e6e9f0;font-size:13px;font-weight:600;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .riga{color:#98a2b8;font-size:12px;margin-top:2px;
      display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .via{position:absolute;top:8px;right:10px;width:20px;height:20px;border-radius:50%;
      display:flex;align-items:center;justify-content:center;
      color:#6b7590;font-size:14px;line-height:1}
    .via:hover{background:#1a2030;color:#e6e9f0}
    @keyframes entra{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
  </style>
  <a class="scatola" href="pulsetalk-avviso:apri" target="_blank">
    ${avatar ? `<img class="faccia" src="${avatar}" alt="">` : `<div class="faccia">${iniziale}</div>`}
    <div class="testi">
      <div class="nome">${nome}</div>
      <div class="riga">${riga}</div>
    </div>
  </a>
  <a class="via" href="pulsetalk-avviso:chiudi" target="_blank" title="${testo('Close')}">×</a>`

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}
