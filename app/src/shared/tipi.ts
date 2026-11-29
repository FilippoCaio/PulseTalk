import type { Codec, Limiti, ModoAudio } from './qualita'
import type { Permesso } from './permessi'
import { SERVER_PREDEFINITO } from './predefiniti'
import type { ServerCollegato } from './collegamenti'

export type { ServerCollegato } from './collegamenti'

/**
 * I nomi dei canali fra la finestra e il processo principale.
 *
 * Costanti e non stringhe sparse: un canale scritto male da una parte e giusto
 * dall'altra non da' nessun errore, resta solo in silenzio per sempre.
 */
export const IPC = {
  sorgenti: 'sorgenti',
  preparaCattura: 'prepara-cattura',
  /**
   * L'identificativo di cattura della nostra stessa finestra.
   *
   * Serve a una cosa sola: registrare la chiamata cosi' com'e' sullo schermo,
   * riquadri e nomi compresi. Il selettore delle sorgenti non lo offre — nessuno
   * condivide PulseTalk dentro PulseTalk — e cercarla per nome fra le finestre
   * aperte vorrebbe dire indovinare fra due copie dell'applicazione.
   */
  sorgenteFinestra: 'sorgente-finestra',
  /**
   * L'overlay: chi c'e' in chiamata, e chi sta parlando adesso.
   *
   * Due canali e non uno perche' le due cose hanno ritmi diversi di due ordini
   * di grandezza. L'elenco cambia quando qualcuno entra o esce - qualche volta
   * per chiamata - e si porta dietro le foto profilo, che sono data URL da
   * qualche kilobyte l'una. Chi parla cambia dieci volte al minuto ed e' una
   * lista di identita': mandare tutto insieme vorrebbe dire rispedire le foto
   * a ogni sillaba.
   */
  overlayPersone: 'overlay-persone',
  overlayVoci: 'overlay-voci',
  leggiImpostazioni: 'leggi-impostazioni',
  scriviImpostazioni: 'scrivi-impostazioni',
  impostazioniCambiate: 'impostazioni-cambiate',
  collegaServer: 'collega-server',
  passaAServer: 'passa-a-server',
  scollegaServer: 'scollega-server',
  scorciatoia: 'scorciatoia',
  apriEsterno: 'apri-esterno',
  versione: 'versione',
  puntatore: 'puntatore',
  /** Lo zoom della pagina, quello di Ctrl+rotellina, chiesto dalle impostazioni. */
  zoomInterfaccia: 'zoom-interfaccia',
  notifica: 'notifica',
  /**
   * Il riquadro di un messaggio diretto, sullo schermo principale.
   *
   * Due canali: uno per mostrarlo, uno per il clic che torna indietro. Vedi
   * `main/avvisoDiretto.ts` — non e' la notifica di Windows, e' una finestra
   * dell'applicazione che compare dove Windows non la metterebbe.
   */
  avvisoDiretto: 'avviso-diretto',
  apriDiretto: 'apri-diretto',
  diagnosticaAudio: 'diagnostica-audio',
  /**
   * L'audio di una condivisione preso dal processo giusto, non dalle casse.
   * Vedi `main/audioProcesso.ts`: `porta` consegna la MessagePort su cui
   * viaggiano i campioni, `finito` dice che quella cattura non c'e' piu'
   * (l'applicazione condivisa e' stata chiusa).
   */
  audioProcessoAvvia: 'audio-processo-avvia',
  audioProcessoFerma: 'audio-processo-ferma',
  audioProcessoPorta: 'audio-processo-porta',
  audioProcessoFinito: 'audio-processo-finito',
  aggiornamento: 'aggiornamento',
  aggiornamentoStato: 'aggiornamento-stato',
  aggiornamentoControlla: 'aggiornamento-controlla',
  aggiornamentoPrepara: 'aggiornamento-prepara',
  aggiornamentoScarica: 'aggiornamento-scarica',
  aggiornamentoInstalla: 'aggiornamento-installa'
} as const

/**
 * A che punto sta il controllo degli aggiornamenti.
 *
 * Uno stato solo, spedito dal main a ogni cambiamento, invece di cinque eventi
 * separati da riordinare nel renderer: chi apre il pannello a meta' download
 * deve vedere il download, non l'ultimo evento che gli e' passato accanto.
 */
export interface StatoAggiornamento {
  fase:
    | 'fermo'
    | 'controllo'
    | 'disponibile'
    | 'scarico'
    | 'pronto'
    | 'aggiornato'
    | 'errore'
    /** Portabile o versione di sviluppo: non c'e' niente da aggiornare. */
    | 'nonSupportato'
    /**
     * Questo server non pubblica aggiornamenti, e non e' un guasto.
     *
     * Un'istanza installata da qualcun altro puo' benissimo non servire nessun
     * feed: chi la amministra non compila l'applicazione, la scarica come tutti
     * gli altri. Prima questo caso arrivava come un errore rosso — "404 su
     * latest.yml" — e faceva sembrare rotta una cosa che semplicemente non c'e'.
     */
    | 'senzaFeed'
  /** Quella installata adesso. */
  versione: string
  /** Quella trovata, se ce n'e' una. */
  disponibile?: string
  note?: string
  percento?: number
  errore?: string
  /** I valori dei segnaposto di `errore`, quando la frase ne ha. */
  erroreValori?: Record<string, string>
  /** Vero quando il server non consente di continuare con la versione attuale. */
  obbligatorio?: boolean
  /** La prima versione che il feed deve offrire per soddisfare il server. */
  richiesta?: string
}

/** Risposta pubblica del server, consultata prima dell'autenticazione. */
export interface CompatibilitaClient {
  versioneClient: string
  versioneMinima: string
  versioneTarget: string
  versioneMassima: string | null
  compatibile: boolean
  obbligatorio: boolean
  azione: 'nessuna' | 'aggiorna' | 'clientTroppoNuovo'
  /** Assoluto dopo la validazione dell'API client. */
  feedUrl: string
  motivo: string | null
}

/** Dati non sensibili del binario, usati nella verifica pubblica. */
export interface InformazioniClient {
  versione: string
  piattaforma: string
  architettura: string
}

/** Vincolo che il renderer consegna all'aggiornatore nel processo main. */
export interface PreparazioneAggiornamento {
  feedUrl: string
  versioneTarget: string
  versioneMassima: string | null
  obbligatorio: boolean
}

/** Uno schermo o una finestra che si puo' condividere. */
export interface Sorgente {
  id: string
  nome: string
  /**
   * `dispositivo` non viene da desktopCapturer: lo costruisce il selettore
   * partendo dalle camere e dalle schede di acquisizione. Passa dalla stessa
   * strada di tutto il resto perche' per chi guarda e' identico — un riquadro
   * che arriva da te — e sdoppiare il percorso avrebbe voluto dire due
   * pubblicazioni da tenere d'accordo.
   */
  tipo: 'schermo' | 'finestra' | 'dispositivo'
  /** JPEG in base64, gia' come data URL. Serve solo al selettore. */
  anteprima: string
  /** L'icona dell'applicazione, quando Windows la fornisce. */
  icona: string | null
  /** Presente solo per gli schermi: dice quale monitor e'. */
  schermoId: string | null
  /**
   * I pixel veri, non quelli logici. Su uno schermo al 150% le due misure
   * differiscono, e sono i pixel veri quelli che decidono se il testo si legge:
   * chiedere la cattura a 2560x1440 su un monitor che ne ha 3840x2160 fa una
   * riduzione che nessun bitrate recupera piu'.
   */
  larghezza: number | null
  altezza: number | null
}

/**
 * Se una condivisione porta con se' l'audio delle applicazioni.
 *
 * Con `condiviso`, una finestra manda l'audio della sua applicazione e uno
 * schermo intero quello di tutte tranne PulseTalk. Il microfono non c'entra: e'
 * un'altra traccia, con le sue impostazioni. Vedi `main/audioProcesso.ts`.
 */
export type ModoAudioSistema = 'niente' | 'condiviso'

/**
 * Come si toglie il rumore di fondo dal microfono.
 *
 *   auto      decide il modo: `forte` in `voce`, `spenta` in `musica`
 *   forte     RNNoise, una rete neurale piccola che gira in WebAssembly dentro
 *             all'AudioWorklet del microfono. Toglie anche i rumori che
 *             cambiano - tastiera, cane, piatti - che il filtro di Chromium
 *             lascia passare perche' sa togliere solo quelli costanti
 *   standard  il filtro di Chromium e nient'altro: la ventola e il soffio si'
 *   spenta    niente, il microfono com'e'
 *
 * Con `forte` la soppressione di Chromium si spegne, e non per prudenza: due
 * filtri in fila si contraddicono. Quello di Chromium lima lo spettro, RNNoise
 * vede una voce gia' limata e la scambia in parte per rumore: il risultato e'
 * una voce metallica e a buchi, peggiore di ciascuno dei due da solo.
 */
export type SoppressioneRumore = 'auto' | 'forte' | 'standard' | 'spenta'

