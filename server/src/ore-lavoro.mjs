import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { apriCassaforte } from './cassaforte.mjs';

// ore-lavoro.mjs - quanto tempo si e' passato nei canali vocali, giorno per giorno.
//
// Serve a una cosa sola, e vale la pena dirla in chiaro: **contare le ore di
// lavoro di chi usa PulseTalk per lavorare**. Non e' una statistica per curiosi
// ne' un grafico da pannello. Chi accende questa funzione lo fa perche' deve
// dire a fine mese quante ore ha fatto una persona, e chi la subisce ha il
// diritto di vedere gli stessi numeri, con la stessa precisione, dal proprio
// account. Per questo `/api/ore/mie` esiste dal primo giorno e non e' un'idea
// per dopo: un registro che l'interessato non puo' leggere e' un registro di
// cui non ci si puo' fidare.
//
// ## Si conta a battiti, non a ingressi e uscite
//
// La strada ovvia sarebbe: al `participant_joined` segno l'ora, al
// `participant_left` faccio la differenza. E' la strada che si rompe da sola.
// Un webhook che si perde, un server che si riavvia con dentro qualcuno in
// chiamata, una rete che cade: in tutti quei casi resta un ingresso senza
// uscita, cioe' una sessione aperta all'infinito o un pomeriggio perso.
//
// Qui invece, ogni minuto, si guarda chi c'e' e si aggiunge un minuto a
// ciascuno. Un tick perso vale un minuto perso; un riavvio del server vale un
// minuto perso; niente altro si sfascia, e non c'e' nessuno stato da
// riconciliare all'avvio perche' non c'e' nessuno stato. La precisione e' il
// minuto, ed e' la precisione giusta: nessuno contesta un cartellino per
// quaranta secondi.
//
// ## Il giorno e la settimana sono quelli del server
//
// `YYYY-MM-DD` calcolato sull'ora locale del container. Non e' un dettaglio da
// niente: un'azienda con qualcuno in un altro fuso vedrebbe le sue ore cadere
// nel giorno sbagliato. La scelta e' voluta - il registro e' uno solo, e deve
// essere leggibile da chi paga - ma va saputa, e sta scritta anche nel
// pannello.
//
// La settimana va da **lunedi' a sabato**, e la domenica non si conta: e' la
// settimana lavorativa, non quella del calendario ISO. Quando ne comincia una
// nuova, quella appena finita viene scritta in un file dentro a `ore/` e resta
// li' anche se qualcuno un domani cancellasse le righe dal database.

/** Ogni quanto si guarda chi c'e'. Un minuto: e' la precisione del cartellino. */
const PASSO_MS = 60_000;

/** Il giorno locale in forma `YYYY-MM-DD`. */
export function giornoDi(quando = new Date()) {
  const due = (n) => String(n).padStart(2, '0');
  return `${quando.getFullYear()}-${due(quando.getMonth() + 1)}-${due(quando.getDate())}`;
}

/**
 * Il lunedi' della settimana in cui cade questa data.
 *
 * La domenica appartiene alla settimana che si e' appena chiusa, non a quella
 * che comincia il giorno dopo: chi entra in chiamata di domenica sera sta
 * finendo qualcosa, non cominciando la settimana nuova. Quelle ore finiscono
 * comunque nel registro del giorno - non si buttano via - ma nel totale della
 * settimana di prima.
 */
export function lunediDi(quando = new Date()) {
  const data = new Date(quando.getFullYear(), quando.getMonth(), quando.getDate());
  const giorno = data.getDay(); // 0 = domenica
  const indietro = giorno === 0 ? 6 : giorno - 1;
  data.setDate(data.getDate() - indietro);
  return giornoDi(data);
}

/** I sei giorni della settimana lavorativa che comincia con quel lunedi'. */
export function giorniDellaSettimana(lunedi) {
  const [a, m, g] = lunedi.split('-').map(Number);
  // `new Date(2026, 0, 33)` e' il 2 febbraio: il traboccamento lo fa gia' il
  // costruttore, e non c'e' niente da calcolare sui mesi corti.
  const fuori = [];
  for (let i = 0; i < 6; i += 1) fuori.push(giornoDi(new Date(a, m - 1, g + i)));
  return fuori;
}

