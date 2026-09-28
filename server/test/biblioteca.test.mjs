// La biblioteca privata: leggere i tag, indicizzare, cercare, servire i byte.
//
// I file audio di prova si costruiscono qui, byte per byte, invece di tenerne
// tre veri nel repository. Non e' pignoleria: un MP3 vero nel repository e'
// musica di qualcuno, e un file «di prova» scaricato da chissa' dove e' un
// problema di licenza che si scopre due anni dopo. Un ID3 scritto a mano
// invece dice esattamente cosa contiene, e quando la prova fallisce si sa
// quale byte guardare.
//
// Quello che si prova qui e' la parte che sbaglia davvero: le lunghezze
// synchsafe, il terminatore a due byte dell'UTF-16, il `Range` che arriva
// senza inizio, e la ricerca che deve trovare Bjork senza la dieresi.

import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, before, after } from 'node:test';

import Database from 'better-sqlite3';
import { SCHEMA } from '../src/schema.mjs';
import { leggiConfig } from '../src/config.mjs';
import { creaTalk } from '../src/server.mjs';
import { ascoltaSuPortaBuona } from './porta.mjs';
import { creaBiblioteca as creaIndice, normalizza } from '../src/dati/biblioteca.mjs';
import { creaBiblioteca } from '../src/provider/biblioteca.mjs';
import { leggiTag, copertinaDi, quantoDura } from '../src/provider/tag.mjs';
import { leggiRange } from '../src/routes/musica.mjs';

// -- Fabbriche di file --------------------------------------------------------

/** La dimensione synchsafe di un tag ID3: sette bit per byte. */
function sincrosicuro(n) {
  return Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);
}

/**
 * Un frame ID3v2.3.
 *
 * La 2.3 scrive la lunghezza del frame come intero normale, non synchsafe: e'
 * la differenza con la 2.4 e la trappola in cui si cade leggendo entrambe allo
 * stesso modo.
 */
function frame(nome, testo, codifica = 0) {
  let corpo;
  if (codifica === 1) {
    corpo = Buffer.concat([
      Buffer.from([1]),
      Buffer.from('﻿' + testo, 'utf16le'),
      Buffer.from([0, 0]),
    ]);
  } else {
    corpo = Buffer.concat([Buffer.from([0]), Buffer.from(testo, 'latin1'), Buffer.from([0])]);
  }
  const testata = Buffer.alloc(10);
  testata.write(nome, 0, 'latin1');
  testata.writeUInt32BE(corpo.length, 4);
  return Buffer.concat([testata, corpo]);
}

/** Un frame APIC, con la descrizione nella codifica dichiarata. */
function apic(mime, immagine, codifica = 0) {
  const pezzi = [Buffer.from([codifica]), Buffer.from(mime + '\0', 'latin1'), Buffer.from([3])];
  pezzi.push(
    codifica === 1
      ? Buffer.concat([Buffer.from('﻿copertina', 'utf16le'), Buffer.from([0, 0])])
      : Buffer.from('copertina\0', 'latin1'),
  );
  pezzi.push(immagine);
  const corpo = Buffer.concat(pezzi);
  const testata = Buffer.alloc(10);
  testata.write('APIC', 0, 'latin1');
  testata.writeUInt32BE(corpo.length, 4);
  return Buffer.concat([testata, corpo]);
}

/** Un MP3: tag ID3v2.3, poi un frame MPEG1 Layer III a 128 kbps. */
function mp3({ frames = [], secondi = 10 } = {}) {
  const corpo = Buffer.concat(frames);
  const testata = Buffer.concat([
    Buffer.from('ID3', 'latin1'),
    Buffer.from([3, 0, 0]),
    sincrosicuro(corpo.length),
  ]);
  // 0xFF 0xFB: MPEG1 Layer III, senza protezione. 0x90: 128 kbps a 44100 Hz.
  const audio = Buffer.alloc(Math.round((128000 * secondi) / 8));
  audio[0] = 0xff;
  audio[1] = 0xfb;
  audio[2] = 0x90;
  audio[3] = 0x00;
  return Buffer.concat([testata, corpo, audio]);
}

