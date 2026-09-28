import {
  BOCCA_ZITTA,
  SUONI_DI_SERIE,
  boccaDaRapporti,
  distanze,
  tabella,
  type Bocca,
  type SuonoBocca
} from './bocche'
import { DB_MINIMO, DB_MASSIMO, configuraAnalizzatoreVoce, profiloDaSpettro } from './spettroVoce'

/**
 * Chi sta parlando, misurato qui invece che chiesto alla SFU.
 *
 * LiveKit lo sa gia' — `ActiveSpeakersChanged` — ma lo calcola sul server con
 * una finestra di 400 ms smorzata su due intervalli: fra il momento in cui
 * qualcuno apre bocca e il bordo verde passa quasi un secondo, piu' il viaggio
 * di rete. Su una conversazione a battute rapide quel ritardo si vede: il
 * bordo si accende su chi ha appena finito di parlare.
 *
 * Le tracce audio pero' arrivano qui gia' decodificate. Misurarle sul posto
 * costa un analizzatore per persona — niente, per venti persone — e toglie di
 * mezzo sia la finestra del server sia il viaggio di ritorno.
 *
 * Restano due accorgimenti che non sono opzionali:
 *
 *  - una **soglia**, altrimenti il respiro e la ventola accendono tutti;
 *  - un **tempo di rilascio**, altrimenti il bordo lampeggia fra una sillaba e
 *    l'altra, che e' peggio di un bordo lento.
 */

/**
 * Sopra questo valore efficace si considera voce. Circa -36 dBFS.
 *
 * Il bordo voce usa questa soglia; le labbra accettano anche consonanti più deboli.
 */
export const SOGLIA_VOCE = 0.015
/** Le fricative deboli devono poter muovere le labbra senza accendere il bordo voce. */
export const SOGLIA_BOCCA = 0.004
const SOGLIA = SOGLIA_VOCE

/**
 * Quanto tenere acceso dopo l'ultimo suono sopra soglia.
 *
 * Le pause fra le parole stanno sotto i 200 ms; sotto quel tempo il bordo
 * sfarfalla a ogni sillaba.
 */
const RILASCIO_MS = 350

/**
 * Ogni quanto guardare i livelli.
 *
 * Quaranta volte al secondo. Venti bastavano al bordo verde — l'unica cosa che
 * c'era, quando questo numero e' stato scelto — ma non bastano a una bocca:
 * fra due misure passavano cinquanta millisecondi in cui non poteva succedere
 * niente, e quel tempo morto arriva **prima** dello smorzamento, quindi si
 * somma a tutto il resto e non c'e' costante che lo possa recuperare. Sulla
 * propria faccia se ne pagavano due di fila, perche' anche la catena del
 * microfono ha un battito suo (vedi `pubblica.ts`, dove e' sceso insieme a
 * questo).
 *
 * Il costo e' il doppio di quello di prima: due passate su cinquecento
 * campioni per ogni persona in stanza, ogni venticinque millisecondi. Su venti
 * persone sono quattrocentomila operazioni al secondo, che e' meno di quanto
 * costa disegnare un fotogramma.
 */
const PASSO_MS = 25

/**
 * Le due bande che dicono che forma hanno le labbra, in hertz.
 *
 * Non e' magia, e' la fisica delle vocali. Il tratto vocale e' un tubo che
 * risuona, e le sue prime due risonanze — le **formanti** — bastano a
 * distinguere una vocale da un'altra. La prima segue quanto e' aperta la
 * mandibola; la **seconda** segue dove sta la lingua e quanto sono larghe le
 * labbra, ed e' quella che serve qui.
 *
 * In italiano, a spanne e su una voce maschile:
 *
 *   i   F2 attorno a 2300 Hz   labbra larghe, bocca a fessura
 *   e   F2 attorno a 2100 Hz   larghe
 *   a   F2 attorno a 1350 Hz   aperta, nel mezzo
 *   o   F2 attorno a  900 Hz   arrotondate
 *   u   F2 attorno a  800 Hz   arrotondate e strette
 *
 * Quindi: quanta energia c'e' **in alto** rispetto a quella in basso. Tanta
 * vuol dire labbra larghe, poca vuol dire labbra tonde. Due somme di bande,
 * niente inseguimento di picchi — le formanti vere si trovano con l'analisi
 * cepstrale o con la predizione lineare, e per decidere se disegnare una fessura
 * o una O sarebbe come pesare la posta con una bilancia analitica.
 */
const BANDA_TONDA = [250, 900]
const BANDA_LARGA = [1600, 3200]

