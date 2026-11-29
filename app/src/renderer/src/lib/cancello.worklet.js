/**
 * Il cancello dell'automute, sul thread dell'audio.
 *
 * Prima era un `setInterval` da venticinque millesimi sul thread della pagina,
 * che leggeva il valore efficace di una finestra di duemila campioni e girava
 * un GainNode. Tre difetti, e si sentivano tutti:
 *
 *   in ritardo   la finestra lunga quarantatre millesimi, piu' il passo del
 *                timer, piu' la rampa del guadagno: la voce era gia' partita
 *                da un pezzo quando il cancello si apriva. La prima sillaba di
 *                ogni frase arrivava mozzata - «-iao» invece di «ciao»
 *   nervoso      un ridisegno pesante di React fermava il timer, e il cancello
 *                restava chiuso mentre si parlava o aperto mentre si taceva
 *   cieco        decideva dopo, e decidere dopo e' sempre troppo tardi
 *
 * Qui il rilevatore guarda il suono **prima** che esca: l'audio passa da una
 * linea di ritardo di una decina di millesimi, il rilevatore no. Quando la
 * prima consonante arriva al rilevatore, il cancello ha dieci millesimi per
 * aprirsi prima che la stessa consonante arrivi all'uscita - e gliene bastano
 * due. E' quello che i cancelli da studio chiamano «lookahead», e costa dieci
 * millesimi di ritardo in piu' su tutto, che nessuno sente.
 *
 * La soglia arriva dalla porta gia' divisa per il guadagno della manopola: il
 * misuratore e la soglia vivono sulla scala di cio' che esce (livello per
 * guadagno, vedi `livelloMicrofono`), mentre qui si misura cio' che entra,
 * prima della manopola. Dividere la soglia invece di moltiplicare ogni
 * campione e' lo stesso conto fatto una volta sola.
 *
 * JavaScript semplice e senza import, come `codaPcm.worklet.js`: Vite lo copia
 * cosi' com'e' (`?url&no-inline`) e il worklet lo carica dalla stessa origine
 * della pagina.
 */

/** Quanto il suono aspetta il rilevatore. */
const ANTICIPO_S = 0.01

/** Quanto ci mette ad aprirsi del tutto: breve, ma non zero, o fa «tic». */
const APERTURA_S = 0.002

/**
 * Quanto ci mette a chiudersi, finita la coda.
 *
 * Piu' lento dell'apertura: chiudere di netto taglia il riverbero della stanza
 * a meta', e quel taglio si sente piu' del rumore che si voleva togliere.
 */
const CHIUSURA_S = 0.06

/**
 * La costante di tempo del valore efficace.
 *
 * Dieci millesimi seguono l'attacco di una consonante; la finestra del
 * misuratore (duemila campioni, quarantatre millesimi) e' piu' lenta, e quindi
 * un po' piu' bassa sui transitori: il cancello si apre un filo prima di quanto
 * la barra lasci intendere, mai dopo. E' il lato giusto da cui sbagliare.
 */
const EFFICACE_S = 0.01

/**
 * Una volta aperto, si resta aperti finche' il livello non scende sotto questa
 * frazione della soglia.
 *
 * Senza isteresi una voce che sta proprio sulla soglia apre e chiude venti
 * volte al secondo, e si sente come una radio che perde il segnale.
 */
const ISTERESI = 0.7