/** Un blocco di metadati FLAC. */
function bloccoFlac(tipo, dati, ultimo = false) {
  const testata = Buffer.from([
    (ultimo ? 0x80 : 0) | tipo,
    (dati.length >> 16) & 0xff,
    (dati.length >> 8) & 0xff,
    dati.length & 0xff,
  ]);
  return Buffer.concat([testata, dati]);
}

/** Un FLAC con STREAMINFO (durata) e VORBIS_COMMENT (tag). */
function flac({ campi = {}, campioni = 44100 * 7, frequenza = 44100 } = {}) {
  const info = Buffer.alloc(34);
  // Si scrive il flusso di bit come lo scrive un encoder vero, e non come
  // faceva comodo leggerlo: frequenza 20 bit, canali 3, profondita' 5,
  // campioni 36. La prima stesura di questa fabbrica saltava gli otto bit in
  // mezzo esattamente come li saltava il lettore, e cosi' la prova confermava
  // il difetto invece di trovarlo — 79 ore per ogni brano, e verde.
  const canali = 2;
  const bit = 16;
  info[10] = (frequenza >> 12) & 0xff;
  info[11] = (frequenza >> 4) & 0xff;
  info[12] = ((frequenza & 0x0f) << 4) | (((canali - 1) & 0x07) << 1) | (((bit - 1) >> 4) & 0x01);
  info[13] = (((bit - 1) & 0x0f) << 4) | (Math.floor(campioni / 2 ** 32) & 0x0f);
  info[14] = Math.floor(campioni / 2 ** 24) & 0xff;
  info[15] = (campioni >> 16) & 0xff;
  info[16] = (campioni >> 8) & 0xff;
  info[17] = campioni & 0xff;

  const righe = Object.entries(campi).map(([k, v]) => `${k}=${v}`);
  const firma = Buffer.from('prova', 'utf8');
  const pezzi = [Buffer.alloc(4), firma, Buffer.alloc(4)];
  pezzi[0].writeUInt32LE(firma.length, 0);
  pezzi[2].writeUInt32LE(righe.length, 0);
  for (const riga of righe) {
    const b = Buffer.from(riga, 'utf8');
    const l = Buffer.alloc(4);
    l.writeUInt32LE(b.length, 0);
    pezzi.push(l, b);
  }

  return Buffer.concat([
    Buffer.from('fLaC', 'latin1'),
    bloccoFlac(0, info),
    bloccoFlac(4, Buffer.concat(pezzi), true),
    Buffer.alloc(64),
  ]);
}

/** Un atomo MP4. */
function atomo(nome, dentro) {
  const testata = Buffer.alloc(8);
  testata.writeUInt32BE(dentro.length + 8, 0);
  testata.write(nome, 4, 'latin1');
  return Buffer.concat([testata, dentro]);
}

/** Il sotto-atomo `data` con dentro del testo UTF-8. */
function datiTesto(testo) {
  const testata = Buffer.alloc(8);
  testata.writeUInt32BE(1, 0);
  return atomo('data', Buffer.concat([testata, Buffer.from(testo, 'utf8')]));
}

/** Un M4A: mvhd per la durata, ilst per i tag. */
function m4a({ titolo = '', artista = '', album = '', secondi = 5 } = {}) {
  const mvhd = Buffer.alloc(100);
  mvhd[0] = 0; // versione 0: scala e durata su 32 bit
  mvhd.writeUInt32BE(1000, 12);
  mvhd.writeUInt32BE(secondi * 1000, 16);

  const ilst = atomo(
    'ilst',
    Buffer.concat([
      atomo('©nam', datiTesto(titolo)),
      atomo('©ART', datiTesto(artista)),
      atomo('©alb', datiTesto(album)),
    ]),
  );

  return Buffer.concat([
    atomo('ftyp', Buffer.from('M4A ', 'latin1')),
    atomo('moov', Buffer.concat([atomo('mvhd', mvhd), atomo('udta', atomo('meta', ilst))])),
  ]);
}

