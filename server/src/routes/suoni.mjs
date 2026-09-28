// routes/suoni.mjs - la pulsantiera dei suoni di uno spazio.
//
// Quattro rotte e nessun byte di audio che passi due volte. Il file sale per
// la strada degli allegati — quella che sa andare a pezzi, riprendere e
// deduplicare — e qui arriva solo il suo numero. Questo modulo decide tre
// cose: chi puo' aggiungere, quanti se ne possono tenere, e chi puo' sentire.
//
// ## Perche' l'allegato e non un caricamento suo
//
// Perche' e' gia' scritto, ed e' scritto bene: impronta del contenuto, due
// livelli di sottocartelle, ripresa a meta'. Un secondo archivio per file da
// un megabyte sarebbe stato lo stesso codice con un'altra cartella. Il prezzo
// e' un dettaglio da ricordare, e sta in `allegatiOrfani`: un suono e' un
// allegato senza messaggio, cioe' esattamente cio' che lo spazzino butta.
//
// ## Chi puo' cosa
//
// Aggiungere: chiunque sia membro dello spazio. E' la richiesta com'e' stata
// fatta — «chiunque possa caricare» — e i due tetti la rendono sostenibile
// senza dover inventare un permesso nuovo da spiegare nel pannello dei ruoli.
// Togliere: chi l'ha messo, e chi amministra lo spazio. Sentire: chiunque sia
// membro, perche' il suono lo si preme in una chiamata dove sono tutti dentro.

import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';

import { richiedeRuolo } from '../auth.mjs';
import { accessoAlloSpazio } from '../permessi.mjs';
import { estensioneDa, percorsoDi } from './allegati.mjs';
import { frase, riempi } from '../frasi.mjs';

/** Cosa si accetta come suono. Niente video, niente "octet-stream" alla cieca. */
const TIPI = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
  'audio/opus',
]);

/**
 * L'emoji, o niente.
 *
 * Un carattere o due — le bandiere e le facce con il colore della pelle sono
 * coppie di punti di codice — e nessun controllo su *quale* emoji sia: una
 * lista di emoji valide invecchia a ogni versione di Unicode, e qui il danno
 * peggiore di un carattere qualunque e' un pulsante con una lettera sopra.
 */
function emojiPulita(grezza) {
  const testo = String(grezza ?? '').trim();
  if (!testo) return null;
  const punti = [...testo];
  return punti.length > 4 ? null : testo.slice(0, 16);
}

function daRiga(riga) {
  return {
    id: riga.id,
    nome: riga.nome,
    emoji: riga.emoji,
    durataMs: riga.durataMs,
    creato: riga.creato,
    creatoDa: riga.creatoDa,
    autore: riga.nomeAutore ?? null,
  };
}

/** Cosa si risponde a chi vuole toccare una pulsantiera che non e' sua. */
const NO_PULSANTIERA = frase('on this server the soundboard is set up by whoever administers the server');