/** I valori validi, per chi legge impostazioni scritte da un'altra versione. */
export const SOPPRESSIONI_RUMORE: readonly SoppressioneRumore[] = [
  'auto',
  'forte',
  'standard',
  'spenta'
]

/**
 * Come stanno i due occhi dentro a un fotogramma stereoscopico.
 *
 * Non e' una cosa che si puo' indovinare guardando il video: un'immagine
 * affiancata e una normale con due finestre aperte hanno la stessa forma. Lo
 * dichiara chi condivide, e viaggia in un attributo del partecipante.
 *
 *   `no`   un video come tutti gli altri;
 *   `sbs`  side-by-side: occhio sinistro a sinistra, destro a destra;
 *   `ou`   over-under: sinistro sopra, destro sotto.
 *
 * Non distingue fra "full" e "half" — 3840x1080 e 1920x1080 con i due occhi
 * schiacciati — perche' per ritagliare non serve: la meta' e' la meta' in tutti
 * e due i casi, e la forma giusta la ricava chi guarda dalle dimensioni vere
 * del fotogramma.
 */
export type Stereo = 'no' | 'sbs' | 'ou'

/**
 * Un "guarda qui": dove, su quale schermo, e di che colore.
 *
 * `x` e `y` sono frazioni del video da 0 a 1, non pixel: chi indica ha il
 * riquadro grande, chi guarda ce l'ha nella striscia, e un numero di pixel non
 * vorrebbe dire niente per l'altro. `schermoId` e' il monitor di chi
 * condivide, e serve solo a lui: e' quello su cui disegnare l'alone vero.
 */
export interface Puntata {
  schermoId: string
  x: number
  y: number
  colore: string
  nome: string
  /**
   * Chi lo tiene premuto, e quindi quale finestra spostare.
   *
   * Assente: e' un tocco: nasce, fa l'onda, muore da solo. Presente: e' un
   * puntatore tenuto, che si sposta finche' chi lo tiene non lascia — e
   * allora arriva `lascia` con lo stesso id.
   */
  tenuto?: string
  /** Chiude il puntatore tenuto con questo id. Gli altri campi si ignorano. */
  lascia?: string
}

export interface SceltaCattura {
  sorgenteId: string
}

/** Cosa si ricorda l'app fra un'apertura e l'altra. */
export interface Impostazioni {
  /**
   * L'indirizzo del server attivo adesso, senza barra finale.
   *
   * Resta un campo solo anche adesso che i server collegati possono essere
   * piu' d'uno: tutto il resto dell'applicazione parla con *un* server per
   * volta, e farle tenere in mano un elenco vorrebbe dire far scegliere a
   * ognuno dei venti punti che lo usano. Qui c'e' quello scelto; l'elenco sta
   * in `serverCollegati`, e cambiarlo cambia questo.
   */
  server: string
  /** Il token della sessione sul server attivo. */
  token: string | null
  nome: string | null
  /** L'ultimo nome utente usato: al prossimo accesso resta solo la password. */
  utenteRicordato: string | null

  /**
   * I server a cui si e' collegati: il NAS di casa, quello dell'ufficio.
   *
   * Ognuno con le sue credenziali, che restano di la'. Il token di ciascuno
   * non sta qui dentro — nell'app installata vive cifrato accanto agli altri,
   * e nel browser in `localStorage` come e' sempre stato.
   */
  serverCollegati: ServerCollegato[]
  /** L'indirizzo di quello scelto, fra i collegati. */
  serverAttivo: string | null

  microfonoId: string | null
  cameraId: string | null
  altoparlanteId: string | null

  /**
   * Il nome del dispositivo scelto, salvato accanto al suo id.
   *
   * Non serve a riaprirlo: per quello basta l'id. Serve a poterlo nominare il
   * giorno in cui non c'e' piu' — un avviso che dice quali cuffie mancano si
   * capisce, uno che dice "il dispositivo salvato" no. Nullo quando si lascia
   * fare a Windows.
   */
  microfonoNome: string | null
  cameraNome: string | null
  altoparlanteNome: string | null

  /**
   * Il volume in entrata e quello in uscita, come li chiama Discord.
   *
   * "Entrata" e' il proprio microfono prima che parta: un guadagno vero,
   * applicato da un GainNode fra il dispositivo e la pubblicazione, e per
   * questo puo' andare sopra il 100% — chi ha un microfono debole non ha altro
   * modo di farsi sentire. "Uscita" e' quanto forte arriva tutto il resto, e
   * si ferma a 100 perche' un elemento audio non accetta di piu'.
   */
  volumeMicrofono: number
  volumeUscita: number

  /**
   * La soglia sotto la quale il microfono non trasmette, da 0 a 1.
   *
   * L'automute: si alza finche' il rumore di fondo resta sotto e la voce sopra.
   * Zero e' spento, ed e' il valore di partenza — un cancello tarato a caso
   * taglia le parole, e va regolato guardando il misuratore nelle impostazioni.
   */
  sogliaMicrofono: number

  /** I suoni delle azioni: muto, camera, condivisione, chi entra e chi esce. */
  suoni: boolean
  volumeSuoni: number

  /**
   * Quanto forte suona la pulsantiera, da 0 a 1.
   *
   * Una manopola sua e non quella dei suoni delle azioni, che di solito sta
   * bassa: quelli sono conferme di gesti propri e devono stare sotto la voce
   * degli altri, questi sono la cosa che qualcuno ha *scelto* di far sentire a
   * tutti. Con una manopola sola, chi tiene i suoni al minimo — quasi tutti —
   * premerebbe un suono e non sentirebbe niente.
   */
  volumePulsantiera: number

  /**
   * Tiene in memoria gli ultimi secondi di voce, per poterli risuonare.
   *
   * Non e' una registrazione: e' un anello di campioni che si sovrascrive da
   * solo e che muore uscendo dalla stanza. Non tocca mai il disco e non esce
   * mai dal computer — ma resta la voce di altre persone, e per questo la
   * stanza lo dichiara mentre e' acceso.
   */
  riascolto: boolean
  /** Quanti secondi indietro. */
  secondiRiascolto: number

  /**
   * Dove si agganciano gli altri riquadri quando uno e' in sovraimpressione.
   *
   * Sotto e' il posto normale. A destra o a sinistra serve su uno schermo largo,
   * dove una striscia orizzontale ruba altezza proprio a cio' che si sta
   * guardando; sopra serve a chi tiene la finestra in basso e non vuole
   * abbassare gli occhi per vedere chi parla.
   */
  posizioneStriscia: PosizioneStriscia

  modoAudio: ModoAudio

  /**
   * La cancellazione dell'eco, sopra al modo audio.
   *
   * `auto` e' cio' che c'era prima e resta il valore di serie: la decide il
   * modo — accesa in `voce`, spenta in `musica`. Le altre due la decidono a
   * mano, e servono ai due casi in cui il modo sbaglia.
   *
   * **Spenta in `voce`**: chi ha un microfono a condensatore e le cuffie
   * chiuse non ha eco da cancellare, e il filtro di Chrome gli mangia le
   * consonanti e abbassa il volume da solo appena qualcun altro parla.
   * **Accesa in `musica`**: chi suona dalle casse invece che dalle cuffie
   * senza eco cancellata si risente tornare indietro, e il modo musica
   * altrimenti gli e' inutilizzabile.
   *
   * Da sola e non insieme a rumore e guadagno: e' l'unica delle tre che si
   * sente subito e che ha un motivo chiaro per essere spenta. Tre interruttori
   * avrebbero voluto dire tre modi di rompersi l'audio senza sapere quale.
   */
  cancellazioneEco: 'auto' | 'accesa' | 'spenta'

  /**
   * La soppressione del rumore, sopra al modo audio come l'eco.
   *
   * Prima non era un'impostazione: la decideva il modo, ed era solo il filtro
   * di Chromium, che toglie bene la ventola e lascia passare intera la
   * tastiera. Chi si lamentava del rumore non aveva niente da girare. Vedi
   * `SoppressioneRumore` per cosa fa ciascun valore.
   */
  soppressioneRumore: SoppressioneRumore

  /**
   * Il microfono si apre solo mentre si tiene premuto un tasto.
   *
   * Spento di serie: la voce aperta e' cio' che ci si aspetta da una chiamata,
   * e chi vuole il contrario lo va a cercare.
   */
  premiPerParlare: boolean

  /**
   * Il tasto da tenere premuto, come `KeyboardEvent.code`.
   *
   * Il `code` e non il `key`: dice *quale tasto fisico*, e non cambia con la
   * lingua della tastiera ne' con i modificatori premuti insieme. `ControlLeft`
   * e' `ControlLeft` anche su una tastiera francese, mentre il `key` di un
   * tasto qualunque cambia appena si preme Shift — e con push-to-talk si tiene
   * premuto per forza.
   */
  tastoPremiPerParlare: string