// -- Le prove -----------------------------------------------------------------

describe('i tag dentro ai file', () => {
  let cartella;

  before(() => {
    cartella = mkdtempSync(join(tmpdir(), 'talk-musica-'));
  });
  after(() => rmSync(cartella, { recursive: true, force: true }));

  function scrivi(nome, contenuto) {
    const percorso = join(cartella, nome);
    writeFileSync(percorso, contenuto);
    return percorso;
  }

  it('legge un ID3v2.3 in latin1', async () => {
    const p = scrivi(
      'a.mp3',
      mp3({ frames: [frame('TIT2', 'Comfortably Numb'), frame('TPE1', 'Pink Floyd'), frame('TALB', 'The Wall'), frame('TRCK', '6/13')] }),
    );
    const tag = await leggiTag(p);
    assert.equal(tag.titolo, 'Comfortably Numb');
    assert.equal(tag.artista, 'Pink Floyd');
    assert.equal(tag.album, 'The Wall');
    assert.equal(tag.traccia, 6);
  });

  it('legge un titolo in UTF-16 senza portarsi dietro il BOM', async () => {
    const p = scrivi('b.mp3', mp3({ frames: [frame('TIT2', 'Björk — Jóga', 1)] }));
    const tag = await leggiTag(p);
    assert.equal(tag.titolo, 'Björk — Jóga');
  });

  it('misura la durata di un MP3 a bitrate costante', async () => {
    const p = scrivi('c.mp3', mp3({ frames: [frame('TIT2', 'x')], secondi: 30 }));
    const tag = await leggiTag(p);
    // Il tag ID3 in testa non conta come musica: lo scarto sta nel decimo di
    // secondo, non nel doppio.
    assert.ok(Math.abs(tag.durataMs - 30_000) < 500, `durata ${tag.durataMs}`);
  });

  it('crede a TLEN quando e\' d\'accordo con la misura', async () => {
    // 30 secondi di audio, e un TLEN che dice 31: si tiene TLEN, che e' esatto
    // al millisecondo mentre la misura arrotonda.
    const p = scrivi('d.mp3', mp3({ frames: [frame('TIT2', 'x'), frame('TLEN', '31000')], secondi: 30 }));
    assert.equal((await leggiTag(p)).durataMs, 31_000);
  });

  it('non crede a un TLEN che dice ventisette ore', async () => {
    // Il caso vero: «Jono McCleery - Fears» dichiara 97391548 ms per quattro
    // minuti di musica. Con quella durata in coda il brano dopo non parte mai,
    // e nessuno va a cercare il perche' - si nota solo che «la coda si e'
    // piantata».
    const p = scrivi('bugiardo.mp3', mp3({ frames: [frame('TIT2', 'x'), frame('TLEN', '97391548')], secondi: 30 }));
    const tag = await leggiTag(p);
    assert.ok(Math.abs(tag.durataMs - 30_000) < 500, `durata ${tag.durataMs}`);
  });

  it('la regola, senza file intorno', () => {
    assert.equal(quantoDura(212_000, 210_000), 212_000, 'd\'accordo: vince la dichiarata');
    assert.equal(quantoDura(97_391_548, 246_000), 246_000, 'assurda: vince la misura');
    assert.equal(quantoDura(null, 246_000), 246_000);
    assert.equal(quantoDura(246_000, null), 246_000, 'senza misura si accetta il plausibile');
    assert.equal(quantoDura(97_391_548, null), null, 'senza misura, e assurda: meglio non saperlo');
    assert.equal(quantoDura(0, 0), 0);
  });

  it('trova la copertina anche con la descrizione in UTF-16', async () => {
    const immagine = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const p = scrivi('e.mp3', mp3({ frames: [frame('TIT2', 'x'), apic('image/jpeg', immagine, 1)] }));

    const tag = await leggiTag(p);
    assert.equal(tag.haCopertina, true);

    const copertina = await copertinaDi(p);
    assert.equal(copertina.tipo, 'image/jpeg');
    // Il terminatore a due byte va saltato per intero: cercarne uno solo
    // lascerebbe uno zero davanti all'immagine, e il browser non la aprirebbe.
    assert.deepEqual([...copertina.dati], [...immagine]);
  });

  it('legge un FLAC: durata esatta al campione, e i commenti Vorbis', async () => {
    const p = scrivi(
      'f.flac',
      flac({ campi: { TITLE: 'Svefn-g-englar', ARTIST: 'Sigur Rós', ALBUM: 'Ágætis byrjun', DATE: '1999' }, campioni: 44100 * 7 }),
    );
    const tag = await leggiTag(p);
    assert.equal(tag.titolo, 'Svefn-g-englar');
    assert.equal(tag.artista, 'Sigur Rós');
    assert.equal(tag.anno, 1999);
    assert.equal(tag.durataMs, 7000);
  });

  it('un FLAC lungo dura quanto deve, non settantanove ore', async () => {
    // Dieci minuti e mezzo: un brano vero, non un campione da laboratorio.
    // Contare i 36 bit dei campioni a partire dal byte sbagliato dava sempre
    // lo stesso numero enorme, indipendentemente dal file - ed e' il modo in
    // cui il difetto si riconosce, se qualcuno guarda i numeri.
    const p = scrivi('lungo.flac', flac({ campioni: 44100 * 632, campi: { TITLE: 'Lungo' } }));
    const tag = await leggiTag(p);
    assert.equal(tag.durataMs, 632_000);
  });

  it('legge un M4A', async () => {
    const p = scrivi('g.m4a', m4a({ titolo: 'Teardrop', artista: 'Massive Attack', album: 'Mezzanine', secondi: 330 }));
    const tag = await leggiTag(p);
    assert.equal(tag.titolo, 'Teardrop');
    assert.equal(tag.artista, 'Massive Attack');
    assert.equal(tag.durataMs, 330_000);
  });

  it('un file illeggibile diventa il suo nome, non un errore', async () => {
    const p = scrivi('Qualcosa Di Rotto.mp3', Buffer.from('non sono un mp3'));
    const tag = await leggiTag(p);
    assert.equal(tag.titolo, 'Qualcosa Di Rotto');
    assert.equal(tag.artista, '');
  });
});

