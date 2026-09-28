import { useEffect, useMemo, useState } from 'react'
import { catturaLaChiamata } from '../lib/catturaChiamata'
import type { Bersaglio, Registratore } from '../lib/usaRegistrazione'
import { Conferma, Didascalia, Etichetta } from '../ui'
import type { Riquadro } from '../lib/usaSessione'
import { ponte } from '../ponte'
import { PuntoDomanda, SchermoCondividi, Utenti } from '../icone'
import { Pallino } from '../ui'
import { usaT } from '../lib/usaLingua'
import type { Traduci } from '../PopupProfilo'

/**
 * La registrazione, in due pezzi che stanno in due posti diversi.
 *
 * `BarraRegistrazione` e' la barra rossa, e sta in cima alla sala **sempre**,
 * fuori dai comandi che vanno e vengono col cursore. E' la regola che tiene in
 * piedi tutto il resto: se si sta registrando dev'essere impossibile non
 * accorgersene. Un indicatore che si nasconde dopo tre secondi come gli altri
 * comandi sarebbe un indicatore che non c'e'.
 *
 * Il **tasto** invece sta fra i comandi della chiamata, accanto a microfono,
 * camera e condivisione, e con loro compare e sparisce: e' un comando come
 * quelli, si preme una volta e per il resto del tempo non serve piu' a niente.
 * Prima era un pulsantino sospeso in alto al centro, sempre acceso sopra ai
 * riquadri: occupava per tutta la chiamata il posto piu' visibile della
 * finestra per una cosa che si fa una volta ogni tanto.
 *
 * Da qui escono i pezzi che servono a montarlo di la' — l'elenco di cosa si
 * puo' registrare, cosa succede premendo, e il pannello della scelta - invece
 * del pulsante gia' fatto: la forma dei tasti di quella barra e' roba sua, e
 * un pulsante costruito qui sarebbe stato l'unico diverso dagli altri.
 */

/** Una cosa che si puo' registrare: la chiamata intera, o una condivisione. */
export interface CosaRegistrare {
  id: string
  nome: string
  sotto: string
  icona: React.JSX.Element
  /** Prepara l'immagine da registrare. Nulla se nel frattempo e' sparita. */
  prepara: () => Promise<Bersaglio | null>
}

/**
 * Cosa si puo' registrare adesso.
 *
 * La chiamata sta in cima perche' e' l'unica voce che c'e' sempre, ed e' quella
 * che il tasto fa senza aprire niente. Nel browser non c'e': una pagina non
 * puo' guardare se stessa senza chiedere all'utente di scegliersi a mano la
 * scheda giusta nella finestra di Chrome, e li' si registra una condivisione e
 * basta.
 */
export function coseDaRegistrare(riquadri: Riquadro[], t: Traduci): CosaRegistrare[] {
  const elenco: CosaRegistrare[] = []

  if (ponte.elettrone) {
    elenco.push({
      id: 'chiamata',
      nome: t('The whole call'),
      sotto: t('The PulseTalk window as it is right now: the tiles, the names, and whoever has their camera on.'
      ),
      icona: <Utenti className="h-4 w-4" />,
      prepara: async () => {
        const stream = await catturaLaChiamata()
        const video = stream.getVideoTracks()[0]
        if (!video) return null
        return { cosa: 'chiamata', nome: t('the call'), video, nostra: true, contenutoDi: null }
      }
    })
  }

  for (const r of riquadri.filter((q) => q.tipo === 'schermo' && q.traccia && !q.bloccato)) {
    elenco.push({
      id: r.id,
      nome: r.etichetta ? `${r.nome} — ${r.etichetta}` : r.nome,
      sotto: t('Only what they are showing, with its audio: no tiles, no faces.'),
      icona: <SchermoCondividi className="h-4 w-4" />,
      prepara: async () => {
        const video = r.traccia?.mediaStreamTrack
        if (!video) return null
        return {
          cosa: 'schermo',
          nome: t('the screen of {nome}', { nome: r.nome }),
          video,
          nostra: false,
          contenutoDi: r.identita
        }
      }
    })
  }

  return elenco
}

/**
 * Il comando pronto da appendere alla barra: cosa c'e', e cosa fa premerlo.
 *
 * Un hook e non tre pezzi sparsi perche' i tre stati che si porta dietro -
 * l'attesa della cattura, l'errore, e l'elenco - vivono insieme e si spengono
 * insieme. Chi lo usa deve solo decidere dove disegnarli.
 */
