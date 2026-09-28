/**
 * La coda dei campioni della cattura per applicazione, sul thread dell'audio.
 *
 * Vive qui, e non in `audioProcesso.ts`, per una ragione sola: questo file
 * gira dentro a un AudioWorklet, cioe' sul thread che Chromium dedica al suono,
 * e non su quello della pagina. Durante una chiamata il thread della pagina e'
 * quello di React, di LiveKit e di ogni ridisegno: un suo intoppo di cento
 * millesimi, con il vecchio ScriptProcessor, era un buco nella musica di chi
 * condivide. Qui un intoppo della pagina non si sente, e i campioni non ci
 * passano nemmeno: arrivano su una porta che il processo principale ha aperto
 * direttamente verso questo thread.
 *
 * JavaScript semplice e senza import, di proposito: Vite lo copia cosi' com'e'
 * (`?url&no-inline`) e il worklet lo carica per indirizzo, dalla stessa origine
 * della pagina, cioe' dentro a `script-src 'self'`.
 *
 * Il formato e' quello che scrive `audioprocesso.exe`: 48000 Hz, due canali, 16
 * bit interi con segno, interlacciati, little-endian.
 */

const BYTE_PER_QUADRO = 4

class CodaPcm extends AudioWorkletProcessor {
  constructor(opzioni) {
    super()
    const { cuscino, massimo } = opzioni.processorOptions
    /** Quanti quadri tenere da parte prima di cominciare a suonare. */
    this.cuscino = cuscino
    /** Oltre quanti quadri il passato si butta via. */
    this.massimo = massimo
    /** Pezzi interi da suonare, ognuno interlacciato sinistro/destro. */
    this.coda = []
    this.lettiDalPrimo = 0
    this.quadriInCoda = 0
    this.scorre = false
    this.chiusa = false
    /**
     * I byte di un campione spezzato fra due pacchetti. La pipe taglia dove
     * capita: senza tenerli, i due canali si scambierebbero di posto per il
     * resto della condivisione.
     */
    this.resto = new Uint8Array(0)

    this.port.onmessage = (evento) => {
      const dato = evento.data
      if (dato === 'chiudi') {
        this.chiusa = true
        this.coda = []
        this.quadriInCoda = 0
        return
      }
      // La porta verso il processo principale, consegnata una volta sola.
      if (dato && dato.porta) {
        dato.porta.onmessage = (e) => this.accoda(e.data)
        return
      }
      // Ripiego: campioni passati a mano dalla pagina.
      if (dato instanceof Uint8Array) this.accoda(dato)
    }
  }

  accoda(grezzi) {
    if (this.chiusa || !(grezzi instanceof Uint8Array)) return
    let dati = grezzi
    if (this.resto.length) {
      const unito = new Uint8Array(this.resto.length + grezzi.length)
      unito.set(this.resto, 0)
      unito.set(grezzi, this.resto.length)
      dati = unito
    }
    const quadri = Math.floor(dati.length / BYTE_PER_QUADRO)
    const usati = quadri * BYTE_PER_QUADRO
    this.resto = dati.slice(usati)
    if (quadri === 0) return

    // `slice` e non una vista: una Int16Array vuole un inizio pari, e il
    // pezzo che arriva non lo promette.
    const campioni = new Int16Array(dati.slice(0, usati).buffer)
    this.coda.push(campioni)
    this.quadriInCoda += quadri

    if (this.quadriInCoda > this.massimo) this.torna()
  }

  /**
   * Chi consuma e' rimasto indietro: si tiene il presente e si butta il
   * passato, fino al cuscino. Meglio un salto solo che una condivisione che
   * va fuori sincrono piano piano e non ci torna piu'.
   */
  torna() {
    let daButtare = this.quadriInCoda - this.cuscino
    while (daButtare > 0 && this.coda.length) {
      const disponibili = this.coda[0].length / 2 - this.lettiDalPrimo
      if (disponibili > daButtare) {
        this.lettiDalPrimo += daButtare
        this.quadriInCoda -= daButtare
        daButtare = 0
      } else {
        this.coda.shift()
        this.lettiDalPrimo = 0
        this.quadriInCoda -= disponibili
        daButtare -= disponibili
      }
    }
  }

  process(_ingressi, uscite) {
    if (this.chiusa) return false
    const uscita = uscite[0]
    const sinistro = uscita[0]
    const destro = uscita[1] ?? uscita[0]
    const quanti = sinistro.length

    if (!this.scorre && this.quadriInCoda >= this.cuscino) this.scorre = true

    for (let i = 0; i < quanti; i++) {
      if (!this.scorre || this.quadriInCoda === 0) {
        // Coda vuota: si rifa' il cuscino invece di restare sul filo, a
        // suonare un pezzetto e lasciare un buco per tutto il resto.
        if (this.scorre) this.scorre = false
        sinistro[i] = 0
        destro[i] = 0
        continue
      }
      const primo = this.coda[0]
      const posizione = this.lettiDalPrimo * 2
      sinistro[i] = primo[posizione] / 32768
      destro[i] = primo[posizione + 1] / 32768
      this.lettiDalPrimo++
      this.quadriInCoda--
      if (this.lettiDalPrimo * 2 >= primo.length) {
        this.coda.shift()
        this.lettiDalPrimo = 0
      }
    }
    return true
  }
}

registerProcessor('pulsetalk-coda-pcm', CodaPcm)