  /**
   * Quanto resta aperto il microfono dopo aver lasciato il tasto, in ms.
   *
   * Non e' cortesia: senza, l'ultima sillaba di ogni frase si perde. Si lascia
   * il tasto mentre la parola sta ancora finendo, sempre.
   */
  codaPremiPerParlare: number

  presetSchermo: string
  presetCamera: string
  codecPreferito: Codec | 'auto'

  /**
   * Quando e' spento, la qualita' resta quella scelta anche se il riquadro e'
   * piccolo. E' il comportamento che ci si aspetta da un programma senza
   * limiti, ed e' il contrario di quello che fa qualunque altro.
   */
  adattaAllaFinestra: boolean

  /** Se l'audio delle applicazioni parte con lo schermo. */
  audioSistema: ModoAudioSistema

  /** Premuta ovunque, anche con l'app dietro ad altre finestre. */
  scorciatoiaMuto: string
  scorciatoiaSordina: string

  /** Mostra risoluzione, fotogrammi e bitrate veri sopra a ogni riquadro. */
  mostraStatistiche: boolean

  /**
   * Le cartelle in cui sono raccolti gli spazi della barra in cima.
   *
   * Stanno **qui e non sul server**, ed e' una scelta: una cartella non e' una
   * proprieta' dello spazio — lo spazio non sa di starci dentro, e gli altri
   * membri non devono vedere come uno si e' organizzato la barra. E' un modo di
   * disporre le proprie icone, come l'ordine delle app sul telefono, e vive
   * dove vivono le altre preferenze di chi guarda.
   *
   * Il prezzo, e va detto: le cartelle non seguono su un altro computer. Il
   * guadagno e' che nessuno puo' riordinare la barra di qualcun altro.
   */
  cartelleSpazi: CartellaSpazi[]

  // -- Accessibilita' ---------------------------------------------------------
  //
  // Sei manopole e non un interruttore solo: «accessibile» non e' uno stato, e
  // le difficolta' non arrivano in blocco. Chi vede poco vuole il testo grande
  // e non gli importa della densita'; chi ha uno schermo piccolo vuole il
  // contrario; chi non separa il verde dal rosso vede benissimo e vuole solo
  // che i due pallini non siano lo stesso pallino.

  /**
   * Quanto e' grande il testo, in percentuale. 100 e' quello di sempre.
   *
   * Tocca **solo** le parole. E' la differenza con lo zoom qui sotto, ed e' la
   * cosa che serve piu' spesso: leggere meglio senza che i pannelli crescano e
   * il contenuto sparisca fuori dallo schermo.
   */
  scalaTesto: number

  /**
   * Quanto e' grande tutto, in percentuale. 100 e' quello di sempre.
   *
   * Lo zoom della pagina, lo stesso di Ctrl+rotellina: pannelli, icone,
   * scritte, tutto insieme e in proporzione. Abbassandolo si vedono piu' cose;
   * alzandolo si vede meglio quel che c'e'.
   *
   * Lo fa Chromium e non il CSS — `webContents.setZoomFactor` nell'app,
   * la proprieta' `zoom` nel browser: un ingrandimento scritto in CSS
   * lascerebbe indietro tutto cio' che nell'applicazione e' misurato in pixel.
   */
  zoomInterfaccia: number

  /** Quanto spazio c'e' fra una cosa e l'altra. */
  densitaVisiva: 'compatta' | 'normale' | 'comoda'

  /** Sottolinea i link nei messaggi, per chi dal colore non li distingue. */
  sottolineaLink: boolean

  /** Un contorno visibile su ogni pulsante, pannello e menu. */
  contrastoElevato: boolean

  /**
   * Rifa' le quattro tinte che portano un significato per chi non le separa.
   *
   * Vedi `lib/tema.ts`: tocca `vivo`, `ok`, `attenzione` e `male` e lascia
   * stare fondi, bordi e testi — li' il colore non dice niente.
   */
  daltonismo: 'nessuno' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'acromatopsia'

  /**
   * Quanto sono cariche le tinte, in percentuale. 100 e' quella del tema.
   *
   * Viene dopo la tavolozza del daltonismo e vale su tutti e dodici i colori:
   * una carenza parziale le tinte le vede, solo smorte, e per lei caricarle fa
   * piu' di qualunque cambio di tinta. A zero resta la sola luminosita'.
   */
  saturazione: number

  /**
   * La curva della luce, in percentuale. 100 e' quella del tema.
   *
   * Sopra a 100 solleva i mezzitoni lasciando stare il nero e il bianco, sotto
   * li affonda. E' la manopola dei riflessi: su un pannello lucido di giorno un
   * fondo scuro sparisce, e questa e' l'unica cosa che lo riporta a galla.
   */
  gamma: number

  /**
   * I riquadri dei messaggi diretti sullo schermo principale.
   *
   * Acceso di serie, ma spegnibile: compaiono sopra a tutto, e sopra a tutto e'
   * il posto giusto per un messaggio e quello sbagliato per chi sta registrando
   * o presentando. Compaiono **solo** con PulseTalk fuori vista — ridotta a
   * icona o su un altro monitor: vedi `main/avvisoDiretto.ts`.
   */
  avvisiDiretti: boolean

  /**
   * Entrare in un vocale accende il microfono.
   *
   * Acceso di serie: si entra in una stanza per parlare. Spento, la traccia si
   * pubblica zittita e il primo clic sul pulsante e' immediato, perche' il
   * dispositivo e' gia' aperto.
   */
  microfonoAllIngresso: boolean

  /** Nel passaggio diretto fra due canali, il nuovo parte con mic e camera spenti. */
  disattivaMediaCambioCanale: boolean

  /** Specchia soltanto la propria anteprima locale della webcam. */
  specchiaCamera: boolean

  /**
   * Cosa vedono gli altri al posto della camera, quando e' spenta.
   *
   * `immagine` e' la foto del profilo, o le iniziali di chi non ne ha:
   * qualcosa di fermo, che dice chi c'e'. `personaggio` e' un disegno che apre
   * la bocca quando parli e gira gli occhi verso chi sta parlando vicino a te.
   *
   * E' una scelta di **come ti fai vedere**, quindi vale per tutti quelli in
   * stanza e non solo per te: viaggia come attributo del partecipante sulla
   * SFU, che e' la stessa strada della sordina e arriva da sola anche a chi
   * entra dopo. Nel profilo sul server starebbe piu' stabile, ma sarebbe un
   * dato dell'account invece di un modo di stare in questa stanza.
   */
  aspettoSenzaCamera: 'immagine' | 'personaggio'

  /**
   * Come e' fatta la bocca del personaggio: disegnata, o presa da un atlante.
   *
   * `disegnata` e' quella di sempre: una forma vettoriale che si allarga e si
   * alza, e che fra una lettera e l'altra **passa per le posizioni in mezzo**.
   * Respira, non ha fotogrammi, e non chiede niente a nessuno.
   *
   * `atlante` e' l'altro modo, quello dei cartoni: una griglia di bocche gia'
   * disegnate, e a ogni istante se ne mostra **una**. Non respira — salta da
   * una casella all'altra — ma le bocche le disegna chi vuole, e possono essere
   * qualunque cosa: labbra, becchi, un muso.
   *
   * I due sistemi condividono tutto il resto: la stessa misura dello spettro,
   * la stessa taratura sulla voce, la stessa tabella dei sette suoni. Cambia
   * solo cosa si fa del risultato — una forma da interpolare, o una casella da
   * scegliere.
   */
  boccaStile: 'disegnata' | 'atlante'

  /** L'atlante, quando `boccaStile` e' `atlante`. Nullo: non ne e' stato dato uno. */
  atlanteBocca: AtlanteBocca | null

  /**
   * Quanto trema il personaggio, a cinque volumi diversi.
   *
   * Cinque numeri, uno ogni quarto di scala — volume 0, 0.25, 0.5, 0.75, 1 —
   * e in mezzo si interpola dritto. Il valore e' lo spostamento nella griglia
   * del disegno, dove il viso e' largo ottantaquattro: uno e mezzo si nota
   * appena, quattro e' una vibrazione forte.
   *
   * Era una formula — il volume al quadrato — e una formula risponde a una sola
   * domanda per volta: quanto. Con cinque punti si dice anche **quando**, che
   * e' l'altra meta': si puo' tenere fermo fino a meta' scala e far partire
   * tutto sopra, oppure il contrario.
   *
   * E' una preferenza di **chi guarda**, non di chi parla: il tremore lo
   * disegna il computer che lo mostra, quindi questa curva vale per tutti i
   * personaggi che si vedono e non viaggia da nessuna parte.
   */
  tremoreCorpo: number[]