class Cancello extends AudioWorkletProcessor {
  constructor(opzioni) {
    super()
    const iniziali = (opzioni && opzioni.processorOptions) || {}
    /** Sotto questo livello d'ingresso il cancello chiude. Zero: sempre aperto. */
    this.soglia = typeof iniziali.soglia === 'number' ? iniziali.soglia : 0
    /** La coda, in campioni: quanto si resta aperti dopo l'ultima sillaba. */
    this.coda = Math.round(((iniziali.codaMs ?? 350) / 1000) * sampleRate)

    this.anticipo = Math.max(1, Math.round(ANTICIPO_S * sampleRate))
    this.passoApertura = 1 / Math.max(1, APERTURA_S * sampleRate)
    this.passoChiusura = 1 / Math.max(1, CHIUSURA_S * sampleRate)
    this.alfa = 1 - Math.exp(-1 / (EFFICACE_S * sampleRate))

    /** Una linea di ritardo per canale, creata alla prima occasione. */
    this.linee = []
    this.posizione = 0
    /** Il quadrato medio, cioe' il valore efficace prima della radice. */
    this.quadrato = 0
    /** Quanti campioni di coda restano prima di cominciare a chiudere. */
    this.restante = 0
    /** Il guadagno applicato adesso, da 0 a 1. */
    this.guadagno = this.soglia > 0 ? 0 : 1
    this.aperto = this.soglia <= 0
    this.annunciato = null
    this.chiuso = false

    this.port.onmessage = (evento) => {
      const dato = evento.data
      if (dato === 'chiudi') {
        this.chiuso = true
        return
      }
      if (dato && typeof dato.soglia === 'number') {
        this.soglia = dato.soglia > 0 ? dato.soglia : 0
      }
    }
  }

  process(ingressi, uscite) {
    if (this.chiuso) return false
    const ingresso = ingressi[0]
    const uscita = uscite[0]
    if (!uscita || uscita.length === 0) return true
    const lunghezza = uscita[0].length

    // Niente collegato davanti: silenzio, ma il nodo resta vivo.
    if (!ingresso || ingresso.length === 0) {
      for (const canale of uscita) canale.fill(0)
      return true
    }

    const canali = Math.min(ingresso.length, uscita.length)
    while (this.linee.length < canali) this.linee.push(new Float32Array(this.anticipo))

    const soglia = this.soglia
    const sogliaChiusura = soglia * ISTERESI
    let posizione = this.posizione

    for (let i = 0; i < lunghezza; i++) {
      // Il campione piu' forte fra i canali: in stereo una chitarra tutta a
      // sinistra deve aprire il cancello quanto una voce al centro.
      let picco = 0
      for (let c = 0; c < canali; c++) {
        const x = ingresso[c][i]
        const q = x * x
        if (q > picco) picco = q
      }
      this.quadrato += this.alfa * (picco - this.quadrato)

      if (soglia <= 0) {
        this.aperto = true
        this.restante = this.coda
      } else {
        const efficace = Math.sqrt(this.quadrato)
        if (efficace >= soglia || (this.aperto && efficace >= sogliaChiusura)) {
          this.aperto = true
          this.restante = this.coda
        } else if (this.restante > 0) {
          this.restante--
        } else {
          this.aperto = false
        }
      }

      if (this.aperto) {
        this.guadagno = Math.min(1, this.guadagno + this.passoApertura)
      } else {
        this.guadagno = Math.max(0, this.guadagno - this.passoChiusura)
      }

      // Esce il campione di dieci millesimi fa, ed entra quello di adesso:
      // il rilevatore qui sopra ha gia' visto il suono che uscira' fra un po'.
      for (let c = 0; c < canali; c++) {
        const linea = this.linee[c]
        const vecchio = linea[posizione]
        linea[posizione] = ingresso[c][i]
        uscita[c][i] = vecchio * this.guadagno
      }
      posizione++
      if (posizione >= this.anticipo) posizione = 0
    }
    this.posizione = posizione

    // Canali d'uscita in piu' di quelli d'ingresso: zitti, non spazzatura.
    for (let c = canali; c < uscita.length; c++) uscita[c].fill(0)

    // Solo quando cambia: aprire e chiudere succede al massimo qualche volta
    // al secondo, e la coda di trecento millesimi fa da limite naturale.
    if (this.annunciato !== this.aperto) {
      this.annunciato = this.aperto
      this.port.postMessage({ aperto: this.aperto })
    }
    return true
  }
}

registerProcessor('pulsetalk-cancello', Cancello)