/**
 * Le tre bande che dicono se sta uscendo una vocale o una consonante.
 *
 * Sempre fisica, e sempre a spanne. Una vocale e' una **risonanza**: l'energia
 * sta dove stanno le formanti, cioe' in mezzo. Le consonanti che si vedono in
 * faccia stanno invece agli estremi:
 *
 *   grave   150-300 Hz   il mormorio di una «m» o di una «n»: le labbra sono
 *                        chiuse e passa solo il naso;
 *   oltre   600-4000 Hz  dove **ogni** vocale ha almeno una formante: la «u»
 *                        la sua F2 a 800, la «i» la sua a 2300, la «a» tutt'e
 *                        due. Una nasale li' non ha niente, perche' il naso ci
 *                        mette un antiformante;
 *   media   400-3000 Hz  le vocali in generale;
 *   acuta   4-10 kHz     i sibilanti — «s», «z», «sc» — fruscio puro.
 *
 * ## Due prove separate, e non un rapporto solo
 *
 * Prima era un numero solo: quanta energia sta in mezzo rispetto al totale.
 * Sembrava elegante e sbagliava sulla «u». La prima formante della «u» sta a
 * 320 e la vecchia banda grave arrivava a 350: la «u» ci finiva dentro e si
 * dichiarava consonante con la propria voce, esattamente come faceva sull'asse
 * della mandibola. Con un rapporto solo non c'era modo di distinguerla — «u» e
 * «m» hanno tutte e due parecchia energia in basso.
 *
 * Sibilante e nasale sono due cose diverse e vanno chieste separatamente:
 *
 *   sibilante   tanta roba sopra i 4 kHz rispetto alle vocali. La «u» li' non
 *               ha niente, quindi non puo' sbagliare;
 *   nasale      tanta roba nel mormorio **e niente sopra**. Ed e' la seconda
 *               meta' che salva le vocali: ognuna ha una formante fra 600 e
 *               4000, e da li' in poi non puo' piu' passare per una «m».
 *
 * La banda di sopra e' larga apposta. Stretta attorno alla F2 delle vocali
 * posteriori salvava la «u» e condannava la «i», che ha la F1 a 270 — dentro
 * al mormorio — e la F2 a 2300, fuori. Il difetto si sarebbe solo spostato di
 * una vocale, che e' il modo in cui questo genere di correzioni gira in tondo.
 *
 * La chiusura e' la maggiore delle due: basta una delle due per chiudere la
 * bocca, e sono due modi diversi di chiuderla.
 *
 * ## Cosa si riconosce, e cosa no
 *
 * Sibilanti e nasali si', perche' **durano**: un centesimo di secondo di «s»
 * non esiste, sono cinquanta millisecondi buoni, e a venticinque per finestra
 * ci cascano dentro due o tre volte. Le occlusive — «t», «k», «p» — no: sono
 * uno scoppio da dieci millisecondi, e a questa finestra passano in mezzo
 * quasi sempre.
 *
 * Non e' una mancanza da recuperare. Sono le stesse quattro o cinque posizioni
 * che usa qualsiasi sincronizzazione labiale fatta a mano, e sono quelle che a
 * quaranta pixel si distinguono: chiusa, fessura, tonda, larga, aperta. Le
 * altre venti sarebbero una precisione che nessuno vede.
 */
const BANDA_GRAVE = [150, 300]
const BANDA_OLTRE = [600, 4000]
const BANDA_MEDIA = [400, 3000]
const BANDA_ACUTA = [4000, 10000]

/**
 * Da quanto e' vocalico lo spettro a quanto e' chiusa la bocca, da 0 a 1.
 *
 * Zero e' una vocale piena, uno e' una consonante che chiude. In mezzo c'e'
 * tutto il passaggio, e il passaggio serve: una «s» non comincia di colpo, e
 * una bocca che scatta fra due posizioni si legge come un difetto di disegno.
 *
 * Il verso e' cambiato insieme alla misura: adesso il numero grezzo **sale**
 * con la consonante invece di scendere, perche' e' il massimo di due prove che
 * dicono tutt'e due «non e' una vocale».
 */

/**
 * Le due bande della **prima** formante, che dicono quanto e' aperta la bocca.
 *
 * Ci mancava un asse, e si vedeva sulla «u». Le vocali stanno su un piano, non
 * su una retta: la seconda formante dice se le labbra sono larghe o tonde, la
 * **prima** dice se la mandibola e' aperta o chiusa. Con la sola seconda, «u»
 * e «a» finiscono nello stesso punto — tutte e due hanno poca energia in alto —
 * e la «u» si ritrovava addosso la bocca della «a»: grande, e che scende verso
 * il mento. Ma una «u» si fa a mandibola quasi chiusa, con le labbra sporte:
 * e' un buchino piccolo e **alto**, non una voragine.
 *
 * F1, a spanne e su voce maschile: i 270, u 320, e 400, o 500, a 700. Quindi
 * una banda sotto e una sopra, e il rapporto fra le due dice dov'e' la
 * mandibola.
 *
 *   apertura 0   mandibola chiusa   «i», «u»   bocca piccola
 *   apertura 1   mandibola aperta   «a»        bocca grande
 *
 * Insieme all'altro asse fanno il piano intero: «u» piccola e tonda, «i»
 * piccola e larga, «a» grande, «o» a meta'.
 *
 * ## Perche' la banda alta e' cosi' stretta
 *
 * Era 550-950, e la «u» non veniva mai riconosciuta. Il motivo non e' la prima
 * formante — quella della «u» sta a 320, ben dentro alla banda bassa — ma la
 * **seconda**, che nella «u» sta a 800: cioe' dentro alla banda che dovrebbe
 * dire «mandibola calata». La «u» si dichiarava aperta da sola, con la sua
 * stessa voce, e finiva a fare la bocca della «a».
 *
 * Adesso la banda alta si ferma a 780 e comincia a 580: sta stretta attorno
 * alla F1 della «a» (700) e lascia fuori la F2 della «u» (800). Sono cento
 * hertz di margine, che e' poco — ma le due cose *stanno* a cento hertz l'una
 * dall'altra, e non c'e' banda che possa separarle meglio di cosi'.
 *
 * La banda bassa scende a 430 per la stessa ragione: non deve arrivare a
 * toccare quella alta, o le due misurerebbero in parte la stessa energia e il
 * rapporto si appiattirebbe verso la meta'.
 */