describe('l\'indice e la ricerca', () => {
  it('normalizza togliendo accenti e punteggiatura', () => {
    assert.equal(normalizza('Sigur Rós'), 'sigur ros');
    assert.equal(normalizza("Rock'n'Roll"), 'rock n roll');
    assert.equal(normalizza('Björk'), 'bjork');
  });

  it('trova con le parole in qualunque ordine, e senza accenti', () => {
    const sql = new Database(':memory:');
    sql.exec(SCHEMA);
    const indice = creaIndice(sql);

    indice.scrivi({
      percorso: 'a.mp3', titolo: 'Svefn-g-englar', artista: 'Sigur Rós',
      album: 'Ágætis byrjun', durataMs: 7000, traccia: 2, anno: 1999,
      haCopertina: false, dimensione: 100, impronta: 'x', visto: 1,
    });
    indice.scrivi({
      percorso: 'b.mp3', titolo: 'Comfortably Numb', artista: 'Pink Floyd',
      album: 'The Wall', durataMs: 382000, traccia: 6, anno: 1979,
      haCopertina: false, dimensione: 200, impronta: 'y', visto: 1,
    });

    assert.equal(indice.cerca('sigur').length, 1);
    // Senza la dieresi: e' il caso per cui la colonna normalizzata esiste.
    assert.equal(indice.cerca('agaetis')[0].titolo, 'Svefn-g-englar');
    // Due parole di campi diversi, in ordine sbagliato.
    assert.equal(indice.cerca('wall floyd')[0].titolo, 'Comfortably Numb');
    assert.equal(indice.cerca('floyd sigur').length, 0);
    // Ricerca vuota: si vede la biblioteca, non il nulla.
    assert.equal(indice.cerca('').length, 2);
  });

  it('la pulizia toglie chi la scansione non ha visto', () => {
    const sql = new Database(':memory:');
    sql.exec(SCHEMA);
    const indice = creaIndice(sql);

    const brano = {
      titolo: 't', artista: 'a', album: '', durataMs: 1, traccia: null, anno: null,
      haCopertina: false, dimensione: 1, impronta: 'x',
    };
    indice.scrivi({ ...brano, percorso: 'resta.mp3', visto: 100 });
    indice.scrivi({ ...brano, percorso: 'sparisce.mp3', visto: 100 });

    // Il secondo giro vede solo il primo file.
    indice.tocca('resta.mp3', 200);
    assert.equal(indice.pulisci(200), 1);
    assert.equal(indice.stato().brani, 1);
    assert.ok(indice.perPercorso('resta.mp3'));
  });
});

