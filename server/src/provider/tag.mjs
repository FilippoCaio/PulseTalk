// provider/tag.mjs - leggere titolo, artista e durata da dentro a un file audio.
//
// Serve a una cosa sola: che cercare «gilmour» in una biblioteca di ottomila
// file trovi i brani di Gilmour, e non i file il cui *nome* contiene quella
// parola. Sono due cose diverse, e chi ha ordinato la propria musica in
// cartelle `Artista/Album/01 Titolo.mp3` lo sa gia': meta' della biblioteca ha
// il nome giusto e meta' no, perche' viene da tre riversamenti diversi fatti in
// dieci anni.
//
// ## Perche' scritto a mano invece che con una libreria
//
// `music-metadata` fa questo e molto altro, e farebbe anche meglio. Ma il
// server oggi ha cinque dipendenze in tutto, e questa ne porterebbe dentro un
// albero intero per una domanda che sono quattro formati e un centinaio di
// righe l'uno. La stessa scelta fatta per il CSV delle lingue, e per lo stesso
// motivo: non e' che la libreria sia peggio, e' che qui non serve.
//
// Cio' che si legge davvero, e nient'altro: titolo, artista, album, durata,
// numero di traccia, anno, e *se* c'e' una copertina. I byte della copertina si
// prendono solo quando qualcuno la guarda — vedi `copertinaDi`.
//
// ## Quando non si capisce niente
//
// Non si lancia. Un file rotto, un formato che non conosciamo, un tag scritto
// da un programma del 2003: tutti finiscono con i campi vuoti e il nome del
// file come titolo. Una biblioteca in cui trenta file su ottomila entrano
// spiegati male e' utile; una in cui la scansione si e' fermata al
// trentaduesimo non lo e'.

import { open } from 'node:fs/promises';
import { basename, extname } from 'node:path';

/** Le estensioni che questa scansione considera musica. */
export const ESTENSIONI = new Set([
  '.mp3', '.flac', '.m4a', '.mp4', '.aac', '.ogg', '.oga', '.opus', '.wav', '.wma',
]);

/** Il tipo MIME da mandare al browser, per estensione. */
export const TIPI = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wma': 'audio/x-ms-wma',
};

/**
 * Quanto si legge dall'inizio del file per cercarci i tag.
 *
 * Due megabyte perche' una copertina dentro a un ID3 arriva tranquillamente a
 * uno, e un tag troncato a meta' della copertina vuol dire perdere anche i
 * campi scritti dopo. Oltre non si va: un file da 60 MB non va tenuto in
 * memoria per leggerne il titolo, e nessun tag onesto e' piu' lungo di cosi'.
 */
const TESTA = 2 * 1024 * 1024;

/**
 * I tag di un file audio.
 *
 * @param {string} percorso
 * @returns {Promise<{titolo:string, artista:string, album:string, durataMs:number|null,
 *                    traccia:number|null, anno:number|null, haCopertina:boolean}>}
 */
export async function leggiTag(percorso) {
  const vuoto = {
    titolo: '', artista: '', album: '', durataMs: null, traccia: null, anno: null, haCopertina: false,
  };

  let file = null;
  try {
    file = await open(percorso, 'r');
    const { size } = await file.stat();
    const testa = Buffer.alloc(Math.min(TESTA, size));
    await file.read(testa, 0, testa.length, 0);

    const est = extname(percorso).toLowerCase();
    let letti = null;

    if (est === '.flac') letti = daFlac(testa);
    else if (est === '.ogg' || est === '.oga' || est === '.opus') letti = await daOgg(testa, file, size);
    else if (est === '.m4a' || est === '.mp4' || est === '.aac') letti = daMp4(testa);
    else if (est === '.wav') letti = daWav(testa);
    else letti = daMp3(testa, size);

    const esito = { ...vuoto, ...(letti ?? {}) };
    // Il nome del file e' l'ultima spiaggia, non il primo posto dove guardare:
    // un titolo scritto dentro al file lo ha messo qualcuno apposta, uno
    // ricavato dal nome lo ha messo il caso.
    if (!esito.titolo) esito.titolo = basename(percorso, extname(percorso));
    return esito;
  } catch {
    return { ...vuoto, titolo: basename(percorso, extname(percorso)) };
  } finally {
    await file?.close().catch(() => {});
  }
}

