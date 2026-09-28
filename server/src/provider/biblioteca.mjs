// provider/biblioteca.mjs - la propria musica, su un NAS, ascoltata insieme.
//
// L'altro provider di musica. Spotify comanda il player che quella persona ha
// gia' aperto; qui non c'e' nessun player da comandare — c'e' una cartella di
// file, e a suonarli e' il client stesso con un `<audio>`, esattamente come
// GuardaInsieme fa con YouTube. Il metronomo e' lo stesso: la sessione dice
// quale brano e da che punto, e ogni computer ci si mette a tempo da solo.
//
// E' la differenza che il resto del programma deve conoscere, e sta tutta in
// `riproduzioneLocale`: chi ce l'ha non chiama `/allinea`, perche' non c'e'
// niente da allineare dall'altra parte del mondo.
//
// ## Cosa NON fa
//
// Non tocca i file. Non rinomina, non riscrive tag, non cancella, non converte.
// Legge una cartella che appartiene a qualcun altro — a chi ha passato dieci
// anni a ordinarla — e l'unica cosa che ci scrive e' niente. Chi vuole
// correggere un titolo lo fa con il programma con cui ha sempre organizzato la
// propria musica, e poi riscansiona.
//
// ## Come arrivano i byte al client
//
// Attraverso il server, e non dal dominio che serve la cartella. Costa banda al
// NAS — banda verso se stesso, la musica e' gia' li' — e in cambio da' due cose
// che dall'altra parte non ci sono: lo stream sta dietro all'autenticazione di
// PulseTalk, quindi ascolta chi e' membro e nessun altro; e funziona anche per
// chi e' fuori casa, perche' passa dallo stesso indirizzo del server invece che
// da un host raggiungibile solo sulla rete locale.
//
// Il gettone e' l'unico modo per farlo davvero. Un `<audio src="...">` non
// manda intestazioni, quindi l'`Authorization: Bearer` di tutte le altre
// chiamate qui non si puo' usare; e mettere il token della sessione nell'URL
// vorrebbe dire scriverlo nei log del server, nella cronologia e in qualunque
// proxy in mezzo. Quindi si emette un biglietto: vale per **un** brano, per due
// ore, per **quella** persona, e vive in memoria. Al riavvio del container
// scade tutto, e il client ne chiede un altro senza accorgersene.

import { createReadStream, statSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ESTENSIONI, TIPI, copertinaDi, leggiTag } from './tag.mjs';
import { ErroreProvider } from './musica.mjs';
import { frase, riempi } from '../frasi.mjs';

/** Quanto vale un biglietto. Due ore: piu' lungo di qualunque brano, e di una pausa. */
const BIGLIETTO_MS = 2 * 60 * 60 * 1000;

/** Quanti file si leggono insieme durante la scansione. */
const INSIEME = 8;

/**
 * La versione del lettore dei tag, dentro all'impronta.
 *
 * Serve perche' l'impronta risponde alla domanda «questo file e' cambiato?», e
 * quella non e' la domanda giusta: quella giusta e' «cio' che ho scritto
 * nell'indice e' ancora valido?». Il 6 settembre 2026 la durata dei FLAC era
 * sbagliata di un byte - settantanove ore per ogni brano - e correggere il
 * lettore non bastava: i file non erano cambiati, la riscansione li saltava
 * tutti, e l'indice restava con dentro i numeri vecchi. Chi amministra avrebbe
 * dovuto sapere di dover svuotare una tabella a mano.
 *
 * Alzando questo numero l'indice si rifa' da solo al primo avvio. Si alza ogni
 * volta che tag.mjs comincia a leggere qualcosa in modo diverso.
 */
const LETTURA = 3;

/** Le cartelle che non contengono musica e che rallenterebbero e basta. */
const SALTA = new Set(['.git', '@eaDir', '#recycle', '.DS_Store', 'node_modules', '.Trash-1000']);

