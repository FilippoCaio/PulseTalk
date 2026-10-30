import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Canale, Messaggio as Dati, Utente } from '@shared/tipi'
import type { Api } from '../lib/api'
import type { usaChat } from '../lib/usaChat'
import { Avviso, Titoletto } from '../ui'
import { Chiudi, Giu, Puntina } from '../icone'
import Compositore from './Compositore'
import Messaggio from './Messaggio'
import { usaT } from '../lib/usaLingua'

/**
 * Un canale di testo.
 *
 * Lo scorrimento e' la parte con piu' trucchi dentro, e sono tutti per la
 * stessa ragione: chi legge non deve mai perdere il punto in cui era. Quindi
 * si scende in fondo solo se ci si era gia', e risalendo per caricare lo
 * storico si conserva la posizione — altrimenti il contenuto nuovo in cima
 * spingerebbe giu' quello che si stava leggendo.
 */
export default function Chat({
  api,
  canale,
  chat,
  io,
  profili,
  intestazione,
  nomeVisibile,
  mostraAnteprimeLink = true,
  puoFissare,
  accantoAllaLinguetta = false
}: {
  api: Api
  canale: Canale
  chat: ReturnType<typeof usaChat>
  io: Utente
  profili: Map<number, { nome: string; avatar: string | null }>
  /**
   * Cosa mettere al posto dell'intestazione con il cancelletto.
   *
   * Serve ai messaggi diretti, che sotto sono lo stesso canale ma sopra non
   * sono un canale: hanno una faccia, un nome, e il pulsante per telefonare.
   * Un secondo componente di chat, uguale tranne che nella prima riga,
   * sarebbe stato quattrocento righe da tenere allineate per sempre.
   */
  intestazione?: React.ReactNode
  /** Come si chiama questo posto nelle frasi. Di serie: #nome-del-canale. */
  nomeVisibile?: string
  mostraAnteprimeLink?: boolean
  /**
   * Si possono fissare i messaggi qui dentro.
   *
   * Di serie lo dice il canale: il server manda `pinMessages` fra i permessi
   * di chi guarda, gia' risolto. I messaggi diretti lo passano a mano — li'
   * non c'e' nessun ruolo, sono due persone, e possono tutt'e due.
   */
  puoFissare?: boolean
  /**
   * Questa chat confina a sinistra con la linguetta che chiude le colonne.
   *
   * La linguetta sta in posizione assoluta sul bordo delle colonne ed e' larga
   * venti pixel, quindi sporge dentro a cio' che ha a destra: contro il
   * contenuto di una chat andava a finire sopra agli avatar e dentro allo
   * sfondo che si accende passando su un messaggio. Con questo, le tre fasce —
   * intestazione, messaggi, compositore — cominciano tutte a quaranta pixel
   * dal bordo, e alla linguetta resta il suo spazio vuoto.
   *
   * E' una prop e non una regola per tutti perche' la linguetta non c'e'
   * sempre: dentro alla sala il pannello della chat e' stretto e non confina
   * con niente, e quaranta pixel di margine sarebbero soltanto quaranta pixel
   * di chat in meno.
   */
  accantoAllaLinguetta?: boolean
}): React.JSX.Element {
  const { t } = usaT()
  // Le tre fasce si allineano fra loro, oltre a scansare la linguetta: prima
  // cominciavano a 20, 16 e 12 pixel, e il bordo sinistro della colonna era
  // leggermente frastagliato.
  const margine = accantoAllaLinguetta ? 'md:pl-10' : ''
  const scorrevole = useRef<HTMLDivElement>(null)
  const [rispondiA, setRispondiA] = useState<Dati | null>(null)
  const [inFondo, setInFondo] = useState(true)
  // Lo stesso valore, letto da chi non rinasce a ogni disegno: l'osservatore
  // qui sotto vive quanto il componente, e uno stato catturato alla sua
  // nascita resterebbe quello di allora per sempre.
  const restaInFondo = useRef(true)
  restaInFondo.current = inFondo
  const contenuto = useRef<HTMLDivElement>(null)

  // Se si era in fondo, ci si resta: un messaggio nuovo scende da solo. Se si
  // stava leggendo piu' su, non ci si muove — e comparira' il pulsante.
  //
  // `useLayoutEffect` e non `useEffect`: il secondo arriva dopo che il
  // fotogramma e' gia' stato dipinto, e aprendo una chat si vedeva per un
  // attimo la cima della conversazione prima del salto in fondo.
  useLayoutEffect(() => {
    if (!inFondo) return
    const elemento = scorrevole.current
    if (elemento) elemento.scrollTop = elemento.scrollHeight
  }, [chat.messaggi, inFondo])

  // Cambiando canale si riparte sempre dal fondo, che e' dove sta la
  // conversazione di adesso.
  useLayoutEffect(() => {
    setInFondo(true)
    restaInFondo.current = true
    setRispondiA(null)
    const elemento = scorrevole.current
    if (elemento) elemento.scrollTop = elemento.scrollHeight
  }, [canale.id])

  /*
   * E ci si resta anche quando i messaggi crescono dopo essere arrivati.
   *
   * Scendere in fondo all'arrivo dei messaggi non bastava: le immagini, le
   * anteprime dei link e i video prendono la loro altezza solo quando hanno
   * finito di caricare, cioe' dopo. Il fondo di quel momento diventava una
   * riga qualunque a meta' conversazione, e con qualche foto negli ultimi
   * messaggi entrare in una chat voleva dire ritrovarsi parecchio sopra e
   * dover scorrere a mano fino all'ultima cosa detta.
   *
   * L'osservatore guarda l'altezza del contenuto e, se si era in fondo,
   * riporta in fondo a ogni crescita. Se invece si stava leggendo piu' su non
   * fa niente: la regola resta quella di sempre, chi legge non perde il punto.
   */
  useEffect(() => {
    const dentro = contenuto.current
    if (!dentro) return
    const occhio = new ResizeObserver(() => {
      if (!restaInFondo.current) return
      const elemento = scorrevole.current
      if (elemento) elemento.scrollTop = elemento.scrollHeight
    })
    occhio.observe(dentro)
    return () => occhio.disconnect()
  }, [])

  const alloScorrimento = (): void => {
    const elemento = scorrevole.current
    if (!elemento) return

    const distanzaDalFondo = elemento.scrollHeight - elemento.scrollTop - elemento.clientHeight
    setInFondo(distanzaDalFondo < 80)

    // Arrivati in cima si carica la pagina precedente, conservando la
    // posizione: senza, i messaggi appena inseriti sopra farebbero saltare la
    // vista di qualche schermata.
    if (elemento.scrollTop < 120 && chat.altri && !chat.caricando) {
      const altezzaPrima = elemento.scrollHeight
      chat.risaliDiUnaPagina()
      requestAnimationFrame(() => {
        const dopo = scorrevole.current
        if (dopo) dopo.scrollTop = dopo.scrollHeight - altezzaPrima
      })
    }
  }

  const perId = new Map(chat.messaggi.map((m) => [m.id, m]))

  const fissabile = puoFissare ?? (canale.permessiMiei?.includes('pinMessages') ?? false)
  const [elencoFissati, setElencoFissati] = useState(false)

  /**
   * Il primo messaggio che non era ancora stato letto entrando.
   *
   * **Congelato all'apertura**, e non e' un dettaglio: aprire il canale lo
   * segna come letto, quindi `canale.ultimoLetto` sale di li' a un istante. Se
   * la riga seguisse quel valore comparirebbe e sparirebbe nello stesso
   * respiro — cioe' proprio quando la si sta cercando con gli occhi. Il
   * riferimento e' quello di quando si e' entrati, e resta fermo finche' non
   * si cambia canale.
   *
   * Zero vuol dire due cose diverse che qui danno lo stesso risultato: canale
   * mai aperto, oppure letto fino in fondo. Nel primo caso non si segna niente
   * perche' sarebbe una riga sopra al primo messaggio in assoluto, che non
   * divide niente da niente; nel secondo perche' non c'e' niente di nuovo.
   */
  const confine = useRef({ canale: canale.id, fino: canale.ultimoLetto ?? 0 })
  if (confine.current.canale !== canale.id) {
    confine.current = { canale: canale.id, fino: canale.ultimoLetto ?? 0 }
  }

  const primoNuovo =
    confine.current.fino > 0
      ? (chat.messaggi.find((m) => m.id > confine.current.fino && m.autore !== io.id)?.id ?? null)
      : null

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Nessuna intestazione di serie.

          C'era una riga con il cancelletto, il nome del canale, l'argomento e
          un filo di separazione sotto. Diceva una cosa che la colonna a
          sinistra dice gia' - quale canale e' aperto ce l'ha evidenziato - e la
          diceva prendendosi cinquanta pixel di altezza in cima a ogni
          conversazione, cioe' due messaggi in meno a schermo per sempre.

          Chi ha davvero qualcosa da mettere qui la passa: i messaggi diretti ci
          mettono la persona con cui si sta parlando, che invece non e' scritta
          da nessun'altra parte. */}
      {intestazione}

      {/* La striscia dei fissati, che c'e' solo quando c'e' qualcosa.
          Questa chat non ha un'intestazione di serie - vedi il commento qui
          sopra - e questa non ne diventa una: una riga sola, e sparisce del
          tutto quando il canale non ha niente da tenere a portata di mano. */}
      {chat.fissati.length > 0 && (
        <div className={`shrink-0 border-b border-bordo bg-fondo-2/60 ${margine}`}>
          <button
            onClick={() => setElencoFissati((v) => !v)}
            className="flex w-full items-center gap-2 px-4 py-1.5 text-left text-xs text-testo-3 transition-colors hover:text-testo"
          >
            <Puntina piena className="h-3.5 w-3.5 shrink-0 text-attenzione/80" />
            <span className="min-w-0 flex-1 truncate">
              {chat.fissati.length === 1
                ? t('one pinned message')
                : t('{quanti} pinned messages', { quanti: chat.fissati.length })}
            </span>
            <Giu className={`h-3.5 w-3.5 shrink-0 ${elencoFissati ? 'rotate-180' : ''}`} />
          </button>

          {elencoFissati && (
            <ul className="max-h-56 overflow-y-auto px-2 pb-2">
              {chat.fissati.map((fissato) => (
                <li key={fissato.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-fondo-3/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-testo-2">
                      {profili.get(fissato.autore)?.nome ?? fissato.autoreNome ?? '?'}
                    </span>
                    <span className="block truncate text-xs text-testo-3">
                      {fissato.testo || t('attachment')}
                    </span>
                  </span>
                  {fissabile && (
                    <button
                      onClick={() => void chat.fissa(fissato.id, false)}
                      title={t('Unpin')}
                      aria-label={t('Unpin')}
                      className="shrink-0 rounded p-1 text-testo-3 hover:text-male"
                    >
                      <Chiudi className="h-3 w-3" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div
        ref={scorrevole}
        onScroll={alloScorrimento}
        // `overflow-x-hidden` e non solo `overflow-y-auto`: quando un asse non e'
        // `visible`, il CSS porta anche l'altro ad `auto`, e bastava un
        // elemento largo un pixel di troppo per far comparire la barra
        // orizzontale in fondo alla chat. Dichiararlo toglie quella barra dai
        // casi possibili; che poi non ci sia niente da nascondere lo garantisce
        // il contenuto, che adesso va a capo invece di allargarsi.
        className={`sfuma-bordi min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3 ${margine}`}
      >
        {/* Un contenitore solo perche' l'osservatore abbia qualcosa da
            misurare: la scatola che scorre ha l'altezza della finestra, e'
            cio' che ha dentro a crescere. `min-h-full` e colonna perche' il
            messaggio del canale vuoto possa ancora centrarsi in tutta
            l'altezza, con `flex-1` dove prima aveva `h-full`. */}
        <div ref={contenuto} className="flex min-h-full flex-col">
        {chat.caricando && chat.messaggi.length === 0 && (
          <p className="respiro py-8 text-center text-sm text-testo-3">{t('loading…')}</p>
        )}

        {chat.altri && chat.messaggi.length > 0 && (
          <p className="py-2 text-center text-xs text-testo-3">
            {chat.caricando ? t('loading the earlier ones…') : t('scroll up to read the earlier ones')}
          </p>
        )}

        {!chat.altri && chat.messaggi.length > 0 && (
          <p className="py-4 text-center text-xs text-testo-3">
            {t('The beginning of')} <span className="text-testo-2">{nomeVisibile ?? `#${canale.nome}`}</span>.
          </p>
        )}

        {!chat.caricando && chat.messaggi.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
            <p className="text-testo-2">{t('Nothing in here yet.')}</p>
            <p className="text-sm text-testo-3">{t('Write something: it stays, and they will read it later too.')}</p>
          </div>
        )}

        {chat.errore && <Avviso>{t(chat.errore)}</Avviso>}

        {chat.messaggi.map((messaggio, indice) => {
          const prima = chat.messaggi[indice - 1]
          // Messaggi di fila della stessa persona, entro cinque minuti: si
          // raggruppano sotto un'intestazione sola. E' cio' che fa sembrare
          // una chat una conversazione invece di un registro.
          const raggruppato =
            !!prima &&
            prima.autore === messaggio.autore &&
            !prima.eliminato &&
            !messaggio.eliminato &&
            messaggio.istante - prima.istante < 5 * 60_000 &&
            !messaggio.rispondeA

          return (
            <Fragment key={messaggio.id}>
              {messaggio.id === primoNuovo && <RigaNuovi testo={t('unread from here')} />}
            <Messaggio
              api={api}
              dati={messaggio}
              citato={messaggio.rispondeA ? (perId.get(messaggio.rispondeA) ?? null) : null}
              profili={profili}
              io={io}
              raggruppato={raggruppato}
              ricevute={chat.ricevute}
              rispondi={() => setRispondiA(messaggio)}
              modifica={chat.modifica}
              elimina={chat.elimina}
              reagisci={chat.reagisci}
              fissa={fissabile ? chat.fissa : undefined}
              mostraAnteprimeLink={mostraAnteprimeLink}
            />
            </Fragment>
          )
        })}
        </div>
      </div>

      {!inFondo && (
        <button
          onClick={() => {
            setInFondo(true)
            const elemento = scorrevole.current
            if (elemento) elemento.scrollTop = elemento.scrollHeight
          }}
          title={t('Jump to the bottom')}
          aria-label={t('Jump to the bottom')}
          className="mx-auto mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-fondo-3 text-testo-2 hover:text-testo"
        >
          <Giu className="h-4 w-4" />
        </button>
      )}

      {/* Chi sta scrivendo, appena sopra alla casella.
          Qui e non in fondo all'elenco dei messaggi: in fondo si muoverebbe
          insieme allo scorrimento e sparirebbe risalendo, proprio mentre
          qualcuno sta per aggiungere qualcosa che si vuole aspettare. */}
      {chat.scrivono.length > 0 && (
        <p
          aria-live="polite"
          className={`respiro shrink-0 truncate px-4 pb-0.5 text-[calc(11px*var(--pt-testo-scala))] text-testo-3 ${margine}`}
        >
          {chat.scrivono.length === 1
            ? t('{chi} is typing…', { chi: chat.scrivono[0].nome })
            : chat.scrivono.length === 2
              ? t('{chi} and {altro} are typing…', {
                  chi: chat.scrivono[0].nome,
                  altro: chat.scrivono[1].nome
                })
              : t('{quanti} people are typing…', { quanti: chat.scrivono.length })}
        </p>
      )}

      <Compositore
        api={api}
        canale={canale}
        segnalaCheScrivo={chat.segnalaCheScrivo}
        margine={margine}
        rispondiA={rispondiA}
        profili={profili}
        annullaRisposta={() => setRispondiA(null)}
        manda={async (dati) => {
          await chat.manda({ ...dati, rispondeA: rispondiA?.id ?? null })
          setRispondiA(null)
          setInFondo(true)
        }}
      />
    </div>
  )
}

/**
 * La riga che segna dove ci si era fermati a leggere.
 *
 * Una linea con una parola sopra, e il colore e' quello dell'attenzione e non
 * quello vivo: dice «guarda qui», non «e' successo qualcosa di importante». Il
 * vivo in questa applicazione vuol dire azione da fare, e qui non c'e' niente
 * da fare - c'e' solo da riprendere a leggere.
 *
 * Non scompare da sola dopo qualche secondo. Sparire mentre si scorre per
 * raggiungerla sarebbe il modo piu' sicuro di far perdere il segno proprio a
 * chi lo stava usando: se ne va quando si cambia canale, che e' quando ha
 * finito di servire.
 */
function RigaNuovi({ testo }: { testo: string }): React.JSX.Element {
  return (
    <div aria-hidden="true" className="my-2 flex items-center gap-2 select-none">
      <span className="h-px flex-1 bg-attenzione/40" />
      <Titoletto come="span" misura={10} tono="attenzione">
        {testo}
      </Titoletto>
      <span className="h-px w-6 bg-attenzione/40" />
    </div>
  )
}