  /**
   * Quanto sono aperti gli occhi del personaggio, a cinque volumi diversi.
   *
   * Stessa forma della curva del tremore — cinque numeri, uno ogni quarto di
   * scala, e in mezzo si tira dritto — ma qui il valore non e' uno spostamento:
   * e' il **raggio verticale** dell'occhio nella griglia del disegno, dove il
   * viso e' largo ottantaquattro. Otto e mezzo e' l'occhio socchiuso di chi
   * ascolta, sedici e' quello spalancato di chi grida, diciotto e' il muro
   * (sopra c'e' la frangia).
   *
   * Era una formula — il volume elevato a due e mezzo — e come tutte le formule
   * rispondeva a «quanto» e non a «quando». Chi vuole alzare la voce senza
   * spalancare gli occhi tira giu' la destra della curva e ha finito; prima
   * l'unico modo era non alzarla.
   *
   * Ogni suono poi la sposta del suo scarto, che si tara nel banco di prova:
   * la curva dice cosa fa il **volume**, lo scarto cosa fa la **lettera**.
   *
   * E' una preferenza di chi guarda, come il tremore: gli occhi li disegna il
   * computer che li mostra, quindi vale per tutti i personaggi che si vedono e
   * non viaggia da nessuna parte.
   */
  aperturaOcchi: number[]

  /**
   * I suoni della propria voce, e la bocca che ognuno deve fare.
   *
   * Per ciascuno l'**impronta** — i tre rapporti misurati dicendolo nel banco
   * di prova — e la **bocca**, che si disegna a mano. Parlando si misura e si
   * fonde fra i suoni piu' vicini: vedi `lib/bocche.ts`.
   *
   * `null` vuol dire «usa quelli di serie», che hanno impronte ricavate dalle
   * formanti di una voce maschile adulta — una media, e come tutte le medie non
   * e' nessuno.
   *
   * Sta nelle impostazioni e non sul server perche' e' una taratura di **questo
   * microfono in questa stanza**: cambiando cuffie cambia, ed e' giusto che
   * cambi solo qui.
   */
  vociTarate: {
    chiave: string
    dice: string
    /**
     * I rapporti misurati su questa voce, uno per asse.
     *
     * Lungo quanto gli assi di `lib/bocche.ts`, che sono quattro. Le tarature
     * salvate quando erano tre restano leggibili — il tipo e' `number[]` — e
     * chi le legge le riconosce dalla lunghezza e ricade sui valori di serie.
     */
    impronta: number[]
    /** Quanto quel suono ballava durante le prese: il margine di errore. */
    scarto?: number[]
    /**
     * Una impronta per ogni modo in cui il suono e' stato detto.
     *
     * La stessa lettera detta piano, normale e forte cade in tre posti
     * diversi, e la media dei tre e' un posto in cui non e' mai stata detta.
     * Tenendo le prese, la lettera diventa tre bersagli invece di uno.
     */
    prese?: number[][]
    /** Profilo relativo a sedici bande per ciascuna presa. */
    spettri?: number[][]
    bocca: { larga: number; alta: number; verso: number; occhi: number }
  }[] | null

  /**
   * La scheda delle browser source e' accesa: si vede chi c'e', e i link valgono.
   *
   * Un interruttore e non una scheda sempre aperta perche' questa e' roba di
   * chi fa dirette, che sono pochi e sanno di esserlo. A tutti gli altri la
   * scheda direbbe soltanto che esiste una cosa che non useranno mai — e,
   * peggio, farebbe comparire una richiesta di permesso ogni volta che
   * qualcuno in stanza preme quel pulsante.
   *
   * Spenta, questo client non chiede niente a nessuno, non mostra l'elenco, e
   * il link nel menu del tasto destro non compare nemmeno grigio. Vale solo
   * qui: e' una preferenza di chi guarda, e non viaggia da nessuna parte.
   */
  browserSource: boolean

  /** Carica automaticamente dal server titolo e immagine del primo link. */
  mostraAnteprimeLink: boolean

  /** L'app parte insieme a Windows e si apre da sola. */
  avvioAutomatico: boolean

  /**
   * La sezione di sinistra chiusa a mano: barra dei server e colonna dei canali.
   *
   * E' una scelta di chi guarda, non uno stato dell'applicazione, e per questo
   * sta qui e non in un `useState`: chi lavora con la finestra larga e la
   * chiude per far posto a una chat non intende richiuderla ogni mattina. Si
   * apre e si chiude con la linguetta sul bordo.
   *
   * Sul telefono non conta: li' le due colonne sono un cassetto a tutta pagina,
   * e a comandarle e' la navigazione.
   */
  colonneChiuse: boolean

  /**
   * Le persone da annunciare quando entrano in un canale vocale.
   *
   * Un suono e una notifica di Windows, e basta: serve a chi vuole tornare a
   * parlare con qualcuno senza controllare l'app ogni dieci minuti. Sono id, e
   * si accendono dal pannello degli amici.
   */
  avvisiPersone: number[]

  /**
   * Gli spazi silenziati, e fino a quando.
   *
   * Sta qui e non sul server perche' e' una preferenza di questo computer: chi
   * silenzia un server mentre lavora non intende silenziarlo anche sul
   * telefono. `fino` e' un istante in millisecondi; `null` vuol dire "finche'
   * non lo riattivo".
   */
  spaziSilenziati: { spazio: number; fino: number | null }[]

  /**
   * Su quale dispositivo Spotify mandare la musica condivisa.
   *
   * Nullo: quello attivo, che e' quasi sempre quello giusto. Si sceglie solo
   * quando ce ne sono due e la musica esce dalla stanza sbagliata.
   */
  dispositivoMusica: string | null

  /**
   * Di che colore e' dipinta l'app.
   *
   * Sta fra le impostazioni locali e non sul server per la stessa ragione dei
   * silenzi: e' una preferenza di *questo* schermo. Chi lavora al buio la sera
   * e sotto una finestra la mattina cambia tema due volte al giorno, e non
   * intende cambiarlo anche a chi sta dall'altra parte della chiamata.
   */
  tema: Tema

  /**
   * L'overlay: le facce di chi e' in chiamata, sopra a tutto il resto.
   *
   * Compare quando la finestra e' ridotta a icona e si e' dentro a un canale
   * vocale, e sparisce appena si torna alla finestra. E' l'unico momento in cui
   * serve davvero: con l'applicazione davanti agli occhi, chi parla lo si vede
   * gia'; con l'applicazione ridotta a icona - cioe' mentre si lavora, si gioca
   * o si guarda altro - non lo si sa piu', e l'unico modo di scoprirlo e'
   * riaprire la finestra proprio mentre qualcuno sta parlando.
   */
  overlay: boolean
  overlayAvatar: DimensioneOverlay
  overlayNomi: NomiOverlay
  overlayUtenti: UtentiOverlay
  /**
   * Quante facce al massimo. Zero vuol dire nessun limite.
   *
   * In una stanza da venti persone l'overlay diventerebbe una colonna alta
   * quanto lo schermo. Con un tetto, le facce sono quelle che parlano piu' di
   * recente e le altre restano fuori: chi guarda vuole sapere chi sta parlando
   * adesso, non avere l'elenco completo dei presenti.
   */
  overlayMassimo: number
  /**
   * Dove sta il pannello, in pixel dello schermo.
   *
   * Nullo finche' non lo si sposta: la prima volta si mette da solo in alto a
   * destra dello schermo principale. Si salva trascinandolo, ed e' l'unica
   * impostazione dell'overlay che non si tocca da un menu.
   */
  overlayX: number | null
  overlayY: number | null

  /**
   * In che lingua e' scritta l'interfaccia.
   *
   * Vuoto vuol dire "non ho ancora scelto", e non e' la stessa cosa di
   * "italiano": alla prima apertura si guarda cosa dice il sistema e si parte
   * da li', ma chi sceglie l'italiano di proposito deve restarci anche se
   * domani apre l'app su un computer in inglese. Un valore scelto e uno
   * indovinato non si possono distinguere se si scrivono nello stesso modo.
   */
  lingua: string
}

/**
 * I dodici colori con cui e' dipinta l'app, e nient'altro.
 *
 * Sono esattamente le variabili dichiarate in `@theme` dentro a `index.css`:
 * ogni classe di Tailwind usata nell'interfaccia — `bg-fondo-2`, `text-ok`,
 * `border-bordo` — pesca da una di queste dodici e da nessun'altra. E' per
 * questo che un tema puo' essere un oggetto di dodici stringhe invece di un
 * foglio di stile: non c'e' nessun colore che sfugga all'elenco.
 *
 * I nomi sono quelli del CSS meno il prefisso `--color-`, cosi' il giro
 * dall'impostazione alla variabile e' una concatenazione e non una tabella di
 * traduzione da tenere allineata.
 */
export type ChiaveColore =
  | 'fondo'
  | 'fondo-2'
  | 'fondo-3'
  | 'bordo'
  | 'testo'
  | 'testo-2'
  | 'testo-3'
  | 'vivo'
  | 'vivo-2'
  | 'ok'
  | 'attenzione'
  | 'male'

/** Da quale dei tre punti di partenza si parte. */
export type PresetTema = 'pulse' | 'scuro' | 'chiaro'