const BANDA_F1_BASSA = [200, 430]
const BANDA_F1_ALTA = [580, 780]

/**
 * Da quanto pesa la parte alta di F1 a quanto e' aperta la bocca.
 *
 * Sotto un quarto e' una vocale chiusa, sopra sei decimi e' una «a» piena.
 */

/**
 * Da quanto e' squilibrato lo spettro a che forma ha la bocca, da 0 a 1.
 *
 * Zero e' «u», uno e' «i», e in mezzo c'e' la «a». I due estremi della
 * mappatura non escono da un conto ma da come sono fatte le vocali: sotto lo
 * 0,08 di rapporto non c'e' praticamente energia in alto — e' una vocale
 * posteriore — e sopra lo 0,45 ce n'e' tanta quanta ne fa solo una vocale
 * anteriore.
 *
 * I pesi sono al quadrato perche' `getByteFrequencyData` torna decibel
 * schiacciati in un byte: elevandoli si riapre un po' la distanza fra una
 * banda piena e una quasi vuota, che altrimenti differirebbero di un niente.
 */

/**
 * Riporta un valore fra due estremi dentro allo 0-1, in un verso o nell'altro.
 *
 * I due estremi possono arrivare da una taratura, quindi possono anche essere
 * uguali — succede se qualcuno tara dicendo due volte lo stesso suono. In quel
 * caso non c'e' nessuna scala su cui mettere il valore, e mezzo e' la risposta
 * onesta: la posizione di mezzo, che non dice niente invece di dire una cosa a
 * caso.
 */
/**
 * Quanto in basso si guarda, sotto alla punta dello spettro di questo istante.
 *
 * ## Il difetto che c'era, e perche' rendeva inutile la taratura
 *
 * La soglia era **fissa**: si toglieva 96 dal byte e si buttava il resto come
 * fondo. Sembra prudente. Su una scala di decibel e' invece il modo di
 * misurare il volume credendo di misurare il timbro.
 *
 * A voce bassa solo le punte delle formanti superano una soglia fissa, quindi
 * la somma la fa una banda stretta. A voce alta la supera quasi tutto lo
 * spettro, e vince la banda piu' larga. Il rapporto fra due bande cambia
 * quindi **col volume**, a parita' di suono. Misurato: dicendo la stessa «a»,
 * il rapporto `forma` andava da 0,063 a voce bassa a 0,528 a voce alta —
 * l'intera escursione dell'asse, dalla «u» alla «e». La sibilanza di una
 * vocale qualunque arrivava a 0,56, quanto una «f».
 *
 * Vuol dire che si tarava tenendo il suono forte e fermo — e' quello che la
 * pagina chiede — e poi si parlava a voce normale, dove **ogni** impronta era
 * finita altrove. Non riconosceva niente, e non poteva.
 *
 * ## Cosa fa adesso
 *
 * La soglia insegue la punta del fotogramma invece di stare ferma. Alzando la
 * voce salgono insieme il byte e la punta, e la loro differenza — che e' cio'
 * che si somma — non cambia di un pixel. Misurato sullo stesso spettro a
 * cinquantaquattro decibel di distanza: identico alla terza cifra.
 *
 * Quaranta decibel di finestra, e non tutta la scala: sotto ai quaranta sotto
 * alla punta di una vocale c'e' il rumore della stanza, e sommarlo vorrebbe
 * dire far pesare il frigorifero quanto una formante.
 *
 * ## Perche' non si somma la potenza vera
 *
 * Perche' sarebbe corretto e inutile. In potenza lineare la prima formante sta
 * venti o trenta decibel sopra a tutto il resto, quindi domina ogni somma: si
 * e' provato, e tutte e cinque le vocali venivano `forma` ≈ 0 e `nasalita` ≈ 1
 * — cioe' lo stesso punto. La differenza di decibel al quadrato e' una misura
 * compressa, e la compressione e' esattamente cio' che tiene confrontabile una
 * formante con una banda di soffio venti decibel piu' bassa.
 */
