// routes/musica.mjs - collegare un servizio di musica, e comandarlo.
//
// Le rotte sono generiche: `:provider` e' un nome, e chi lo implementa sta in
// provider/. Oggi ce n'e' uno, Spotify; domani un altro non richiede di
// toccare questo file, solo di registrarsi nel registro.
//
// Comandare il player di una persona vuol dire comandare il SUO player. Non
// c'e' nessuna rotta che faccia partire la musica sul dispositivo di qualcun
// altro, e non e' una svista: sarebbe esattamente la cosa che, dall'altra
// parte, si vive come "il computer ha cominciato a suonare da solo".
//
// Chi ascolta insieme lo fa perche' il suo client, vedendo cambiare lo stato
// della sessione condivisa, chiede al proprio provider di mettersi in pari.

import { richiedeRuolo } from '../auth.mjs';
import { ErroreProvider } from '../provider/musica.mjs';
import { frase, riempi } from '../frasi.mjs';

/** Da eccezione del provider a risposta HTTP, in un posto solo. */
function rispondiMale(risposta, errore) {
  if (errore instanceof ErroreProvider) {
    // 5xx del servizio diventano 502 per noi: il guasto non e' qui, e un 500
    // manderebbe a cercarlo nel posto sbagliato.
    const stato = errore.stato >= 500 ? 502 : errore.stato;
    return risposta.code(stato).send({ errore: errore.message });
  }
  return risposta.code(502).send({ errore: frase('the music service does not respond') });
}

