import { useEffect, useState } from 'react'
import type { StatoAggiornamento } from '@shared/tipi'
import { Bottone, BottoneIcona, Numero } from './ui'
import { Chiudi, Giu } from './icone'
import { MAC } from './lib/sistema'
import { usaT } from './lib/usaLingua'

/**
 * «C'e' una versione nuova», detto all'avvio e senza mettersi in mezzo.
 *
 * Prima questa notizia esisteva in un posto solo: dentro alle impostazioni,
 * nella sezione degli aggiornamenti, cioe' esattamente dove non guarda nessuno
 * che ha appena aperto il programma per entrare in una chiamata. Adesso il
 * controllo parte all'avvio e il risultato si vede.
 *
 * Non e' una finestra modale, ed e' una scelta: chi apre PulseTalk lo sta
 * aprendo per parlare con qualcuno, e mettergli davanti una porta da chiudere
 * prima di poterlo fare significa insegnargli a chiudere le porte senza
 * leggerle. E' una striscia in alto, si legge in un colpo d'occhio, e si manda
 * via con la x.
 *
 * Chi la manda via non la rivede per quella versione. Torna quando c'e' una
 * versione ancora piu' nuova, e torna quando il download che si e' chiesto e'
 * finito — perche' a quel punto la notizia non e' piu' "c'e' una novita'", e'
 * "quella che hai chiesto e' pronta", e l'ha chiesta chi legge.
 */