const FINESTRA_DB = 40

/** La stessa finestra, nelle unita' in cui `AnalyserNode` riempie i byte. */
const FINESTRA = (FINESTRA_DB * 255) / (DB_MASSIMO - DB_MINIMO)

/** Il byte piu' alto di tutto lo spettro: e' il riferimento di questo fotogramma. */
function picco(spettro: Uint8Array): number {
  let massimo = 0
  for (let i = 1; i < spettro.length; i++) if (spettro[i] > massimo) massimo = spettro[i]
  return massimo
}

/**
 * I rapporti grezzi che descrivono un suono.
 *
 * Non sono piu' tre assi da cui ricavare una bocca con delle formule: sono
 * l'**impronta** del suono, e servono solo a capire a quale dei suoni tarati
 * assomiglia cio' che si sta sentendo. La bocca poi la decide `bocche.ts`.
 */
export interface Rapporti {
  /** Profilo relativo in sedici bande; assente nelle vecchie tarature. */
  spettro?: number[]
  forma: number
  apertura: number
  /**
   * Quanta energia c'e' sopra ai quattromila: il fischio delle fricative.
   *
   * Separata dalla nasalita', e prima non lo era. C'era un asse solo —
   * `chiusura`, cioe' `max` fra le due — e una «s» e una «m» ci finivano nello
   * stesso punto: l'una perche' fischia, l'altra perche' ronza. Due fatti
   * indipendenti su un numero solo sono un fatto perso, e si perdeva proprio
   * quello che separa le consonanti fra loro.
   */
  sibilanza: number
  /** E quanta ce n'e' solo in basso: il ronzio delle nasali. */
  nasalita: number
}


/**
 * I sette suoni con cui si decide che bocca fare.
 *
 * Vivono qui e non in un parametro perche' li leggono due posti che non si
 * parlano — questo rilevatore, per le voci degli altri, e la catena del
 * microfono per la propria — e passarli a mano vorrebbe dire ricordarsi di
 * cambiarli in due punti.
 */
let suoni: SuonoBocca[] = SUONI_DI_SERIE

/**
 * Cambia la tabella dei suoni. `null` rimette quella di serie.
 *
 * Passa da `tabella` e non dritta dentro: cio' che arriva viene dalle
 * impostazioni salvate, e una tabella scritta da una versione precedente puo'
 * avere dei campi in meno.
 */
export function impostaSuoni(nuovi: SuonoBocca[] | null): void {
  suoni = tabella(nuovi)
}

/** La bocca da fare adesso, secondo la tabella in uso. */
export function boccaDaSpettro(spettro: Uint8Array, hzPerBanda: number, livello = 1): Bocca {
  return boccaDaMisura(rapportiDaSpettro(spettro, hzPerBanda), livello, suoni)
}

/** Sotto la soglia voce accetta solo una somiglianza netta, evitando bocche sul fondo. */
export function boccaDaMisura(rapporti: Rapporti, livello: number, tab: SuonoBocca[]): Bocca {
  if (livello < SOGLIA_BOCCA) return BOCCA_ZITTA
  if (livello < SOGLIA_VOCE) {
    const vicini = distanze(rapporti, tab)
    if (!vicini.length || vicini[0].distanza > 1 ||
      (vicini[1] && vicini[0].distanza > vicini[1].distanza * 0.8)) return BOCCA_ZITTA
  }
  return boccaDaRapporti(rapporti, tab)
}

/**
 * Un passo verso una bocca, con lo stesso smorzamento della forma.
 *
 * Gli occhi vanno con la forma e non con l'apertura: seguono la **vocale**,
 * che dura, non la sillaba. Alla velocita' dell'apertura sbatterebbero a ogni
 * consonante che passa in mezzo a una parola.
 */
export function passoBoccaForma(ora: Bocca, verso: Bocca): Bocca {
  return {
    larga: passoForma(ora.larga, verso.larga),
    alta: passoForma(ora.alta, verso.alta),
    verso: passoForma(ora.verso, verso.verso),
    occhi: passoForma(ora.occhi, verso.occhi),
    // La chiave salta, non si interpola: fra la «a» e la «i» non c'e' nessuna
    // lettera in mezzo, e una casella di atlante e' un'immagine o un'altra.
    chiave: verso.chiave
  }
}

/** E un passo verso il riposo, piu' lento, per il silenzio. */
export function passoBoccaRiposo(ora: Bocca): Bocca {
  return {
    larga: passoRiposo(ora.larga, BOCCA_ZITTA.larga),
    alta: passoRiposo(ora.alta, BOCCA_ZITTA.alta),
    verso: passoRiposo(ora.verso, BOCCA_ZITTA.verso),
    occhi: passoRiposo(ora.occhi, BOCCA_ZITTA.occhi),
    chiave: BOCCA_ZITTA.chiave
  }
}


