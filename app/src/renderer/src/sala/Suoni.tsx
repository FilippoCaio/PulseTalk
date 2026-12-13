import { useRef, useState } from 'react'
import type { SuonoSpazio } from '@shared/tipi'
import type { Fallito, Pulsantiera } from '../lib/usaSuoniSpazio'
import { Cestino, Matita, Piu, Spunta, Chiudi } from '../icone'
import { usaT } from '../lib/usaLingua'
import { Didascalia, Etichetta, Numero } from '../ui'

/**
 * Il pannello della pulsantiera, appeso al suo pulsante nella barra.
 *
 * Due parti e una regola. Sopra, i suoni: si premono e li sentono tutti. Sotto,
 * il modo di aggiungerne — **tanti insieme**, e il nome se lo prendono dal
 * file.
 *
 * E' la differenza fra riempire una pulsantiera in una sera e riempirla in tre
 * settimane. Si scaricano venti effetti sonori da un sito, si trascinano qui
 * dentro tutti insieme, e ognuno entra con il nome del suo file ripulito:
 * `vine-boom.mp3` diventa «vine boom». Quelli venuti male si sistemano dopo con
 * la matita, che e' l'ordine giusto — prima ci sono i suoni, poi si dà loro un
 * nome. Un modulo che chiedesse nome ed emoji *prima* di ogni file vorrebbe
 * dire venti moduli da compilare per una cosa che si fa una volta.
 *
 * La regola: **chiunque puo' caricare**. Non serve amministrare niente, e i
 * due tetti — quanti in tutto, quanti a testa — li mette il server. Un permesso
 * in piu' da spiegare nel pannello dei ruoli avrebbe reso la pulsantiera una
 * cosa degli admin, che e' l'opposto di cio' che deve essere.
 */