/**
 * L'attributo con cui il client dice quanto segnale gli entra nel microfono.
 *
 * Deve arrivare da li' e non da qui: la SFU sa se una traccia e' pubblicata e
 * se e' zittita, ma non sa quanto forte ci si parli dentro. Un microfono
 * staccato, una cuffia sbagliata o il cancello dell'automute chiuso troppo
 * pubblicano una traccia perfettamente viva e silenziosa, e dall'altra parte
 * non arriva niente. E' esattamente il caso che questo registro deve saper
 * raccontare, perche' e' quello che nessuno si accorge di stare vivendo.
 */
const VOCE = 'voce';

/**
 * Com'era messo il microfono di chi era in stanza, in questo minuto.
 *
 *   muto    nessuna traccia, o traccia zittita. Lo dice la SFU, ed e' la
 *           verita' piu' solida che abbiamo: non passa dal client.
 *   basso   traccia viva, ma il client dice che dentro non entra niente.
 *   attivo  tutto il resto.
 *
 * Senza l'attributo si sceglie `attivo`, e non `basso`: un client vecchio -
 * o uno che non lo manda per qualunque ragione - non deve far comparire ore
 * «perse» che non sono mai state perse. Il dubbio va a favore di chi lavora.
 */
function statoDi(partecipante) {
  if (!partecipante.microfono) return 'muto';
  return partecipante.attributi?.[VOCE] === 'bassa' ? 'basso' : 'attivo';
}