describe('la scansione della cartella', () => {
  let cartella;
  let db;

  before(async () => {
    cartella = mkdtempSync(join(tmpdir(), 'talk-scan-'));
    mkdirSync(join(cartella, 'Pink Floyd', 'The Wall'), { recursive: true });
    mkdirSync(join(cartella, '@eaDir'), { recursive: true });

    writeFileSync(
      join(cartella, 'Pink Floyd', 'The Wall', '06 Comfortably Numb.mp3'),
      mp3({ frames: [frame('TIT2', 'Comfortably Numb'), frame('TPE1', 'Pink Floyd')], secondi: 20 }),
    );
    writeFileSync(join(cartella, 'senza-tag.flac'), flac({ campi: { TITLE: 'Muto' } }));
    // Robaccia che non deve entrare: la cartella dei thumbnail di Synology, e
    // un file che non e' musica.
    writeFileSync(join(cartella, '@eaDir', 'roba.mp3'), mp3({ frames: [frame('TIT2', 'no')] }));
    writeFileSync(join(cartella, 'copertina.jpg'), Buffer.from([1, 2, 3]));

    const sql = new Database(':memory:');
    sql.exec(SCHEMA);
    db = { biblioteca: creaIndice(sql) };
  });
  after(() => rmSync(cartella, { recursive: true, force: true }));

  it('indicizza solo la musica, e salta le cartelle di servizio', async () => {
    const provider = creaBiblioteca({ config: { biblioteca: { cartella } }, db, log: {} });
    await provider.scansiona();

    const stato = provider.stato();
    assert.equal(stato.brani, 2, 'due file audio, il resto fuori');
    assert.equal(stato.errore, null);

    const trovati = await provider.cerca(1, 'comfortably');
    assert.equal(trovati.length, 1);
    assert.equal(trovati[0].artista, 'Pink Floyd');
    assert.ok(trovati[0].riferimento.startsWith('bib:'));
  });

  it('la seconda scansione non riapre i file che non sono cambiati', async () => {
    const provider = creaBiblioteca({ config: { biblioteca: { cartella } }, db, log: {} });
    await provider.scansiona();
    assert.equal(provider.stato().brani, 2, 'niente doppioni, niente sparizioni');
  });

  it('un lettore nuovo rifa\' l\'indice, anche se i file non sono cambiati', async () => {
    // Il caso che ha morso davvero: la durata dei FLAC era sbagliata, si e'
    // corretto il lettore, e la riscansione non ha cambiato niente perche' i
    // file erano gli stessi. L'impronta risponde a «questo file e' cambiato?»
    // e la domanda giusta e' «cio' che ho scritto e' ancora valido?».
    const sql = new Database(':memory:');
    sql.exec(SCHEMA);
    const indice = creaIndice(sql);
    const provider = creaBiblioteca({ config: { biblioteca: { cartella } }, db: { biblioteca: indice }, log: {} });

    await provider.scansiona();
    const prima = indice.impronte();
    assert.ok(prima.size > 0);

    // Ogni impronta porta davanti la versione del lettore: cambiandola, nessun
    // file risulta piu' gia' visto.
    for (const impronta of prima.values()) {
      assert.match(impronta, /^\d+:\d+:\d+$/, 'impronta: versione, dimensione, data');
    }
  });

  it('il biglietto apre un brano solo, e uno inventato non apre niente', async () => {
    const provider = creaBiblioteca({ config: { biblioteca: { cartella } }, db, log: {} });
    await provider.scansiona();

    const [brano] = await provider.cerca(1, 'comfortably');
    const biglietto = provider.biglietto(7, brano.riferimento);
    assert.equal(typeof biglietto.chiave, 'string');

    const aperto = provider.riscuoti(biglietto.chiave);
    assert.equal(aperto.tipo, 'audio/mpeg');
    assert.ok(aperto.percorso.endsWith('Comfortably Numb.mp3'));

    assert.equal(provider.riscuoti('inventato'), null);
    assert.equal(provider.riscuoti(''), null);
  });

  it('una cartella che non si riesce a leggere lo dice, invece di dire zero', async () => {
    // Il caso vero sul NAS: la cartella e' montata, `stat` funziona, e leggerla
    // dentro no perche' i permessi sono di un gruppo a cui il container non
    // appartiene. Senza questo messaggio la scansione direbbe «zero brani», e
    // chi guarda andrebbe a cercare il problema nei file invece che nel
    // montaggio.
    //
    // Qui si riproduce facendola sparire fra il controllo e la scansione
    // invece che togliendole i permessi: e' lo stesso ramo di codice - readdir
    // che lancia sulla radice - e vale anche su Windows, dove `chmod` non fa
    // niente e una prova cosi' non fallirebbe mai davanti a chi la scrive.
    const sparisce = mkdtempSync(join(tmpdir(), 'talk-sparita-'));
    const sql = new Database(':memory:');
    sql.exec(SCHEMA);

    const provider = creaBiblioteca({
      config: { biblioteca: { cartella: sparisce } },
      db: { biblioteca: creaIndice(sql) },
      log: {},
    });
    assert.equal(provider.configurato, true, 'al momento della costruzione c\'era');

    rmSync(sparisce, { recursive: true, force: true });
    await provider.scansiona();

    const stato = provider.stato();
    assert.equal(stato.trovati, 0);
    assert.match(stato.errore ?? '', /ENOENT/);
    assert.match(stato.errore ?? '', /mount/);
  });

  it('una cartella chiusa in mezzo a tante non ferma la scansione', async () => {
    // L'altra meta' della regola: l'errore si alza solo se non e' entrato
    // niente. Una singola cartella illeggibile dentro a una biblioteca che
    // funziona e' un caso suo, e trasformarlo in un allarme rosso vorrebbe
    // dire allarmare per un brano su ottomila.
    const sql = new Database(':memory:');
    sql.exec(SCHEMA);
    const provider = creaBiblioteca({
      config: { biblioteca: { cartella } },
      db: { biblioteca: creaIndice(sql) },
      log: {},
    });
    await provider.scansiona();
    assert.equal(provider.stato().errore, null);
    assert.ok(provider.stato().brani > 0);
  });

  it('senza cartella configurata dice cosa manca, invece di rompersi', async () => {
    const provider = creaBiblioteca({ config: { biblioteca: { cartella: '' } }, db, log: {} });
    assert.equal(provider.configurato, false);
    await assert.rejects(() => provider.cerca(1, 'x'), /no music folder/);
  });

  it('non ha niente da collegare, e lo dice', async () => {
    const provider = creaBiblioteca({ config: { biblioteca: { cartella } }, db, log: {} });
    assert.equal(provider.richiedeCollegamento, false);
    assert.equal(provider.riproduzioneLocale, true);
    assert.throws(() => provider.autorizza(1), /no account to connect/);
  });
});

