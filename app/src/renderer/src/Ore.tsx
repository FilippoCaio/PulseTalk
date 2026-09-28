import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Api, CanaleDiOre, OreDiUno, SettimanaMia, SettimanaTutti } from './lib/api'
import { Avviso, Bottone, Didascalia, Etichetta, Numero, Sezione } from './ui'
import { frase, usaT } from './lib/usaLingua'

/**
 * Il cartellino, dalle due parti.
 *
 * `MieOre` e' quello di chi lavora: le proprie ore della settimana, quante ne
 * mancano, e il pulsante per tornare indietro a guardare quelle di prima.
 * `OreDiTutti` e' quello di chi paga, e vive nel pannello del server.
 *
 * Sono nello stesso file perche' sono la stessa tabella vista da due
 * distanze, e devono restare la stessa tabella: se un giorno i totali qui e
 * li' cominciassero a essere calcolati in due modi diversi, la prima persona
 * ad accorgersene sarebbe quella a cui manca un'ora in busta paga. Le somme
 * arrivano gia' fatte dal server per la stessa ragione.
 *
 * ## Perche' le ore si scrivono cosi'
 *
 * `7h 20m`, non `7,33` e non `07:20`. Il decimale e' la forma in cui si
 * pagano ma non quella in cui si vivono - nessuno sa a mente quanto sia 0,33
 * di ora - e il formato con i due punti si legge come un orario, cioe' come
 * "le sette e venti". Il totale della settimana lo si guarda per capire se si
 * e' in pari, ed e' una domanda a cui si risponde in ore e minuti.
 */

/** Da secondi a «7h 20m». Sotto l'ora restano solo i minuti. */
export function scriviOre(secondi: number): string {
  const minuti = Math.round(secondi / 60)
  const ore = Math.floor(minuti / 60)
  const resto = minuti % 60
  if (ore === 0) return `${resto}m`
  return resto === 0 ? `${ore}h` : `${ore}h ${resto}m`
}

/** Da «2026-08-31» a «lun 31/8». */
function scriviGiorno(giorno: string): string {
  const [a, m, g] = giorno.split('-').map(Number)
  const data = new Date(a, m - 1, g)
  const nomi = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab']
  return `${nomi[data.getDay()]} ${data.getDate()}/${data.getMonth() + 1}`
}

/** Il lunedi' di prima o di dopo, per navigare le settimane. */
function spostaSettimana(lunedi: string, quante: number): string {
  const [a, m, g] = lunedi.split('-').map(Number)
  const data = new Date(a, m - 1, g + quante * 7)
  const due = (n: number): string => String(n).padStart(2, '0')
  return `${data.getFullYear()}-${due(data.getMonth() + 1)}-${due(data.getDate())}`
}

/**
 * Il lunedi' di questa settimana.
 *
 * Uguale al `lunediDi` del server, e non e' una copia per distrazione: e' il
 * valore di partenza della pagina, e chiederlo al server vorrebbe dire un giro
 * di rete per sapere che giorno e'. La domenica appartiene alla settimana che
 * sta finendo, come di la'.
 */
function questoLunedi(): string {
  const oggi = new Date()
  const giorno = oggi.getDay()
  const indietro = giorno === 0 ? 6 : giorno - 1
  const lunedi = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - indietro)
  const due = (n: number): string => String(n).padStart(2, '0')
  return `${lunedi.getFullYear()}-${due(lunedi.getMonth() + 1)}-${due(lunedi.getDate())}`
}

/** Le frecce per cambiare settimana, con «questa» che si spegne quando ci sei. */
function Navigatore({
  settimana,
  cambia
}: {
  settimana: string
  cambia: (lunedi: string) => void
}): React.JSX.Element {
  const { t } = usaT()
  const corrente = questoLunedi()
  return (
    <div className="flex items-center gap-2">
      <Bottone tono="fantasma" onClick={() => cambia(spostaSettimana(settimana, -1))}>
        ‹ {t('Previous week')}
      </Bottone>
      <Bottone
        tono="fantasma"
        disabled={settimana === corrente}
        onClick={() => cambia(spostaSettimana(settimana, 1))}
      >
        {t('Next week')} ›
      </Bottone>
      {settimana !== corrente && (
        <Bottone tono="fantasma" onClick={() => cambia(corrente)}>
          {t('Back to this one')}
        </Bottone>
      )}
    </div>
  )
}

