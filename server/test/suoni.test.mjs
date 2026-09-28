// La pulsantiera dei suoni di uno spazio.
//
// Quello che questi test difendono e' la promessa con cui e' stata fatta:
// **chiunque** sia dentro puo' aggiungerne uno, senza permessi speciali, e i
// due tetti — quanti in tutto, quanti a testa — sono cio' che rende quella
// promessa sostenibile invece che un modo di riempire il disco di qualcun
// altro.
//
// E poi la parte che non si vede e che si romperebbe in silenzio: un suono e'
// un allegato senza messaggio, cioe' esattamente la forma di cio' che lo
// spazzino butta dopo un giorno. Senza il test in fondo, la pulsantiera si
// svuoterebbe da sola ogni notte e nessuno saprebbe perche'.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { leggiConfig } from '../src/config.mjs';
import { creaTalk } from '../src/server.mjs';
import { ascoltaSuPortaBuona } from './porta.mjs';

const SEGRETO = 'p'.repeat(40);
const PASSWORD = 'una-password-lunga';

function conToken(base, token) {
  return (percorso, opzioni = {}) =>
    fetch(`${base}${percorso}`, {
      ...opzioni,
      headers: {
        authorization: `Bearer ${token}`,
        ...(opzioni.body ? { 'content-type': 'application/json' } : {}),
        ...opzioni.headers,
      },
    });
}

async function conServer(t, ambiente = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pulsetalk-suoni-'));
  const env = {
    TALK_ROOT: dir,
    SFU_API_KEY: 'chiave-di-prova',
    SFU_API_SECRET: SEGRETO,
    SFU_URL: 'wss://sfu.esempio.it',
    SFU_API_URL: 'http://127.0.0.1:1',
    TALK_LOG_LEVEL: 'silent',
    ...ambiente,
  };
  const config = leggiConfig(env);
  const talk = await creaTalk(config, { ambiente: env });
  const porta = await ascoltaSuPortaBuona(talk.app);
  const base = `http://127.0.0.1:${porta}`;

  t.after(async () => {
    await talk.app.close();
    talk.db.close();
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* niente */ }
  });

  return { talk, base, config };
}

async function accesso(talk, base, { nome, ruolo }) {
  const codice = talk.db.creaInvito({ nome, ruolo });
  const r = await fetch(`${base}/api/auth/riscatta`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ codice, utente: nome.toLowerCase(), password: PASSWORD, nome }),
  });
  assert.equal(r.status, 200, `riscatto fallito per ${nome}`);
  const corpo = await r.json();
  return { ...corpo, chiama: conToken(base, corpo.token) };
}

/** Lo spazio si crea **dopo** che tutti sono entrati: `apertoATutti` iscrive chi c'e'. */
async function conSpazio(chiama, nome) {
  const r = await chiama('/api/spazi', {
    method: 'POST',
    body: JSON.stringify({ nome, impostazioni: { apertoATutti: true } }),
  });
  assert.equal(r.status, 201);
  const { spazio } = await r.json();
  return spazio;
}

/** Un file caricato per la strada degli allegati, che e' quella che usa anche il client. */
async function caricaFile(base, token, nome, contenuto, tipo) {
  const r = await fetch(`${base}/api/allegati`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': tipo, 'x-nome': nome },
    body: contenuto,
  });
  assert.equal(r.status, 201, 'il caricamento dell\'allegato e\' fallito');
  return r.json();
}