/**
 * I quattro rapporti e il profilo spettrale usati sia per tarare sia per riconoscere.
 */
export function rapportiDaSpettro(spettro: Uint8Array, hzPerBanda: number): Rapporti {
  if (!Number.isFinite(hzPerBanda) || hzPerBanda <= 0) {
    return { forma: 0.3, apertura: 0.4, sibilanza: 0, nasalita: 0 }
  }
  // La soglia di questo fotogramma: quaranta decibel sotto alla sua punta.
  const soglia = picco(spettro) - FINESTRA

  const somma = (da: number, a: number): number => {
    let totale = 0
    const primo = Math.max(1, Math.floor(da / hzPerBanda))
    const ultimo = Math.min(spettro.length - 1, Math.ceil(a / hzPerBanda))
    for (let i = primo; i <= ultimo; i++) {
      const sopraIlFondo = spettro[i] === 0 ? 0 : spettro[i] - soglia
      if (sopraIlFondo > 0) totale += sopraIlFondo * sopraIlFondo
    }
    return totale
  }

  const tonda = somma(BANDA_TONDA[0], BANDA_TONDA[1])
  const larga = somma(BANDA_LARGA[0], BANDA_LARGA[1])
  const insiemeVocale = tonda + larga

  const grave = somma(BANDA_GRAVE[0], BANDA_GRAVE[1])
  const oltre = somma(BANDA_OLTRE[0], BANDA_OLTRE[1])
  const media = somma(BANDA_MEDIA[0], BANDA_MEDIA[1])
  const acuta = somma(BANDA_ACUTA[0], BANDA_ACUTA[1])

  // Il pizzico al denominatore serve solo a non dividere per zero su un
  // fotogramma di quasi-silenzio: senza, un rapporto 0/0 diventerebbe una
  // consonante piena.
  //
  // Era `1`, e con le somme di potenze `1` non e' un pizzico: e' mille volte
  // piu' grande di una vocale gridata, quindi schiacciava tutti e due i
  // rapporti a zero. Le somme adesso stanno intorno a 1e-6, e il pizzico deve
  // starci sotto di parecchio.
  const UN_FILO = 1e-12
  const sibilante = acuta / (acuta + media + UN_FILO)
  const nasale = grave / (grave + oltre + UN_FILO)

  const f1Bassa = somma(BANDA_F1_BASSA[0], BANDA_F1_BASSA[1])
  const f1Alta = somma(BANDA_F1_ALTA[0], BANDA_F1_ALTA[1])
  const insiemeF1 = f1Bassa + f1Alta

  return {
    spettro: profiloDaSpettro(spettro, hzPerBanda),
    // Senza niente da nessuna parte non c'e' nessun suono da riconoscere: si
    // tornano i valori di mezzo, e a decidere resta il volume — che a quel
    // punto e' zero, quindi la bocca e' chiusa comunque.
    forma: insiemeVocale <= 0 ? 0.3 : larga / insiemeVocale,
    apertura: insiemeF1 <= 0 ? 0.4 : f1Alta / insiemeF1,
    // Le due chiusure escono separate. Erano un `max`, e quel `max` era il
    // difetto: buttava via quale delle due fosse, che e' l'unica cosa che
    // distingue una «s» da una «m».
    sibilanza: sibilante,
    nasalita: nasale
  }
}



/**
 * Quanto smorzare il livello fra una misura e l'altra.
 *
 * Il valore efficace grezzo salta di continuo — una sillaba e' fatta di picchi
 * e di buchi — e una bocca disegnata su quel numero sbatterebbe invece di
 * parlare. Qui si smorza: sale in fretta e scende un po' meno in fretta, che
 * e' come si muove una bocca vera.
 *
 * Sono **per passo** e non per secondo, ed e' la cosa da tenere a mente
 * toccandoli: quello che conta e' il tempo che ne esce, cioe' `-T / ln(1-k)`
 * con `T` uguale a `PASSO_MS`. Cambiando il battito senza rifare questo conto
 * si cambia la velocita' della bocca senza volerlo.
 *
 * Ai venticinque millisecondi di adesso valgono **13 ms per aprirsi e 56 per
 * chiudersi**. Prima erano 31 e 130 su un battito da cinquanta, e la
 * differenza si vedeva tutta in discesa: la bocca restava aperta un decimo di
 * secondo buono dopo la fine della sillaba, e da lontano sembrava una cosa che
 * si muoveva *vicino* al parlato invece che con lui.
 *
 * Perche' la discesa resta comunque quattro volte piu' lenta della salita: fra
 * due sillabe c'e' sempre un buco, e chiudendo la bocca alla stessa velocita'
 * con cui si apre verrebbe uno sfarfallio invece di un parlato.
 */
const SALITA = 0.85
const DISCESA = 0.36