export default function AvvisoAggiornamento({
  stato,
  inVoce,
  scarica,
  installa
}: {
  stato: StatoAggiornamento | null
  /** In una stanza vocale non si installa: il riavvio chiuderebbe la chiamata. */
  inVoce: boolean
  scarica: () => void
  installa: () => void
}): React.JSX.Element | null {
  const { t } = usaT()
  const [chiusaPer, setChiusaPer] = useState<string | null>(null)

  const fase = stato?.fase
  const versione = stato?.disponibile ?? null

  // Il download finito riapre l'avviso anche a chi lo aveva chiuso: e' il
  // seguito di una cosa che ha chiesto lui, non una novita' che gli capita
  // addosso.
  useEffect(() => {
    if (fase === 'pronto') setChiusaPer(null)
  }, [fase])

  if (!stato || !versione) return null

  // Solo le tre fasi che riguardano chi legge. `controllo`, `aggiornato`,
  // `nonSupportato` e `errore` restano nelle impostazioni: senza rete, dietro
  // a una rete che blocca il feed o su un server senza release, all'avvio non
  // deve comparire niente — quel caso non e' un guasto di nessuno e non e' una
  // notizia per chi sta aprendo il programma.
  if (fase !== 'disponibile' && fase !== 'scarico' && fase !== 'pronto') return null
  if (chiusaPer === versione) return null

  const bloccato = fase === 'pronto' && inVoce

  return (
    // `top-16` e non `top-0`: sopra ci sono le linguette degli spazi, e una
    // striscia che galleggia proprio li' coprirebbe l'unica cosa con cui ci si
    // sposta fra un posto e l'altro. Scende sotto la riga, dove copre solo del
    // contenuto — che si scorre — invece della navigazione.
    <div className="pointer-events-none absolute inset-x-0 top-16 z-50 flex justify-center p-3">
      <div className="scheda pointer-events-auto flex w-full max-w-2xl items-start gap-3 rounded-xl border border-bordo bg-fondo-2/95 p-3 shadow-xl shadow-black/40 backdrop-blur">
        <span className="mt-0.5 shrink-0 text-vivo">
          <Giu className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm text-testo">
            {fase === 'pronto'
              ? t('PulseTalk {versione} is ready.', { versione })
              : fase === 'scarico'
                ? t('Downloading PulseTalk {versione}…', { versione })
                : t('PulseTalk {versione} is out.', { versione })}
            <span className="text-testo-3"> {t('You have {versione}.', { versione: stato.versione })}</span>
          </p>

          {fase === 'disponibile' && stato.note && (
            <p className="line-clamp-2 text-xs text-testo-3">{primaRiga(stato.note)}</p>
          )}

          {/* Una barra sola, e questa e' quella: la percentuale che arriva da
              `download-progress` finisce qui e non in due posti che si
              contraddicono. Nelle impostazioni si vede la stessa cosa perche'
              legge lo stesso stato. */}
          {fase === 'scarico' && (
            <div className="space-y-1 pt-0.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-fondo-3">
                <div
                  className="h-full rounded-full bg-vivo transition-[width] duration-200"
                  style={{ width: `${stato.percento ?? 0}%` }}
                />
              </div>
              <Numero come="p">{stato.percento ?? 0}%</Numero>
            </div>
          )}

          {/* Il pulsante disabilitato senza spiegazione e' un pulsante rotto:
              chi lo preme e non succede niente conclude che il programma non
              funziona, non che sta in una chiamata. */}
          {bloccato && (
            <p className="text-xs text-attenzione">
              {t('It installs by restarting, and the restart ends the call: leave the voice room and this button lights up.'
              )}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {fase === 'disponibile' && (
            <Bottone className="h-8 px-3 text-xs" onClick={scarica}>
              {t('Download')}
            </Bottone>
          )}
          {fase === 'pronto' && (
            <Bottone className="h-8 px-3 text-xs" disabled={bloccato} onClick={installa}>
              {t('Restart to use the new version')}
            </Bottone>
          )}
          <BottoneIcona
            tono="fantasma"
            title={t('Dismiss the notice')}
            className="h-7 w-7"
            onClick={() => setChiusaPer(versione)}
          >
            <Chiudi className="h-3.5 w-3.5" />
          </BottoneIcona>
        </div>
      </div>
    </div>
  )
}

/** Le note di rilascio in una riga: qui non c'e' spazio per di piu'. */
function primaRiga(note: string): string {
  const pulite = note
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return pulite.length > 160 ? `${pulite.slice(0, 157)}…` : pulite
}

/**
 * Il muro: questo server non parla con questa versione.
 *
 * Sta prima dell'accesso perche' e' li' che il server lo dice, e perche' non
 * ha senso far scrivere una password a chi comunque non entrera'. A differenza
 * dell'avviso qui sopra non si chiude: non e' una notizia, e' una condizione.
 *
 * Il download parte da solo, e in questo caso e' giusto — non c'e' nessuna
 * chiamata da disturbare, non c'e' niente altro da fare in questa schermata, e
 * l'alternativa sarebbe un pulsante con una sola cosa che si puo' premere.
 *
 * Tre strade senza uscita, e tutte e tre vanno dette per nome invece di
 * lasciare una rotella che gira:
 *
 *   il portabile          non si aggiorna da solo, e non deve fingere di si'
 *   il client piu' nuovo  del server: e' il server a dover salire, non l'app
 *   il feed senza release chi amministra deve finire di pubblicare
 */
export function BloccoAggiornamento({
  stato,
  motivo,
  target,
  troppoNuovo,
  scarica,
  installa
}: {
  stato: StatoAggiornamento | null
  /** La frase del server, che sa cose che noi non sappiamo. */
  motivo: string | null
  /** La versione che il server pretende. */
  target: string
  /** Il server e' indietro rispetto all'app: aggiornare l'app non serve. */
  troppoNuovo: boolean
  scarica: () => void
  installa: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const fase = stato?.fase

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="w-full max-w-md space-y-3">
        <h1 className="text-lg font-medium text-testo">
          {troppoNuovo ? t('This server is behind') : t('PulseTalk {versione} is needed', { versione: target })}
        </h1>

        <p className="text-sm text-testo-2">
          {motivo
            ? t(motivo)
            : stato?.versione
              ? t('This server does not accept version {versione}.', { versione: stato.versione })
              : t('This server does not accept the installed version.')}
        </p>

        {troppoNuovo ? (
          <p className="text-sm text-testo-3">
            {t('There is nothing to update on this side: it is the server that has to move up a version. The button at the top left switches to another server.'
            )}
          </p>
        ) : fase === 'nonSupportato' ? (
          <p className="text-sm text-testo-3">
            {MAC
              ? t('The Mac app does not update by itself yet. Download {versione} and replace PulseTalk in Applications.', { versione: target })
              : t('This is the portable copy: it does not update by itself. Download {versione} and replace the file, or install PulseTalk.', { versione: target })}
          </p>
        ) : fase === 'errore' ? (
          <p className="text-sm text-male">{stato?.errore ? t(stato.errore, stato.erroreValori) : null}</p>
        ) : fase === 'scarico' ? (
          <div className="space-y-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-fondo-3">
              <div
                className="h-full rounded-full bg-vivo transition-[width] duration-200"
                style={{ width: `${stato?.percento ?? 0}%` }}
              />
            </div>
            <p className="numeri text-xs text-testo-3">{t('Downloading…')} {stato?.percento ?? 0}%</p>
          </div>
        ) : fase === 'pronto' ? (
          <Bottone onClick={installa}>{t('Restart to use the new version')}</Bottone>
        ) : fase === 'disponibile' ? (
          <Bottone onClick={scarica}>{t('Download {versione}', { versione: stato?.disponibile ?? '' })}</Bottone>
        ) : (
          <p className="respiro text-sm text-testo-3">{t('checking…')}</p>
        )}
      </div>
    </div>
  )
}