export default function MenuSuoni({
  pulsantiera,
  io,
  volume,
  cambiaVolume
}: {
  pulsantiera: Pulsantiera
  /** Chi sta guardando: puo' modificare e togliere i suoi, e basta. */
  io: number
  volume: number
  cambiaVolume: (volume: number) => void
}): React.JSX.Element {
  const { t } = usaT()
  const scelta = useRef<HTMLInputElement>(null)
  const [falliti, setFalliti] = useState<Fallito[]>([])
  const [tagliati, setTagliati] = useState<string[]>([])
  const [saltati, setSaltati] = useState<string[]>([])
  const [inModifica, setInModifica] = useState<number | null>(null)
  const [sopra, setSopra] = useState(false)

  const pieno =
    pulsantiera.limiti !== null &&
    (pulsantiera.suoni.length >= pulsantiera.limiti.perSpazio ||
      pulsantiera.limiti.miei >= pulsantiera.limiti.perPersona)

  const manda = async (files: FileList | File[] | null): Promise<void> => {
    const elenco = Array.from(files ?? [])
    if (elenco.length === 0) return
    setFalliti([])
    setTagliati([])
    setSaltati([])
    const esito = await pulsantiera.carica(elenco)
    setFalliti(esito.falliti)
    setTagliati(esito.tagliati)
    setSaltati(esito.saltati)
  }

  return (
    <div
      // Si trascinano dentro anche da qui, e non solo dal selettore: venti file
      // presi da una cartella si buttano sul pannello con un gesto solo.
      onDragOver={(e) => {
        e.preventDefault()
        if (pulsantiera.puoCaricare) setSopra(true)
      }}
      onDragLeave={() => setSopra(false)}
      onDrop={(e) => {
        e.preventDefault()
        setSopra(false)
        if (!pulsantiera.puoCaricare) return
        void manda(e.dataTransfer.files)
      }}
      className={`max-h-[min(60dvh,32rem)] w-[min(26rem,calc(100vw-1rem))] space-y-3 overflow-y-auto rounded-xl border bg-fondo-2 p-3 shadow-xl shadow-black/40 ${
        sopra ? 'border-vivo' : 'border-bordo'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <Etichetta>
          {t('Server sounds')}
        </Etichetta>
        {pulsantiera.limiti && (
          <Numero misura={10}>
            {pulsantiera.suoni.length}/{pulsantiera.limiti.perSpazio}
            {pulsantiera.puoCaricare && (
              <>
                {' '}
                · {t('yours')} {pulsantiera.limiti.miei}/{pulsantiera.limiti.perPersona}
              </>
            )}
          </Numero>
        )}
      </div>

      {pulsantiera.errore && (
        <div className="rounded-lg border border-male/40 bg-male/10 px-3 py-2 text-xs leading-relaxed text-male">
          {t(pulsantiera.errore)}
        </div>
      )}

      {/* Cosa c'era gia'. Non e' un errore e non va scritto in rosso: e' la
          seconda passata sulla stessa cartella, che e' il gesto piu' facile
          del mondo — la prima volta ne entrano dodici, si fa posto, e si
          ritrascina tutto. Dirlo evita di cercare un guasto che non c'e'. */}
      {saltati.length > 0 && (
        <Didascalia come="div" className="rounded-lg border border-bordo bg-fondo-3 px-3 py-2 leading-relaxed">
          <div className="flex items-start justify-between gap-2">
            <span>
              {saltati.length === 1
                ? t('One file was already there: I left it alone.')
                : t('{quanti} files were already there: I left them alone.', {
                    quanti: saltati.length
                  })}
            </span>
            <button
              type="button"
              onClick={() => setSaltati([])}
              title={t('Hide')}
              aria-label={t('Hide')}
              className="shrink-0 opacity-70 hover:opacity-100 [&>svg]:h-3 [&>svg]:w-3"
            >
              <Chiudi />
            </button>
          </div>
        </Didascalia>
      )}

      {/* Cosa e' entrato accorciato. Non e' un errore — il suono c'e' e
          funziona — ma nemmeno una cosa da tacere: un file che finisce dopo sei
          secondi senza che nessuno lo abbia detto sembra un file rotto. */}
      {tagliati.length > 0 && (
        <Didascalia come="div" className="space-y-1 rounded-lg border border-bordo bg-fondo-3 px-3 py-2 leading-relaxed">
          <div className="flex items-start justify-between gap-2">
            <span>
              {tagliati.length === 1 ? t('One file was long:') : t('{quanti} files were long:', { quanti: tagliati.length })}{' '}
              {pulsantiera.limiti
                ? t('I kept their first {secondi} seconds.', { secondi: pulsantiera.limiti.secondiMax })
                : t('I shortened them.')}
            </span>
            <button
              type="button"
              onClick={() => setTagliati([])}
              title={t('Hide')}
              aria-label={t('Hide')}
              className="shrink-0 opacity-70 hover:opacity-100 [&>svg]:h-3 [&>svg]:w-3"
            >
              <Chiudi />
            </button>
          </div>
          {tagliati.map((nome) => (
            <div key={nome} className="truncate text-testo-2">
              {nome}
            </div>
          ))}
        </Didascalia>
      )}

      {/* Cosa non e' entrato, e perche'. Uno per riga: con venti file caricati
          insieme, «tre non sono passati» senza dire quali vuol dire riprovarli
          tutti e venti. */}
      {falliti.length > 0 && (
        <Didascalia come="div" tono="attenzione" className="space-y-1 rounded-lg border border-attenzione/40 bg-attenzione/10 px-3 py-2 leading-relaxed">
          <div className="flex items-start justify-between gap-2">
            <span>
              {falliti.length === 1
                ? t('One file did not get in:')
                : t('{quanti} files did not get in:', { quanti: falliti.length })}
            </span>
            <button
              type="button"
              onClick={() => setFalliti([])}
              title={t('Hide')}
              aria-label={t('Hide')}
              className="shrink-0 opacity-70 hover:opacity-100 [&>svg]:h-3 [&>svg]:w-3"
            >
              <Chiudi />
            </button>
          </div>
          {falliti.map((f) => (
            <div key={f.nome} className="truncate">
              <span className="text-testo-2">{f.nome}</span> — {t(f.motivo)}
            </div>
          ))}
        </Didascalia>
      )}

      {pulsantiera.suoni.length === 0 ? (
        <p className="px-1 py-2 text-xs leading-relaxed text-testo-3">
          {pulsantiera.caricando
            ? t('Reading...')
            : pulsantiera.puoCaricare
              ? t('There is nothing here yet. Drag in some audio files — twenty at once is fine, long ones too — and everyone in the call will hear them.'
                )
              : t('There is nothing here yet. On this server the button board is set by whoever administers it.'
                )}
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {pulsantiera.suoni.map((suono) => (
            <Tessera
              key={suono.id}
              suono={suono}
              acceso={pulsantiera.attivo === suono.id}
              mio={pulsantiera.puoCaricare && suono.creatoDa === io}
              moderatore={pulsantiera.puoCaricare && pulsantiera.moderatore}
              premi={() => pulsantiera.premi(suono.id)}
              modifica={() => setInModifica(suono.id)}
              elimina={() => void pulsantiera.elimina(suono.id)}
            />
          ))}
        </div>
      )}

      {/* La riga di modifica sta sotto alla griglia e non dentro alla tessera:
          in una casella larga un terzo di pannello non ci stanno un campo per
          l'emoji, uno per il nome e due pulsanti senza che diventino tutti
          illeggibili. */}
      {inModifica !== null && (
        <RigaModifica
          // La chiave e' l'id: passando dalla matita di un suono a quella di un
          // altro, i due campi ripartono da cio' che c'e' dentro al secondo
          // invece di restare pieni del primo.
          key={inModifica}
          suono={pulsantiera.suoni.find((s) => s.id === inModifica) ?? null}
          salva={async (dati) => {
            if (await pulsantiera.rinomina(inModifica, dati)) setInModifica(null)
          }}
          annulla={() => setInModifica(null)}
        />
      )}

      {/* Il volume di questa pulsantiera, e non quello dei suoni delle azioni.
          Sta qui e non solo nelle impostazioni perche' e' dove ci si accorge
          che serve: si preme un suono, e' troppo forte, e la manopola e' sotto
          le mani invece che tre pannelli piu' in la'. */}
      <div className="border-t border-bordo pt-2">
        <div className="flex items-center justify-between">
          <Etichetta>{t('Volume')}</Etichetta>
          <Numero misura={10}>{Math.round(volume * 100)}%</Numero>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => cambiaVolume(Number(e.target.value))}
          aria-label={t('Volume of the server sounds')}
          className="mt-1 h-1 w-full accent-vivo"
        />
      </div>

      {pulsantiera.puoCaricare ? (
        <>
      <input
        ref={scelta}
        type="file"
        accept="audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void manda(e.target.files)
          e.target.value = ''
        }}
      />

      <button
        type="button"
        disabled={pieno || pulsantiera.inCarica}
        onClick={() => {
          pulsantiera.dimentica()
          scelta.current?.click()
        }}
        title={
          pieno
            ? t('No room for more sounds: remove one to make space')
            : t('Pick some audio files -- many at once is fine, long ones too')
        }
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-bordo bg-fondo-3 py-2 text-xs text-testo-2 transition-colors hover:bg-fondo-3/70 hover:text-testo disabled:opacity-40 [&>svg]:h-3.5 [&>svg]:w-3.5"
      >
        <Piu />
        {pulsantiera.avanzamento
          ? t('Uploading {fatto} of {totale}…', {
              fatto: pulsantiera.avanzamento.fatto + 1,
              totale: pulsantiera.avanzamento.totale
            })
          : pieno
            ? t('No room for more sounds')
            : t('Upload some sounds')}
      </button>

      <Didascalia come="p" misura={10} className="px-1 leading-relaxed">
        {t('The name comes from the file, cleaned of what websites tack on the end; change it afterwards with the pencil.')}
        {pulsantiera.limiti &&
          ` ${t('Long files are cut to their first {secondi} seconds.', { secondi: pulsantiera.limiti.secondiMax })}`}
      </Didascalia>
        </>
      ) : (
        /* Su un'istanza in cui la pulsantiera la compone chi amministra il
           server, qui non c'e' un pulsante spento: non c'e' niente. Un
           pulsante disabilitato promette che prima o poi si accendera', e
           questo non succedera' mai per chi legge. */
        <Didascalia come="p" misura={10} className="border-t border-bordo px-1 pt-2 leading-relaxed">
          {t('On this server the button board is set by whoever administers it. You press it.')}
        </Didascalia>
      )}
    </div>
  )
}

/** Un pulsante della griglia, con la matita e il cestino appesi all'angolo. */
function Tessera({
  suono,
  acceso,
  mio,
  moderatore,
  premi,
  modifica,
  elimina
}: {
  suono: SuonoSpazio
  acceso: boolean
  mio: boolean
  moderatore: boolean
  premi: () => void
  modifica: () => void
  elimina: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const suo = mio || moderatore

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={premi}
        title={`${suono.nome}${suono.autore ? ` — ${t('by {nome}', { nome: suono.autore })}` : ''}${
          suono.durataMs ? ` · ${(suono.durataMs / 1000).toFixed(1)}s` : ''
        }`}
        className={`flex h-[4.5rem] w-full flex-col items-center justify-center gap-1 rounded-xl border px-1 transition-colors ${
          acceso
            ? 'border-vivo bg-vivo/20 text-vivo'
            : 'border-bordo bg-fondo-3 text-testo-2 hover:bg-fondo-3/70 hover:text-testo'
        }`}
      >
        <span className="text-xl leading-none">{suono.emoji ?? '🔊'}</span>
        <span className="w-full truncate px-1 text-[calc(11px*var(--pt-testo-scala))] leading-tight">{suono.nome}</span>
      </button>

      {/* I due comandi compaiono col cursore sopra: su una griglia di venti
          tessere, quaranta pulsantini sempre accesi coprirebbero i nomi. */}
      {suo && (
        <span className="absolute -top-1.5 -right-1.5 hidden gap-1 group-hover:flex group-focus-within:flex">
          <button
            type="button"
            onClick={modifica}
            title={t('Change the name and emoji')}
            aria-label={t('Change the name and emoji')}
            className="flex h-5 w-5 items-center justify-center rounded-full border border-bordo bg-fondo-2 text-testo-3 transition-colors hover:text-testo [&>svg]:h-3 [&>svg]:w-3"
          >
            <Matita />
          </button>
          <button
            type="button"
            onClick={elimina}
            title={mio ? t('Remove your sound') : t('Remove this sound')}
            aria-label={mio ? t('Remove your sound') : t('Remove this sound')}
            className="flex h-5 w-5 items-center justify-center rounded-full border border-bordo bg-fondo-2 text-testo-3 transition-colors hover:text-male [&>svg]:h-3 [&>svg]:w-3"
          >
            <Cestino />
          </button>
        </span>
      )}
    </div>
  )
}

/**
 * Nome ed emoji di un suono gia' messo.
 *
 * L'emoji e' un campo di testo e non un selettore: quello di sistema si apre
 * da solo su ogni tastiera, e un selettore scritto a mano sarebbe cinquecento
 * righe per una cosa che il sistema operativo fa meglio. Vuoto vuol dire
 * «nessuna emoji», e la tessera torna all'altoparlante di serie.
 */
function RigaModifica({
  suono,
  salva,
  annulla
}: {
  suono: SuonoSpazio | null
  salva: (dati: { nome: string; emoji: string | null }) => Promise<void>
  annulla: () => void
}): React.JSX.Element | null {
  const { t } = usaT()
  const [nome, setNome] = useState(suono?.nome ?? '')
  const [emoji, setEmoji] = useState(suono?.emoji ?? '')

  if (!suono) return null

  return (
    <div className="flex items-center gap-2 rounded-lg border border-vivo/40 bg-fondo p-2">
      <input
        value={emoji}
        onChange={(e) => setEmoji(e.target.value)}
        placeholder="🙂"
        aria-label={t('Sound emoji')}
        className="w-11 shrink-0 rounded-lg border border-bordo bg-fondo-2 px-1 py-1.5 text-center text-sm text-testo outline-none focus:border-vivo"
      />
      <input
        value={nome}
        onChange={(e) => setNome(e.target.value.slice(0, 40))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void salva({ nome, emoji: emoji.trim() || null })
          if (e.key === 'Escape') annulla()
        }}
        aria-label={t('Sound name')}
        autoFocus
        className="min-w-0 flex-1 rounded-lg border border-bordo bg-fondo-2 px-2.5 py-1.5 text-xs text-testo outline-none focus:border-vivo"
      />
      <button
        type="button"
        onClick={() => void salva({ nome, emoji: emoji.trim() || null })}
        title={t('Save')}
        aria-label={t('Save')}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-vivo text-fondo transition-opacity hover:opacity-90 [&>svg]:h-3.5 [&>svg]:w-3.5"
      >
        <Spunta />
      </button>
      <button
        type="button"
        onClick={annulla}
        title={t('Cancel')}
        aria-label={t('Cancel')}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-bordo text-testo-3 transition-colors hover:text-testo [&>svg]:h-3.5 [&>svg]:w-3.5"
      >
        <Chiudi />
      </button>
    </div>
  )
}