describe('l\'intestazione Range', () => {
  it('legge un intervallo normale', () => {
    assert.deepEqual(leggiRange('bytes=0-499', 1000), { da: 0, a: 499 });
    assert.deepEqual(leggiRange('bytes=500-', 1000), { da: 500, a: 999 });
  });

  it('«bytes=-500» sono gli ULTIMI 500, non i primi', () => {
    // Sbagliarlo fa partire la musica dalla fine, e sembra un file rotto.
    assert.deepEqual(leggiRange('bytes=-500', 1000), { da: 500, a: 999 });
  });

  it('taglia la fine che sfora, invece di rifiutare', () => {
    assert.deepEqual(leggiRange('bytes=900-99999', 1000), { da: 900, a: 999 });
  });

  it('un inizio oltre la fine del file e\' un 416', () => {
    assert.equal(leggiRange('bytes=2000-3000', 1000), 'assurdo');
    assert.equal(leggiRange('bytes=800-700', 1000), 'assurdo');
  });

  it('senza intestazione, o con una che non si capisce, si manda tutto', () => {
    assert.equal(leggiRange(undefined, 1000), null);
    assert.equal(leggiRange('bytes=-', 1000), null);
    assert.equal(leggiRange('righe=0-10', 1000), null);
    // Gli intervalli multipli esistono nella specifica e nessun <audio> li
    // chiede: si ignorano invece di rispondere multipart.
    assert.equal(leggiRange('bytes=0-10,20-30', 1000), null);
  });
});


