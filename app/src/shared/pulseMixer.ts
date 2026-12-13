import { SOPPRESSIONI_RUMORE, type Impostazioni, type SoppressioneRumore } from './tipi'

/**
 * Cio' che si dicono PulseTalk e Pulse Mixer, l'app che governa i dispositivi
 * audio del computer.
 *
 * Il contratto sta scritto nel repo di Pulse Mixer (`PROTOCOLLO.md`): un
 * oggetto JSON per riga su una named pipe. Qui c'e' solo la parte senza
 * Electron e senza DOM, perche' la leggono in due — il processo principale che
 * tiene il filo e la finestra che lo applica — e perche' cosi' si prova.
 */

/**
 * Come si lavora la voce oltre a cio' che PulseTalk sa gia' fare da solo.
 * Ogni parte `null` e' spenta.
 */
export interface TimbroMixer {
  tagliaBassiHz: number | null
  compressore: { sogliaDb: number; rapporto: number; recuperoDb: number } | null
  /** Guadagni in dB a 80, 250, 1000, 4000 e 12000 Hz. */
  eq: number[] | null
}

/** Cosa chiede Pulse Mixer. `null` vuol dire «questa voce decidila tu». */
export interface StatoPulseMixer {
  collegato: boolean
  versione: string | null
  /** Il numero del comando. Torna indietro in `StatoPerMixer`, quando e' applicato. */
  seq: number
  microfonoNome: string | null
  /** L'ingresso da ascoltare da solo, 1 o 2. `null`: tutti insieme. */
  canale: 1 | 2 | null
  altoparlanteNome: string | null
  guadagno: number | null
  soglia: number | null
  rumore: SoppressioneRumore | null
  eco: Impostazioni['cancellazioneEco'] | null
  muto: boolean | null
  volumeUscita: number | null
  timbro: TimbroMixer | null
}

/**
 * Cosa racconta PulseTalk della chiamata.
 *
 * Nient'altro che questo: il filo non e' autenticato, e chiunque giri con lo
 * stesso utente puo' mettersi dall'altra parte. Nomi, stanze e gettoni restano
 * fuori per tipo, non per attenzione.
 */
export interface StatoPerMixer {
  /** L'ultimo comando il cui muto vale gia', o `NESSUN_SEQ`. */
  seq: number
  inChiamata: boolean
  muto: boolean
  sordina: boolean
  parla: boolean
  condivideAudioDiSistema: boolean
  premiPerParlare: boolean
}

/**
 * «Nessun comando applicato». Meno uno e non zero, perche' zero e' un numero
 * vero: e' quello di un mixer appena aperto che non ha ancora comandato niente.
 */
export const NESSUN_SEQ = -1

export const MIXER_ASSENTE: StatoPulseMixer = {
  collegato: false,
  versione: null,
  seq: NESSUN_SEQ,
  microfonoNome: null,
  canale: null,
  altoparlanteNome: null,
  guadagno: null,
  soglia: null,
  rumore: null,
  eco: null,
  muto: null,
  volumeUscita: null,
  timbro: null
}

const SCELTE_ECO: readonly Impostazioni['cancellazioneEco'][] = ['auto', 'accesa', 'spenta']

const testo = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : null

const numero = (v: unknown, massimo: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(massimo, Math.max(0, v)) : null

const fra = <T extends string>(v: unknown, ammessi: readonly T[]): T | null =>
  ammessi.find((x) => x === v) ?? null

const stretto = (v: unknown, minimo: number, massimo: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(massimo, Math.max(minimo, v)) : null

function leggiTimbro(v: unknown): TimbroMixer | null {
  if (!v || typeof v !== 'object') return null
  const t = v as Record<string, unknown>
  const tagliaBassiHz = stretto(t.tagliaBassiHz, 20, 1000)

  let compressore: TimbroMixer['compressore'] = null
  if (t.compressore && typeof t.compressore === 'object') {
    const c = t.compressore as Record<string, unknown>
    const sogliaDb = stretto(c.sogliaDb, -60, 0)
    const rapporto = stretto(c.rapporto, 1, 20)
    const recuperoDb = stretto(c.recuperoDb, 0, 18)
    if (sogliaDb !== null && rapporto !== null && recuperoDb !== null) {
      compressore = { sogliaDb, rapporto, recuperoDb }
    }
  }

  let eq: number[] | null = null
  if (Array.isArray(t.eq) && t.eq.length === 5) {
    const bande = t.eq.map((g) => stretto(g, -12, 12) ?? 0)
    if (bande.some((g) => g !== 0)) eq = bande
  }

  return tagliaBassiHz !== null || compressore || eq ? { tagliaBassiHz, compressore, eq } : null
}

/**
 * Una riga del filo, o `null` se non c'e' niente da farsene.
 *
 * Un campo fuori posto vale `null`, cioe' «decide PulseTalk», e non fa buttare
 * la riga: una versione piu' nuova del mixer puo' mandare un valore che qui non
 * si conosce, e il resto di cio' che chiede resta buono. I numeri si stringono
 * invece di rifiutarsi, perche' la catena del microfono si fida di quello che
 * riceve e un guadagno di duecento arriverebbe nelle cuffie degli altri.
 */
export function leggiRigaMixer(riga: string): StatoPulseMixer | null {
  let m: Record<string, unknown>
  try {
    m = JSON.parse(riga.trim()) as Record<string, unknown>
  } catch {
    return null
  }
  if (!m || typeof m !== 'object' || m.tipo !== 'mixer') return null
  return {
    collegato: true,
    versione: testo(m.versione),
    seq: Number.isSafeInteger(m.seq) && (m.seq as number) >= 0 ? (m.seq as number) : NESSUN_SEQ,
    microfonoNome: testo(m.microfonoNome),
    canale: m.canale === 1 || m.canale === 2 ? m.canale : null,
    altoparlanteNome: testo(m.altoparlanteNome),
    guadagno: numero(m.guadagno, 2),
    soglia: numero(m.soglia, 1),
    rumore: fra(m.rumore, SOPPRESSIONI_RUMORE),
    eco: fra(m.eco, SCELTE_ECO),
    muto: typeof m.muto === 'boolean' ? m.muto : null,
    volumeUscita: numero(m.volumeUscita, 1),
    timbro: leggiTimbro(m.timbro)
  }
}
