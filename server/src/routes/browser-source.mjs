import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { richiedeRuolo } from '../auth.mjs';
import { accessoAlCanale, puoEntrare } from '../permessi.mjs';
import { creaGettoneSpia } from '../sfu.mjs';
import { frase } from '../frasi.mjs';

// routes/browser-source.mjs - la finestra che OBS apre su una persona sola.
//
// Una browser source e' un indirizzo che si incolla dentro a OBS, e OBS lo
// apre con un browser suo: nessuna sessione, nessun cookie, nessuno che possa
// fare l'accesso. Quindi il permesso non puo' stare in una sessione — deve
// stare **nell'indirizzo**, ed e' quello a decidere tutto il resto.
//
// ## Una chiave firmata, e niente tabella
//
// La chiave e' un pezzo di JSON firmato con HMAC: dentro ci sono il canale,
// l'identita' di chi si guarda e una scadenza. Il server non si ricorda di
// averla emessa e non ha bisogno di ricordarselo — la verifica rifacendo la
// firma. Vuol dire nessuna migrazione, nessuna riga che resta sul disco dopo
// che la chiamata e' finita, e nessun elenco di «chi ha una sorgente aperta su
// chi» da tenere e da proteggere.
//
// Il prezzo e' che una chiave emessa non si revoca: vive finche' non scade.
// Per questo la scadenza e' corta - mezza giornata - e per questo la si emette
// **una alla volta e per se stessi**. Non e' un permesso permanente su una
// persona: e' un permesso su un pomeriggio.
//
// ## Chi puo' emetterla, e per chi
//
// Solo per se' stessi, e solo su un canale in cui si potrebbe entrare. Sono i
// due controlli che rendono onesto tutto il resto: il gettone che la pagina
// ricevera' e' un `canSubscribe` su **tutta** la stanza — e' cosi' che si
// riceve una traccia — quindi chi puo' emetterlo dev'essere qualcuno che in
// quella stanza puo' gia' stare. Senza il secondo controllo, chiunque potrebbe
// firmarsi una finestra su una riunione a cui non e' invitato.
//
// Il consenso vero e' un'altra cosa e non passa di qui: sta negli attributi
// del partecipante, come quello delle registrazioni, e vive quanto la chiamata
// (vedi `usaBrowserSource.ts`). Questa rotta e' cio' che succede **dopo** che
// qualcuno ha detto di si'.

/** Quanto vale una chiave: mezza giornata, che e' piu' di una diretta e meno di un abbonamento. */
const DURATA_SEC = 12 * 60 * 60;

/**
 * La chiave con cui si firma, che non e' quella della SFU.
 *
 * Derivata e non presa in prestito: `SFU_API_SECRET` firma i gettoni che la
 * SFU verifica, e due usi diversi della stessa chiave sono il modo in cui una
 * debolezza di uno diventa una debolezza dell'altro. Un HMAC con un'etichetta
 * fissa costa un'operazione all'avvio e li separa per sempre.
 */
function chiaveDiFirma(config) {
  return createHmac('sha256', config.sfuSegreto).update('browser-source/v1').digest();
}

const base64url = (b) => Buffer.from(b).toString('base64url');

function firma(chiave, testo) {
  return base64url(createHmac('sha256', chiave).update(testo).digest());
}

/**
 * Il confronto delle firme, a tempo costante.
 *
 * `===` su due stringhe si ferma al primo byte diverso, e quel tempo si misura:
 * e' il modo classico di indovinare una firma un carattere per volta. Qui non
 * ci sarebbe nemmeno tanto da guadagnare — la chiave non e' un segreto lungo
 * da bruteforzare — ma un confronto di firme scritto nel modo giusto costa una
 * riga e toglie la domanda.
 */
function stessaFirma(a, b) {
  const primo = Buffer.from(a);
  const secondo = Buffer.from(b);
  if (primo.length !== secondo.length) return false;
  return timingSafeEqual(primo, secondo);
}

