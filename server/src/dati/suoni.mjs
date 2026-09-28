// dati/suoni.mjs - la pulsantiera dei suoni di uno spazio.
//
// Poche righe e nessuno stato: un elenco per spazio, un tetto da controllare
// prima di aggiungere, e una riga da togliere. Il file audio non passa di qui
// — quello e' un allegato, con la sua impronta e il suo percorso sul disco —
// e questa tabella tiene solo cosa si chiama, che faccia ha e chi l'ha messo.
//
// Il conto per persona sta accanto a quello per spazio perche' sono due
// domande diverse: il primo difende il disco, il secondo difende l'elenco. Un
// tetto solo per spazio lascia che una persona lo riempia da sola, e la
// pulsantiera diventa la sua invece che del posto.

const adesso = () => Date.now();

export function creaSuoni(sql) {
  const q = {
    dello: sql.prepare(
      `SELECT s.*, u.nome AS nomeAutore
         FROM suoni_spazio s LEFT JOIN utenti u ON u.id = s.creatoDa
        WHERE s.spazio = ? ORDER BY s.creato`,
    ),
    perId: sql.prepare('SELECT * FROM suoni_spazio WHERE id = ?'),
    quanti: sql.prepare('SELECT COUNT(*) AS quanti FROM suoni_spazio WHERE spazio = ?'),
    quantiDi: sql.prepare(
      'SELECT COUNT(*) AS quanti FROM suoni_spazio WHERE spazio = ? AND creatoDa = ?',
    ),
    aggiungi: sql.prepare(
      `INSERT INTO suoni_spazio (spazio, allegato, nome, emoji, durataMs, creato, creatoDa)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ),
    rinomina: sql.prepare('UPDATE suoni_spazio SET nome = ?, emoji = ? WHERE id = ?'),
    elimina: sql.prepare('DELETE FROM suoni_spazio WHERE id = ?'),
    conAllegato: sql.prepare('SELECT id FROM suoni_spazio WHERE allegato = ?'),
  };

  return {
    /** Tutti i suoni di uno spazio, dal piu' vecchio: l'ordine in cui sono nati. */
    dello(spazioId) {
      return q.dello.all(spazioId);
    },

    perId(id) {
      return q.perId.get(id) ?? null;
    },

    quanti(spazioId) {
      return q.quanti.get(spazioId).quanti;
    },

    quantiDi(spazioId, utenteId) {
      return q.quantiDi.get(spazioId, utenteId).quanti;
    },

    aggiungi({ spazio, allegato, nome, emoji = null, durataMs = 0, utente }) {
      const id = q.aggiungi.run(spazio, allegato, nome, emoji, durataMs, adesso(), utente)
        .lastInsertRowid;
      return this.perId(Number(id));
    },

    /**
     * Cambia nome ed emoji, e nient'altro.
     *
     * Il file no: quello e' l'allegato, e cambiarlo vorrebbe dire un suono
     * nuovo con il nome vecchio — chi l'ha imparato premendolo si troverebbe
     * fra le mani un'altra cosa. Per cambiare il suono si toglie e si rimette.
     */
    rinomina(id, { nome, emoji = null }) {
      q.rinomina.run(nome, emoji, id);
      return this.perId(id);
    },

    elimina(id) {
      return q.elimina.run(id).changes;
    },

    /** C'e' un suono che usa questo allegato? Lo chiede lo spazzino. */
    usaAllegato(allegatoId) {
      return Boolean(q.conAllegato.get(allegatoId));
    },
  };
}