/**
 * I byte della copertina, se c'e'.
 *
 * Separata da `leggiTag` perche' la scansione non deve portarsi in giro le
 * immagini: ottomila copertine da 200 KB sono un gigabyte e mezzo, e nel
 * database non ci devono finire. Qui si rilegge il file nel momento in cui
 * qualcuno guarda quel brano, che e' uno alla volta.
 *
 * @returns {Promise<{tipo:string, dati:Buffer}|null>}
 */
export async function copertinaDi(percorso) {
  let file = null;
  try {
    file = await open(percorso, 'r');
    const { size } = await file.stat();
    const testa = Buffer.alloc(Math.min(TESTA, size));
    await file.read(testa, 0, testa.length, 0);

    const est = extname(percorso).toLowerCase();
    if (est === '.flac') return copertinaFlac(testa);
    if (est === '.m4a' || est === '.mp4' || est === '.aac') return copertinaMp4(testa);
    return copertinaId3(testa);
  } catch {
    return null;
  } finally {
    await file?.close().catch(() => {});
  }
}

// -- MP3 e ID3v2 --------------------------------------------------------------

/**
 * Dove finisce il tag ID3v2, o 0 se non c'e'.
 *
 * La dimensione e' scritta in «synchsafe»: sette bit per byte, con l'ottavo
 * sempre a zero. Serviva a non far sembrare la lunghezza l'inizio di un frame
 * audio, ed e' il motivo per cui leggerla come un intero normale da' un numero
 * otto volte troppo grande — e la scansione salterebbe in mezzo alla musica.
 */
function lunghezzaId3(buf) {
  if (buf.length < 10 || buf.toString('latin1', 0, 3) !== 'ID3') return 0;
  const dimensione = sincrosicuro(buf, 6);
  // Il bit 4 delle bandiere dice che in fondo c'e' un footer di altri 10 byte.
  const footer = (buf[5] & 0x10) !== 0 ? 10 : 0;
  return 10 + dimensione + footer;
}

function sincrosicuro(buf, da) {
  return ((buf[da] & 0x7f) << 21) | ((buf[da + 1] & 0x7f) << 14) | ((buf[da + 2] & 0x7f) << 7) | (buf[da + 3] & 0x7f);
}

/** I frame di un ID3v2, come mappa `TIT2 -> Buffer`. */
function frameId3(buf) {
  const trovati = new Map();
  if (buf.length < 10 || buf.toString('latin1', 0, 3) !== 'ID3') return trovati;

  const versione = buf[3];
  const fine = Math.min(lunghezzaId3(buf), buf.length);
  // ID3v2.2 ha nomi di tre lettere e lunghezze a 24 bit: e' il formato del 1998
  // e nelle biblioteche vere si trova ancora, riversato da qualche CD.
  const nomeLungo = versione <= 2 ? 3 : 4;
  const testata = versione <= 2 ? 6 : 10;

  let i = 10;
  while (i + testata <= fine) {
    const nome = buf.toString('latin1', i, i + nomeLungo);
    // Zeri: da qui in poi e' riempimento fino alla fine del tag.
    if (!/^[A-Z0-9]{3,4}$/.test(nome)) break;

    let dimensione;
    if (versione <= 2) dimensione = (buf[i + 3] << 16) | (buf[i + 4] << 8) | buf[i + 5];
    // Solo la 2.4 usa il synchsafe anche per i frame. La 2.3 no, e leggerla
    // come se lo facesse e' l'errore che tronca ogni titolo dopo il 128esimo
    // carattere — o lo fa sparire del tutto.
    else if (versione >= 4) dimensione = sincrosicuro(buf, i + 4);
    else dimensione = buf.readUInt32BE(i + 4);

    const da = i + testata;
    if (dimensione <= 0 || da + dimensione > fine) break;
    if (!trovati.has(nome)) trovati.set(nome, buf.subarray(da, da + dimensione));
    i = da + dimensione;
  }
  return trovati;
}