/**
 * Una barra per giorno, alte in proporzione al giorno piu' lungo.
 *
 * In proporzione al massimo della settimana e non alle otto ore attese: una
 * settimana da tre ore in croce disegnata su un fondo scala di otto sarebbe
 * una fila di trattini indistinguibili, e la domanda a cui il grafico risponde
 * — quale giorno e' stato pieno e quale no — resterebbe senza risposta proprio
 * nella settimana in cui la si fa.
 */
function Barre({
  giorni,
  valori
}: {
  giorni: string[]
  valori: Record<string, number>
}): React.JSX.Element {
  const massimo = Math.max(1, ...giorni.map((g) => valori[g] ?? 0))

  return (
    <div className="flex items-end gap-2">
      {giorni.map((giorno) => {
        const secondi = valori[giorno] ?? 0
        return (
          <div key={giorno} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <Numero misura={10}>
              {secondi > 0 ? scriviOre(secondi) : ''}
            </Numero>
            <div className="flex h-24 w-full items-end rounded-md bg-fondo">
              <div
                className={`w-full rounded-md transition-[height] ${
                  secondi > 0 ? 'bg-vivo' : 'bg-transparent'
                }`}
                style={{ height: `${Math.round((secondi / massimo) * 100)}%` }}
              />
            </div>
            <Didascalia misura={10} className="truncate">{scriviGiorno(giorno)}</Didascalia>
          </div>
        )
      })}
    </div>
  )
}

/**
 * I tre stati del microfono, nell'ordine in cui si vogliono leggere.
 *
 * I colori dicono gia' quasi tutto e non sono decorativi: verde e' il tempo in
 * cui si e' parlato, grigio quello a microfono spento — che e' una scelta, non
 * un guasto — e giallo il tempo in cui il microfono era acceso e non usciva
 * niente. Il giallo e' l'unico che chiede di essere guardato, ed e' anche
 * l'unico che nessuno sa di avere.
 */
const STATI = [
  { id: 'attivo', nome: frase('with your voice'), classe: 'bg-ok' },
  { id: 'muto', nome: frase('with the microphone off'), classe: 'bg-testo-3' },
  { id: 'basso', nome: frase('without anything coming out'), classe: 'bg-attenzione' }
] as const

/**
 * Dove sono andate le ore, canale per canale.
 *
 * Questa parte la vede **solo** chi le ha fatte: il pannello di chi amministra
 * si ferma ai totali della settimana. In quali stanze si sia passato il tempo
 * e' un'altra domanda rispetto a quante ore si sia lavorato, e la risposta non
 * spetta alla stessa persona.
 *
 * Una barra sola per canale, divisa in tre, invece di tre numeri in fila: la
 * domanda vera e' una proporzione — «quanto di quel tempo e' servito a
 * qualcosa» — e una proporzione si legge in una lunghezza, non in tre cifre da
 * confrontare a mente.
 */