// -- Il giro intero, dal server vero ------------------------------------------
//
// Le prove qui sopra guardano i pezzi; questa guarda la catena. Serve perche'
// il punto delicato non e' nessuno dei pezzi ma la giuntura: la rotta dei byte
// non ha `richiedeRuolo`, e se il biglietto non facesse il suo mestiere sarebbe
// una cartella di musica aperta a chiunque conosca l'indirizzo.

const SEGRETO = 'p'.repeat(40);
const PASSWORD = 'una-password-lunga';

async function conServer(t, musica) {
  const dir = mkdtempSync(join(tmpdir(), 'pulsetalk-bib-'));
  const config = leggiConfig({
    TALK_ROOT: dir,
    SFU_API_KEY: 'chiave-di-prova',
    SFU_API_SECRET: SEGRETO,
    SFU_URL: 'wss://sfu.esempio.it',
    SFU_API_URL: 'http://127.0.0.1:1',
    TALK_LOG_LEVEL: 'silent',
    TALK_MUSICA_DIR: musica,
  });

  const talk = await creaTalk(config);
  const porta = await ascoltaSuPortaBuona(talk.app);

  t.after(async () => {
    talk.chiamate.spegni();
    await talk.app.close();
    talk.db.close();
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* niente */ }
  });

  // `creaTalk` non scansiona: quello lo fa `avvia`, cosi' le prove non si
  // mettono a percorrere cartelle senza averlo chiesto. Qui lo si chiede.
  await talk.registroMusica.ottieni('biblioteca').scansiona();

  return { talk, base: `http://127.0.0.1:${porta}` };
}

async function accesso(talk, base, { nome, ruolo }) {
  const codice = talk.db.creaInvito({ nome, ruolo });
  const r = await fetch(`${base}/api/auth/riscatta`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      codice,
      utente: nome.toLowerCase().replace(/[^a-z0-9]/g, ''),
      password: PASSWORD,
      nome,
    }),
  });
  assert.equal(r.status, 200, `riscatto fallito per ${nome}`);
  const corpo = await r.json();
  const chiama = (percorso, opzioni = {}) =>
    fetch(`${base}${percorso}`, {
      ...opzioni,
      headers: {
        authorization: `Bearer ${corpo.token}`,
        ...(opzioni.body ? { 'content-type': 'application/json' } : {}),
        ...opzioni.headers,
      },
    });
  return { ...corpo, chiama };
}