export function rotteSuoni(app, { db, config }) {
  /**
   * Chi puo' mettere mano alla pulsantiera, in questa istanza.
   *
   * Con `TALK_SUONI_CHI_CARICA` a «admin» la pulsantiera diventa una cosa che
   * il server offre — come i canali di sistema — e la compone **chi amministra
   * l'istanza**, non chi amministra lo spazio. Sono due cariche diverse e qui
   * conta la prima: uno spazio puo' averlo creato chiunque, e la regola serve
   * proprio a togliere quella facolta' a chi non tiene il server.
   */
  const soloAdmin = () => config.limiti.suoniChiCarica === 'admin';
  const puoMettereMano = (utente) => !soloAdmin() || utente.ruolo === 'admin';

  const tetti = () => ({
    perSpazio: config.limiti.suoniPerSpazio,
    perPersona: config.limiti.suoniPerPersona,
    dimensioneMax: config.limiti.suonoMax,
    secondiMax: config.limiti.secondiSuono,
  });

  /**
   * Cosa c'e' nella pulsantiera, e quanto ci sta ancora.
   *
   * I tetti tornano insieme all'elenco e non da una rotta a parte: il pannello
   * deve poter dire «ne hai messi 12 su 12» prima che qualcuno scelga un file,
   * e un secondo giro di rete per due numeri e' un secondo giro di rete.
   */
  app.get(
    '/api/spazi/:spazio/suoni',
    { onRequest: richiedeRuolo('ospite') },
    async (richiesta, risposta) => {
      const esito = accessoAlloSpazio(db, richiesta.utente, richiesta.params.spazio);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      const suoni = db.suoni.dello(esito.spazio.id).map(daRiga);
      return {
        suoni,
        limiti: {
          ...tetti(),
          miei: suoni.filter((s) => s.creatoDa === richiesta.utente.id).length,
          // Il pannello deve saperlo **prima**: scoprirlo dal 403 vorrebbe
          // dire lasciar scegliere venti file per poi dire di no venti volte.
          puoCaricare: puoMettereMano(richiesta.utente),
          soloAdmin: soloAdmin(),
        },
        // Chi amministra puo' togliere anche i suoni degli altri, e il
        // pannello deve saperlo per disegnare il cestino. Il permesso vero
        // resta quello che ricontrolla la DELETE.
        moderatore: esito.permessi.has('manageServer'),
      };
    },
  );

  /**
   * Aggiungi un suono, dato un allegato gia' caricato.
   *
   * L'allegato dev'essere **proprio** e non ancora legato a un messaggio: e'
   * la stessa regola con cui si allega un file a un messaggio, e senza, l'id
   * di un allegato altrui basterebbe per pubblicarlo qui dentro.
   */
  app.post(
    '/api/spazi/:spazio/suoni',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = accessoAlloSpazio(db, richiesta.utente, richiesta.params.spazio);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      if (!puoMettereMano(richiesta.utente)) {
        return risposta.code(403).send({ errore: NO_PULSANTIERA });
      }

      const corpo = richiesta.body ?? {};
      const allegato = db.allegato(Number(corpo.allegato));
      if (!allegato || allegato.utente !== richiesta.utente.id || allegato.messaggio) {
        return risposta.code(404).send({ errore: frase('that file is not there') });
      }

      const tipo = String(allegato.tipo ?? '').toLowerCase();
      if (!TIPI.has(tipo)) {
        return risposta.code(415).send({ errore: frase('a sound must be an audio file') });
      }
      if (allegato.dimensione > config.limiti.suonoMax) {
        const mega = (config.limiti.suonoMax / (1024 * 1024)).toFixed(1);
        return risposta.code(413).send({ errore: riempi('a sound cannot exceed {mb} MB', { mb: mega }) });
      }

      if (db.suoni.quanti(esito.spazio.id) >= config.limiti.suoniPerSpazio) {
        return risposta.code(409).send({
          errore: riempi('this server already has {quanti} sounds: remove one', { quanti: config.limiti.suoniPerSpazio }),
        });
      }
      if (db.suoni.quantiDi(esito.spazio.id, richiesta.utente.id) >= config.limiti.suoniPerPersona) {
        return risposta.code(409).send({
          errore: riempi('you have already uploaded {quanti} sounds here: remove one', { quanti: config.limiti.suoniPerPersona }),
        });
      }

      const nome = String(corpo.nome ?? allegato.nome ?? 'suono')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
      if (!nome) return risposta.code(422).send({ errore: frase('a name is needed') });

      // La durata la misura il client decodificando il file, e per questo qui
      // e' un dato dichiarato: si limita a stare dentro al tetto invece di
      // essere creduto sulla parola. Un file piu' lungo del consentito non e'
      // un pericolo — pesa un megabyte come gli altri — ma un numero assurdo
      // scritto accanto al nome si', quindi si tronca.
      const durataMs = Math.min(
        Math.max(0, Math.round(Number(corpo.durataMs) || 0)),
        config.limiti.secondiSuono * 1000,
      );

      const suono = db.suoni.aggiungi({
        spazio: esito.spazio.id,
        allegato: allegato.id,
        nome,
        emoji: emojiPulita(corpo.emoji),
        durataMs,
        utente: richiesta.utente.id,
      });

      richiesta.log.info(
        { spazio: esito.spazio.id, suono: suono.id, chi: richiesta.utente.id },
        'suono aggiunto alla pulsantiera',
      );
      return risposta.code(201).send(daRiga({ ...suono, nomeAutore: richiesta.utente.nome }));
    },
  );

  /**
   * Cambia nome ed emoji di un suono gia' messo.
   *
   * Serve al caricamento in blocco: si buttano dentro venti file, il nome se
   * lo prendono dal file, e poi si sistemano quelli che avevano un nome
   * scritto male. Senza, l'unico modo di correggere un nome sarebbe togliere
   * il suono e ricaricarlo.
   *
   * Le stesse regole della DELETE: il proprio sempre, quello degli altri
   * amministrando. Il file non si tocca — quello e' l'allegato, e cambiarlo
   * sarebbe un suono nuovo sotto a un nome imparato.
   */
  app.patch(
    '/api/spazi/:spazio/suoni/:id',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = accessoAlloSpazio(db, richiesta.utente, richiesta.params.spazio);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      const suono = db.suoni.perId(Number(richiesta.params.id));
      if (!suono || suono.spazio !== esito.spazio.id) {
        return risposta.code(404).send({ errore: frase('this sound is no longer there') });
      }
      if (suono.creatoDa !== richiesta.utente.id && !esito.permessi.has('manageServer')) {
        return risposta.code(403).send({ errore: frase('someone else added this sound') });
      }

      if (!puoMettereMano(richiesta.utente)) {
        return risposta.code(403).send({ errore: NO_PULSANTIERA });
      }

      const corpo = richiesta.body ?? {};
      const nome = String(corpo.nome ?? suono.nome)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
      if (!nome) return risposta.code(422).send({ errore: frase('a name is needed') });

      // `emoji` assente vuol dire «non toccarla»; `null` vuol dire «toglila».
      const emoji =
        corpo.emoji === undefined ? suono.emoji : emojiPulita(corpo.emoji);

      const nuovo = db.suoni.rinomina(suono.id, { nome, emoji });
      // L'autore resta chi l'ha caricato, anche quando a rinominare e' un
      // admin: chi rinomina non si prende il suono di un altro.
      const autore = nuovo.creatoDa ? db.utente(nuovo.creatoDa) : null;
      return daRiga({ ...nuovo, nomeAutore: autore?.nome ?? null });
    },
  );

  /** Togli un suono: il proprio sempre, quello degli altri amministrando. */
  app.delete(
    '/api/spazi/:spazio/suoni/:id',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = accessoAlloSpazio(db, richiesta.utente, richiesta.params.spazio);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      const suono = db.suoni.perId(Number(richiesta.params.id));
      if (!suono || suono.spazio !== esito.spazio.id) {
        return risposta.code(404).send({ errore: frase('this sound is no longer there') });
      }
      if (suono.creatoDa !== richiesta.utente.id && !esito.permessi.has('manageServer')) {
        return risposta.code(403).send({ errore: frase('someone else added this sound') });
      }

      // Con la pulsantiera in mano a chi amministra, togliere e' suo quanto
      // mettere: altrimenti chi aveva caricato prima del cambio potrebbe
      // ancora smontarla, e non sarebbe di nessuno.
      if (!puoMettereMano(richiesta.utente)) {
        return risposta.code(403).send({ errore: NO_PULSANTIERA });
      }

      db.suoni.elimina(suono.id);
      // Il file resta li' fino al prossimo giro dello spazzino, che adesso lo
      // vede di nuovo come un allegato mai mandato. Cancellarlo qui vorrebbe
      // dire rifare a mano il conto delle impronte condivise, che quel giro fa
      // gia' e fa meglio.
      return risposta.code(204).send();
    },
  );

  /**
   * I byte del suono. Autenticata come tutto il resto, e con cache lunga.
   *
   * L'indirizzo contiene l'id del suono e non quello dell'allegato: cosi' chi
   * ha in mano un link non ha in mano un allegato qualunque, e il permesso da
   * controllare e' uno solo — sei di questo spazio.
   *
   * `immutable` perche' un suono non cambia mai: si toglie e se ne mette un
   * altro, con un id nuovo. E' cio' che permette al client di scaricarlo la
   * prima volta e non pensarci piu'.
   */
  app.get(
    '/api/spazi/:spazio/suoni/:id/file',
    { onRequest: richiedeRuolo('ospite') },
    async (richiesta, risposta) => {
      const esito = accessoAlloSpazio(db, richiesta.utente, richiesta.params.spazio);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      const suono = db.suoni.perId(Number(richiesta.params.id));
      if (!suono || suono.spazio !== esito.spazio.id) {
        return risposta.code(404).send({ errore: frase('this sound is no longer there') });
      }

      const allegato = db.allegato(suono.allegato);
      if (!allegato) return risposta.code(410).send({ errore: frase('the file is no longer there') });

      const percorso = percorsoDi(config.root, allegato.impronta, estensioneDa(allegato.nome));
      const informazioni = await stat(percorso).catch(() => null);
      if (!informazioni) {
        richiesta.log.error({ suono: suono.id }, 'il suono non c\'e\' piu\' sul disco');
        return risposta.code(410).send({ errore: frase('the file is no longer there') });
      }

      risposta
        .header('content-type', allegato.tipo)
        .header('cache-control', 'private, max-age=31536000, immutable');
      return risposta.send(createReadStream(percorso));
    },
  );
}