export function usaComandoRegistrazione(
  /** Nullo dove la registrazione non c'e': l'hook gira lo stesso e non fa niente. */
  registratore: Registratore | null,
  riquadri: Riquadro[]
): {
  voci: CosaRegistrare[]
  parti: (voce: CosaRegistrare) => Promise<void>
  inArrivo: boolean
  errore: string | null
} {
  const [inArrivo, setInArrivo] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const { t } = usaT()

  const voci = useMemo(() => coseDaRegistrare(riquadri, t), [riquadri, t])

  // Un errore che resta li' per sempre diventa parte dell'arredamento.
  useEffect(() => {
    if (!errore) return
    const via = window.setTimeout(() => setErrore(null), 8000)
    return () => window.clearTimeout(via)
  }, [errore])

  const parti = async (voce: CosaRegistrare): Promise<void> => {
    if (!registratore) return
    setErrore(null)
    setInArrivo(true)
    try {
      const bersaglio = await voce.prepara()
      if (bersaglio) registratore.avvia(bersaglio)
      else setErrore(t('That source is not sending anything to record.'))
    } catch (e) {
      setErrore(e instanceof Error ? e.message : t('The recording did not start.'))
    } finally {
      setInArrivo(false)
    }
  }

  return { voci, parti, inArrivo, errore }
}

/** Il pannello che si apre dalla freccetta: cosa registrare, fra quelle che ci sono. */
export function MenuRegistrazione({
  voci,
  scegli,
  errore
}: {
  voci: CosaRegistrare[]
  scegli: (voce: CosaRegistrare) => void
  errore: string | null
}): React.JSX.Element {
  const { t } = usaT()
  return (
    <div className="w-[min(20rem,calc(100vw-1rem))] space-y-1 rounded-xl border border-bordo bg-fondo-2 p-1.5 shadow-xl shadow-black/40">
      <Etichetta className="mb-1 block px-1.5 pt-1">
        {t('What to record')}
      </Etichetta>

      {voci.map((v) => (
        <button
          key={v.id}
          onClick={() => scegli(v)}
          className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-fondo-3/60"
        >
          <span className="mt-0.5 shrink-0 text-testo-3">{v.icona}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm text-testo">{v.nome}</span>
            <Didascalia className="block leading-snug">{v.sotto}</Didascalia>
          </span>
        </button>
      ))}

      {errore && <Didascalia come="p" tono="male" className="px-2 pb-1">{t(errore)}</Didascalia>}
    </div>
  )
}

/**
 * La barra rossa: qualcuno sta registrando, e non si puo' non vederlo.
 *
 * Tre stati diventati due, da quando il tasto se n'e' andato fra i comandi:
 *
 *   registra un altro  la barra con dentro la domanda che conta — la tua voce
 *                      c'e' o non c'e', e come cambiarlo;
 *   registro io        la stessa barra, con il cronometro e lo stop.
 *
 * Il pezzo che vale la pena difendere e' la frase del primo. Dice *chi*
 * registra e con quale nome, dice che il file finisce sul computer di quella
 * persona e non sul server, e dice che togliere il consenso vale da qui in
 * avanti e non all'indietro. Sono tre cose che l'utente non puo' dedurre e che
 * cambiano la risposta che darebbe.
 *
 * Detta pero' su una riga sola: la parte lunga sta dietro al punto
 * interrogativo accanto ai tasti, e si apre passandoci sopra. Distesa sotto ai
 * pulsanti era un muro di quattro righe fisso in cima alla stanza, e un muro si
 * salta - quello che resta scritto e' la riga rossa con la domanda, che e' cio'
 * che si legge davvero.
 */