/**
 * Se quella cartella esiste davvero, adesso.
 *
 * Serve perche' scrivere il percorso non basta a farlo esistere: il caso
 * normale in cui non esiste e' che qualcuno abbia messo TALK_MUSICA_DIR nel
 * .env e si sia dimenticato di scommentare il montaggio nel docker-compose.
 * Senza questo controllo il provider si direbbe configurato, la scansione
 * troverebbe zero file, e il pannello mostrerebbe una biblioteca vuota - che
 * e' la stessa faccia di una biblioteca che non c'e', ma senza dire quale
 * delle due.
 */
function esiste(percorso) {
  try {
    return statSync(percorso).isDirectory();
  } catch {
    return false;
  }
}

export function creaBiblioteca({ config, db, log = console } = {}) {
  const cartella = config?.biblioteca?.cartella ?? '';
  const radice = cartella && esiste(resolve(cartella)) ? resolve(cartella) : '';
  const etichetta = config?.biblioteca?.nome || 'Biblioteca';

  /** I biglietti vivi: chiave -> { brano, utente, scade }. */
  const biglietti = new Map();

  /** Lo stato dell'ultima scansione, per il pannello. */
  let scansione = { inCorso: false, ultima: null, trovati: 0, errore: null };

  function esigiCartella() {
    if (!radice) {
      throw new ErroreProvider(
        frase('no music folder configured on this server'),
        501,
      );
    }
  }

  /**
   * Il percorso vero di un brano, e la garanzia che sia dentro alla cartella.
   *
   * Il controllo finale non e' una cintura di sicurezza in piu': e' l'unica.
   * L'indice contiene percorsi relativi scritti dalla scansione, quindi in
   * teoria non possono uscire — ma «in teoria» e' esattamente il genere di
   * ragionamento che regge finche' qualcuno non mette un collegamento
   * simbolico nella cartella della musica. Qui si risolve e si verifica, e un
   * file fuori dalla radice non si serve, punto.
   */
  function percorsoDi(riga) {
    const assoluto = resolve(radice, riga.percorso);
    if (assoluto !== radice && !assoluto.startsWith(radice + sep)) {
      throw new ErroreProvider(frase('path outside the library'), 403);
    }
    return assoluto;
  }

  /** `bib:12` -> la riga dell'indice, o un errore parlante. */
  function branoDa(riferimento) {
    const testo = String(riferimento ?? '');
    const id = testo.startsWith('bib:') ? testo.slice(4) : testo;
    const riga = db.biblioteca.perId(id);
    if (!riga) throw new ErroreProvider(frase('this track is no longer in the library'), 404);
    return riga;
  }

  // -- La scansione -----------------------------------------------------------

  /**
   * Tutti i file audio sotto una cartella, senza tenerli tutti in memoria.
   *
   * `chiuse` conta le cartelle che non si sono potute aprire. Serve a non far
   * finire in silenzio l'unico guasto probabile: la cartella e' montata, si
   * riesce a fare stat, e leggerla dentro no perche' i permessi sono di un
   * gruppo a cui il container non appartiene. Senza il conteggio la scansione
   * direbbe «zero brani», che e' la stessa faccia di una cartella vuota — e
   * chi guarda va a cercare il problema nei file invece che nel montaggio.
   */
  async function* percorsi(dove, profondita = 0, chiuse = { quante: 0, prima: null }) {
    // Venti livelli sono piu' di qualunque «Artista/Album/CD1»: oltre, quasi
    // sempre c'e' un collegamento simbolico che punta all'indietro.
    if (profondita > 20) return;
    let voci;
    try {
      voci = await readdir(dove, { withFileTypes: true });
    } catch (errore) {
      chiuse.quante++;
      if (!chiuse.prima) chiuse.prima = errore;
      return;
    }
    for (const voce of voci) {
      if (voce.name.startsWith('.') || SALTA.has(voce.name)) continue;
      const percorso = join(dove, voce.name);
      if (voce.isDirectory()) {
        yield* percorsi(percorso, profondita + 1, chiuse);
      } else if (voce.isFile()) {
        const punto = voce.name.lastIndexOf('.');
        if (punto > 0 && ESTENSIONI.has(voce.name.slice(punto).toLowerCase())) yield percorso;
      }
    }
  }

  /**
   * Rifare l'indice.
   *
   * Non e' «cancella e ricomincia»: dei file gia' visti si guarda l'impronta —
   * dimensione e data di modifica — e chi non e' cambiato non viene riaperto.
   * Su ottomila brani e' la differenza fra due minuti e due secondi, ed e' cio'
   * che permette di far ripartire la scansione a ogni avvio del container senza
   * che nessuno se ne accorga.
   */
  async function scansiona() {
    esigiCartella();
    if (scansione.inCorso) return scansione;

    const visto = Date.now();
    scansione = { inCorso: true, ultima: scansione.ultima, trovati: 0, errore: null };

    try {
      const gia = db.biblioteca.impronte();
      const chiuse = { quante: 0, prima: null };
      let lotto = [];
      let trovati = 0;

      const svuota = async () => {
        await Promise.all(lotto.map((p) => indicizza(p, gia, visto)));
        lotto = [];
      };

      for await (const percorso of percorsi(radice, 0, chiuse)) {
        trovati++;
        lotto.push(percorso);
        if (lotto.length >= INSIEME) await svuota();
        if (trovati % 1000 === 0) log.info?.({ trovati }, 'biblioteca: scansione in corso');
      }
      await svuota();

      // Una cartella chiusa in mezzo a ottomila e' un caso suo e non ferma
      // niente. Ma se non si e' aperta *nemmeno la radice*, non c'e' nessuna
      // biblioteca da scansionare: quasi sempre e' il montaggio, ed e' la
      // frase che deve arrivare a chi amministra invece di «zero brani».
      const chiusa = chiuse.quante > 0 && trovati === 0;
      const errore = chiusa
        ? riempi(
            'the folder {cartella} cannot be read ({codice}): check the mount. EACCES almost always means the container is not in the group that owns the folder; ENOENT that the mount is not there',
            { cartella: radice, codice: chiuse.prima?.code ?? 'unknown' },
          )
        : null;

      const spariti = chiusa ? 0 : db.biblioteca.pulisci(visto);
      scansione = { inCorso: false, ultima: Date.now(), trovati, errore };
      if (errore) log.warn?.({ chiuse: chiuse.quante }, `biblioteca: ${errore}`);
      else log.info?.({ trovati, spariti, chiuse: chiuse.quante }, 'biblioteca: scansione finita');
    } catch (errore) {
      scansione = { inCorso: false, ultima: scansione.ultima, trovati: 0, errore: errore.message };
      log.warn?.({ err: errore }, 'biblioteca: scansione fallita');
    }
    return scansione;
  }

  async function indicizza(percorso, gia, visto) {
    try {
      const info = await stat(percorso);
      const relativo = relative(radice, percorso);
      const impronta = `${LETTURA}:${info.size}:${Math.floor(info.mtimeMs)}`;

      // Non e' cambiato: si segna che c'e' ancora e non si riapre. Toccarlo
      // serve, o la pulizia di fine giro lo darebbe per cancellato.
      if (gia.get(relativo) === impronta) {
        db.biblioteca.tocca(relativo, visto);
        return;
      }

      const tag = await leggiTag(percorso);
      db.biblioteca.scrivi({
        percorso: relativo,
        titolo: tag.titolo,
        artista: tag.artista,
        album: tag.album,
        durataMs: tag.durataMs,
        traccia: tag.traccia,
        anno: tag.anno,
        haCopertina: tag.haCopertina,
        dimensione: info.size,
        impronta,
        visto,
      });
    } catch {
      // Un file che sparisce a meta' scansione, o che non si riesce ad aprire,
      // non ferma il giro: e' un brano in meno, non una biblioteca in meno.
    }
  }

  // -- Il provider ------------------------------------------------------------

  return {
    nome: 'biblioteca',
    etichetta,
    configurato: !!radice,

    /** Suona il client, non un servizio: niente `/allinea`, niente dispositivi. */
    riproduzioneLocale: true,
    /** Non c'e' nessun account da collegare: la biblioteca e' del server. */
    richiedeCollegamento: false,

    limiti: {
      ricerca: 'Al massimo quaranta risultati per ricerca.',
      cartella: radice || null,
    },

    /**
     * Cercare nella biblioteca.
     *
     * `utenteId` non serve — la biblioteca e' la stessa per tutti — ma la firma
     * resta quella del contratto in `musica.mjs`: un provider che si comporta
     * diversamente dagli altri e' un provider che va ricordato in cinque punti
     * diversi del programma.
     */
    async cerca(_utenteId, q) {
      esigiCartella();
      return db.biblioteca.cerca(q, 40).map(riga => ({
        riferimento: `bib:${riga.id}`,
        titolo: riga.titolo,
        artista: riga.artista,
        album: riga.album,
        durata: riga.durataMs,
        // Niente copertina nei risultati, e non e' una mancanza: mandarla
        // qui vorrebbe dire quaranta immagini dentro alla risposta di una
        // ricerca, o quaranta biglietti per mostrarle. Quella del brano che
        // sta suonando si chiede con il suo biglietto, ed e' una sola.
        copertina: null,
      }));
    },

    /**
     * Un biglietto per ascoltare **questo** brano.
     *
     * Per brano e non per biblioteca: un URL che vale per tutto, se finisce in
     * un log o in una cronologia, vale per tutto. Il client ne chiede uno a
     * ogni cambio di brano, che e' un giro in piu' ogni tre minuti.
     */
    biglietto(utenteId, riferimento) {
      esigiCartella();
      const brano = branoDa(riferimento);
      const chiave = randomBytes(24).toString('base64url');
      biglietti.set(chiave, { brano: brano.id, utente: utenteId, scade: Date.now() + BIGLIETTO_MS });
      pota();
      return {
        chiave,
        durataMs: brano.durataMs,
        titolo: brano.titolo,
        artista: brano.artista,
        haCopertina: !!brano.haCopertina,
      };
    },

    /** Il brano che un biglietto apre, o null se e' scaduto o inventato. */
    riscuoti(chiave) {
      const voce = biglietti.get(String(chiave ?? ''));
      if (!voce) return null;
      if (voce.scade <= Date.now()) {
        biglietti.delete(String(chiave));
        return null;
      }
      const riga = db.biblioteca.perId(voce.brano);
      if (!riga) return null;
      const punto = riga.percorso.lastIndexOf('.');
      return {
        riga,
        percorso: percorsoDi(riga),
        tipo: TIPI[riga.percorso.slice(punto).toLowerCase()] ?? 'application/octet-stream',
      };
    },

    /** I byte di un pezzo di file, per rispondere a una richiesta con Range. */
    flusso(percorso, da, a) {
      return createReadStream(percorso, { start: da, end: a });
    },

    async copertina(chiave) {
      const aperto = this.riscuoti(chiave);
      if (!aperto) return null;
      return copertinaDi(aperto.percorso);
    },

    scansiona,

    stato() {
      return { ...db.biblioteca.stato(), ...scansione, cartella: radice || null };
    },

    // -- Cio' che un provider deve avere, e qui non ha senso ------------------
    //
    // Non si lancia «non implementato» e basta: si dice *perche'*. Chi arriva
    // qui da una rotta generica sta chiedendo a una cartella di file di fare
    // una cosa che sanno fare i servizi, e la risposta utile e' che quella cosa
    // qui non serve — non che il programma e' rotto.

    autorizza() {
      throw new ErroreProvider(frase('the server library has no account to connect'), 400);
    },
    async scambia() {
      throw new ErroreProvider(frase('the server library has no account to connect'), 400);
    },
    async accessoValido() {
      return null;
    },
    async profilo() {
      return null;
    },
    async riproduci() {
      throw new ErroreProvider(frase('the library plays on the listener’s computer, not from here'), 400);
    },
    async pausa() {
      throw new ErroreProvider(frase('the library plays on the listener’s computer, not from here'), 400);
    },
    async vai() {
      throw new ErroreProvider(frase('the library plays on the listener’s computer, not from here'), 400);
    },
    async adesso() {
      return null;
    },
    async dispositivi() {
      return [];
    },
  };

  /** Via i biglietti scaduti, cosi' la mappa non cresce per sempre. */
  function pota() {
    if (biglietti.size < 500) return;
    const adesso = Date.now();
    for (const [chiave, voce] of biglietti) if (voce.scade <= adesso) biglietti.delete(chiave);
  }
}