/**
 * Il testo di un frame ID3.
 *
 * Il primo byte dice in che alfabeto e' scritto il resto, e sono quattro casi
 * veri: latin1, UTF-16 con BOM, UTF-16BE senza, UTF-8. Sbagliarlo non da' un
 * errore — da' un titolo pieno di caratteri cinesi, che e' peggio perche'
 * sembra un problema di font.
 */
function testoId3(dati) {
  if (!dati || dati.length < 1) return '';
  const codifica = dati[0];
  const corpo = dati.subarray(1);
  let testo;
  if (codifica === 0) testo = corpo.toString('latin1');
  else if (codifica === 1) testo = corpo.toString('utf16le').replace(/^﻿/, '');
  else if (codifica === 2) testo = utf16be(corpo);
  else testo = corpo.toString('utf8');
  // I frame finiscono con uno zero, e alcuni programmi ne mettono due. Un
  // titolo con il terminatore dentro rompe il confronto in SQL senza dirlo.
  return testo.replace(/ +$/g, '').trim();
}

function utf16be(buf) {
  const girato = Buffer.from(buf);
  for (let i = 0; i + 1 < girato.length; i += 2) {
    const a = girato[i];
    girato[i] = girato[i + 1];
    girato[i + 1] = a;
  }
  return girato.toString('utf16le').replace(/^﻿/, '');
}

function daMp3(buf, size) {
  const f = frameId3(buf);
  const titolo = testoId3(f.get('TIT2') ?? f.get('TT2'));
  const artista = testoId3(f.get('TPE1') ?? f.get('TP1'));
  const album = testoId3(f.get('TALB') ?? f.get('TAL'));
  const traccia = intero(testoId3(f.get('TRCK') ?? f.get('TRK')).split('/')[0]);
  const anno = intero(testoId3(f.get('TDRC') ?? f.get('TYER') ?? f.get('TYE')).slice(0, 4));

  const durataMs = quantoDura(intero(testoId3(f.get('TLEN'))), durataMp3(buf, size));

  return { titolo, artista, album, durataMs, traccia, anno, haCopertina: f.has('APIC') || f.has('PIC') };
}

/**
 * Fra la durata dichiarata e quella misurata.
 *
 * TLEN e' quello che il programma che ha scritto il tag *dice* che il brano
 * duri, e la misura e' quello che c'e' scritto nell'audio. Quando vanno
 * d'accordo si tiene la dichiarata, che e' esatta al millisecondo; quando non
 * vanno d'accordo si tiene la misura, perche' la misura viene dal file e la
 * dichiarazione da un programma di dieci anni fa.
 *
 * Non e' un caso di scuola: nella biblioteca di prova, «Jono McCleery - Fears»
 * dichiara TLEN 97391548, cioe' ventisette ore per un brano di quattro minuti,
 * e con quella durata in coda il brano dopo non parte mai. Erano due file su
 * diciannovemila, ed e' esattamente il genere di cosa che nessuno va a
 * cercare: si nota che «la coda si e' piantata», sei mesi dopo.
 *
 * Il venti per cento e' largo apposta. Non si sta scegliendo quale numero e'
 * piu' preciso - a quel livello sono uguali - si sta buttando via chi ha
 * dichiarato una cosa che non c'entra niente.
 */