/**
 * Il tema: un preset, e cio' che si e' cambiato a mano rispetto a lui.
 *
 * Si salvano gli **scostamenti** e non i dodici colori risolti, ed e' la
 * differenza che conta il giorno in cui si ritocca un preset: chi aveva
 * cambiato solo il blu si ritrova il preset nuovo con sopra il suo blu, invece
 * di una fotografia dei colori di due versioni fa che nessuno ha piu' modo di
 * riconoscere come vecchia.
 */
export interface Tema {
  preset: PresetTema
  /** Solo i colori toccati. Vuoto quando il preset e' intatto. */
  colori: Partial<Record<ChiaveColore, string>>
}

export const IMPOSTAZIONI_INIZIALI: Impostazioni = {
  server: SERVER_PREDEFINITO,
  token: null,
  nome: null,
  utenteRicordato: null,

  serverCollegati: [],
  serverAttivo: null,

  microfonoId: null,
  cameraId: null,
  altoparlanteId: null,

  microfonoNome: null,
  cameraNome: null,
  altoparlanteNome: null,

  volumeMicrofono: 1,
  volumeUscita: 1,
  sogliaMicrofono: 0,

  suoni: true,
  volumeSuoni: 0.6,
  volumePulsantiera: 0.8,

  riascolto: true,
  secondiRiascolto: 30,
  posizioneStriscia: 'sotto',

  modoAudio: 'voce',
  cancellazioneEco: 'auto',
  soppressioneRumore: 'auto',
  premiPerParlare: false,
  // Control sinistro: e' il tasto che usa mezzo mondo per questa cosa, sta
  // sotto al mignolo senza spostare la mano, e da solo non scrive niente.
  tastoPremiPerParlare: 'ControlLeft',
  codaPremiPerParlare: 250,
  presetSchermo: 'codice',
  presetCamera: 'alta',
  codecPreferito: 'auto',

  adattaAllaFinestra: false,
  audioSistema: 'condiviso',

  scorciatoiaMuto: 'CommandOrControl+Shift+M',
  scorciatoiaSordina: 'CommandOrControl+Shift+D',

  mostraStatistiche: true,
  cartelleSpazi: [],

  scalaTesto: 100,
  zoomInterfaccia: 100,
  densitaVisiva: 'normale',
  sottolineaLink: false,
  contrastoElevato: false,
  daltonismo: 'nessuno',
  saturazione: 100,
  gamma: 100,

  avvisiDiretti: true,
  microfonoAllIngresso: true,
  disattivaMediaCambioCanale: false,
  specchiaCamera: true,
  // La foto ferma resta quella di serie: il personaggio e' una cosa che si
  // sceglie, non una che ti trovi addosso al primo avvio.
  aspettoSenzaCamera: 'immagine',
  boccaStile: 'disegnata',
  atlanteBocca: null,
  // La curva di serie e' quella che c'era prima scritta come formula: il
  // volume al quadrato, per uno e mezzo. Chi non tocca niente non vede
  // cambiare niente.
  tremoreCorpo: [0, 0.1, 0.38, 0.84, 1.5],
  // E questa e' l'altra formula di prima messa in punti: `riposo + voce^2.5 *
  // (spalancato - riposo)`, letta a zero, un quarto, meta', tre quarti e voce
  // piena. Gli occhi restano socchiusi quasi fino in fondo e si aprono negli
  // ultimi due quinti, che e' esattamente quando si sta gridando.
  aperturaOcchi: [8.5, 8.75, 9.85, 12.15, 16],
  // Nessuna taratura di serie: si parte dalla media e si migliora dicendo
  // cinque vocali, quando e se se ne ha voglia.
  vociTarate: null,
  // Spenta: chi non fa dirette non deve accorgersi che esiste.
  browserSource: false,
  mostraAnteprimeLink: true,
  avvisiPersone: [],
  avvioAutomatico: false,
  colonneChiuse: false,
  spaziSilenziati: [],
  dispositivoMusica: null,
  tema: { preset: 'pulse', colori: {} },

  overlay: true,
  overlayAvatar: 'grande',
  overlayNomi: 'sempre',
  overlayUtenti: 'sempre',
  overlayMassimo: 8,
  overlayX: null,
  overlayY: null,

  lingua: ''
}

/**
 * Una faccia nell'overlay.
 *
 * Colore e iniziali arrivano gia' calcolati dalla finestra invece di essere
 * rifatti nel processo principale: la funzione che li ricava sta nel renderer
 * (`lib/avatar.ts`) ed e' la stessa che dipinge i riquadri della sala. Due
 * copie della stessa regola vorrebbero dire, prima o poi, la stessa persona di
 * due colori diversi nelle due finestre.
 */
export interface PersonaOverlay {
  /** L'identita' LiveKit, `u<id>`: unica, e stabile quanto la chiamata. */
  id: string
  nome: string
  /** La foto profilo come data URL, oppure nulla: restano le iniziali. */
  avatar: string | null
  colore: string
  iniziali: string
  /** Il microfono spento, o la sordina: nell'overlay diventano lo stesso segno. */
  muto: boolean
}

/** Quanto grandi le facce nell'overlay. */
export type DimensioneOverlay = 'piccolo' | 'medio' | 'grande'

/**
 * Quanti pixel misura una faccia, per ognuna delle tre.
 *
 * Qui e non in `main/overlay.ts`, che pure e' l'unico a disegnarle davvero: il
 * pannello delle impostazioni ne mostra l'anteprima, e un'anteprima che
 * sbaglia la misura e' un'anteprima che mente su cio' che si sta scegliendo.
 */
export const MISURE_OVERLAY: Record<DimensioneOverlay, number> = {
  piccolo: 28,
  medio: 36,
  grande: 48
}

/**
 * L'anello di chi parla, e quanto spazio si prende attorno alla faccia.
 *
 * Tutto in proporzione alla faccia, e non in pixel fissi: un anello da due
 * pixel attorno a una faccia da 48 e' un filo che non si vede, e lo stesso
 * anello attorno a una da 28 e' una fascia. Quello che deve restare uguale fra
 * le tre misure e' il **rapporto**, cioe' quanto l'anello pesa rispetto a cio'
 * che circonda.
 *
 * Sono due anelli concentrici e non uno. Il verde da solo, appoggiato a una
 * foto profilo, si perde: le foto sono scure sui bordi quasi sempre, e il
 * verde di sopra ci si appiattisce dentro. Lo stacco scuro fra la faccia e il
 * verde e' cio' che lo rende un anello invece che un contorno - lo separa da
 * quello che ha dentro e da quello che ha dietro, che di solito e' uno
 * schermo pieno di roba.
 *
 * Stanno **fuori** dalla faccia e non sopra: dentro avrebbero mangiato un
 * quinto della foto proprio nel momento in cui si guarda chi sta parlando. Lo
 * spazio per l'anello e' sempre riservato, anche quando nessuno parla, cosi'
 * la finestra non cambia misura a ogni sillaba.
 */
export function anelloOverlay(lato: number): {
  /** Lo stacco scuro attaccato alla faccia. */
  scuro: number
  /** Il verde, subito fuori. */
  verde: number
  /** Quanto sporgono in tutto: e' lo spazio da riservare attorno. */
  tutto: number
} {
  const scuro = Math.max(1, Math.round(lato * 0.055))
  const verde = Math.max(2, Math.round(lato * 0.1))
  return { scuro, verde, tutto: scuro + verde }
}

/** Quando si legge il nome accanto alla faccia. */
export type NomiOverlay = 'sempre' | 'parlando' | 'mai'

/** Chi compare: tutti, o solo chi sta parlando adesso. */
export type UtentiOverlay = 'sempre' | 'parlando'

/** I quattro lati a cui si puo' agganciare la striscia dei riquadri. */
export type PosizioneStriscia = 'sotto' | 'sopra' | 'sinistra' | 'destra'

/** Le scorciatoie globali riconosciute, tradotte in un nome che vuol dire qualcosa. */
export type Scorciatoia = 'muto' | 'sordina'

// -- Cio' che arriva dal piano di controllo -----------------------------------

export interface Utente {
  id: number
  /** Come ti vedono gli altri. Cambiabile, con accenti, spazi ed emoji. */
  nome: string
  /** Il nome con cui si entra: minuscolo, unico, senza spazi. */
  utente: string | null
  ruolo: 'ospite' | 'membro' | 'admin'
  /** La foto profilo come data URL. Nullo: si ripiega sulle iniziali. */
  avatar: string | null
  /** Lo stato scelto a mano. Sul proprio profilo puo essere `invisibile`; su quello altrui mai. */
  stato: StatoUtente
  /**
   * Quando lo stato scelto smette di valere, in millisecondi. Nullo: mai.
   *
   * E' la risposta al «non disturbare» rimasto addosso per due giorni. Scaduto,
   * il server rimette `online` da solo — anche se il server nel frattempo e'
   * stato spento, perche' la scadenza e' una data sul disco e non un timer in
   * memoria.
   *
   * Arriva solo sul proprio profilo: agli altri lo stato arriva gia' risolto, e
   * sapere per quanto ancora qualcuno sara' invisibile sarebbe esattamente cio'
   * che l'invisibilita' non deve dire.
   */
  statoFino?: number | null
  tipo?: 'umano' | 'bot'
}

