import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { frase, riempi } from './frasi.mjs';

// cassaforte.mjs - scrivere un JSON su disco in modo che non si legga aprendolo.
//
// Serve a una cosa sola per adesso: il dettaglio delle ore di ciascuno - in
// quale canale, e col microfono in che stato - che e' un dato personale e che
// nessuno oltre all'interessato deve poter leggere. Il totale della settimana
// invece resta in chiaro, ed e' una scelta e non una dimenticanza: quel file
// esiste apposta per essere aperto senza PulseTalk, allegato a una mail e
// tenuto in una cartella di contabilita' per dieci anni. Cifrarlo vorrebbe dire
// romperlo.
//
// ## Cosa protegge davvero, e cosa no
//
// Protegge il file: un disco copiato, un backup finito su un NAS di qualcun
// altro, una cartella dei dati aperta per curiosita', un container esportato.
// In tutti quei casi il dettaglio resta illeggibile.
//
// **Non** protegge da chi amministra la macchina. La chiave sta accanto ai
// dati, perche' e' il server stesso a scrivere quei minuti mentre nessuno e'
// collegato: se la chiave fosse solo del client, il server non potrebbe
// scrivere niente. Chi ha una shell sul NAS ha la chiave, e questo va detto
// invece che lasciato credere. Una cifratura da cui nemmeno l'amministratore
// puo' uscire richiederebbe che i minuti li contasse il client - e un
// cartellino che si conta da solo non e' un cartellino.
//
// ## AES-256-GCM, e perche' non solo AES
//
// GCM autentica oltre a cifrare: se qualcuno cambia un byte del file, la
// decifratura fallisce invece di restituire numeri diversi. Su un registro di
// ore e' la meta' che conta di piu' - un totale alterato in silenzio sarebbe
// peggio di un file illeggibile, perche' nessuno andrebbe a controllarlo.

/** Il nome del file della chiave, dentro alla stessa cartella dei dati. */
const CHIAVE = '.chiave';

/**
 * La chiave di questa cartella: quella che c'e', o una nuova.
 *
 * Nasce alla prima scrittura e non all'avvio del server: su un'istanza dove il
 * registro delle ore non si accende mai, questo file non deve nemmeno esistere.
 *
 * `0600` e non `0644`. Su un volume Linux e' la differenza fra una chiave che
 * legge solo chi ha avviato il processo e una che legge chiunque entri nel
 * container. Su Windows la chiamata non fa granche', e non e' un motivo per
 * non farla dove serve.
 */
async function chiaveDi(cartella) {
  const percorso = join(cartella, CHIAVE);
  try {
    const testo = await readFile(percorso, 'utf8');
    const chiave = Buffer.from(testo.trim(), 'base64');
    if (chiave.length === 32) return chiave;
    // Una chiave della misura sbagliata non si sostituisce di nascosto: da
    // quel momento nessuno dei file gia' scritti si aprirebbe piu', e nessuno
    // saprebbe perche'.
    throw new Error(riempi('the key in {percorso} is not 32 bytes long: I am not touching anything', { percorso }));
  } catch (errore) {
    if (errore.code !== 'ENOENT') throw errore;
  }

  const chiave = randomBytes(32);
  await mkdir(cartella, { recursive: true });
  await writeFile(percorso, `${chiave.toString('base64')}\n`, { encoding: 'utf8', mode: 0o600 });
  await chmod(percorso, 0o600).catch(() => {});
  return chiave;
}

/**
 * Una cassaforte legata a una cartella.
 *
 * La chiave si legge una volta e resta in memoria: un file al minuto che
 * rilegge la chiave dal disco ogni volta e' lavoro inutile, e la chiave in
 * memoria ce l'ha comunque chi ha il processo.
 */
export function apriCassaforte(cartella) {
  let chiave = null;
  const prendi = async () => (chiave ??= await chiaveDi(cartella));

  return {
    /** Da oggetto a busta chiusa, pronta da scrivere come JSON. */
    async cifra(oggetto) {
      const k = await prendi();
      const iv = randomBytes(12);
      const cifratore = createCipheriv('aes-256-gcm', k, iv);
      const dati = Buffer.concat([
        cifratore.update(JSON.stringify(oggetto), 'utf8'),
        cifratore.final(),
      ]);
      return {
        // Scritto per esteso dentro alla busta: fra dieci anni, chi la trova
        // deve poterla aprire senza avere anche questo file sotto mano.
        cifrato: 'aes-256-gcm',
        chiave: CHIAVE,
        iv: iv.toString('base64'),
        tag: cifratore.getAuthTag().toString('base64'),
        dati: dati.toString('base64'),
      };
    },

    /** Da busta a oggetto. Alza se il file e' stato toccato. */
    async decifra(busta) {
      if (busta?.cifrato !== 'aes-256-gcm') throw new Error(frase('this envelope is not encrypted the way I expect'));
      const k = await prendi();
      const decifratore = createDecipheriv('aes-256-gcm', k, Buffer.from(busta.iv, 'base64'));
      decifratore.setAuthTag(Buffer.from(busta.tag, 'base64'));
      const chiaro = Buffer.concat([
        decifratore.update(Buffer.from(busta.dati, 'base64')),
        decifratore.final(),
      ]);
      return JSON.parse(chiaro.toString('utf8'));
    },
  };
}