export function quantoDura(dichiarata, misurata) {
  if (!dichiarata || dichiarata <= 0) return misurata;
  if (!misurata || misurata <= 0) {
    // Nessuna misura con cui confrontarla: si accetta solo se e' una durata
    // che un brano puo' avere. Dodici ore lasciano passare qualunque set
    // registrato e fermano gli errori di ordine di grandezza.
    return dichiarata < 12 * 60 * 60 * 1000 ? dichiarata : null;
  }
  const scarto = Math.abs(dichiarata - misurata) / misurata;
  return scarto <= 0.2 ? dichiarata : misurata;
}

const BITRATE_V1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const BITRATE_V2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const FREQUENZE = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/**
 * Quanto dura un MP3, senza decodificarlo.
 *
 * Due strade, e la prima e' quella giusta: se il file e' a bitrate variabile,
 * il primo frame contiene una testata Xing o Info che dice **quanti frame ci
 * sono**, e da li' la durata e' una moltiplicazione esatta. Senza quella si
 * divide la lunghezza per il bitrate, che e' giusto solo a bitrate costante —
 * e su un VBR sbaglia anche del venti per cento.
 */
function durataMp3(buf, size) {
  let i = lunghezzaId3(buf);
  // Il primo frame vero puo' non essere subito li': fra il tag e la musica
  // certi programmi lasciano zeri. Si cerca la sincronia, ma non all'infinito.
  const limite = Math.min(buf.length - 4, i + 65536);
  while (i < limite && !(buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0)) i++;
  if (i >= limite) return null;

  const versione = (buf[i + 1] >> 3) & 0x03;   // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  // Lo strato sta nello stesso byte della versione, non in quello dopo: byte 1
  // e' sincronia, versione, strato e protezione; byte 2 e' bitrate, frequenza
  // e riempimento. Leggerlo dal 2 da' quasi sempre «strato riservato», e la
  // durata torna null su ogni MP3 del mondo.
  const strato = (buf[i + 1] >> 1) & 0x03;
  const iBitrate = (buf[i + 2] >> 4) & 0x0f;
  const iFrequenza = (buf[i + 2] >> 2) & 0x03;
  if (versione === 1 || strato === 0 || iBitrate === 0 || iBitrate === 15 || iFrequenza === 3) return null;

  const frequenza = FREQUENZE[versione]?.[iFrequenza];
  const bitrate = (versione === 3 ? BITRATE_V1L3 : BITRATE_V2L3)[iBitrate] * 1000;
  if (!frequenza || !bitrate) return null;

  // Un frame MPEG1 Layer III porta 1152 campioni; MPEG2 e 2.5 ne portano 576.
  const campioniPerFrame = versione === 3 ? 1152 : 576;

  // Xing sta dopo la testata piu' un salto che dipende da mono/stereo.
  const canaleMono = ((buf[i + 3] >> 6) & 0x03) === 3;
  const salto = versione === 3 ? (canaleMono ? 17 : 32) : (canaleMono ? 9 : 17);
  const dove = i + 4 + salto;
  if (dove + 12 <= buf.length) {
    const marchio = buf.toString('latin1', dove, dove + 4);
    if ((marchio === 'Xing' || marchio === 'Info') && (buf[dove + 7] & 0x01)) {
      const frame = buf.readUInt32BE(dove + 8);
      if (frame > 0) return Math.round((frame * campioniPerFrame * 1000) / frequenza);
    }
  }

  return Math.round(((size - i) * 8 * 1000) / bitrate);
}

function copertinaId3(buf) {
  const f = frameId3(buf);
  const apic = f.get('APIC');
  if (apic) return leggiApic(apic);
  const pic = f.get('PIC');
  // Nella 2.2 il tipo e' tre lettere fisse — 'JPG' o 'PNG' — invece di un MIME.
  if (pic && pic.length > 6) {
    const tipo = pic.toString('latin1', 1, 4).toUpperCase() === 'PNG' ? 'image/png' : 'image/jpeg';
    const zero = pic.indexOf(0, 5);
    if (zero > 0) return { tipo, dati: pic.subarray(zero + 1) };
  }
  return null;
}