/** Il valore efficace che vale «bocca spalancata». Sopra, e' comunque uno. */
const PIENO = 0.25

/**
 * Un passo del conto che trasforma una voce in un'apertura di bocca.
 *
 * Sta qui e si esporta perche' lo fanno in due: questo rilevatore, per tutti
 * quelli in stanza, e l'anteprima nelle impostazioni, che legge il microfono
 * per conto suo. Due copie della stessa formula vorrebbero dire un personaggio
 * che nell'anteprima si muove in un modo e in chiamata in un altro — e
 * l'anteprima esiste apposta per far vedere come sara'.
 *
 * Da chiamare ogni `PASSO_MS`, passando il valore di prima.
 */
export function passoBocca(ora: number, grezzo: number): number {
  const verso = Math.min(1, grezzo / PIENO)
  return ora + (verso - ora) * (verso > ora ? SALITA : DISCESA)
}

/**
 * Un passo dello smorzamento della forma delle labbra.
 *
 * Piu' lento di quello dell'apertura, e in tutte e due le direzioni:
 * l'apertura segue le sillabe e deve essere svelta, la forma segue le
 * **vocali**, che durano di piu' e che vanno cambiate con calma. Alla stessa
 * velocita' dell'apertura, la bocca cambierebbe forma dentro alla stessa
 * sillaba a ogni consonante che ci passa in mezzo — che a schermo si legge
 * come una smorfia, non come un parlato.
 */
export function passoForma(ora: number, verso: number): number {
  return ora + (verso - ora) * 0.3
}

/**
 * Un passo dello smorzamento della chiusura, e va piu' svelto della forma.
 *
 * Una vocale dura un decimo di secondo o piu' e si puo' prendere con calma;
 * una «s» ne dura mezzo, e smorzata come una vocale non arriverebbe mai a
 * chiudere la bocca — si vedrebbe soltanto una vocale un po' piu' stretta.
 * A venticinque millisecondi di passo questo vale una trentina di millisecondi
 * di costante, cioe' meno di quanto duri la consonante piu' corta che si riesce
 * a vedere.
 */
export function passoChiusura(ora: number, verso: number): number {
  return ora + (verso - ora) * 0.55
}

/**
 * Le labbra a riposo: né tonde né larghe, mandibola a metà, niente consonante.
 *
 * E' la posizione da cui si riparte quando si smette di parlare, ed e' l'unica
 * onesta: quando non esce niente non c'e' nessuna vocale in corso.
 */
export const LABBRA_NEUTRE = { forma: 0.5, apertura: 0.5, chiusura: 0 }

/**
 * Il ritorno alla neutra dopo il silenzio.
 *
 * Prima i tre assi restavano **congelati** sull'ultimo suono: finito di dire
 * «iiii» le labbra restavano larghe per sempre. Sulla bocca chiusa non si
 * vedeva — e' tutto moltiplicato per il volume, e a volume zero la bocca e' una
 * riga comunque — ma si vedeva alla parola **dopo**: la bocca si apriva sulla
 * forma di prima e la correggeva un attimo piu' tardi, cioe' una smorfia
 * all'attacco di ogni frase.
 *
 * Piu' lento del resto, e di proposito: fra due parole di una stessa frase c'e'
 * mezzo secondo di silenzio, e tornare neutri in quel buco vorrebbe dire
 * rifare la strada a ogni sillaba. Cosi' invece il ritorno si vede solo quando
 * si smette davvero.
 */
export function passoRiposo(ora: number, verso: number): number {
  return ora + (verso - ora) * 0.06
}

/**
 * Ogni quanto ha senso chiamare `passoBocca`: lo stesso battito di qui dentro.
 *
 * Chiamandolo piu' spesso la bocca si apre e si chiude piu' in fretta, perche'
 * il conto e' per passo e non per secondo. Chi legge da fuori deve rispettare
 * questo ritmo, e questa costante e' li' per dirglielo.
 */
export const PASSO_BOCCA_MS = PASSO_MS

