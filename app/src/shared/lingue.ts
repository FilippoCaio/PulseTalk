/**
 * Le lingue, e le due scelte che decidono come sono fatte tutte le altre.
 *
 * ## La chiave e' la frase inglese
 *
 * Non `accesso.pulsante.entra`, ma `Sign in`. E' la decisione che pesa di piu'
 * su tutto il resto, quindi vale la pena dire perche'.
 *
 * **Il codice resta leggibile.** Riempirlo di `t('atrio.server.titolo')`
 * avrebbe voluto dire un secondo vocabolario da inventare, da ricordare e da
 * tenere allineato. Con la frase come chiave, leggendo il sorgente si legge
 * ancora cio' che compare a schermo.
 *
 * **Cio' che manca degrada bene.** Una chiave assente non lascia
 * `atrio.server.titolo` in faccia a qualcuno: lascia la frase inglese, che e'
 * una lingua vera. Un pacchetto tradotto a meta' produce un'app meta' inglese,
 * brutta ma comprensibile; con le chiavi simboliche produce un'app meta'
 * rotta.
 *
 * Il costo c'e' ed e' onesto: correggere un refuso nell'inglese scollega la
 * traduzione di quella frase. Si paga con `mancanti()`, che dice quali chiavi
 * un pacchetto non copre — e a quel punto la traduzione persa e' una riga in
 * un elenco invece di una sorpresa in produzione.
 *
 * ## Perche' inglese, e non italiano
 *
 * Il progetto e' scritto in italiano fino in fondo — i nomi delle funzioni, dei
 * file, i commenti — e per un anno lo e' stata anche l'interfaccia. Il giorno
 * in cui questo server ha smesso di essere solo il NAS di casa, quella scelta
 * ha cambiato di segno: chi si installa PulseTalk altrove, o in un'azienda, la
 * prima schermata che vede non deve essere in una lingua che non parla. La
 * frase di partenza e' cio' che resta quando una traduzione manca, quindi
 * dev'essere la lingua che il maggior numero di persone puo' leggere.
 *
 * L'italiano e' diventato un pacchetto come gli altri (`lingue/it.ts`), nato
 * girando `en.ts` con `scripts/ribalta.mjs`.
 *
 * ## Inglese non ha un pacchetto
 *
 * Perche' non gli serve: la chiave *e'* la frase. Il pacchetto inglese sarebbe
 * un file in cui ogni riga dice che «Sign in» si traduce «Sign in», cioe' un
 * file da tenere aggiornato per non fare niente.
 */

export interface Lingua {
  /** Il codice ISO, quello che finisce nelle impostazioni e nel nome del file. */
  codice: string
  /** Come si chiama **nella propria lingua**: chi cerca il tedesco cerca «Deutsch». */
  nome: string
  bandiera: string
}

/**
 * Quelle che l'applicazione conosce.
 *
 * Conoscerle non vuol dire averle tradotte: qui c'e' l'elenco di cio' che si
 * puo' scegliere, e `catalogo` dira' quanto e' coperta ciascuna. Una lingua
 * senza pacchetto resta scegliibile e mostra inglese — che e' meno peggio di
 * nasconderla, perche' chi la cerca almeno scopre che esiste e manca.
 *
 * Chi ne vuole una che qui non c'e' non deve aspettare noi: scarica il foglio
 * dalle impostazioni, lo riempie, e lo lascia nella cartella `lingue` del
 * proprio server. Vedi `lib/modelloLingua.ts`.
 */
export const LINGUE: Lingua[] = [
  { codice: 'it', nome: 'Italiano', bandiera: '\u{1F1EE}\u{1F1F9}' },
  { codice: 'en', nome: 'English', bandiera: '\u{1F1EC}\u{1F1E7}' },
  { codice: 'es', nome: 'Español', bandiera: '\u{1F1EA}\u{1F1F8}' },
  { codice: 'fr', nome: 'Français', bandiera: '\u{1F1EB}\u{1F1F7}' },
  { codice: 'de', nome: 'Deutsch', bandiera: '\u{1F1E9}\u{1F1EA}' }
]

/** La lingua in cui e' scritto il sorgente: quella che non ha bisogno di pacchetto. */
export const LINGUA_SORGENTE = 'en'

/** Frase inglese -> frase tradotta. Cio' che manca resta in inglese. */
export type Dizionario = Record<string, string>

export function lingua(codice: string): Lingua | null {
  return LINGUE.find((l) => l.codice === codice) ?? null
}

/**
 * La lingua da proporre a chi non ha ancora scelto.
 *
 * Si guarda cosa dice il sistema, e la si accetta solo se e' una che
 * conosciamo: `navigator.language` puo' dire `en-GB`, e ci interessa `en`.
 * Tutto il resto ricade sull'inglese, che e' la lingua in cui l'app e' scritta
 * e quindi l'unica coperta al cento per cento.
 */
export function linguaDelSistema(dichiarate: readonly string[]): string {
  for (const grezza of dichiarate) {
    const corta = String(grezza).toLowerCase().split('-')[0]
    if (LINGUE.some((l) => l.codice === corta)) return corta
  }
  return LINGUA_SORGENTE
}

/**
 * Segna una frase da tradurre nel punto in cui viene scritta.
 *
 * Non fa niente: restituisce la stessa stringa. Serve a `scripts/frasi.mjs`,
 * che trova le chiavi leggendo i sorgenti, per le frasi scritte lontano da dove
 * si mostrano — in una tabella, o nel processo principale quando e' la
 * finestra a tradurle. Nel renderer c'e' la sua gemella, in `lib/usaLingua.ts`.
 */
export function frase(testo: string): string {
  return testo
}