function leggiApic(dati) {
  // APIC: codifica, MIME terminato da zero, tipo immagine, descrizione
  // terminata da zero (nella codifica dichiarata!), poi i byte.
  const fineMime = dati.indexOf(0, 1);
  if (fineMime < 0) return null;
  const tipo = dati.toString('latin1', 1, fineMime) || 'image/jpeg';
  const codifica = dati[0];
  let i = fineMime + 2; // salta anche il byte del tipo di immagine
  if (codifica === 1 || codifica === 2) {
    // Terminatore a due byte, e allineato: cercarne uno solo finisce in mezzo
    // a una lettera e taglia l'immagine un byte piu' in la'.
    while (i + 1 < dati.length && !(dati[i] === 0 && dati[i + 1] === 0)) i += 2;
    i += 2;
  } else {
    const zero = dati.indexOf(0, i);
    if (zero < 0) return null;
    i = zero + 1;
  }
  if (i >= dati.length) return null;
  return { tipo: tipo.startsWith('image/') ? tipo : `image/${tipo.toLowerCase()}`, dati: dati.subarray(i) };
}

// -- FLAC ---------------------------------------------------------------------

/**
 * I blocchi di metadati di un FLAC.
 *
 * Il formato e' onesto: `fLaC`, poi una catena di blocchi ognuno con il proprio
 * tipo e la propria lunghezza, e l'ultimo lo dice. Niente da indovinare.
 */
function* blocchiFlac(buf) {
  if (buf.length < 8 || buf.toString('latin1', 0, 4) !== 'fLaC') return;
  let i = 4;
  for (;;) {
    if (i + 4 > buf.length) return;
    const ultimo = (buf[i] & 0x80) !== 0;
    const tipo = buf[i] & 0x7f;
    const dimensione = (buf[i + 1] << 16) | (buf[i + 2] << 8) | buf[i + 3];
    const da = i + 4;
    if (da + dimensione > buf.length) return;
    yield { tipo, dati: buf.subarray(da, da + dimensione) };
    if (ultimo) return;
    i = da + dimensione;
  }
}

function daFlac(buf) {
  let durataMs = null;
  let campi = new Map();
  let haCopertina = false;

  for (const blocco of blocchiFlac(buf)) {
    if (blocco.tipo === 0 && blocco.dati.length >= 18) {
      // STREAMINFO, e i campi non sono allineati ai byte. Dal byte 10 in poi il
      // conto e' in bit:
      //
      //   0-19   frequenza          20 bit
      //   20-22  canali - 1          3 bit
      //   23-27  bit per campione-1  5 bit
      //   28-63  campioni totali    36 bit
      //
      // Gli otto bit in mezzo - canali e profondita' - qui non servono a
      // niente, ma vanno contati lo stesso: saltarli sposta i campioni di un
      // byte, e la durata diventa 79 ore per qualunque brano.
      const d = blocco.dati;
      const frequenza = (d[10] << 12) | (d[11] << 4) | (d[12] >> 4);
      const campioni =
        (d[13] & 0x0f) * 2 ** 32 + d[14] * 2 ** 24 + (d[15] << 16) + (d[16] << 8) + d[17];
      if (frequenza > 0 && campioni > 0) durataMs = Math.round((campioni * 1000) / frequenza);
    } else if (blocco.tipo === 4) {
      campi = commentiVorbis(blocco.dati);
    } else if (blocco.tipo === 6) {
      haCopertina = true;
    }
  }

  return {
    titolo: campi.get('TITLE') ?? '',
    artista: campi.get('ARTIST') ?? campi.get('ALBUMARTIST') ?? '',
    album: campi.get('ALBUM') ?? '',
    durataMs,
    traccia: intero((campi.get('TRACKNUMBER') ?? '').split('/')[0]),
    anno: intero((campi.get('DATE') ?? '').slice(0, 4)),
    haCopertina,
  };
}