export interface RilevatoreVoci {
  /** Comincia a misurare la traccia di qualcuno. */
  aggiungi(identita: string, traccia: MediaStreamTrack): void
  togli(identita: string): void
  /**
   * Il livello del microfono locale, che non passa da una traccia ricevuta.
   *
   * Lo fornisce chi chiama, perche' la catena del microfono vive altrove e
   * duplicarne l'analisi vorrebbe dire aprire due volte lo stesso dispositivo.
   */
  livelloLocale(
    identita: string,
    leggi: () => number,
    /** E che bocca sta facendo, che la propria voce non passa mai di qua. */
    bocca?: () => Bocca
  ): void
  /**
   * Quanto forte sta parlando qualcuno, adesso, da 0 a 1.
   *
   * Una funzione da chiamare, e non un valore che passa da React: il
   * personaggio con la bocca la legge dentro a un `requestAnimationFrame`, e
   * sessanta `setState` al secondo per ogni persona in stanza ridisegnerebbero
   * la sala intera sessanta volte al secondo. E' la stessa scelta del
   * misuratore del microfono nelle impostazioni, per la stessa ragione.
   *
   * Zero per chi non si sta misurando: una bocca chiusa e' la risposta giusta
   * a «non lo so».
   */
  livelloDi(identita: string): number
  /**
   * Che forma hanno le labbra di qualcuno adesso: 0 tonde, 1 larghe.
   *
   * Mezzo quando non si sa — nessuno che parla, o una traccia che non stiamo
   * misurando — e mezzo e' anche la posizione neutra della bocca, quindi il
   * dubbio non produce una smorfia.
   */
  /**
   * Che bocca sta facendo qualcuno adesso: larghezza, altezza e verso.
   *
   * Non piu' tre assi da cui ricavare una forma con delle formule, ma la forma
   * stessa — fusa fra le bocche dei suoni piu' vicini a quello che si sente.
   * Vedi `bocche.ts`.
   */
  boccaDi(identita: string): Bocca
  /** Le identita' misurate qui: per le altre resta valido il dato della SFU. */
  misurate(): Set<string>
  /**
   * Riapre il contesto audio, se il browser l'ha tenuto chiuso.
   *
   * Dentro all'applicazione non serve mai: quando si arriva qui l'utente ha
   * gia' premuto qualcosa, e un `AudioContext` creato dopo un gesto parte
   * acceso. Serve a una pagina che nessuno tocca — la finestra che OBS apre da
   * sola all'avvio della scena — dove il contesto puo' nascere sospeso e
   * restarlo per sempre. Sospeso, l'analizzatore restituisce silenzio: le
   * bocche non si aprono, e non c'e' nessun errore da nessuna parte.
   */
  sveglia(): Promise<void>
  chiudi(): void
}