export interface Sessione {
  id: number
  creato: number
  ultimoUso: number | null
  dispositivo: string | null
  /** Quella da cui stai guardando adesso: non si revoca per sbaglio. */
  questa: boolean
}

/**
 * L'indirizzo di posta del proprio account.
 *
 * `confermato` e' la sola cosa che conta davvero: separa un indirizzo scritto
 * da un indirizzo dimostrato, e solo il secondo serve a rientrare. `possibile`
 * dice se il server sa spedire — dove non sa, il pannello non offre niente
 * invece di offrire un pulsante che poi fallisce.
 */
/**
 * Cosa serve per disegnare il riquadro di un messaggio diretto.
 *
 * `avatar` e' la foto gia' ridotta a data URL, quella che il client ha in mano
 * per gli elenchi: la finestra del riquadro non fa richieste di rete, quindi o
 * arriva la foto o restano le iniziali.
 */
/**
 * Una cartella di spazi nella barra in cima.
 *
 * ## Perche' gli id e non gli spazi
 *
 * Dentro ci sono i **numeri** degli spazi e non gli spazi: l'elenco vero
 * arriva dal server a ogni collegamento, e una copia tenuta qui invecchierebbe
 * al primo spazio rinominato. Un numero che non corrisponde piu' a niente si
 * butta via disegnando la barra, e non c'e' niente da mantenere allineato.
 *
 * ## Perche' `aperta` sta qui dentro
 *
 * Perche' e' la cosa che si vuole ritrovare. Chi tiene aperta la cartella del
 * lavoro la tiene aperta anche domani mattina: chiuderla a ogni avvio vorrebbe
 * dire riaprirla a ogni avvio, e allora tanto varrebbe non averla.
 */
export interface CartellaSpazi {
  id: string
  /** Come si chiama. Vuoto: la barra la chiama «Cartella». */
  nome: string
  /** Il colore del fondo quando e' aperta, in esadecimale. */
  colore: string
  /** Gli spazi dentro, nell'ordine in cui si vedono. */
  spazi: number[]
  aperta: boolean
}

/**
 * Una griglia di bocche gia' disegnate, come quelle degli sprite dei giochi.
 *
 * ## Perche' una griglia e non tante immagini
 *
 * Perche' e' una cosa sola da scegliere, da salvare e da mostrare. Dieci file
 * separati vorrebbero dire dieci scelte nel selettore, dieci data URL nelle
 * impostazioni e dieci immagini da tenere allineate fra loro; una griglia e'
 * un'immagine, e la casella si ritaglia spostando l'immagine dentro a una
 * finestrella — la stessa tecnica degli atlas di Unity, e nel browser costa
 * due attributi.
 *
 * ## Cosa serve sapere di un'immagine per ritagliarla
 *
 * Quante colonne e quante righe. Nient'altro: le caselle si assumono tutte
 * della stessa misura, che e' come sono fatti gli atlanti, e le proporzioni
 * della singola casella si ricavano dividendo.
 */
export interface AtlanteBocca {
  /**
   * L'immagine intera, come data URL.
   *
   * Dentro alle impostazioni e non su disco: le impostazioni sono l'unica cosa
   * che segue l'applicazione ovunque — nell'app installata, nel browser e
   * nella finestra per OBS — e un percorso a un file lo capirebbe solo la
   * prima. Viene rimpicciolita all'importazione: vedi `lib/atlante.ts`.
   */
  immagine: string
  colonne: number
  righe: number
  /**
   * Quale casella per quale suono: `{ a: 3, i: 7, zitto: 9 }`.
   *
   * Le chiavi sono quelle della tabella dei suoni piu' `zitto`, e le caselle
   * si contano da zero, per righe. Cio' che manca ricade su `zitto`: un
   * atlante assegnato a meta' fa una bocca chiusa dove non e' stato deciso
   * niente, che si vede ed e' cio' che serve per accorgersene.
   */
  celle: Record<string, number>
}

export interface AvvisoDiretto {
  nome: string
  testo: string
  avatar?: string | null
  /** Su quale conversazione portare, premendolo. */
  conversazione?: number | null
}

export interface StatoEmail {
  indirizzo: string | null
  confermato: boolean
  possibile: boolean
  validoMinuti?: number
  /** Il catalogo degli avvisi, mandato dal server: il pannello lo disegna da sé. */
  avvisi?: { chiave: string; nome: string; sotto: string }[]
  /** Quali sono accesi. Di serie nessuno. */
  scelte?: Record<string, boolean>
}

export interface Presente {
  identita: string
  nome: string
  entrato: number | null
  schermi: number
  camera: boolean
  microfono: boolean
}

export interface Categoria {
  id: number
  spazio: number
  nome: string
  posizione: number
}

/** Un ruolo dentro a uno spazio. Non vale un centimetro fuori da li'. */
export interface Ruolo {
  id: number
  spazio: number
  nome: string
  /** #rrggbb, oppure niente: e' solo il pallino accanto al nome. */
  colore: string | null
  permessi: Permesso[]
  /** Piu' alto vince quando due override si contraddicono. */
  priorita: number
  /** I tre predefiniti non si cancellano. */
  tipo: 'admin' | 'master' | 'base' | 'custom'
  /** Chi ce l'ha. Nullo per il ruolo base, che ce l'hanno tutti. */
  membri?: number[] | null
}

/** Un'eccezione ai permessi, su una categoria o su un canale. */
export interface Override {
  id: number
  ambito: 'categoria' | 'canale'
  bersaglio: number
  tipo: 'ruolo' | 'utente'
  soggetto: number
  consenti: Permesso[]
  nega: Permesso[]
}

/** Le preferenze di uno spazio: cose che si accendono, non permessi. */
export interface ImpostazioniSpazio {
  invitiAperti: boolean
  invitiGiorni: number
  invitiUsoSingolo: boolean
  eventiAperti: boolean
  notifichePredefinite: 'tutto' | 'menzioni' | 'niente'
  apertoATutti: boolean
}

/** Un codice che fa entrare in uno spazio. Il codice vero si vede una volta sola. */
export interface InvitoSpazio {
  id: number
  spazio: number
  creatoDa: number | null
  nomeCreatore?: string | null
  creato: number
  scade: number
  usi: number
  /** Zero: senza limite. */
  usiMax: number
  ruolo: number | null
  nomeRuolo?: string | null
}

/** Qualcosa che succedera'. */
export interface EventoSpazio {
  id: number
  spazio: number
  canale: number | null
  titolo: string
  descrizione: string
  /** Secondi epoch: il fuso e' di chi guarda. */
  inizio: number
  fine: number | null
  creatoDa: number | null
  creato: number
  stato: 'programmato' | 'annullato'
  partecipanti: { utente: number; stato: string; nome: string; avatar: string | null }[]
}

/**
 * Lo stato scelto a mano.
 *
 * `offline` non si sceglie: e cio che gli altri vedono al posto di
 * `invisibile`, ed e il motivo per cui invisibile funziona — dal server esce
 * gia tradotto, quindi nemmeno un client modificato saprebbe distinguerlo da
 * chi ha davvero chiuso l applicazione.
 */
export type StatoUtente = 'online' | 'inattivo' | 'occupato' | 'invisibile' | 'offline'

export interface Canale {
  id: number
  chiave: string
  nome: string
  /** Un'emoji davanti al nome, per riconoscerlo a colpo d'occhio. */
  icona: string | null
  tipo: 'testo' | 'voce'
  argomento: string
  categoria: number | null
  posizione: number
  /** Solo per i vocali: parlano gli admin, gli altri guardano. */
  soloAscolto: boolean
  /**
   * Lo vedono solo gli invitati.
   *
   * Chi non e' iscritto non riceve questo canale nell'elenco, non ci entra
   * chiedendolo per id, e non lo incontra nemmeno cercando fra i messaggi: per
   * lui non esiste. Gli admin dello spazio lo vedono comunque — hanno il
   * database sotto mano, e fingere il contrario sarebbe una recita.
   */
  privato: boolean
  /** Istanti Unix in secondi; `scade` nullo indica un canale permanente. */
  creato: number
  creatoDa: number | null
  scade: number | null
  /** Tempo residuo calcolato dall'orologio del server al caricamento. */
  restanoMs: number | null
  /** Solo per quelli di testo. */
  nonLetti: number
  /**
   * L'ultimo messaggio segnato come letto qui dentro. Zero: mai aperto.
   *
   * Serve alla riga che dice dove ci si era fermati. Non si puo' ricavare da
   * `nonLetti`: quel numero dice quanti sono, non da quale cominciano, e
   * contarli all'indietro darebbe la risposta sbagliata appena qualcuno
   * cancella un messaggio in mezzo.
   */
  ultimoLetto?: number
  /** Solo per i vocali: chi c'e' dentro adesso. */
  presenti: Presente[]
  /**
   * Cosa posso fare qui dentro, gia' risolto dal server.
   *
   * Solo i permessi che cambiano da canale a canale. Serve a disegnare: a dire
   * di no e' comunque il server, che rifa' lo stesso calcolo a ogni richiesta.
   */
  permessiMiei?: Permesso[]
}