function copertinaFlac(buf) {
  for (const blocco of blocchiFlac(buf)) {
    if (blocco.tipo !== 6) continue;
    const d = blocco.dati;
    if (d.length < 8) return null;
    const lunghezzaMime = d.readUInt32BE(4);
    let i = 8;
    const tipo = d.toString('latin1', i, i + lunghezzaMime) || 'image/jpeg';
    i += lunghezzaMime;
    const lunghezzaDesc = d.readUInt32BE(i);
    i += 4 + lunghezzaDesc;
    // larghezza, altezza, profondita', colori indicizzati: quattro interi che
    // qui non servono, ma vanno saltati per arrivare ai byte.
    i += 16;
    if (i + 4 > d.length) return null;
    const dimensione = d.readUInt32BE(i);
    i += 4;
    if (i + dimensione > d.length) return null;
    return { tipo, dati: d.subarray(i, i + dimensione) };
  }
  return null;
}

/** I commenti Vorbis: `CAMPO=valore`, in UTF-8, con le lunghezze davanti. */
function commentiVorbis(dati) {
  const campi = new Map();
  try {
    let i = 0;
    const lunghezzaFirma = dati.readUInt32LE(i);
    i += 4 + lunghezzaFirma;
    const quanti = dati.readUInt32LE(i);
    i += 4;
    for (let n = 0; n < quanti && i + 4 <= dati.length; n++) {
      const lunghezza = dati.readUInt32LE(i);
      i += 4;
      if (i + lunghezza > dati.length) break;
      const riga = dati.toString('utf8', i, i + lunghezza);
      i += lunghezza;
      const uguale = riga.indexOf('=');
      if (uguale <= 0) continue;
      const nome = riga.slice(0, uguale).toUpperCase();
      // Il primo vince: un file con due ARTIST ne ha uno buono e uno rimasto
      // li' da un programma precedente, e l'ordine e' l'unica cosa che li
      // distingue.
      if (!campi.has(nome)) campi.set(nome, riga.slice(uguale + 1).trim());
    }
  } catch {
    return campi;
  }
  return campi;
}

// -- Ogg, Vorbis e Opus -------------------------------------------------------

/**
 * I tag di un Ogg, e la durata dall'ultima pagina.
 *
 * La durata di un Ogg non sta scritta da nessuna parte in testa: si ricava
 * dalla «granule position» dell'ultima pagina del file, che e' il numero di
 * campioni prodotti fino a li'. Per questo qui serve anche la coda, e per
 * questo questa e' l'unica funzione asincrona del gruppo.
 */
async function daOgg(testa, file, size) {
  const campi = pacchettoCommenti(testa);
  const opus = testa.includes('OpusHead', 0, 'latin1');
  const frequenza = opus ? 48000 : frequenzaVorbis(testa);

  let durataMs = null;
  const granuli = await ultimoGranulo(file, size);
  if (granuli != null && frequenza > 0) durataMs = Math.round((granuli * 1000) / frequenza);

  return {
    titolo: campi.get('TITLE') ?? '',
    artista: campi.get('ARTIST') ?? campi.get('ALBUMARTIST') ?? '',
    album: campi.get('ALBUM') ?? '',
    durataMs,
    traccia: intero((campi.get('TRACKNUMBER') ?? '').split('/')[0]),
    anno: intero((campi.get('DATE') ?? '').slice(0, 4)),
    haCopertina: campi.has('METADATA_BLOCK_PICTURE'),
  };
}

/**
 * Il pacchetto dei commenti dentro alle pagine Ogg.
 *
 * Si cerca la firma invece di srotolare le pagine per bene: `\x03vorbis` per
 * Vorbis, `OpusTags` per Opus. E' una scorciatoia, e va detto — ma il
 * pacchetto dei commenti sta nella seconda pagina di ogni file onesto, dentro
 * ai primi byte che abbiamo gia' in mano.
 */