export function rotteMusica(app, { db, registro, config }) {
  /** Il provider chiesto, se esiste ed e' configurato. */
  function quale(richiesta) {
    const provider = registro.ottieni(richiesta.params.provider);
    if (!provider) return { errore: frase('unknown provider'), stato: 404 };
    if (!provider.configurato) {
      return {
        errore:
          frase('this server does not have the credentials for this service: they go in the .env file and the server must be restarted'),
        stato: 501,
      };
    }
    return { provider };
  }

  /** Cosa c'e' a disposizione e a cosa sono collegato. */
  app.get(
    '/api/musica',
    { onRequest: richiedeRuolo('ospite') },
    async (richiesta) => ({
      provider: registro.disponibili(config.musica?.modo ?? 'tutti'),
      collegamenti: db.collegamenti.riassunto(richiesta.utente.id),
      // L'indirizzo a cui torna il browser dopo il consenso: serve a chi
      // configura, per copiarlo dentro al cruscotto del servizio.
      ritorno: config.spotify?.redirectUri || null,
    }),
  );

  // -- Collegare -------------------------------------------------------------

  app.post(
    '/api/musica/:provider/collega',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = quale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      try {
        // L'URL si apre nel browser di sistema, non in una finestra dell'app:
        // e' una pagina di accesso di terzi, e va vista con la barra degli
        // indirizzi in vista. Il client usa ponte.apriEsterno.
        return { autorizzazione: esito.provider.autorizza(richiesta.utente.id).url };
      } catch (errore) {
        return rispondiMale(risposta, errore);
      }
    },
  );

  /**
   * Il ritorno dal browser.
   *
   * Non ha autenticazione, e non puo' averla: ci arriva il browser di sistema,
   * che non ha il nostro gettone. A legare la risposta alla persona giusta e'
   * lo `state`, che il provider ha generato e si e' tenuto: senza quello, il
   * codice non vale niente.
   */
  app.get('/api/musica/:provider/ritorno', async (richiesta, risposta) => {
    const provider = registro.ottieni(richiesta.params.provider);
    if (!provider) return risposta.code(404).send({ errore: frase('unknown provider') });

    const { code, state, error } = richiesta.query ?? {};
    if (error) return risposta.type('text/html').send(pagina(riempi('Authorisation cancelled: {motivo}', { motivo: error })));
    if (!code || !state) {
      return risposta.type('text/html').send(pagina(frase('The authorisation code is missing.')));
    }

    try {
      await provider.scambia(String(code), String(state));
      richiesta.log.info({ provider: provider.nome }, 'account di musica collegato');
      return risposta.type('text/html').send(pagina(riempi('{servizio} is connected. You can close this page.', { servizio: provider.etichetta }), true));
    } catch (errore) {
      richiesta.log.warn({ err: errore }, 'collegamento fallito');
      return risposta.type('text/html').send(pagina(errore.message ?? frase('Connection failed.')));
    }
  });

  app.delete(
    '/api/musica/:provider/collega',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta) => {
      // Solo da noi: revocare davvero l'accesso si fa dal sito del servizio, e
      // dirlo e' piu' onesto che far credere il contrario.
      db.collegamenti.revoca(richiesta.utente.id, richiesta.params.provider);
      return { scollegato: richiesta.params.provider };
    },
  );

  // -- Comandare il proprio player -------------------------------------------

  app.get(
    '/api/musica/:provider/cerca',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = quale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      const q = String(richiesta.query?.q ?? '').trim();
      if (!q) return { risultati: [] };

      try {
        return { risultati: await esito.provider.cerca(richiesta.utente.id, q) };
      } catch (errore) {
        return rispondiMale(risposta, errore);
      }
    },
  );

  app.get(
    '/api/musica/:provider/dispositivi',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = quale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });
      try {
        return { dispositivi: await esito.provider.dispositivi(richiesta.utente.id) };
      } catch (errore) {
        return rispondiMale(risposta, errore);
      }
    },
  );

  app.get(
    '/api/musica/:provider/adesso',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = quale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });
      try {
        return { riproduzione: await esito.provider.adesso(richiesta.utente.id), adesso: Date.now() };
      } catch (errore) {
        return rispondiMale(risposta, errore);
      }
    },
  );

  /**
   * Mettiti in pari.
   *
   * E' la rotta che il client chiama quando la sessione condivisa cambia: dice
   * al proprio player quale brano e da che punto. Il salto e la partenza sono
   * lo stesso comando perche' per Spotify lo sono — `play` accetta gia' la
   * posizione, e farne due chiamate significherebbe sentire mezzo secondo
   * dell'inizio prima del salto.
   */
  app.post(
    '/api/musica/:provider/allinea',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = quale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });

      const { riferimento = null, posizioneMs = 0, inRiproduzione = true, dispositivo = null } =
        richiesta.body ?? {};

      try {
        if (!inRiproduzione) {
          await esito.provider.pausa(richiesta.utente.id, { dispositivo });
          return { ok: true, adesso: Date.now() };
        }

        if (riferimento) {
          await esito.provider.riproduci(richiesta.utente.id, {
            riferimento,
            posizioneMs,
            dispositivo,
          });
        } else {
          await esito.provider.vai(richiesta.utente.id, posizioneMs, { dispositivo });
        }
        return { ok: true, adesso: Date.now() };
      } catch (errore) {
        return rispondiMale(risposta, errore);
      }
    },
  );

  // -- La biblioteca del server ----------------------------------------------
  //
  // Queste rotte esistono solo per i provider che suonano sul computer di chi
  // ascolta. Restano generiche - `:provider` - perche' il giorno in cui
  // qualcuno aggiunge una seconda cartella, o un Navidrome, la differenza deve
  // stare dentro al provider e non qui.

  /** Il provider chiesto, se e' uno di quelli che suonano in locale. */
  function locale(richiesta) {
    const esito = quale(richiesta);
    if (esito.errore) return esito;
    if (!esito.provider.riproduzioneLocale) {
      return { errore: frase('this service plays by itself: there is nothing to download'), stato: 400 };
    }
    return esito;
  }

  /**
   * Il biglietto per ascoltare un brano.
   *
   * Perche' non basta il token di sempre: un `<audio src="...">` non manda
   * intestazioni, quindi l'`Authorization: Bearer` qui non arriva mai. E il
   * token della sessione dentro all'URL finirebbe nei log del server e in
   * qualunque proxy in mezzo - un segreto che vale per tutto, scritto in
   * chiaro in tre posti. Il biglietto invece vale per un brano, due ore, e
   * questa persona.
   */
  app.post(
    '/api/musica/:provider/biglietto',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = locale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });
      try {
        return esito.provider.biglietto(
          richiesta.utente.id,
          String(richiesta.body?.riferimento ?? ''),
        );
      } catch (errore) {
        return rispondiMale(risposta, errore);
      }
    },
  );

  /**
   * I byte del brano, un pezzo alla volta.
   *
   * `Range` non e' un lusso: senza, trascinare la barra di avanzamento
   * vorrebbe dire riscaricare il file dall'inizio, e su un FLAC da quaranta
   * megabyte si sente. Il browser lo chiede da solo appena vede
   * `Accept-Ranges: bytes`, e si aspetta indietro un 206 con `Content-Range`;
   * un 200 con tutto il file, a quel punto, gli fa credere che il salto non si
   * possa fare.
   *
   * Niente `richiedeRuolo` qui, e non e' una dimenticanza: chi arriva non ha
   * intestazioni da mostrare. A dire chi e' e' il biglietto, e un biglietto
   * inventato non apre niente.
   */
  app.get('/api/musica/:provider/file/:biglietto', async (richiesta, risposta) => {
    const provider = registro.ottieni(richiesta.params.provider);
    if (!provider?.riscuoti) return risposta.code(404).send({ errore: frase('unknown provider') });

    let aperto;
    try {
      aperto = provider.riscuoti(richiesta.params.biglietto);
    } catch (errore) {
      return rispondiMale(risposta, errore);
    }
    if (!aperto) return risposta.code(403).send({ errore: frase('ticket expired or invalid') });

    const totale = aperto.riga.dimensione;
    const intervallo = leggiRange(richiesta.headers.range, totale);

    risposta.header('accept-ranges', 'bytes');
    risposta.header('content-type', aperto.tipo);
    // Privata perche' e' musica di qualcuno: nessun proxy in mezzo deve
    // tenersene una copia da dare a un altro.
    risposta.header('cache-control', 'private, max-age=3600');

    if (intervallo === 'assurdo') {
      return risposta.code(416).header('content-range', `bytes */${totale}`).send();
    }

    if (!intervallo) {
      risposta.header('content-length', String(totale));
      return risposta.send(provider.flusso(aperto.percorso, 0, totale - 1));
    }

    const { da, a } = intervallo;
    risposta.code(206);
    risposta.header('content-range', `bytes ${da}-${a}/${totale}`);
    risposta.header('content-length', String(a - da + 1));
    return risposta.send(provider.flusso(aperto.percorso, da, a));
  });

  /** La copertina, con lo stesso biglietto del brano. */
  app.get('/api/musica/:provider/copertina/:biglietto', async (richiesta, risposta) => {
    const provider = registro.ottieni(richiesta.params.provider);
    if (!provider?.copertina) return risposta.code(404).send({ errore: frase('unknown provider') });
    const immagine = await provider.copertina(richiesta.params.biglietto);
    if (!immagine) return risposta.code(404).send({ errore: frase('no cover') });
    return risposta
      .header('content-type', immagine.tipo)
      .header('cache-control', 'private, max-age=86400')
      .send(immagine.dati);
  });

  /**
   * Rileggere la cartella.
   *
   * Da admin, e non da chiunque: percorrere ottomila file e' lavoro vero, e un
   * pulsante che chiunque puo' premere in continuazione e' un modo per mettere
   * in ginocchio il NAS senza nemmeno volerlo. La scansione parte comunque da
   * sola a ogni avvio del container.
   */
  app.post(
    '/api/musica/:provider/scansiona',
    { onRequest: richiedeRuolo('admin') },
    async (richiesta, risposta) => {
      const esito = locale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });
      try {
        // Non si aspetta la fine: su una biblioteca grande sono minuti, e la
        // richiesta scadrebbe prima. Si risponde con lo stato, e chi guarda
        // ricarica.
        void esito.provider.scansiona();
        return { avviata: true, ...esito.provider.stato() };
      } catch (errore) {
        return rispondiMale(risposta, errore);
      }
    },
  );

  app.get(
    '/api/musica/:provider/stato',
    { onRequest: richiedeRuolo('membro') },
    async (richiesta, risposta) => {
      const esito = locale(richiesta);
      if (esito.errore) return risposta.code(esito.stato).send({ errore: esito.errore });
      return esito.provider.stato();
    },
  );
}

