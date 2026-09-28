// routes/servizi.mjs - funzioni esterne facoltative, sempre dietro al server.

import { richiedeRuolo } from '../auth.mjs';
import { frase } from '../frasi.mjs';

export function rotteServizi(app, { servizi, anteprime, config }) {
  const rate = creaRateLimit(30, 60_000);

  app.get('/api/servizi', { onRequest: richiedeRuolo('ospite') }, async () => ({
    gif: {
      disponibile: servizi.gif.disponibile,
      provider: servizi.gif.disponibile ? servizi.gif.id : null,
      etichetta: servizi.gif.disponibile ? (servizi.gif.etichetta ?? servizi.gif.id) : null,
    },
    anteprimeLink: { disponibile: true },
    ai: {
      provider: Object.values(servizi.ai.capabilities).some(Boolean) ? servizi.ai.id : null,
      // Quale dei due formati si sta parlando: e' la prima cosa da guardare
      // quando un modello risponde 404 invece che con una frase.
      formato: servizi.ai.formato,
      ...servizi.ai.capabilities,
      // La generazione ha un provider suo: non dipende dalla chiave della chat.
      immagini: servizi.generatoreImmagini.disponibile,
      ricercaImmagini: servizi.immagini.disponibile,
    },
    /**
     * Chi puo' disegnare, e perche' gli altri no.
     *
     * Si elencano anche quelli spenti, con il motivo: "Perchance non c'e'" e
     * "Perchance non si puo' usare, ed ecco perche'" sono due risposte
     * diverse, e senza la seconda la domanda torna ogni sei mesi.
     */
    generazioneImmagini: {
      attivo: servizi.generatoreImmagini.disponibile ? servizi.generatoreImmagini.id : null,
      provider: servizi.generatori,
    },
    /**
     * Se su questo server si contano le ore.
     *
     * Sta qui - e non dietro a un 404 della rotta delle ore - perche' serve
     * *prima* di chiedere qualcosa: l'applicazione deve sapere se disegnare o
     * no la voce «Le mie ore» nelle impostazioni, e scoprirlo bussando a una
     * porta chiusa vorrebbe dire far comparire una pagina per poi toglierla.
     * Le rotte continuano comunque a rispondere 404 da spente: chi decide
     * cosa si puo' leggere e' il server, non chi disegna il menu.
     */
    lavoro: { attivo: (servizi?.config?.lavoro ?? config.lavoro)?.attivo === true },
  }));

  app.get('/api/gif/cerca', { onRequest: richiedeRuolo('membro') }, async (richiesta, risposta) => {
    if (!rate(`${richiesta.utente.id}:gif`)) return risposta.code(429).send({ errore: frase('too many GIF searches, try again shortly') });
    if (!servizi.gif.disponibile) return risposta.code(501).send({ errore: frase('GIF search is not configured on this instance') });
    const q = String(richiesta.query.q ?? '').trim();
    // L'attribuzione la vogliono tutti e due nelle loro condizioni d'uso, e
    // cambia con il provider: scritta fissa nel client diceva "Tenor" anche
    // sotto ai risultati di GIPHY.
    const attribuzione = `Powered by ${servizi.gif.etichetta ?? servizi.gif.id}`;
    if (!q) return { risultati: [], attribuzione };
    return { risultati: await servizi.gif.cerca(q), attribuzione };
  });

  app.post('/api/anteprime-link', { onRequest: richiedeRuolo('ospite') }, async (richiesta, risposta) => {
    if (!rate(`${richiesta.utente.id}:link`)) return risposta.code(429).send({ errore: frase('too many previews, try again shortly') });
    return { anteprima: await anteprime.leggi(richiesta.body?.url) };
  });

  app.get('/api/anteprime-link/immagini/:id', { onRequest: richiedeRuolo('ospite') }, async (richiesta, risposta) => {
    const immagine = await anteprime.immagine(richiesta.params.id);
    if (!immagine) return risposta.code(404).send({ errore: frase('preview image not available') });
    return risposta.header('content-type', immagine.tipo).header('cache-control', 'private, max-age=3600').send(immagine.corpo);
  });

  app.get('/api/immagini/cerca', { onRequest: richiedeRuolo('membro') }, async (richiesta, risposta) => {
    if (!rate(`${richiesta.utente.id}:immagini`)) return risposta.code(429).send({ errore: frase('too many image searches') });
    if (!servizi.immagini.disponibile) return risposta.code(501).send({ errore: frase('image search not configured') });
    const q = String(richiesta.query.q ?? '').trim().slice(0, 120);
    return { risultati: q ? await servizi.immagini.cerca(q) : [], provider: servizi.immagini.id };
  });

  app.post('/api/immagini/:id/usa', { onRequest: richiedeRuolo('membro') }, async (richiesta) => {
    await servizi.immagini.usa(richiesta.params.id);
    return { ok: true };
  });
}

function creaRateLimit(massimo, finestraMs) {
  const contatori = new Map();
  return (chiave) => {
    const adesso = Date.now();
    const voce = contatori.get(chiave);
    if (!voce || voce.fino <= adesso) {
      contatori.set(chiave, { quanti: 1, fino: adesso + finestraMs });
      return true;
    }
    if (voce.quanti >= massimo) return false;
    voce.quanti += 1;
    return true;
  };
}
