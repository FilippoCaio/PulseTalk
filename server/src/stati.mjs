// stati.mjs - chi c'e', chi non c'e', e chi non vuole essere disturbato.
//
// Fino a ieri lo stato era soltanto una parola salvata sull'utente: chi si
// metteva "online" restava online per sempre, anche a computer spento, anche
// dopo tre giorni. Non era un dettaglio estetico — l'unico modo per sapere se
// valeva la pena scrivere a qualcuno era scrivergli.
//
// Qui la parola scelta a mano e la presenza vera si incontrano. La presenza
// vera non ha bisogno di essere dichiarata: il flusso SSE e' aperto o non lo
// e', e quella e' la definizione di "c'e'". Chiudere l'applicazione chiude il
// flusso, e la persona sparisce senza che nessuno debba ricordarsi di dirlo.
//
// Le tre regole che decidono cosa vedono gli altri:
//
//   **Invisibile non si dice mai.** Da fuori e' indistinguibile da offline, ed
//   e' l'unico modo perche' invisibile serva a qualcosa.
//
//   **Non disturbare resta anche da spenti.** E' l'unico stato che sopravvive
//   alla chiusura: chi lo mette la sera lo mette proprio perche' non vuole
//   essere cercato, e vederlo diventare "offline" alle due di notte non
//   cambierebbe niente per lui ma toglierebbe la risposta a chi guarda —
//   "non c'e'" e "non vuole" sono due cose diverse.
//
//   **Inattivo non si sceglie.** Lo dichiara l'applicazione dopo dieci minuti
//   in cui si e' li' ma non si parla (vedi il client). Sceglierlo a mano non
//   aveva senso: dire "non sono davanti allo schermo" mentre si preme il
//   pulsante per dirlo e' una contraddizione, e infatti nessuno lo usava.
//
// ## Lo stato a tempo
//
// Ogni stato scelto puo' avere una scadenza: "non disturbare per un'ora",
// "invisibile fino a domani". E' la risposta a un difetto vero — chi si mette
// "non disturbare" per una riunione se lo dimentica addosso per due giorni, e
// per due giorni gli altri leggono una cosa che non e' piu' vera.
//
// La scadenza sta **nel database e non in un timer**: un timer in memoria
// muore col processo, e un server riacceso dopo tre giorni rimetterebbe in
// piedi un "occupato" scaduto lunedi'. Chi legge lo stato guarda l'orologio, e
// il giro periodico qui sotto serve solo ad annunciare la scadenza a chi ha
// quella faccia gia' disegnata su uno schermo.

/** Gli stati che una persona puo' scegliere. `inattivo` non e' fra questi. */
export const STATI_SCELTI = ['online', 'occupato', 'invisibile'];

/** Cio' che puo' arrivare agli altri. `invisibile` non c'e': da fuori e' offline. */
export const STATI_VISIBILI = ['online', 'inattivo', 'occupato', 'offline'];

/**
 * Ogni quanto si guarda chi e' scaduto.
 *
 * Mezzo minuto: e' la differenza fra "fino alle 15:00" che finisce alle 15:00 e
 * uno che finisce quando qualcuno ricarica la pagina. Piu' fitto non servirebbe
 * a niente — nessuno guarda il pallino di un altro col cronometro — e piu' rado
 * si vedrebbe.
 */
const PASSO_SCADENZE = 30_000;