function Dove({
  canali,
  totali
}: {
  canali: CanaleDiOre[]
  totali: { attivo: number; muto: number; basso: number }
}): React.JSX.Element | null {
  const { t } = usaT()
  if (canali.length === 0) return null

  return (
    <div className="space-y-3">
      <Etichetta come="p">
        {t('Where they went')}
      </Etichetta>

      <div className="space-y-2.5">
        {canali.map((canale) => (
          <div key={canale.canale} className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-sm text-testo">
                {/* Un canale cancellato non fa sparire le ore che ci sono
                    state passate dentro: si dice che non c'e' piu' e il tempo
                    resta contato. */}
                {canale.nome ?? (
                  <span className="text-testo-3 italic">{t('a channel that is no longer there')}</span>
                )}
                {canale.spazio && <span className="text-testo-3"> · {canale.spazio}</span>}
              </span>
              <span className="numeri shrink-0 text-xs text-testo-2">{scriviOre(canale.secondi)}</span>
            </div>

            <div className="flex h-1.5 gap-px overflow-hidden rounded-full bg-fondo">
              {STATI.map((stato) =>
                canale[stato.id] > 0 ? (
                  <span
                    key={stato.id}
                    title={`${scriviOre(canale[stato.id])} ${t(stato.nome)}`}
                    className={stato.classe}
                    style={{ width: `${(canale[stato.id] / canale.secondi) * 100}%` }}
                  />
                ) : null
              )}
            </div>
          </div>
        ))}
      </div>

      {/* La legenda porta i totali con se': senza i numeri sarebbe un elenco
          di colori, e con i numeri da soli servirebbe comunque tornare su a
          capire cosa vuol dire il giallo. */}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {STATI.map((stato) => (
          <Didascalia key={stato.id} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${stato.classe}`} />
            {t(stato.nome)}
            <span className="numeri text-testo-2">{scriviOre(totali[stato.id])}</span>
          </Didascalia>
        ))}
      </div>

      {totali.basso > 0 && (
        <p className="text-xs leading-relaxed text-attenzione">
          {t('For {quanto} the microphone was on but nothing came out of it. It can mean you did not speak, or that the right microphone was not the one selected, or that the auto-mute threshold is too high — and that is the difference only you know.', { quanto: scriviOre(totali.basso) })}
        </p>
      )}
    </div>
  )
}

/** Il totale, e quanto manca all'obiettivo. */
function Totale({
  secondi,
  oreSettimana
}: {
  secondi: number
  oreSettimana: number
}): React.JSX.Element {
  const { t } = usaT()
  const attesi = oreSettimana * 3600
  const differenza = secondi - attesi

  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="numeri text-2xl font-semibold text-testo">{scriviOre(secondi)}</span>
      <span className="text-xs text-testo-3">{t('of {ore}h expected', { ore: oreSettimana })}</span>
      {differenza < 0 ? (
        <span className="text-xs text-attenzione">
          {t('missing')} <span className="numeri">{scriviOre(-differenza)}</span>
        </span>
      ) : (
        <span className="text-xs text-ok">
          {differenza === 0
            ? t('level')
            : t('you have done {quante} more', { quante: scriviOre(differenza) })}
        </span>
      )}
    </div>
  )
}

/**
 * Le mie ore: la pagina che vede chi lavora.
 *
 * Per un po' e' esistita anche a registro spento, e diceva «qui non si conta
 * niente» invece di non comparire: l'idea era che una voce che appare e
 * sparisce dal menu, il giorno in cui serve, non si trova. Adesso la voce non
 * c'e' proprio, e la ragione ha vinto sull'altra: su un server dove il lavoro
 * non si conta — che sono quasi tutti — quella pagina non e' una funzione che
 * si potrebbe usare, e' una funzione di qualcun altro. Chi la cerca senza
 * trovarla ha una domanda sola da fare, e la risposta e' «accendila dal
 * pannello del server».
 *
 * L'avviso qui sotto resta lo stesso: la pagina puo' ancora essere aperta
 * mentre il registro viene spento, e in quel caso deve dire cos'e' successo.
 */
export function MieOre({ api }: { api: Api }): React.JSX.Element {
  const { t } = usaT()
  const [settimana, setSettimana] = useState(questoLunedi())
  const [dati, setDati] = useState<SettimanaMia | null>(null)
  const [spento, setSpento] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setErrore(null)
    void api
      .oreMie(settimana)
      .then((risposta) => {
        if (!vivo) return
        setSpento(risposta === null)
        setDati(risposta)
      })
      .catch((e) => vivo && setErrore((e as Error).message))
    return () => {
      vivo = false
    }
  }, [api, settimana])

  if (spento) {
    return (
      <Sezione titolo={t('My hours')}>
        <Avviso tono="neutro">
          {t('On this server the hours log is not switched on: nobody is counting how long you spend in voice channels, and there is nothing to see here. An admin switches it on, from the server settings.'
          )}
        </Avviso>
      </Sezione>
    )
  }

  return (
    <Sezione
      titolo={t('My hours')}
      sotto={t('Time spent in voice channels, counted by the server one minute at a time. Monday to Saturday.')}
    >
      {errore && <Avviso>{t(errore)}</Avviso>}

      <Navigatore settimana={settimana} cambia={setSettimana} />

      {dati && (
        <>
          <Totale secondi={dati.mie.secondi} oreSettimana={dati.oreSettimana} />
          <Barre giorni={dati.giorni} valori={dati.mie.giorni} />

          <Dove canali={dati.canali} totali={dati.totali} />

          <p className="text-xs leading-relaxed text-testo-3">
            {t('It counts the time you are inside a voice channel or a call, microphone off included: it is presence, not speech. Admins see the weekly total too; which channels you spent it in and how your microphone was set, they do not — that part is yours alone, written on the server in an encrypted file.'
            )}
          </p>
        </>
      )}
    </Sezione>
  )
}

/**
 * Le ore di tutti: la tabella che vede chi amministra.
 *
 * Sta dentro alla categoria «Lavoro» del pannello del server, sotto
 * all'interruttore che la accende — che e' l'unico posto in cui ha senso:
 * chi la cerca l'ha appena accesa.
 */
export function OreDiTutti({ api }: { api: Api }): React.JSX.Element {
  const { t } = usaT()
  const [settimana, setSettimana] = useState(questoLunedi())
  const [dati, setDati] = useState<SettimanaTutti | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [scritto, setScritto] = useState<string | null>(null)

  const carica = useCallback(
    (quale: string) => {
      setErrore(null)
      void api
        .oreDiTutti(quale)
        .then(setDati)
        .catch((e) => setErrore((e as Error).message))
    },
    [api]
  )

  useEffect(() => carica(settimana), [carica, settimana])

  const ordinate = useMemo<OreDiUno[]>(
    () => (dati ? [...dati.persone].sort((a, b) => b.secondi - a.secondi) : []),
    [dati]
  )

  const chiudi = async (): Promise<void> => {
    setErrore(null)
    setScritto(null)
    try {
      const esito = await api.chiudiSettimanaOre(settimana)
      setScritto(esito.settimana)
      carica(settimana)
    } catch (e) {
      setErrore((e as Error).message)
    }
  }

  return (
    <Sezione
      titolo={t('Who put in how many hours')}
      sotto={t('The working week, Monday to Saturday. Anyone missing did not join a single voice channel.')}
    >
      {errore && <Avviso>{t(errore)}</Avviso>}

      <Navigatore settimana={settimana} cambia={setSettimana} />

      {dati && ordinate.length === 0 ? (
        <p className="text-sm text-testo-3">{t('Nobody came in this week.')}</p>
      ) : (
        dati && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-sm">
              <thead>
                <Etichetta come="tr" className="text-left">
                  <th className="py-2 pr-3 font-medium">{t('Who')}</th>
                  {dati.giorni.map((g) => (
                    <th key={g} className="px-2 py-2 text-right font-medium">
                      {scriviGiorno(g)}
                    </th>
                  ))}
                  <th className="py-2 pl-3 text-right font-medium">{t('Total')}</th>
                </Etichetta>
              </thead>
              <tbody>
                {ordinate.map((persona) => {
                  const mancano = dati.oreSettimana * 3600 - persona.secondi
                  return (
                    <tr key={persona.utente} className="border-t border-bordo">
                      <td className="truncate py-2 pr-3">{persona.nome}</td>
                      {dati.giorni.map((g) => (
                        <td key={g} className="numeri px-2 py-2 text-right text-testo-2">
                          {persona.giorni[g] ? scriviOre(persona.giorni[g]) : '—'}
                        </td>
                      ))}
                      <td
                        className={`numeri py-2 pl-3 text-right font-semibold ${
                          mancano > 0 ? 'text-attenzione' : 'text-ok'
                        }`}
                        title={
                          mancano > 0
                            ? t('{quanto} missing of the {ore}h expected', { quanto: scriviOre(mancano), ore: dati.oreSettimana })
                            : t('{ore}h expected, reached', { ore: dati.oreSettimana })
                        }
                      >
                        {scriviOre(persona.secondi)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Bottone tono="fantasma" onClick={() => void chiudi()}>
          {t("Write this week's file")}
        </Bottone>
        {scritto && <span className="text-xs text-ok">{t('written:')} settimana-{scritto}.json</span>}
      </div>

      <p className="text-xs leading-relaxed text-testo-3">
        {t('Every Monday the week just ended is written by itself into a file inside the server’s')}{' '}
        <span className="numeri">ore/</span>{' '}
        {t('folder, next to the database: it opens without PulseTalk and stays readable even when these rows are gone. The button above writes it now, if you need it sooner.')}
        {dati && dati.archivio.length > 0 && (
          <> {t('There are already {quanti} on disk.', { quanti: dati.archivio.length })}</>
        )}
      </p>
    </Sezione>
  )
}