export interface Spazio {
  id: number
  chiave: string
  nome: string
  icona: string | null
  descrizione: string
  regole: string
  /** Chi non lo ferma nessun permesso. Puo' mancare sugli spazi piu' vecchi. */
  proprietario: number | null
  impostazioni: ImpostazioniSpazio
  /**
   * Il proprio ruolo qui dentro, in due parole.
   *
   * Resta perche' meta' dell'interfaccia chiede solo "sono admin?". La verita'
   * fine sta in `permessiMiei`, e questo campo ne e' il riassunto: vale 'admin'
   * per chi ha manageServer.
   */
  ruoloMio: 'membro' | 'admin'
  permessiMiei: Permesso[]
  categorie: Categoria[]
  canali: Canale[]
}

/**
 * Un suono della pulsantiera, cioe' un pulsante che sentono tutti.
 *
 * Vive sullo spazio e non sul canale: e' un pezzo di cultura del posto, e
 * cambiare stanza non deve farlo sparire. I byte non sono qui — si scaricano
 * dalla rotta del suono, una volta sola, e restano in memoria finche' l'app e'
 * aperta.
 */
export interface SuonoSpazio {
  id: number
  nome: string
  /** L'emoji sul pulsante, se chi l'ha caricato ne ha scelta una. */
  emoji: string | null
  durataMs: number
  creato: number
  creatoDa: number | null
  /** Il nome di chi l'ha messo, per il titolo del pulsante. */
  autore: string | null
}

/** Quanti suoni ci stanno ancora, e quanto grossi. Li detta il server. */
export interface LimitiSuoni {
  perSpazio: number
  perPersona: number
  dimensioneMax: number
  secondiMax: number
  /** Quanti ne ha caricati chi sta guardando. */
  miei: number
  /**
   * Se chi sta guardando puo' aggiungere, rinominare e togliere.
   *
   * Lo dice il server e non lo si deduce dal ruolo: la regola sta in
   * `TALK_SUONI_CHI_CARICA`, e un client che se la ricalcolasse mostrerebbe un
   * pulsante che poi si prende un 403 — o, peggio, lo nasconderebbe a chi il
   * diritto ce l'ha.
   */
  puoCaricare?: boolean
  /** Vero quando la pulsantiera la compone chi amministra il server. */
  soloAdmin?: boolean
}

/** Una persona come compare negli elenchi: amici, iscritti, membri. */
export interface Profilo {
  id: number
  nome: string
  utente: string | null
  avatar: string | null
}

/**
 * Le tre liste degli amici.
 *
 * Essere amici qui non apre nessuna porta: non da' accesso a uno spazio ne' a
 * un canale. Serve ad avere sottomano le persone che si invitano piu' spesso,
 * e a sapere chi c'e'. Un permesso ereditato dall'amicizia sarebbe un permesso
 * che nessuno ha mai concesso davvero.
 */
export interface Amicizie {
  amici: Profilo[]
  /** Chi ha chiesto a te: aspettano una risposta. */
  ricevute: Profilo[]
  /** A chi hai chiesto tu. */
  inviate: Profilo[]
}

/** Una conversazione a due, come compare nell'elenco. */
export interface Conversazione {
  id: number
  /** Il canale che la contiene: e' da li' che passano i messaggi. */
  canale: number
  creato: number
  con: Profilo & { stato: StatoUtente }
  ultimo: {
    id: number
    autore: number
    testo: string
    istante: number
    eliminato: boolean
  } | null
  nonLetti: number
}

/** Una chiamata fra due persone: prima squilla, poi c'e', poi non c'e' piu'. */
export interface Chiamata {
  conversazione: number
  /** Il nome della stanza sulla SFU. */
  stanza: string
  da: number
  a: number
  stato: 'squilla' | 'in corso' | 'chiusa' | 'rifiutata' | 'persa'
  iniziata: number
  risposta: number | null
}

/** Una voce della coda condivisa. */
export interface VoceCoda {
  id: number
  sessione: number
  /** L'id del video di YouTube, o l'URI di Spotify. */
  riferimento: string
  titolo: string
  durata: number | null
  meta: Record<string, unknown> | null
  aggiuntoDa: number | null
  nomeAggiunto?: string | null
  posizione: number
  suonato: boolean
  aggiunto: number
}

/**
 * Lo stato di una sessione condivisa.
 *
 * `aggiornato` e `posizioneMs` vanno letti insieme: la posizione vera adesso e'
 * la seconda piu' il tempo passato dalla prima, e solo se sta suonando. E'
 * l'unico modo perche' due computer con orologi diversi arrivino allo stesso
 * secondo.
 */
export interface StatoMedia {
  riferimento?: string
  titolo?: string
  durataMs?: number
  posizioneMs?: number
  inRiproduzione?: boolean
  velocita?: number
  /** Millisecondi dell'orologio del SERVER, non del proprio. */
  aggiornato?: number
  vocePosizione?: number
}

export interface SessioneMedia {
  id: number
  canale: number
  tipo: 'youtube' | 'musica'
  provider: string | null
  host: number | null
  stato: StatoMedia
  /** Dove sarebbe adesso, calcolata dal server nell'istante della risposta. */
  posizioneAttesa: number
  coda: VoceCoda[]
  aggiornato: number
}

/** Un servizio di musica che questo server sa usare. */
export interface ProviderMusica {
  nome: string
  etichetta: string
  configurato: boolean
  limiti: Record<string, string> | null
  /**
   * Chi suona: questo computer, o un servizio dall'altra parte.
   *
   * Con Spotify si comanda il player che quella persona ha gia' aperto, e qui
   * dentro non passa un byte di musica. Con la biblioteca del server suona un
   * `<audio>` in questa finestra, con lo stesso orologio di GuardaInsieme.
   * Cambia tutto cio' che il pannello fa dopo, quindi arriva dal server invece
   * di essere un elenco di nomi noti scritto qui — che e' il modo in cui il
   * terzo provider diventa una caccia al tesoro.
   */
  riproduzioneLocale: boolean
  /** Se c'e' un account personale da collegare prima di poter ascoltare. */
  richiedeCollegamento: boolean
}

/** Lo stato della biblioteca del server: quanto c'e', e se sta rileggendo. */
export interface StatoBiblioteca {
  brani: number
  durataMs: number
  inCorso: boolean
  ultima: number | null
  trovati: number
  errore: string | null
  cartella: string | null
}

/** Il permesso di scaricare un brano: vale per quello, per due ore. */
export interface BigliettoBrano {
  chiave: string
  durataMs: number | null
  titolo: string
  artista: string
  haCopertina: boolean
}

export interface CollegamentoProvider {
  provider: string
  identita: string | null
  nome: string | null
  /** 'premium' oppure 'free': i comandi funzionano solo col primo. */
  prodotto: string | null
  collegato: number
  ambiti: string[]
}

/** Un brano trovato cercando su un provider. */
export interface BranoTrovato {
  riferimento: string
  titolo: string
  artista: string
  album: string
  durata: number | null
  copertina: string | null
}

export interface Allegato {
  id: number
  nome: string
  tipo: string
  dimensione: number
  larghezza: number | null
  altezza: number | null
}

export interface Reazione {
  emoji: string
  /** Chi l'ha messa: serve a sapere se ci sei anche tu. */
  utenti: number[]
}

export interface Messaggio {
  id: number
  canale: number
  autore: number
  testo: string
  istante: number
  modificato: number | null
  /** L'id del messaggio citato, se questa e' una risposta. */
  rispondeA: number | null
  /** Il posto resta, il contenuto no: cosi' le risposte che lo citano reggono. */
  eliminato: boolean
  /**
   * Quando e' stato fissato in cima al canale. Zero: non e' fissato.
   *
   * Un istante e non un si'/no: e' anche l'ordine con cui i fissati si
   * elencano, i piu' recenti per primi, che e' l'ordine in cui li si cerca.
   */
  fissato: number
  allegati: Allegato[]
  reazioni: Reazione[]
  origine: 'umano' | 'ai' | 'ai-immagine'
  provider: string | null
  modello: string | null
  /**
   * Chi ha chiesto il messaggio, quando a scriverlo e' stato un bot.
   *
   * Vale solo per le risposte dell'AI: il bot non fa login, e senza questo
   * la sua riga non la potrebbe togliere piu' nessuno.
   */
  richiestoDa: number | null
  autoreTipo: 'umano' | 'bot'
  autoreNome: string | null
  autoreAvatar: string | null
}

/**
 * Cosa arriva sul flusso degli eventi.
 *
 * Un'unione discriminata e non un `{ tipo: string; dati: unknown }`: cosi' chi
 * la legge, dopo aver controllato `tipo`, ha gia' i campi giusti sotto mano e
 * il compilatore si accorge di un campo dimenticato. Aggiungerne uno nuovo
 * senza gestirlo da' un errore dove serve, invece che silenzio a tempo di
 * esecuzione.
 *
 * I messaggi di una conversazione diretta arrivano con `diretto` e
 * `conversazione` valorizzati: e' lo stesso evento, perche' sotto e' lo stesso
 * canale.
 */