function pacchettoCommenti(buf) {
  const vorbis = buf.indexOf(Buffer.from([0x03, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]));
  if (vorbis >= 0) return commentiVorbis(buf.subarray(vorbis + 7));
  const opus = buf.indexOf('OpusTags', 0, 'latin1');
  if (opus >= 0) return commentiVorbis(buf.subarray(opus + 8));
  return new Map();
}

function frequenzaVorbis(buf) {
  const testata = buf.indexOf(Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]));
  if (testata < 0 || testata + 16 > buf.length) return 0;
  return buf.readUInt32LE(testata + 12);
}

/**
 * La granule position dell'ultima pagina Ogg del file.
 *
 * Si legge la coda e si cerca l'ultimo `OggS` all'indietro. 64 KB bastano: una
 * pagina Ogg arriva al massimo a circa 65 KB, quindi l'ultima ci sta dentro
 * per costruzione.
 */
async function ultimoGranulo(file, size) {
  try {
    const quanto = Math.min(65536, size);
    const coda = Buffer.alloc(quanto);
    await file.read(coda, 0, quanto, size - quanto);
    const dove = coda.lastIndexOf('OggS', undefined, 'latin1');
    if (dove < 0 || dove + 14 > coda.length) return null;
    return Number(coda.readBigUInt64LE(dove + 6));
  } catch {
    return null;
  }
}

// -- MP4, M4A e AAC -----------------------------------------------------------

/**
 * Gli atomi MP4 che ci interessano, cercati per nome.
 *
 * Un MP4 e' un albero di scatole annidate, ognuna con lunghezza e nome. Si
 * potrebbe scendere per il percorso giusto — `moov/udta/meta/ilst` — ma il
 * percorso cambia con il programma che ha scritto il file, e i nomi che
 * cerchiamo (`©nam`, `covr`, `mvhd`) non compaiono da nessun'altra parte.
 * Cercarli in orizzontale e' meno elegante e regge molti piu' file.
 */
function* atomi(buf, da = 0, fine = buf.length) {
  let i = da;
  while (i + 8 <= fine) {
    let dimensione = buf.readUInt32BE(i);
    const nome = buf.toString('latin1', i + 4, i + 8);
    let testata = 8;
    // 1 vuol dire che la lunghezza vera e' un intero a 64 bit subito dopo.
    if (dimensione === 1 && i + 16 <= fine) {
      dimensione = Number(buf.readBigUInt64BE(i + 8));
      testata = 16;
    }
    // 0 vuol dire "fino alla fine del file".
    if (dimensione === 0) dimensione = fine - i;
    if (dimensione < testata || i + dimensione > fine) return;
    yield { nome, da: i + testata, a: i + dimensione, dati: buf.subarray(i + testata, i + dimensione) };
    // I contenitori si aprono; le foglie no, o si leggerebbero i loro byte
    // come se fossero atomi e si troverebbe qualunque cosa.
    if (CONTENITORI.has(nome)) yield* atomi(buf, i + testata, i + dimensione);
    i += dimensione;
  }
}

const CONTENITORI = new Set(['moov', 'trak', 'mdia', 'udta', 'ilst', 'meta', '----']);