/** Da `u12` a 12. Qualunque altra cosa non e' una persona di questo server. */
function idDaIdentita(identita) {
  const n = Number(String(identita ?? '').replace(/^u/, ''));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Accende il contatore, se le impostazioni dicono di si'.
 *
 * Il modulo gira comunque: e' il singolo battito a guardare l'interruttore, e
 * non l'avvio. Cosi' accendere la funzione dal pannello la accende davvero,
 * senza riavviare il container - che e' esattamente cio' che quel pannello
 * esiste per evitare.
 */
export function avviaOreLavoro({ db, presenze, servizi, config, log = null }) {
  const cartella = join(config.root, 'ore');
  // La chiave nasce accanto ai file, e solo quando ce n'e' uno da chiudere:
  // vedi `cassaforte.mjs`, dove c'e' scritto anche da cosa protegge e da cosa
  // no.
  const cassaforte = apriCassaforte(cartella);

  /** L'ultima settimana che si e' vista passare: serve a chiudere la precedente. */
  let settimanaVista = lunediDi();

  const attivo = () => servizi?.config?.lavoro?.attivo ?? config.lavoro?.attivo ?? false;

  async function battito() {
    if (!attivo()) return;

    let dentro;
    try {
      dentro = await presenze.leggi();
    } catch (errore) {
      log?.warn({ err: errore }, 'ore: la SFU non risponde, questo minuto non si conta');
      return;
    }

    // Un insieme e non una somma per stanza: chi e' in due stanze insieme non
    // esiste - la SFU non lo permette - ma se un giorno esistesse, un minuto
    // di orologio resterebbe un minuto di lavoro.
    const presenti = new Set();
    /** Per ciascuno: in quale canale sta, e com'e' messo il suo microfono. */
    const dove = new Map();
    for (const [stanza, partecipanti] of dentro) {
      // Il canale si risolve una volta per stanza e non una per persona: in
      // una riunione da dieci sarebbero dieci interrogazioni identiche al
      // minuto per sapere la stessa cosa.
      const canale = db.canalePerChiaveSfu(stanza);
      for (const p of partecipanti) {
        const id = idDaIdentita(p.identita);
        if (!id) continue;
        presenti.add(id);
        if (canale) dove.set(id, { canale: canale.id, stato: statoDi(p) });
      }
    }

    if (presenti.size > 0) {
      const giorno = giornoDi();
      const secondi = Math.round(PASSO_MS / 1000);
      for (const utente of presenti) {
        db.aggiungiSecondiVocale(utente, giorno, secondi);
        // Il dettaglio puo' mancare - una stanza della SFU che non corrisponde
        // piu' a nessun canale - e quando manca si scrive solo il totale. E'
        // l'ordine giusto fra i due: il totale e' quello che qualcuno paga.
        const posto = dove.get(utente);
        if (posto) db.aggiungiDettaglioVocale(utente, giorno, posto.canale, posto.stato, secondi);
      }
    }

    // Settimana nuova: quella di prima si chiude e si scrive su file.
    const adesso = lunediDi();
    if (adesso !== settimanaVista) {
      const chiusa = settimanaVista;
      settimanaVista = adesso;
      await scriviSettimana(chiusa).catch((errore) => {
        log?.error({ err: errore, settimana: chiusa }, 'ore: non ho potuto scrivere la settimana');
      });
    }
  }

  /**
   * La settimana su file, accanto al database.
   *
   * Il database ce l'ha gia' tutto, e questo file e' comunque il punto: e' cio'
   * che si apre senza PulseTalk, si allega a una mail, si tiene in una cartella
   * di contabilita' e resta leggibile fra dieci anni quando il server non
   * esistera' piu'. Un JSON e non un CSV perche' dentro ci sono i giorni, il
   * totale e i nomi, e un CSV di sei colonne obbliga a decidere subito quale
   * forma avra' per sempre.
   */
  async function scriviSettimana(lunedi) {
    const righe = riepilogo(lunedi);
    if (righe.persone.length === 0) return null;
    await mkdir(cartella, { recursive: true });
    const percorso = join(cartella, `settimana-${lunedi}.json`);
    await writeFile(percorso, `${JSON.stringify(righe, null, 2)}\n`, 'utf8');
    // Il dettaglio e' un secondo file e non una sezione di questo, per la
    // ragione piu' concreta che ci sia: il totale si allega a una mail, il
    // dettaglio no. Tenerli insieme vorrebbe dire che chiunque riceva il primo
    // riceve anche il secondo.
    const dettagliato = await scriviDettaglio(lunedi, righe.persone);
    log?.info(
      { settimana: lunedi, persone: righe.persone.length, dettaglio: Boolean(dettagliato) },
      'ore: settimana scritta',
    );
    return percorso;
  }

  /**
   * Il dettaglio di tutti, in una busta chiusa.
   *
   * Un file per settimana con dentro tutti, e non uno per persona: i nomi dei
   * file non si cifrano, e una cartella con dentro `dettaglio-2026-09-07-u12`
   * racconterebbe da sola chi ha lavorato quella settimana e chi no.
   */
  async function scriviDettaglio(lunedi, persone) {
    const dentro = persone
      .map((p) => ({ utente: p.utente, nome: p.nome, ...dettaglio(lunedi, p.utente) }))
      .filter((p) => p.canali.length > 0);
    if (dentro.length === 0) return null;
    await mkdir(cartella, { recursive: true });
    const percorso = join(cartella, `dettaglio-${lunedi}.json`);
    const busta = await cassaforte.cifra({ settimana: lunedi, persone: dentro });
    await writeFile(percorso, `${JSON.stringify(busta, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    return percorso;
  }

  /**
   * Riapre una busta gia' scritta.
   *
   * Non la usa nessuna rotta - le rotte leggono dal database, che e' piu'
   * fresco - e serve invece a chi un domani si trovera' davanti quei file:
   * `node src/cli.mjs ore-dettaglio 2026-09-07`. Una cifratura senza il modo
   * di tornare indietro non e' una cassaforte, e' un cestino.
   */
  async function leggiDettaglio(lunedi) {
    const percorso = join(cartella, `dettaglio-${lunedi}.json`);
    const busta = JSON.parse(await readFile(percorso, 'utf8'));
    return cassaforte.decifra(busta);
  }

  /**
   * Dove sono andate le ore di **una** persona, e con che microfono.
   *
   * Sempre di una sola, e chi chiama deve avere gia' deciso che ha diritto di
   * vederle. Non esiste una versione «di tutti», e non e' una mancanza: il
   * totale della settimana lo vede anche chi amministra, questo no. E' la
   * differenza fra sapere quante ore ha fatto una persona e sapere in quali
   * stanze le ha passate, che sono due cose diverse anche in un'azienda.
   */
  function dettaglio(lunedi, utente) {
    const giorni = giorniDellaSettimana(lunedi);
    const righe = db.dettaglioVocaleFra(giorni[0], giorni[giorni.length - 1], utente);

    const per = new Map();
    for (const riga of righe) {
      const canale = per.get(riga.canale) ?? {
        canale: riga.canale,
        // Vuoto vuol dire cancellato: chi disegna lo dice a parole, invece di
        // far sparire delle ore che sono state fatte davvero.
        nome: riga.canaleNome ?? null,
        spazio: riga.spazioNome ?? null,
        secondi: 0,
        attivo: 0,
        muto: 0,
        basso: 0,
        giorni: {},
      };
      canale.secondi += riga.secondi;
      if (riga.stato in canale) canale[riga.stato] += riga.secondi;
      canale.giorni[riga.giorno] = (canale.giorni[riga.giorno] ?? 0) + riga.secondi;
      per.set(riga.canale, canale);
    }

    const canali = [...per.values()].sort((a, b) => b.secondi - a.secondi);
    const somma = (campo) => canali.reduce((tot, c) => tot + c[campo], 0);
    return {
      canali,
      // Le stesse cifre gia' sommate: la domanda «quanto sono stato muto
      // questa settimana» non deve costare un giro di addizioni a chi disegna,
      // e soprattutto non deve poter essere sommata in due modi diversi qui e
      // di la'.
      totali: { attivo: somma('attivo'), muto: somma('muto'), basso: somma('basso') },
    };
  }

  /** Cosa c'e' nel registro per quella settimana, gia' pronto da leggere. */
  function riepilogo(lunedi) {
    const giorni = giorniDellaSettimana(lunedi);
    const conteggi = db.oreVocaleFra(giorni[0], giorni[giorni.length - 1]);

    const per = new Map();
    for (const riga of conteggi) {
      const chi = per.get(riga.utente) ?? { utente: riga.utente, nome: riga.nome, giorni: {}, secondi: 0 };
      chi.giorni[riga.giorno] = riga.secondi;
      chi.secondi += riga.secondi;
      per.set(riga.utente, chi);
    }

    return {
      settimana: lunedi,
      da: giorni[0],
      a: giorni[giorni.length - 1],
      // L'obiettivo viaggia dentro al file: fra un anno, chi lo apre deve
      // poter dire se quelle ore bastavano senza andare a cercare com'era
      // configurato il server quel mese.
      oreSettimana: servizi?.config?.lavoro?.oreSettimana ?? config.lavoro?.oreSettimana ?? 40,
      persone: [...per.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'it')),
    };
  }

  /** Le settimane gia' chiuse su disco, dalla piu' recente. */
  function settimaneSuDisco() {
    try {
      return readdirSync(cartella)
        .filter((n) => /^settimana-\d{4}-\d{2}-\d{2}\.json$/.test(n))
        .map((n) => n.slice('settimana-'.length, -'.json'.length))
        .sort()
        .reverse();
    } catch {
      // La cartella nasce alla prima settimana chiusa: prima di allora non
      // esiste, e non e' un errore.
      return [];
    }
  }

  const passo = setInterval(() => {
    void battito();
  }, PASSO_MS);
  passo.unref?.();

  return {
    riepilogo,
    dettaglio,
    leggiDettaglio,
    scriviSettimana,
    settimaneSuDisco,
    /** Un battito subito, per i test: non aspetta il minuto. */
    battito,
    ferma() {
      clearInterval(passo);
    },
  };
}