/** Da chiave a contenuto, o null se e' stata toccata, scaduta o inventata. */
function apri(chiave, segreto) {
  const pezzi = String(chiave ?? '').split('.');
  if (pezzi.length !== 2) return null;
  const [corpo, sigillo] = pezzi;
  if (!stessaFirma(firma(segreto, corpo), sigillo)) return null;
  try {
    const dentro = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    if (!dentro || typeof dentro !== 'object') return null;
    if (!Number.isInteger(dentro.c) || typeof dentro.i !== 'string') return null;
    if (!Number.isInteger(dentro.s) || dentro.s * 1000 < Date.now()) return null;
    return dentro;
  } catch {
    return null;
  }
}

export function rotteBrowserSource(app, { db, config }) {
  const segreto = chiaveDiFirma(config);

  /**
   * «Acconsento»: la chiave con cui si potra' aprire una finestra su di me.
   *
   * Torna la chiave e basta, non l'indirizzo intero. L'indirizzo lo mette
   * insieme il client, che e' l'unico a sapere da quale server e' entrato —
   * qui dentro un `https://` scritto a mano sarebbe giusto sulla macchina di
   * chi ha scritto il codice e sbagliato su tutte le altre.
   */
  app.post(
    '/api/canali/:canale/browser-source',
    { onRequest: richiedeRuolo('ospite') },
    async (richiesta, risposta) => {
      const esito = accessoAlCanale(db, richiesta.utente, richiesta.params.canale);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });
      if (esito.canale.tipo !== 'voce') {
        return risposta.code(400).send({ errore: frase('this is a text channel') });
      }
      if (!puoEntrare({ ruoloSpazio: esito.ruolo, permessi: esito.permessi })) {
        return risposta.code(403).send({ errore: frase('you cannot join this voice channel') });
      }

      const scade = Math.floor(Date.now() / 1000) + DURATA_SEC;
      const corpo = base64url(
        JSON.stringify({ c: esito.canale.id, i: `u${richiesta.utente.id}`, s: scade }),
      );
      const chiave = `${corpo}.${firma(segreto, corpo)}`;

      richiesta.log.info(
        { canale: esito.canale.id, chi: richiesta.utente.id },
        'browser source aperta',
      );
      return { chiave, scade };
    },
  );

  /**
   * Cosa serve alla pagina per collegarsi. **Senza accesso**, e non e' una svista.
   *
   * E' l'unica rotta di tutto il server che non chiede chi sei, perche' chi la
   * chiama e' un browser dentro a OBS che non ha nessun modo di dirlo. A fare
   * da password c'e' la chiave: senza, qui non si arriva; con una vecchia, si
   * arriva a un 404.
   *
   * Il 404 e non un 401 su tutti e tre i casi — firma sbagliata, scaduta,
   * canale sparito — perche' distinguerli vorrebbe dire dire a chi prova
   * indirizzi a caso quale dei suoi tentativi era quasi giusto.
   */
  app.get('/api/browser-source/:chiave', async (richiesta, risposta) => {
    const dentro = apri(richiesta.params.chiave, segreto);
    if (!dentro) return risposta.code(404).send({ errore: frase('this source no longer exists') });

    const canale = db.canale(dentro.c);
    if (!canale || canale.tipo !== 'voce') {
      return risposta.code(404).send({ errore: frase('this source no longer exists') });
    }

    const utente = db.utente(Number(dentro.i.slice(1)));
    if (!utente) return risposta.code(404).send({ errore: frase('this source no longer exists') });

    // Il gettone scade quando scade la chiave, e mai dopo. Un gettone piu'
    // lungo della chiave sarebbe una finestra che resta aperta dopo che il
    // permesso e' finito: la pagina si ricollega da sola a ogni riavvio di
    // OBS, e ripasserebbe di qui trovando la porta chiusa ma la connessione
    // vecchia ancora buona.
    const restano = Math.max(60, dentro.s - Math.floor(Date.now() / 1000));

    const gettone = await creaGettoneSpia({
      // Un pezzo a caso in fondo perche' due OBS sulla stessa persona non si
      // scalzino a vicenda: LiveKit tiene una connessione sola per identita'.
      identita: `obs-${dentro.i}-${randomBytes(4).toString('hex')}`,
      stanza: db.chiaveSfu(canale),
      config,
      ttlSec: restano,
    });

    return {
      gettone,
      sfuUrl: config.sfuUrl,
      identita: dentro.i,
      nome: utente.nome,
      avatar: utente.avatar ?? null,
      canale: { id: canale.id, nome: canale.nome },
      scade: dentro.s,
    };
  });
}
