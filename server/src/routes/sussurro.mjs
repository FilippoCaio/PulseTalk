import { richiedeRuolo } from '../auth.mjs';
import { accessoAlCanale, puoEntrare } from '../permessi.mjs';
import { creaGettoneSussurro } from '../sfu.mjs';
import { frase } from '../frasi.mjs';

// routes/sussurro.mjs - la stanzetta in cui si parla in due.
//
// ## Cos'e' un sussurro
//
// Due persone che stanno nella stessa chiamata aprono, fra loro, un secondo
// canale audio. Continuano a sentire tutto cio' che si dice nella stanza
// grande; il loro microfono pero' li' dentro si spegne, e va soltanto
// nell'altra. Per gli altri sono due che hanno smesso di parlare.
//
// ## Perche' una stanza vera e non una traccia in piu'
//
// Perche' l'unico modo onesto di rendere privato un audio e' che il server non
// lo mandi. La strada corta sarebbe pubblicare una seconda traccia nella
// stanza grande e chiedere ai client di non ascoltarla: e' la stessa idea di
// «abbassa il volume invece di togliere la sottoscrizione» che `sfu.mjs`
// rifiuta per le cuffie forzate, e per la stessa ragione — un client
// modificato la ascolta lo stesso, e a quel punto il sussurro non e' un
// sussurro, e' una cosa che sembra privata.
//
// Con una stanza a parte a decidere e' la SFU: chi non ha il gettone non
// riceve niente, e non c'e' niente da chiedere a nessuno.
//
// ## Il nome della stanza lo decide l'aritmetica
//
// `<canale>--sus-<piccolo>-<grande>`, con i due id ordinati. Cosi' i due
// chiamano questa rotta ognuno per conto suo, passandosi l'altro, e finiscono
// nello stesso posto senza doversi accordare su niente. Ordinati perche'
// altrimenti «io con te» e «tu con me» sarebbero due stanze diverse, e i due
// si troverebbero ognuno da solo in una stanza vuota — il guasto piu' difficile
// da riconoscere, perche' funziona tutto e non si sente niente.
//
// ## Cosa questa rotta non controlla
//
// Che l'altro sia d'accordo. Il consenso e' un messaggio diretto fra i due
// client (vedi `usaSussurro.ts`) e non passa di qui: chi si firma un gettone
// senza aver chiesto niente entra in una stanza in cui non c'e' nessuno,
// perche' l'altro ci entra solo dopo aver premuto «Accetto». Un permesso non
// e' una serratura, e questa serratura sta dall'altra parte.
//
// Controlla invece cio' che conta davvero: che tutti e due possano stare in
// quel canale vocale. Senza, il nome della stanza sarebbe abbastanza per
// aprire un microfono verso qualcuno che non si ha il diritto di raggiungere.

export function rotteSussurro(app, { db, config, presenze }) {
  app.post(
    '/api/canali/:canale/sussurro',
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

      const con = Number(richiesta.body?.con);
      if (!Number.isInteger(con) || con <= 0) {
        return risposta.code(400).send({ errore: frase('who with is needed') });
      }
      if (con === richiesta.utente.id) {
        return risposta.code(400).send({ errore: frase('you cannot whisper to yourself') });
      }

      const altro = db.utente(con);
      if (!altro) return risposta.code(404).send({ errore: frase('that person does not exist') });

      // L'altro dev'essere ammesso in quel canale quanto chi chiede. Non basta
      // che ci sia adesso: fra un istante potrebbe non esserci piu', e il
      // gettone durerebbe comunque. Il diritto di stare li' e' la cosa stabile.
      const suo = accessoAlCanale(db, altro, esito.canale.id);
      if (suo.errore || !puoEntrare({ ruoloSpazio: suo.ruolo, permessi: suo.permessi })) {
        return risposta.code(403).send({ errore: frase('that person cannot be in this channel') });
      }

      const [primo, secondo] = [richiesta.utente.id, con].sort((a, b) => a - b);
      const stanza = `${db.chiaveSfu(esito.canale)}--sus-${primo}-${secondo}`;

      // Come per la stanza grande: con `auto_create` spento la stanza non nasce
      // da sola, e un gettone per una stanza che non c'e' produce un 404 a ogni
      // tentativo — cioe' due che entrano, escono subito, e non capiscono.
      try {
        await presenze.assicuraStanza(stanza, { personeMax: 2 });
      } catch (errore) {
        richiesta.log.warn({ err: errore, stanza }, 'la SFU non risponde');
      }

      const gettone = await creaGettoneSussurro({
        utente: richiesta.utente,
        stanza,
        config,
      });

      richiesta.log.info(
        { canale: esito.canale.id, chi: richiesta.utente.id, con },
        'sussurro aperto',
      );
      return { gettone, sfuUrl: config.sfuUrl, stanza };
    },
  );
}