/**
 * L'intestazione `Range` di una richiesta, in numeri.
 *
 * Si regge solo il caso che i browser mandano davvero - `bytes=inizio-fine`,
 * un intervallo solo - e si ignora il resto. Gli intervalli multipli esistono
 * nella specifica e nessun elemento `<audio>` li ha mai chiesti: implementarli
 * vorrebbe dire scrivere una risposta multipart per un caso che non arriva.
 *
 * Torna `null` quando non c'e' niente da tagliare e `'assurdo'` quando
 * l'intervallo cade fuori dal file - che e' un 416, non un file intero.
 */
export function leggiRange(intestazione, totale) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(intestazione ?? '').trim());
  if (!m || totale <= 0) return null;

  const [, inizio, fine] = m;
  if (inizio === '' && fine === '') return null;

  let da;
  let a;
  if (inizio === '') {
    // `bytes=-500` vuol dire gli ultimi 500 byte, non i primi 500. Sbagliarlo
    // fa partire la musica dalla fine, e sembra un file rotto.
    const quanti = Number(fine);
    if (quanti <= 0) return 'assurdo';
    da = Math.max(0, totale - quanti);
    a = totale - 1;
  } else {
    da = Number(inizio);
    a = fine === '' ? totale - 1 : Math.min(Number(fine), totale - 1);
  }

  if (!Number.isFinite(da) || !Number.isFinite(a) || da > a || da >= totale) return 'assurdo';
  return { da, a };
}

/** La paginetta che vede il browser dopo il consenso. Statica, senza script. */
function pagina(testo, riuscito = false) {
  const colore = riuscito ? '#3ecf8e' : '#f5a524';
  const sicuro = String(testo)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>PulseTalk</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
 body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;
      background:#0b0e14;color:#e6e9f0;font-family:system-ui,sans-serif}
 .c{max-width:28rem;padding:2rem;border:1px solid #232b3d;border-radius:1rem;background:#121722;text-align:center}
 h1{font-size:1.1rem;margin:0 0 .75rem}
 p{margin:0;color:#98a2b8;line-height:1.6}
 .p{display:inline-block;width:.6rem;height:.6rem;border-radius:50%;background:${colore};margin-right:.5rem}
</style></head>
<body><div class="c"><h1><span class="p"></span>PulseTalk</h1><p>${sicuro}</p></div></body></html>`;
}