export function creaRilevatoreVoci(quando: (chi: Set<string>) => void): RilevatoreVoci {
  const contesto = new AudioContext()
  const voci = new Map<
    string,
    {
      analizzatore: AnalyserNode
      campioni: Float32Array<ArrayBuffer>
      /** Lo spettro, che serve solo a capire la forma delle labbra. */
      spettro: Uint8Array<ArrayBuffer>
      /** Quanti hertz vale una banda dello spettro qui sopra. */
      hzPerBanda: number
      /** Va fermato: senza, la traccia resta agganciata al contesto per sempre. */
      stacca: () => void
    }
  >()

  let localeId: string | null = null
  let leggiLocale: (() => number) | null = null
  let leggiBoccaLocale: (() => Bocca) | null = null

  /** Fino a quando tenere acceso ciascuno. */
  const finoA = new Map<string, number>()
  /** L'ultimo livello smorzato di ciascuno: e' quello che muove le bocche. */
  const livelli = new Map<string, number>()
  /** E che bocca sta facendo: gia' fusa, gia' smorzata, pronta da disegnare. */
  const bocche = new Map<string, Bocca>()
  let ultimo = ''

  const battito = window.setInterval(() => {
    const adesso = performance.now()

    const misura = (identita: string, livello: number): void => {
      if (livello >= SOGLIA) finoA.set(identita, adesso + RILASCIO_MS)

      // Il livello si tiene sempre, anche sotto soglia: la soglia decide se
      // *e'* voce, questo numero dice *quanta* ce n'e'. Sotto soglia scende
      // verso zero invece di essere azzerato di colpo, altrimenti la bocca si
      // chiuderebbe di scatto a ogni pausa fra due parole.
      livelli.set(identita, passoBocca(livelli.get(identita) ?? 0, livello))
    }

    for (const [identita, voce] of voci) {
      voce.analizzatore.getFloatTimeDomainData(voce.campioni)
      let somma = 0
      for (let i = 0; i < voce.campioni.length; i++) somma += voce.campioni[i] * voce.campioni[i]
      const efficace = Math.sqrt(somma / voce.campioni.length)
      misura(identita, efficace)

      // Lo spettro si chiede solo a chi sta parlando davvero: e' una FFT, e
      // farla venti volte al secondo per venti persone zitte sarebbe lavoro
      // buttato. Chi tace tiene la forma che aveva, e la bocca e' chiusa
      // comunque.
      const eraBocca = bocche.get(identita) ?? BOCCA_ZITTA
      if (efficace >= SOGLIA_BOCCA) {
        voce.analizzatore.getByteFrequencyData(voce.spettro)
        bocche.set(identita, passoBoccaForma(eraBocca, boccaDaSpettro(voce.spettro, voce.hzPerBanda, efficace)))
      } else {
        // Nel silenzio si torna alla riga invece di restare congelati
        // sull'ultimo suono detto.
        bocche.set(identita, passoBoccaRiposo(eraBocca))
      }
    }

    if (localeId && leggiLocale) {
      const mio = leggiLocale()
      misura(localeId, mio)
      const eraMia = bocche.get(localeId) ?? BOCCA_ZITTA
      const miaBocca = mio >= SOGLIA_BOCCA ? leggiBoccaLocale?.() : null
      bocche.set(localeId, miaBocca ? passoBoccaForma(eraMia, miaBocca) : passoBoccaRiposo(eraMia))
    }

    const chi = new Set<string>()
    for (const [identita, scadenza] of finoA) {
      if (adesso < scadenza) chi.add(identita)
      else finoA.delete(identita)
    }

    // Si avvisa solo quando cambia davvero: venti stati identici al secondo
    // farebbero ridisegnare mezza interfaccia per niente.
    const firma = [...chi].sort().join(',')
    if (firma !== ultimo) {
      ultimo = firma
      quando(chi)
    }
  }, PASSO_MS)

  return {
    aggiungi(identita, traccia) {
      voci.get(identita)?.stacca()

      const stream = new MediaStream([traccia])
      const sorgente = contesto.createMediaStreamSource(stream)
      const analizzatore = contesto.createAnalyser()
      /*
       * Duemilaquarantotto, e prima erano cinquecentododici.
       *
       * Non e' una rifinitura: e' il motivo per cui le lettere si
       * confondevano. Cinquecentododici campioni a quarantottomila al secondo
       * sono **dieci millisecondi e sette**, cioe' grosso modo *un* periodo di
       * una voce maschile a centodieci hertz. Una finestra lunga un periodo non
       * misura il timbro di una vocale: misura in che punto del ciclo
       * glottidale e' capitata. Lo spettro che ne esce cambia a ogni
       * fotogramma anche tenendo la stessa nota ferma.
       *
       * Misurato su una vocale sintetica tenuta ferma per due secondi, lo
       * scarto tipo del rapporto `apertura`:
       *
       *     fftSize  512   «a» 0.741 ± 0.100   «i» 0.213 ± 0.102
       *     fftSize 2048   «a» 0.742 ± 0.001   «i» 0.174 ± 0.002
       *
       * Cento volte piu' fermo. Con quel ballo, la «i» e la «e» si
       * sovrapponevano — le loro distribuzioni si toccavano — e il
       * riconoscimento sulle cinque vocali stava al 90%, con la «i» al 70%.
       * A duemilaquarantotto sale al 100% su tutte e cinque.
       *
       * Il prezzo e' la finestra: quarantatre millisecondi invece di undici.
       * Li paga anche il livello, che si legge dallo stesso analizzatore — ma
       * un livello mediato su quarantatre millisecondi e' semmai piu' fermo, e
       * l'unica cosa che ci si fa e' accendere un anello verde.
       */
      configuraAnalizzatoreVoce(analizzatore)
      /*
       * Lo smorzamento di serie e' 0,8, e va spento.
       *
       * `AnalyserNode` fa una media esponenziale fra una FFT e la precedente,
       * e con 0,8 vale una costante di tempo attorno ai cento millisecondi —
       * appesa **prima** del nostro smorzamento, quindi i due si sommano. Sul
       * livello non si vedeva, perche' il valore efficace si legge dal dominio
       * del tempo e questa non lo tocca; sulla forma della bocca si', perche'
       * quella viene dallo spettro.
       *
       * A zero la singola FFT e' piu' rumorosa, ed e' un rumore che `passoForma`
       * e' li' apposta per togliere. Meglio uno smorzamento scritto dove si
       * legge che due, di cui uno di serie.
       */
      analizzatore.smoothingTimeConstant = 0
      sorgente.connect(analizzatore)

      voci.set(identita, {
        analizzatore,
        campioni: new Float32Array(analizzatore.fftSize),
        spettro: new Uint8Array(analizzatore.frequencyBinCount),
        hzPerBanda: contesto.sampleRate / analizzatore.fftSize,
        stacca: () => {
          sorgente.disconnect()
          analizzatore.disconnect()
        }
      })
    },

    togli(identita) {
      voci.get(identita)?.stacca()
      voci.delete(identita)
      finoA.delete(identita)
      livelli.delete(identita)
      bocche.delete(identita)
    },

    livelloDi(identita) {
      return livelli.get(identita) ?? 0
    },

    boccaDi(identita) {
      return bocche.get(identita) ?? BOCCA_ZITTA
    },

    livelloLocale(identita, leggi, bocca) {
      localeId = identita
      leggiLocale = leggi
      leggiBoccaLocale = bocca ?? null
    },

    async sveglia() {
      if (contesto.state === 'suspended') await contesto.resume().catch(() => {})
    },

    misurate() {
      const insieme = new Set(voci.keys())
      if (localeId) insieme.add(localeId)
      return insieme
    },

    chiudi() {
      window.clearInterval(battito)
      for (const voce of voci.values()) voce.stacca()
      voci.clear()
      finoA.clear()
      livelli.clear()
      bocche.clear()
      void contesto.close().catch(() => {})
    }
  }
}