function daMp4(buf) {
  const campi = new Map();
  let durataMs = null;

  for (const atomo of atomi(buf)) {
    if (atomo.nome === 'mvhd' && atomo.dati.length >= 20) {
      // La versione e' il primo byte: 0 mette scala e durata su 32 bit, 1 su
      // 64. Un file lungo scritto da un telefono recente e' quasi sempre 1.
      const d = atomo.dati;
      const versione = d[0];
      const scala = versione === 1 ? d.readUInt32BE(20) : d.readUInt32BE(12);
      const durata = versione === 1 ? Number(d.readBigUInt64BE(24)) : d.readUInt32BE(16);
      if (scala > 0 && durata > 0) durataMs = Math.round((durata * 1000) / scala);
    } else if (NOMI_MP4[atomo.nome] && !campi.has(NOMI_MP4[atomo.nome])) {
      const valore = valoreMp4(atomo.dati);
      if (valore !== null) campi.set(NOMI_MP4[atomo.nome], valore);
    }
  }

  return {
    titolo: String(campi.get('titolo') ?? ''),
    artista: String(campi.get('artista') ?? ''),
    album: String(campi.get('album') ?? ''),
    durataMs,
    traccia: intero(String(campi.get('traccia') ?? '')),
    anno: intero(String(campi.get('anno') ?? '').slice(0, 4)),
    haCopertina: campi.has('copertina'),
  };
}

const NOMI_MP4 = {
  '©nam': 'titolo',
  '©ART': 'artista',
  '©alb': 'album',
  '©day': 'anno',
  trkn: 'traccia',
  covr: 'copertina',
};

/**
 * Il valore dentro a un atomo di metadati.
 *
 * Sta in un sotto-atomo `data` con quattro byte di tipo e quattro di lingua
 * davanti. Il tipo 1 e' testo UTF-8; 0 e 21 sono numeri binari, ed e' cosi' che
 * si scrive il numero di traccia — `trkn` non e' la stringa "3", e leggerlo
 * come testo darebbe caratteri di controllo.
 */
function valoreMp4(dati) {
  for (const dentro of atomi(dati)) {
    if (dentro.nome !== 'data' || dentro.dati.length < 8) continue;
    const tipo = dentro.dati.readUInt32BE(0) & 0x00ffffff;
    const corpo = dentro.dati.subarray(8);
    if (tipo === 1) return corpo.toString('utf8').trim();
    if (corpo.length >= 4) return String(corpo.readUInt16BE(2));
    if (corpo.length >= 2) return String(corpo.readUInt16BE(0));
    return null;
  }
  return null;
}

function copertinaMp4(buf) {
  for (const atomo of atomi(buf)) {
    if (atomo.nome !== 'covr') continue;
    for (const dentro of atomi(atomo.dati)) {
      if (dentro.nome !== 'data' || dentro.dati.length < 9) continue;
      const tipo = dentro.dati.readUInt32BE(0) & 0x00ffffff;
      // 13 = JPEG, 14 = PNG. Sono gli unici due che si trovano davvero.
      return { tipo: tipo === 14 ? 'image/png' : 'image/jpeg', dati: dentro.dati.subarray(8) };
    }
  }
  return null;
}

// -- WAV ----------------------------------------------------------------------

/**
 * Un WAV non ha tag, ha una durata.
 *
 * Nelle biblioteche vere ce n'e' sempre qualcuno — un riversamento, una traccia
 * esportata — e senza durata finirebbe in coda come un brano di lunghezza
 * ignota, che manda a monte il passaggio automatico al prossimo.
 */
function daWav(buf) {
  if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'RIFF') return null;
  let i = 12;
  let byteAlSecondo = 0;
  while (i + 8 <= buf.length) {
    const nome = buf.toString('latin1', i, i + 4);
    const dimensione = buf.readUInt32LE(i + 4);
    if (nome === 'fmt ' && i + 16 <= buf.length) byteAlSecondo = buf.readUInt32LE(i + 16);
    if (nome === 'data' && byteAlSecondo > 0) {
      return { durataMs: Math.round((dimensione * 1000) / byteAlSecondo) };
    }
    // I blocchi sono allineati a due byte: uno dispari si porta dietro un byte
    // di riempimento che non conta nella dimensione dichiarata.
    i += 8 + dimensione + (dimensione % 2);
  }
  return null;
}

// -- Attrezzi -----------------------------------------------------------------

/** Un intero, o null: `''`, `'0'` e `'sconosciuto'` valgono tutti "non lo so". */
function intero(testo) {
  const n = Number.parseInt(String(testo ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}
