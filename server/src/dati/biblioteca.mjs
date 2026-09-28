// dati/biblioteca.mjs - l'indice della cartella della musica.
//
// La cartella e' la verita'; questa tabella e' solo un modo per non doverla
// percorrere tutta ogni volta che qualcuno scrive tre lettere in un campo di
// ricerca. Se le due cose divergono ha ragione la cartella, e il rimedio e'
// sempre lo stesso: riscansiona.
//
// Per questo qui non c'e' nessuna operazione di modifica che non sia la
// scansione. Non si rinomina un brano, non si cancella un file, non si scrive
// un tag: PulseTalk legge una cartella di qualcun altro e non la tocca. Chi
// vuole correggere un titolo lo fa con il programma con cui ha sempre
// organizzato la propria musica, e riscansiona.

/**
 * Le lettere che non sono una lettera con un accento sopra.
 *
 * `NFD` scompone Á in A piu' un segno, e quello si toglie. Ma æ, ø e ß non
 * sono composte: sono lettere loro, e la scomposizione le lascia intatte.
 * Senza questa tabella «Ágætis byrjun» diventa «a g tis byrjun», e cercare
 * «agaetis» non trova niente - che e' esattamente cio' che scriverebbe chi
 * quel disco ce l'ha in casa. Sono le lettere del nord e dell'est europeo, ed
 * e' li' che sta meta' della musica che la gente si tiene su un NAS.
 */
const LETTERE = {
  'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'ß': 'ss', 'đ': 'd', 'ł': 'l',
  'þ': 'th', 'ð': 'd', 'ħ': 'h', 'ı': 'i', 'ŋ': 'n', 'ƿ': 'w',
};

/** Il testo su cui si cerca: minuscolo, senza accenti, senza punteggiatura. */
export function normalizza(testo) {
  return String(testo ?? '')
    .toLowerCase()
    .replace(/[\u00e6\u0153\u00f8\u00df\u0111\u0142\u00fe\u00f0\u0127\u0131\u014b\u01bf]/g, (c) => LETTERE[c])
    .normalize('NFD')
    // I segni combinanti se ne vanno: e' cio' che fa trovare Bjork cercando
    // «bjork», e Sigur Ros cercando «sigur ros». Nessuno compone una dieresi
    // per cercare un disco che ha gia' in casa.
    .replace(/[\u0300-\u036f]/g, '')
    // Tutto il resto diventa spazio: trattini, punti, parentesi, apostrofi.
    // «Rock'n'Roll» e «Rock n Roll» devono essere la stessa cosa.
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function creaBiblioteca(sql) {
  const q = {
    impronte: sql.prepare('SELECT percorso, impronta FROM brani'),
    perId: sql.prepare('SELECT * FROM brani WHERE id = ?'),
    perPercorso: sql.prepare('SELECT * FROM brani WHERE percorso = ?'),
    quanti: sql.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(durataMs), 0) AS ms FROM brani'),

    scrivi: sql.prepare(
      `INSERT INTO brani (percorso, titolo, artista, album, durataMs, traccia, anno,
                          haCopertina, dimensione, impronta, cerca, visto)
       VALUES (@percorso, @titolo, @artista, @album, @durataMs, @traccia, @anno,
               @haCopertina, @dimensione, @impronta, @cerca, @visto)
       ON CONFLICT(percorso) DO UPDATE SET
         titolo = @titolo, artista = @artista, album = @album, durataMs = @durataMs,
         traccia = @traccia, anno = @anno, haCopertina = @haCopertina,
         dimensione = @dimensione, impronta = @impronta, cerca = @cerca, visto = @visto`,
    ),
    tocca: sql.prepare('UPDATE brani SET visto = ? WHERE percorso = ?'),
    scaduti: sql.prepare('DELETE FROM brani WHERE visto <> ?'),
    svuota: sql.prepare('DELETE FROM brani'),

    // L'ordine e' quello con cui si guarda uno scaffale: artista, album, e
    // dentro all'album il numero di traccia. Ordinare per rilevanza vorrebbe
    // dire inventarsi un punteggio, e in una biblioteca propria la rilevanza
    // ce l'ha gia' chi cerca — sa cosa possiede.
    recenti: sql.prepare(
      'SELECT * FROM brani ORDER BY artista, album, traccia, titolo LIMIT ?',
    ),
  };

  return {
    /** Cosa c'e' gia' nell'indice, per saltare i file che non sono cambiati. */
    impronte() {
      const mappa = new Map();
      for (const riga of q.impronte.all()) mappa.set(riga.percorso, riga.impronta);
      return mappa;
    },

    scrivi(brano) {
      q.scrivi.run({
        ...brano,
        haCopertina: brano.haCopertina ? 1 : 0,
        cerca: normalizza(`${brano.artista} ${brano.titolo} ${brano.album}`),
      });
    },

    /** «Questo file c'e' ancora e non e' cambiato»: basta a non farlo scadere. */
    tocca(percorso, visto) {
      q.tocca.run(visto, percorso);
    },

    /**
     * Via i brani che questa scansione non ha visto.
     *
     * E' il modo in cui un file cancellato sparisce dall'indice senza doverlo
     * inseguire: chi non e' stato toccato durante il giro non esiste piu'.
     */
    pulisci(visto) {
      return q.scaduti.run(visto).changes;
    },

    svuota() {
      q.svuota.run();
    },

    perId(id) {
      return q.perId.get(Number(id)) ?? null;
    },

    perPercorso(percorso) {
      return q.perPercorso.get(percorso) ?? null;
    },

    stato() {
      const r = q.quanti.get();
      return { brani: r?.n ?? 0, durataMs: r?.ms ?? 0 };
    },

    /**
     * I brani che corrispondono a quello che si e' scritto.
     *
     * Ogni parola deve comparire, e non importa in quale campo ne' in quale
     * ordine: «floyd wall» trova The Wall dei Pink Floyd, e «wall floyd» pure.
     * E' il modo in cui si cerca la propria musica — due parole a caso di
     * quelle che ci si ricorda — invece di scrivere il titolo esatto.
     *
     * `LIKE` e non FTS5: su una biblioteca di casa la differenza non si misura,
     * e in cambio non c'e' un secondo indice da tenere allineato a mano ne' un
     * ramo del programma che si comporta diversamente dove SQLite e' stato
     * compilato senza FTS.
     */
    cerca(testo, limite = 40) {
      const parole = normalizza(testo).split(' ').filter(Boolean).slice(0, 8);
      if (parole.length === 0) return q.recenti.all(limite);

      const dove = parole.map(() => 'cerca LIKE ?').join(' AND ');
      const valori = parole.map((p) => `%${p}%`);
      return sql
        .prepare(
          `SELECT * FROM brani WHERE ${dove}
           ORDER BY artista, album, traccia, titolo LIMIT ?`,
        )
        .all(...valori, limite);
    },
  };
}