describe('la pulsantiera dei suoni', () => {
  it('la riempie chiunque sia dentro, e la sentono tutti', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    // Marco non amministra niente: e' il punto.
    const file = await caricaFile(base, marco.token, 'risata.mp3', 'byte-finti', 'audio/mpeg');
    const messo = await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
      method: 'POST',
      body: JSON.stringify({ allegato: file.id, nome: 'Risata', emoji: '😂', durataMs: 1200 }),
    });
    assert.equal(messo.status, 201);
    const suono = await messo.json();
    assert.equal(suono.nome, 'Risata');
    assert.equal(suono.emoji, '😂');

    const elenco = await (await capo.chiama(`/api/spazi/${spazio.id}/suoni`)).json();
    assert.equal(elenco.suoni.length, 1);
    assert.equal(elenco.suoni[0].autore, 'Marco');
    // I tetti viaggiano con l'elenco: al pannello servono prima di scegliere un file.
    assert.equal(elenco.limiti.miei, 0, 'il capo non ne ha caricato nessuno');
    assert.ok(elenco.limiti.perSpazio > 0);

    const byte = await capo.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}/file`);
    assert.equal(byte.status, 200);
    assert.equal(byte.headers.get('content-type'), 'audio/mpeg');
    assert.equal(await byte.text(), 'byte-finti');
  });

  it('chi non e\' dello spazio non li vede e non li sente', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const estraneo = await accesso(talk, base, { nome: 'Estraneo', ruolo: 'membro' });

    // A porte chiuse, e non `apertoATutti`: li' dentro ci sta solo chi e' stato
    // chiamato per nome, ed e' l'unico modo di avere un estraneo vero su
    // un'istanza di casa — dove uno spazio aperto iscrive tutti quanti.
    const r = await capo.chiama('/api/spazi', {
      method: 'POST',
      body: JSON.stringify({ nome: 'Riservato', impostazioni: { apertoATutti: false } }),
    });
    assert.equal(r.status, 201);
    const { spazio } = await r.json();

    // 404 e non 403: dire «esiste ma non entri» racconterebbe quali spazi ci sono.
    assert.equal((await estraneo.chiama(`/api/spazi/${spazio.id}/suoni`)).status, 404);
    assert.equal(
      (
        await estraneo.chiama(`/api/spazi/${spazio.id}/suoni`, {
          method: 'POST',
          body: JSON.stringify({ allegato: 1, nome: 'Niente' }),
        })
      ).status,
      404,
    );
  });

  it('un file che non e\' audio non diventa un suono', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    const file = await caricaFile(base, capo.token, 'note.txt', 'ciao', 'text/plain');
    const r = await capo.chiama(`/api/spazi/${spazio.id}/suoni`, {
      method: 'POST',
      body: JSON.stringify({ allegato: file.id, nome: 'Niente' }),
    });
    assert.equal(r.status, 415);
  });

  it('l\'allegato di un altro non si puo\' pubblicare', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    const suo = await caricaFile(base, capo.token, 'segreto.mp3', 'byte', 'audio/mpeg');
    const r = await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
      method: 'POST',
      body: JSON.stringify({ allegato: suo.id, nome: 'Rubato' }),
    });
    assert.equal(r.status, 404);
  });

  it('il tetto per persona ferma chi si prende tutto l\'elenco', async (t) => {
    const { talk, base } = await conServer(t, { TALK_MAX_SUONI_PERSONA: '1' });
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    const primo = await caricaFile(base, marco.token, 'uno.mp3', 'uno', 'audio/mpeg');
    assert.equal(
      (
        await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
          method: 'POST',
          body: JSON.stringify({ allegato: primo.id, nome: 'Uno' }),
        })
      ).status,
      201,
    );

    const secondo = await caricaFile(base, marco.token, 'due.mp3', 'due', 'audio/mpeg');
    assert.equal(
      (
        await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
          method: 'POST',
          body: JSON.stringify({ allegato: secondo.id, nome: 'Due' }),
        })
      ).status,
      409,
    );

    // Il tetto e' per persona: il capo ci mette il suo senza problemi.
    const altro = await caricaFile(base, capo.token, 'tre.mp3', 'tre', 'audio/mpeg');
    assert.equal(
      (
        await capo.chiama(`/api/spazi/${spazio.id}/suoni`, {
          method: 'POST',
          body: JSON.stringify({ allegato: altro.id, nome: 'Tre' }),
        })
      ).status,
      201,
    );
  });

  it('nome ed emoji si cambiano dopo, e l\'autore resta chi l\'ha caricato', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const lucia = await accesso(talk, base, { nome: 'Lucia', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    // Il nome arriva dal file, come nel caricamento in blocco: si sistema dopo.
    const file = await caricaFile(base, marco.token, 'vine-boom.mp3', 'byte', 'audio/mpeg');
    const suono = await (
      await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
        method: 'POST',
        body: JSON.stringify({ allegato: file.id, nome: 'vine boom' }),
      })
    ).json();

    const rinominato = await marco.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ nome: 'Boom', emoji: '💥' }),
    });
    assert.equal(rinominato.status, 200);
    const dopo = await rinominato.json();
    assert.equal(dopo.nome, 'Boom');
    assert.equal(dopo.emoji, '💥');

    // Un terzo non ci mette le mani.
    assert.equal(
      (
        await lucia.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ nome: 'Mio adesso' }),
        })
      ).status,
      403,
    );

    // Chi amministra si', e il suono resta di chi l'ha caricato: rinominare non
    // vuol dire prendersi il suono di un altro.
    const daCapo = await capo.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ nome: 'Boom grosso' }),
    });
    assert.equal(daCapo.status, 200);
    const finale = await daCapo.json();
    assert.equal(finale.nome, 'Boom grosso');
    assert.equal(finale.autore, 'Marco');
    // Il nome cambia, l'emoji che non era nel corpo resta dov'era.
    assert.equal(finale.emoji, '💥');
  });

  it('lo toglie chi l\'ha messo, o chi amministra — nessun altro', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const lucia = await accesso(talk, base, { nome: 'Lucia', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    const file = await caricaFile(base, marco.token, 'suo.mp3', 'byte', 'audio/mpeg');
    const suono = await (
      await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
        method: 'POST',
        body: JSON.stringify({ allegato: file.id, nome: 'Suo' }),
      })
    ).json();

    assert.equal(
      (await lucia.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, { method: 'DELETE' })).status,
      403,
    );
    assert.equal(
      (await marco.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, { method: 'DELETE' })).status,
      204,
    );

    // E chi amministra puo' togliere anche quelli degli altri.
    const secondo = await caricaFile(base, lucia.token, 'suo2.mp3', 'byte', 'audio/mpeg');
    const altro = await (
      await lucia.chiama(`/api/spazi/${spazio.id}/suoni`, {
        method: 'POST',
        body: JSON.stringify({ allegato: secondo.id, nome: 'Altro' }),
      })
    ).json();
    assert.equal(
      (await capo.chiama(`/api/spazi/${spazio.id}/suoni/${altro.id}`, { method: 'DELETE' })).status,
      204,
    );
  });

  // -- Chi puo' metterci mano ------------------------------------------------
  //
  // `TALK_SUONI_CHI_CARICA` a «admin» cambia la promessa con cui la
  // pulsantiera e' nata: non la riempie piu' chiunque, la compone chi
  // amministra **l'istanza**. Serve dove il gruppo e' grande e «carica
  // chiunque» finisce in quaranta rumori che nessuno ha chiesto.
  //
  // La parte che si romperebbe in silenzio e' la seconda meta': se il divieto
  // valesse solo per l'aggiunta, chi aveva caricato prima del cambio potrebbe
  // ancora rinominare e togliere — e la pulsantiera non sarebbe di nessuno.

  it('con la pulsantiera in mano all\'admin, gli altri la premono e basta', async (t) => {
    const { talk, base } = await conServer(t, { TALK_SUONI_CHI_CARICA: 'admin' });
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    // Il capo mette: e' il suo mestiere in questa modalita'.
    const suo = await caricaFile(base, capo.token, 'gong.mp3', 'byte-del-capo', 'audio/mpeg');
    const messo = await capo.chiama(`/api/spazi/${spazio.id}/suoni`, {
      method: 'POST',
      body: JSON.stringify({ allegato: suo.id, nome: 'Gong', durataMs: 900 }),
    });
    assert.equal(messo.status, 201);
    const suono = await messo.json();

    // Marco no, e non e' un problema di spazio: e' dentro, lo sente, lo preme.
    const file = await caricaFile(base, marco.token, 'risata.mp3', 'byte-finti', 'audio/mpeg');
    const negato = await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
      method: 'POST',
      body: JSON.stringify({ allegato: file.id, nome: 'Risata', durataMs: 1200 }),
    });
    assert.equal(negato.status, 403);

    // Sentirli si': e' una pulsantiera, non un segreto.
    const elenco = await (await marco.chiama(`/api/spazi/${spazio.id}/suoni`)).json();
    assert.equal(elenco.suoni.length, 1);
    assert.equal(elenco.limiti.puoCaricare, false, 'il pannello lo deve sapere prima');
    assert.equal(elenco.limiti.soloAdmin, true);
    const byte = await marco.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}/file`);
    assert.equal(byte.status, 200);

    // E il capo, che invece puo', lo legge dallo stesso posto.
    const suoLimiti = await (await capo.chiama(`/api/spazi/${spazio.id}/suoni`)).json();
    assert.equal(suoLimiti.limiti.puoCaricare, true);
  });

  it('in quella modalita\' non si rinomina e non si toglie, nemmeno il proprio', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    // Marco carica **prima** del cambio: e' il caso che conta, perche' quel
    // suono e' suo e le regole di prima gliene davano la chiave.
    const file = await caricaFile(base, marco.token, 'risata.mp3', 'byte-finti', 'audio/mpeg');
    const messo = await marco.chiama(`/api/spazi/${spazio.id}/suoni`, {
      method: 'POST',
      body: JSON.stringify({ allegato: file.id, nome: 'Risata', durataMs: 1200 }),
    });
    assert.equal(messo.status, 201);
    const suono = await messo.json();

    // Il cambio di regola, come lo farebbe l'amministratore dal pannello.
    talk.config.limiti.suoniChiCarica = 'admin';

    const rinomina = await marco.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ nome: 'Altro nome' }),
    });
    assert.equal(rinomina.status, 403);

    const togli = await marco.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, {
      method: 'DELETE',
    });
    assert.equal(togli.status, 403, 'nemmeno il proprio: la pulsantiera non e\' piu\' sua');

    // Il suono e' ancora li', e a toglierlo puo' essere solo chi amministra.
    const dopo = await (await capo.chiama(`/api/spazi/${spazio.id}/suoni`)).json();
    assert.equal(dopo.suoni.length, 1);
    assert.equal(
      (await capo.chiama(`/api/spazi/${spazio.id}/suoni/${suono.id}`, { method: 'DELETE' })).status,
      204,
    );
  });

  it('di serie non cambia niente: carica chiunque, come e\' sempre stato', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const marco = await accesso(talk, base, { nome: 'Marco', ruolo: 'membro' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    const elenco = await (await marco.chiama(`/api/spazi/${spazio.id}/suoni`)).json();
    assert.equal(elenco.limiti.puoCaricare, true);
    assert.equal(elenco.limiti.soloAdmin, false);
  });
  it('lo spazzino degli allegati mai mandati non porta via i suoni', async (t) => {
    const { talk, base } = await conServer(t);
    const capo = await accesso(talk, base, { nome: 'Capo', ruolo: 'admin' });
    const spazio = await conSpazio(capo.chiama, 'Casa');

    const usato = await caricaFile(base, capo.token, 'usato.mp3', 'byte', 'audio/mpeg');
    const avanzo = await caricaFile(base, capo.token, 'avanzo.mp3', 'byte-2', 'audio/mpeg');
    assert.equal(
      (
        await capo.chiama(`/api/spazi/${spazio.id}/suoni`, {
          method: 'POST',
          body: JSON.stringify({ allegato: usato.id, nome: 'Usato' }),
        })
      ).status,
      201,
    );

    // Una soglia nel futuro: entrambi gli allegati sono "vecchi" abbastanza.
    // Cosi' il test non dipende da quanto tempo e' passato davvero.
    const orfani = talk.db.allegatiOrfani(Date.now() + 60_000).map((a) => a.id);
    assert.ok(orfani.includes(avanzo.id), 'un file caricato e mai usato resta un orfano');
    assert.ok(!orfani.includes(usato.id), 'un suono della pulsantiera non e\' un orfano');
  });
});