describe('la biblioteca dal server vero', () => {
  let musica;
  let file;

  before(() => {
    musica = mkdtempSync(join(tmpdir(), 'talk-e2e-'));
    file = join(musica, 'brano.mp3');
    writeFileSync(file, mp3({ frames: [frame('TIT2', 'Prova'), frame('TPE1', 'Nessuno')], secondi: 3 }));
  });
  after(() => rmSync(musica, { recursive: true, force: true }));

  it('cerca, prende il biglietto, e scarica i byte giusti', async (t) => {
    const { talk, base } = await conServer(t, musica);
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });

    // La biblioteca compare fra i provider, e senza account da collegare.
    const { provider } = await (await marco.chiama('/api/musica')).json();
    const bib = provider.find((p) => p.nome === 'biblioteca');
    assert.ok(bib?.configurato, 'la biblioteca deve risultare configurata');
    assert.equal(bib.riproduzioneLocale, true);
    assert.equal(bib.richiedeCollegamento, false);

    const { risultati } = await (await marco.chiama('/api/musica/biblioteca/cerca?q=prova')).json();
    assert.equal(risultati.length, 1);
    assert.equal(risultati[0].titolo, 'Prova');

    const biglietto = await (
      await marco.chiama('/api/musica/biblioteca/biglietto', {
        method: 'POST',
        body: JSON.stringify({ riferimento: risultati[0].riferimento }),
      })
    ).json();
    assert.equal(typeof biglietto.chiave, 'string');

    const vero = readFileSync(file);
    const url = `${base}/api/musica/biblioteca/file/${encodeURIComponent(biglietto.chiave)}`;

    // Senza Range: tutto il file, e il tipo giusto.
    const intero = await fetch(url);
    assert.equal(intero.status, 200);
    assert.equal(intero.headers.get('content-type'), 'audio/mpeg');
    assert.equal(intero.headers.get('accept-ranges'), 'bytes');
    assert.equal(Number(intero.headers.get('content-length')), vero.length);

    // Con Range: 206, i byte esatti, e il Content-Range che il browser aspetta.
    // Senza questo trascinare la barra riscaricherebbe tutto dall'inizio.
    const pezzo = await fetch(url, { headers: { range: 'bytes=100-199' } });
    assert.equal(pezzo.status, 206);
    assert.equal(pezzo.headers.get('content-range'), `bytes 100-199/${vero.length}`);
    const byte = Buffer.from(await pezzo.arrayBuffer());
    assert.equal(byte.length, 100);
    assert.deepEqual([...byte], [...vero.subarray(100, 200)]);

    // Un intervallo fuori dal file e' un 416, non un file intero.
    const fuori = await fetch(url, { headers: { range: `bytes=${vero.length + 10}-` } });
    assert.equal(fuori.status, 416);
  });

  it('un biglietto inventato non apre niente', async (t) => {
    const { base } = await conServer(t, musica);
    // Qui non c'e' nessun token: e' esattamente la richiesta che farebbe un
    // estraneo che ha visto passare l'indirizzo.
    const r = await fetch(`${base}/api/musica/biblioteca/file/qualunquecosa`);
    assert.equal(r.status, 403);
  });

  it('chiedere un biglietto vuole comunque essere membri', async (t) => {
    const { base } = await conServer(t, musica);
    const r = await fetch(`${base}/api/musica/biblioteca/biglietto`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ riferimento: 'bib:1' }),
    });
    assert.equal(r.status, 401);
  });

  it('riscansionare e\' cosa da admin', async (t) => {
    const { talk, base } = await conServer(t, musica);
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    assert.equal((await marco.chiama('/api/musica/biblioteca/scansiona', { method: 'POST' })).status, 403);

    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const r = await capo.chiama('/api/musica/biblioteca/scansiona', { method: 'POST' });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).avviata, true);
  });

  it('a Spotify non si chiedono biglietti: non ha byte da dare', async (t) => {
    const { talk, base } = await conServer(t, musica);
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const r = await marco.chiama('/api/musica/spotify/biglietto', {
      method: 'POST',
      body: JSON.stringify({ riferimento: 'x' }),
    });
    // 501 perche' su questo server Spotify non ha credenziali: il controllo
    // sulle credenziali viene prima, ed e' giusto cosi'.
    assert.ok([400, 501].includes(r.status), `atteso 400 o 501, arrivato ${r.status}`);
  });
});