export function creaStati({ eventi, db }) {
  // Chi ha dichiarato di essere fermo. Sta in memoria e non sul disco: e' una
  // condizione del momento, e un riavvio del server la azzera come deve —
  // dopo un riavvio nessuno e' inattivo finche' non lo ridichiara.
  const inattivi = new Set();

  eventi.quandoCambiaPresenza((utente, collegato) => {
    // Chiudendo l'applicazione l'inattivita' non ha piu' senso: si e' offline,
    // che e' un'altra cosa. Lasciarla ferma qui vorrebbe dire tornare online
    // domani mattina gia' inattivi.
    if (!collegato) inattivi.delete(utente);
    annuncia(utente);
  });

  /**
   * Cosa vede chi guarda questa persona.
   *
   * Prende la riga dell'utente cosi' com'e' nel database, perche' chi chiama ce
   * l'ha gia' in mano e rileggerla qui vorrebbe dire una query per ogni faccia
   * in un elenco di duecento.
   */
  function visibile(utente) {
    if (!utente) return 'offline';
    // La scadenza si guarda qui e non solo nel giro periodico: fra un giro e
    // l'altro passano trenta secondi, e in mezzo ci sta tutta una GET che
    // altrimenti risponderebbe con lo stato di ieri.
    const scelto = scaduto(utente) ? 'online' : (utente.stato ?? 'online');

    if (scelto === 'invisibile') return 'offline';
    if (scelto === 'occupato') return 'occupato';
    if (!eventi.collegato(utente.id)) return 'offline';

    return inattivi.has(utente.id) ? 'inattivo' : 'online';
  }

  /**
   * L'applicazione dice se e' ferma o no.
   *
   * Restituisce se qualcosa e' cambiato davvero: il client lo ridichiara ogni
   * tanto per sopravvivere a una riconnessione, e ripetere lo stesso valore non
   * deve svegliare tutti gli altri.
   */
  function dichiaraInattivita(utenteId, fermo) {
    const prima = inattivi.has(utenteId);
    if (prima === Boolean(fermo)) return false;
    if (fermo) inattivi.add(utenteId);
    else inattivi.delete(utenteId);
    annuncia(utenteId);
    return true;
  }

  /**
   * Dice a tutti come sta adesso quella persona.
   *
   * A tutti e non solo a chi condivide uno spazio: l'elenco dei profili
   * (`GET /api/utenti`) e' gia' visibile a chiunque abbia un account, e mandare
   * l'aggiornamento a meno persone di quante possono leggerlo con una GET
   * vorrebbe dire soltanto delle facce ferme sullo stato di ieri.
   *
   * `invisibile` non fa eccezione: passa da qui come tutti, ma cio' che esce e'
   * `offline`, e nessuno puo' distinguerlo da un computer spento.
   */
  function annuncia(utenteId) {
    eventi.aTutti({
      tipo: 'stato-utente',
      utente: utenteId,
      stato: visibile(db.utente(utenteId)),
    });
  }

  /** Questa riga ha una scadenza, ed e' passata? */
  function scaduto(utente) {
    return Boolean(utente?.statoFino) && utente.statoFino <= Date.now();
  }

  /**
   * Chi e' scaduto torna online, e lo si dice.
   *
   * Il giro fa due cose che il controllo dentro a `visibile` non puo' fare:
   * pulisce la riga — cosi' la scadenza si consuma una volta sola invece di
   * essere ricalcolata a ogni lettura per sempre — e **annuncia**, che e'
   * l'unico modo perche' un pallino gia' disegnato su un altro schermo cambi
   * colore senza che nessuno ricarichi niente.
   */
  function spazzaScadenze() {
    for (const utenteId of db.statiScaduti()) {
      if (db.scadeLoStato(utenteId)) annuncia(utenteId);
    }
  }

  const giro = setInterval(() => {
    try {
      spazzaScadenze();
    } catch {
      // Un giro andato male non deve fermare quelli dopo: la prossima volta
      // trovera' le stesse righe scadute e riprovera'.
    }
  }, PASSO_SCADENZE);
  // Senza `unref` un test che apre un server e non lo chiude resta appeso a
  // questo timer invece di finire.
  giro.unref?.();

  return {
    visibile,
    dichiaraInattivita,
    annuncia,
    spazzaScadenze,
    /** Ferma il giro delle scadenze. Lo chiama chi spegne il server. */
    spegni() {
      clearInterval(giro);
    },
    /** Solo per i test: chi risulta fermo adesso. */
    get inattivi() {
      return new Set(inattivi);
    },
  };
}