export default function BarraRegistrazione({
  registratore
}: {
  registratore: Registratore
}): React.JSX.Element | null {
  const { t } = usaT()
  const altri = registratore.mia ? [] : registratore.registrano

  /*
   * L'attesa e il rifiuto, prima di tutto il resto.
   *
   * Sono i due momenti in cui non si sta registrando niente e sta succedendo
   * qualcosa: la barra dice sempre "cosa sta succedendo alla registrazione", e
   * questi due sono la parte che prima non aveva nessun posto dove stare - chi
   * premeva e nessuno rispondeva vedeva un pulsante che non faceva niente.
   */
  if (registratore.rifiuto) {
    return (
      <div className="pointer-events-auto w-full">
        <div className="flex items-center gap-2 rounded-xl border border-attenzione/50 bg-fondo-2/95 px-3 py-2.5 shadow-lg shadow-black/40 backdrop-blur">
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-attenzione">
            {registratore.rifiuto} {t('The recording did not start.')}
          </span>
          <button
            onClick={registratore.scordaRifiuto}
            className="shrink-0 rounded-lg px-2 py-1 text-xs text-testo-2 transition-colors hover:bg-fondo-3 hover:text-testo"
          >
            {t('Got it')}
          </button>
        </div>
      </div>
    )
  }

  if (registratore.inAttesa) {
    return (
      <div className="pointer-events-auto w-full">
        <div className="flex items-center gap-2 rounded-xl border border-bordo bg-fondo-2/95 px-3 py-2.5 shadow-lg shadow-black/40 backdrop-blur">
          <span className="respiro flex h-2.5 w-2.5 shrink-0 items-center justify-center">
            <Pallino colore="var(--color-testo-3)" />
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-testo-2">
            {t('Waiting for permission from whoever you are about to record...')}
          </span>
        </div>
      </div>
    )
  }

  /*
   * Registro io: un pallino che respira e il cronometro, e nient'altro.
   *
   * Qui c'erano anche il titolo, un «Ferma e salva» e tre righe che dicevano
   * cosa finisce nel file e dove. Erano un riquadro alto quattro righe in cima
   * alla stanza, sopra ai riquadri, per tutta la durata della registrazione: e
   * diceva a chi ha appena premuto cio' che ha appena scelto.
   *
   * Niente di cio' che se ne va si perde davvero. Lo stop e' il tasto della
   * registrazione fra i comandi della chiamata, che registrando diventa rosso
   * ed e' proprio quello che ferma e salva - averlo anche qui erano due
   * pulsanti per una cosa sola. Le frasi su cosa entra nel file si leggono nel
   * menu in cui si sceglie cosa registrare, cioe' prima di premere, che e'
   * quando servono a decidere invece che a ricordare.
   *
   * Resta il pallino, perche' quello non e' un promemoria: e' il segno che una
   * registrazione e' in corso, e non deve poter passare inosservato.
   *
   * A chi *viene* registrato invece la domanda resta, e sta qui sotto: una
   * riga con i tasti, e il resto dentro al punto interrogativo.
   */
  if (registratore.mia) {
    return (
      <div className="pointer-events-auto flex w-full justify-center">
        <div className="flex items-center gap-2 rounded-xl border border-male/50 bg-fondo-2/95 px-2.5 py-1.5 shadow-lg shadow-black/40 backdrop-blur">
          <span className="numeri text-xs text-testo-2">{durata(registratore.secondi)}</span>
          <span className="respiro flex h-2.5 w-2.5 shrink-0 items-center justify-center">
            <Pallino colore="var(--color-male)" />
          </span>
        </div>
      </div>
    )
  }

  if (altri.length === 0) return null

  const laChiamata = altri.some((a) => a.cosa === 'chiamata')

  const chi = t('{chi} is recording {cosa}', {
    chi: altri.map((a) => a.nome).join(', '),
    cosa: laChiamata ? t('the call') : t('the screen')
  })

  /** La voce sta entrando nel file: e' l'unica cosa che l'interruttore dice. */
  const dentro = registratore.consensoMio === true

  /*
   * Cio' che non si puo' dedurre, dentro al punto interrogativo.
   *
   * Dove finisce il file, che le voci ci sono solo se qualcuno ha detto di
   * si', e che il consenso tolto non torna indietro su cio' che e' gia'
   * scritto. Sulla chiamata intera se ne aggiunge una, ed e' quella che va
   * detta per prima: nel file c'e' anche l'immagine di chi ha la camera
   * accesa, mentre l'interruttore qui accanto riguarda solo la voce.
   *
   * Due frasi e non tre, da quando il tasto e' uno solo. «Non ho ancora
   * risposto» e «ho detto di no» erano due stati diversi con la stessa
   * conseguenza — la voce non entra nel file — e la conseguenza e' cio' che
   * qui si legge: chi non ha risposto non va rassicurato con un'altra frase,
   * va informato che la sua voce e' fuori.
   *
   * Stavano distese sotto ai pulsanti, ed erano quattro righe fisse in cima
   * alla stanza per una cosa che si legge una volta. Adesso stanno dietro a un
   * segno che si vede sempre e si apre passandoci sopra: la riga rossa e
   * l'interruttore restano una riga sola, e la spiegazione resta a un
   * movimento di distanza da chi la vuole.
   *
   * Una stringa e non del JSX perche' il cartellino porta testo e basta - il
   * `non` in grassetto era l'unica cosa che si perdeva, e li' dentro puo'
   * stare da solo su una frase corta.
   */
  const spiegazione = [
    laChiamata &&
      t('The call window is being recorded: if your camera is on, your picture is in the file. The switch next to this is about the voice.'),
    dentro
      ? t("Your voice is going into the file, which stays on the recorder's computer. Withdraw consent and you stop being recorded from that moment — what is already written stays written.")
      : t('Your voice is not in the file: it goes in when you switch it on, and not before. The microphone of whoever agreed can still pick you up, though, if you are in the same room.')
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="pointer-events-auto w-full">
      <div className="flex items-center gap-2 rounded-xl border border-male/50 bg-fondo-2/95 px-3 py-2.5 shadow-lg shadow-black/40 backdrop-blur">
        <span className="respiro flex h-2.5 w-2.5 shrink-0 items-center justify-center">
          <Pallino colore="var(--color-male)" />
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-male">{chi}</span>

        <button
          type="button"
          title={spiegazione}
          className="shrink-0 rounded-full p-0.5 text-testo-3 transition-colors hover:text-testo"
        >
          <PuntoDomanda className="h-4 w-4" />
        </button>

        {/*
         * Un interruttore solo, e c'e' da subito.
         *
         * Prima erano due pulsanti — «Acconsento» e «Rifiuto» — finche' non si
         * rispondeva, e l'interruttore compariva dopo. Erano due disegni per
         * una cosa sola: la voce entra nel file oppure non ci entra. E finche'
         * non si risponde **non** ci entra, cioe' il «non ancora» e' gia' il
         * no — disegnarlo come una domanda aperta faceva credere il contrario
         * a chi lasciava li' i due pulsanti senza premerne nessuno.
         *
         * La scritta dice cosa fa premerlo, non in che stato si e'. Lo stato
         * lo dicono gia' il colore del tasto e la riga rossa qui accanto, e su
         * una riga sola, letta di sfuggita, mentre qualcuno registra, «mutami»
         * si capisce senza rileggerlo due volte.
         */}
        <button
          onClick={() => registratore.rispondi(!dentro)}
          aria-pressed={dentro}
          title={
            dentro
              ? t('Withdraw consent: from here on you are no longer in the file')
              : t('Give consent: from here on your voice goes into the file')
          }
          className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
            dentro
              ? 'border-ok/40 bg-ok/10 text-ok hover:bg-ok/20'
              : 'border-bordo bg-fondo text-testo-2 hover:border-fondo-3 hover:text-testo'
          }`}
        >
          {dentro ? t('Mute me') : t('Unmute me')}
        </button>
      </div>
    </div>
  )
}

function durata(secondi: number): string {
  const m = Math.floor(secondi / 60)
  const s = secondi % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}


/**
 * La finestra che compare a chi viene chiamato in causa.
 *
 * Sta qui e non dentro al pannello della registrazione, e la differenza conta:
 * il pannello si apre a richiesta, e una domanda che aspetta dentro a un
 * cassetto non e' una domanda. Questa si mette davanti, perche' dall'altra
 * parte c'e' qualcuno fermo che aspetta.
 *
 * Chiudere senza scegliere - Escape, un clic fuori - vale NO. E' l'unica
 * risposta giusta per un permesso: chi non ha detto di si' non ha detto di
 * si', e il silenzio non e' un consenso.
 *
 * Lo strato che se la porta dietro non e' un dettaglio. `Conferma` si stende
 * sul primo antenato posizionato che trova, e non decide niente su chi gli sta
 * sopra: appesa dov'era - dentro alla colonna delle barre, che e'
 * `pointer-events-none` e larga trentaquattro rem - veniva fuori una finestra
 * grande quanto quella colonna e attraversata dai clic, con i due pulsanti che
 * rispondevano ai riquadri sotto invece che a chi li premeva. Da qui in avanti
 * il velo se lo porta appresso: tutta la finestra, sopra a ogni altro pannello.
 */
export function ChiedePermesso({
  registratore
}: {
  registratore: Registratore
}): React.JSX.Element | null {
  const { t } = usaT()
  const d = registratore.domanda
  if (!d) return null

  return (
    <div className="fixed inset-0 z-[90]">
      <Conferma
        titolo={t('Someone wants to record you')}
        testo={
          <>
            <b className="text-testo">{d.da}</b>{' '}
            {t('wants to record {cosa}. The file stays on their computer, it does not go through the server, and the recording stops if you withdraw permission.', { cosa: d.nome })}
            <br />
            <span className="text-testo-3">{t('It holds for this once only.')}</span>
          </>
        }
        azione={t('Allow')}
        conferma={() => registratore.rispondiDomanda(true)}
        chiudi={() => registratore.rispondiDomanda(false)}
      />
    </div>
  )
}
