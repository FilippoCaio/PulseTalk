import { desktopCapturer, screen, type Session } from 'electron'
import type { SceltaCattura, Sorgente } from '@shared/tipi'

/**
 * La cattura dello schermo. L'immagine e basta.
 *
 * Il selettore delle sorgenti e' nostro, non quello di sistema: serve perche'
 * accanto a ogni schermo vogliamo dire *cosa* verra' condiviso — la
 * risoluzione vera, e se il suono parte insieme al video. La finestra di
 * Windows quella scelta non la offre.
 *
 * L'audio da qui non passa. Electron saprebbe agganciare il loopback
 * dell'uscita predefinita, e sembra comodo finche' non si guarda cosa prende:
 * tutto il computer anche per una finestra sola, e PulseTalk compreso, cioe' le
 * voci di chi e' in chiamata. L'audio di una condivisione arriva da
 * `audioProcesso.ts`, un'applicazione alla volta.
 */

// La scelta arriva dalla finestra un istante prima di getDisplayMedia(), e il
// gestore la legge quando Chromium chiede il permesso.
//
// Sembra fragile, ma e' l'unico modo: getDisplayMedia() non ha un parametro per
// dire *quale* schermo, perche' nel browser quella decisione e' dell'utente e
// nessuna pagina deve poterla influenzare. Dentro Electron l'utente ha gia'
// scelto nella nostra finestra, e questa variabile e' il modo di riferirlo.
let sceltaCorrente: SceltaCattura | null = null

export function ricordaScelta(scelta: SceltaCattura): void {
  sceltaCorrente = scelta
}

/** I pixel veri di un monitor, non quelli logici del ridimensionamento. */
function pixelVeri(display: Electron.Display): { larghezza: number; altezza: number } {
  return {
    larghezza: Math.round(display.size.width * display.scaleFactor),
    altezza: Math.round(display.size.height * display.scaleFactor)
  }
}

export async function elencaSorgenti(): Promise<Sorgente[]> {
  const schermi = screen.getAllDisplays()

  const richiesta = desktopCapturer.getSources({
    types: ['screen', 'window'],
    // Un'anteprima larga: il selettore la mostra grande, e con 150 pixel non si
    // riconosce quale delle tre finestre di VS Code sia quella giusta.
    thumbnailSize: { width: 480, height: 270 },
    fetchWindowIcons: true
  })
  // Su macOS, senza il permesso di registrare lo schermo, la richiesta fallisce
  // invece di tornare vuota. Un elenco vuoto fa comparire la riga che spiega
  // dove si concede; un errore lascerebbe il selettore a cercare per sempre.
  const grezze =
    process.platform === 'darwin' ? await richiesta.catch(() => []) : await richiesta

  return grezze
    .filter((s) => !s.thumbnail.isEmpty())
    .map((s) => {
      const display = s.display_id
        ? schermi.find((d) => String(d.id) === s.display_id)
        : undefined
      const misure = display ? pixelVeri(display) : null

      return {
        id: s.id,
        nome: s.name,
        tipo: s.id.startsWith('screen:') ? ('schermo' as const) : ('finestra' as const),
        anteprima: `data:image/jpeg;base64,${s.thumbnail.toJPEG(70).toString('base64')}`,
        icona: s.appIcon && !s.appIcon.isEmpty()
          ? `data:image/png;base64,${s.appIcon.resize({ width: 32 }).toPNG().toString('base64')}`
          : null,
        schermoId: s.display_id || null,
        larghezza: misure?.larghezza ?? null,
        altezza: misure?.altezza ?? null
      }
    })
}

export function agganciaCattura(sessione: Session): void {
  sessione.setDisplayMediaRequestHandler(
    (_richiesta, rispondi) => {
      const scelta = sceltaCorrente
      if (!scelta) {
        // Nessuna scelta significa che la richiesta non e' partita dal nostro
        // selettore. Un oggetto vuoto la rifiuta senza far comparire niente.
        rispondi({})
        return
      }

      // Le sorgenti si rileggono adesso e non si riusano quelle del selettore:
      // fra la scelta e la conferma possono passare secondi, e una finestra
      // chiusa nel frattempo darebbe uno stream nero.
      desktopCapturer
        .getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })
        .then((sorgenti) => {
          const sorgente = sorgenti.find((s) => s.id === scelta.sorgenteId)
          if (!sorgente) {
            rispondi({})
            return
          }
          rispondi({ video: sorgente })
        })
        .catch(() => rispondi({}))

      // La scelta vale per una condivisione sola: se il prossimo
      // getDisplayMedia() non passa dal nostro selettore, non deve ereditare
      // quello che era stato scelto mezz'ora prima.
      sceltaCorrente = null
    },
    // Il selettore di Windows non sa dire quale applicazione si sta scegliendo,
    // e a noi serve saperlo per prenderne l'audio.
    { useSystemPicker: false }
  )
}