/**
 * Le due spunte di una conversazione diretta, dal punto di vista di chi guarda.
 *
 * Sono gli id dei messaggi fin dove l'altra persona e' arrivata: `consegnato` e'
 * fin dove il messaggio le e' stato recapitato, `letto` fin dove ha aperto la
 * conversazione. Zero vuol dire "non ancora".
 *
 * Solo per i diretti: in un canale con quaranta persone "gli e' arrivato" non
 * e' una domanda con una risposta sola.
 */
export interface Ricevute {
  consegnato: number
  letto: number
}

export type Evento =
  | { tipo: 'spazi' }
  | { tipo: 'amici' }
  | { tipo: 'diretti' }
  | { tipo: 'ruoli'; spazio: number }
  | { tipo: 'eventi'; spazio: number }
  | { tipo: 'autowriter'; spazio: number; canale: number }
  | { tipo: 'presenza'; spazio: number }
  /**
   * Le restrizioni vocali di qualcuno, in un canale, sono cambiate.
   *
   * Arriva solo agli interessati: al bersaglio, che deve vedere scritto cosa
   * non puo' fare e da parte di chi, e a chi sta nella stanza, perche' e' li'
   * che si legge lo stato degli altri. A nessun altro — chi sta leggendo una
   * chat da un'altra parte non ha motivo di sapere chi e' stato zittito.
   */
  | {
      tipo: 'restrizioni'
      canale: number
      utente: number
      restrizioni: Restrizione[]
    }
  /**
   * Qualcuno e' comparso, sparito, si e' fermato o si e' messo a non
   * disturbare. Da non confondere con `presenza`, che riguarda chi sta dentro
   * a un canale vocale di *quello* spazio: questo riguarda la persona, ovunque
   * sia, e lo stato e' gia' quello che si puo' mostrare — `invisibile` esce
   * come `offline` e non arriva mai fin qui.
   */
  | { tipo: 'stato-utente'; utente: number; stato: StatoUtente }
  /**
   * Qualcuno sta scrivendo in un canale, adesso.
   *
   * Non ha un evento gemello che dice «ha smesso», ed e' voluto: quello non
   * arriverebbe mai quando serve davvero — chi chiude il portatile a meta'
   * frase non manda niente. Chi lo riceve lo tiene per qualche secondo e poi
   * lo lascia scadere da solo, che e' l'unico modo di non restare con scritto
   * «sta scrivendo» sotto a una conversazione ferma da un'ora.
   */
  | {
      tipo: 'scrive'
      spazio: number
      conversazione?: number | null
      diretto?: boolean
      canale: number
      utente: number
      nome: string
    }
  /**
   * Un messaggio e' stato fissato o liberato.
   *
   * Porta il messaggio intero e non solo il suo id: chi ha la chat aperta deve
   * poter aggiornare la spilla senza chiedere niente, e chi ha aperto l'elenco
   * dei fissati deve poterlo rifare senza una seconda richiesta.
   */
  | {
      tipo: 'messaggio-fissato'
      spazio: number
      conversazione?: number | null
      diretto?: boolean
      canale: number
      messaggio: Messaggio
    }
  | {
      tipo: 'ricevute'
      spazio: number
      canale: number
      conversazione?: number | null
      diretto?: boolean
      ricevute: Ricevute
    }
  /**
   * "Fin qui l'ho letto io", detto dal server a chi ha letto.
   *
   * Va soltanto alle sessioni di quella persona, e serve a spegnere il numero
   * blu. Prima non esisteva: la lettura si scriveva nel database e nessuno
   * avvisava l'elenco dei canali, che restava fermo al conteggio dell'ultima
   * `GET /api/spazi` — cioe' il pallino si accendeva da solo e si spegneva
   * soltanto ricaricando per un altro motivo.
   *
   * Va a tutte le sessioni e non solo a quella che ha chiesto: letto sul
   * telefono vuol dire letto anche sul computer, che e' la sola cosa che
   * "letto" possa ragionevolmente voler dire.
   */
  | {
      tipo: 'letto'
      spazio: number
      canale: number
      /** L'id dell'ultimo messaggio considerato letto. */
      fino: number
      diretto?: boolean
      conversazione?: number | null
    }
  /** Tutto letto in uno spazio intero: la voce "segna come gia' letto". */
  | { tipo: 'letto-spazio'; spazio: number }
  | {
      tipo: 'messaggio'
      spazio: number
      canale: number
      messaggio: Messaggio
      diretto?: boolean
      conversazione?: number | null
    }
  | {
      tipo: 'messaggio-modificato'
      spazio: number
      canale: number
      messaggio: Messaggio
      diretto?: boolean
      conversazione?: number | null
    }
  | {
      tipo: 'messaggio-eliminato'
      spazio: number
      canale: number
      id: number
      diretto?: boolean
      conversazione?: number | null
    }
  | {
      tipo: 'reazioni'
      spazio: number
      canale: number
      messaggio: number
      reazioni: Reazione[]
      diretto?: boolean
      conversazione?: number | null
    }
  | { tipo: 'chiamata-arriva'; conversazione: number; chiamata: Chiamata }
  | { tipo: 'chiamata-risposta'; conversazione: number; chiamata: Chiamata }
  | {
      tipo: 'chiamata-finita'
      conversazione: number
      chiamata: Chiamata
      motivo: 'chiusa' | 'rifiutata' | 'persa'
      chiusaDa?: number
    }
  | {
      tipo: 'media'
      canale: number
      sessione: SessioneMedia | null
      /** L'orologio del server nell'istante in cui l'evento e' partito. */
      adesso: number
      evento?: string
      chiusa?: number
      da?: number
    }

export interface Permessi {
  puoTrasmettere: boolean
  puoAscoltare: boolean
  puoScrivere: boolean
  /** Schermo, camera e sessioni da guardare insieme. */
  puoCondividere?: boolean
  /** Caccia dalla stanza, spegne le camere, toglie le condivisioni. */
  moderatore: boolean
  /** Muto forzato del microfono altrui. */
  puoZittire?: boolean
  /** Muto forzato delle cuffie altrui: gli impedisce anche di sentire. */
  puoAssordare?: boolean
}

/**
 * Cosa non si puo' fare in questo canale, per decisione di qualcun altro.
 *
 * Quattro generi e non uno di piu'. Manca — e manca apposta — "accendi la
 * telecamera": spegnere quella di un altro e' moderazione, accenderla sarebbe
 * un'altra cosa, e non esiste nessun permesso che la conceda a nessuno.
 */
export type GenereRestrizione = 'camera' | 'condivisione' | 'microfono' | 'cuffie'

export interface Restrizione {
  genere: GenereRestrizione
  /** Quando e' stata imposta, in secondi epoch. */
  istante: number
  /** L'evento sotto la cui autorita' e' stata imposta: alla sua fine decade. */
  evento: number | null
  /** Chi l'ha imposta. Nullo se quell'account non c'e' piu'. */
  da: { id: number; nome: string | null } | null
}

/**
 * A quali condizioni si puo' registrare, su questo server.
 *
 *   libera            chiunque, e chi non acconsente resta fuori dall'audio
 *   consenso-di-tutti non parte finche' qualcuno non ha risposto, e si ferma
 *                     da sola se entra chi non ha detto di si'
 *   vietata           il pulsante non c'e'
 */
export type RegolaRegistrazione = 'libera' | 'consenso-di-tutti' | 'vietata'

export interface Ingresso {
  gettone: string
  sfuUrl: string
  /**
   * La regola sulle registrazioni, decisa da chi amministra il server.
   *
   * Arriva con il gettone e non da una rotta a parte: e' una cosa della stanza
   * in cui si sta entrando, e il pulsante deve saperla prima di esistere.
   * Assente sui server piu' vecchi di questa funzione, e li' vale `libera` -
   * cioe' quello che facevano.
   */
  registrazione?: RegolaRegistrazione
  canale: { id: number; nome: string; spazio: number; soloAscolto: boolean }
  /**
   * Presente solo per le chiamate fra due persone.
   *
   * Il resto dell'ingresso e' identico a quello di un canale vocale, ed e'
   * voluto: la sessione RTC non deve sapere se sta parlando in un canale o al
   * telefono. Cambia solo cosa ci si disegna intorno.
   */
  diretta?: { conversazione: number; con: number }
  permessi: Permessi
  /**
   * Le proprie restrizioni in questo canale, gia' pronte all'ingresso.
   *
   * Arrivano insieme al gettone e non con un secondo giro di rete: chi entra
   * con il microfono bloccato deve vederlo scritto subito, non scoprirlo
   * premendo un pulsante che non risponde.
   */
  restrizioni?: Restrizione[]
  limiti: Limiti
}
