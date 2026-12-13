import { useEffect, useState } from 'react'
import type { Impostazioni, Utente } from '@shared/tipi'
import { nomiVicini, nomeDaIndirizzo, normalizzaIndirizzo } from '@shared/collegamenti'
import { Api, ErroreApi } from '../lib/api'
import { ponte } from '../ponte'
import { Avviso, Bottone, Campo, classiInput } from '../ui'
import { Globo } from '../icone'
import { frase, usaT } from '../lib/usaLingua'

/**
 * Entrare.
 *
 * Due strade, e la differenza sta tutta in quante volte le si percorre.
 *
 *   accedi     nome utente e password. E' quella di tutti i giorni, quindi e'
 *              quella che si vede per prima.
 *   registra   un codice di invito, una volta sola per server. Da li' escono
 *              le credenziali con cui si entrera' da qualunque dispositivo.
 *
 * L'indirizzo del server sta nascosto sotto a "Cambia server": chi riceve
 * questa app dal proprietario del NAS non deve sapere che esiste un indirizzo,
 * e chi ne ha uno suo lo trova al primo posto dove lo cercherebbe.
 */
type Modo = 'accedi' | 'registra'

/** Cosa esce da un accesso riuscito. */
export interface Entrata {
  indirizzo: string
  token: string
  utente: Utente
}

/**
 * Il modulo vero e proprio, senza la pagina intorno.
 *
 * Sta a parte perche' lo stesso modulo serve due volte: alla schermata di
 * accesso, che occupa tutta la finestra, e al pannello dei server, dove si
 * aggiunge un secondo server senza uscire da quello in cui si sta. Erano due
 * copie fino a ieri, e la seconda e' quella che sarebbe rimasta indietro.
 */
export function ModuloAccesso({
  serverIniziale,
  utenteIniziale,
  codiceIniziale = null,
  modoIniziale,
  motivo = null,
  etichettaAzione,
  quandoCambiaModo,
  quandoEntra
}: {
  serverIniziale: string
  /** Il nome che si usa altrove: qui e' una proposta, non un obbligo. */
  utenteIniziale: string | null
  codiceIniziale?: string | null
  modoIniziale?: Modo
  motivo?: string | null
  etichettaAzione?: { accedi: string; registra: string }
  /** Per chi disegna la frase in cima, che cambia con la strada scelta. */
  quandoCambiaModo?: (modo: Modo) => void
  quandoEntra: (entrata: Entrata) => Promise<void> | void
}): React.JSX.Element {
  const { t } = usaT()
  const [modo, setModo] = useState<Modo>(modoIniziale ?? (codiceIniziale ? 'registra' : 'accedi'))
  /**
   * Il server su cui si sta entrando, e da qui non si cambia.
   *
   * Resta uno stato e non una costante perche' il modulo lo rilegge quando
   * cambia da fuori — lo scambiatore, o la schermata della scelta — ma non
   * c'e' piu' niente in questa pagina che lo scriva.
   */
  const [server, setServer] = useState(serverIniziale)
  useEffect(() => setServer(serverIniziale), [serverIniziale])

  const [utente, setUtente] = useState(utenteIniziale ?? '')
  const [password, setPassword] = useState('')

  const [codice, setCodice] = useState(codiceIniziale ?? '')
  const [nome, setNome] = useState('')
  const [conferma, setConferma] = useState('')

  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [recupero, setRecupero] = useState(false)
  const [conCodice, setConCodice] = useState(false)

  /**
   * Se il nome scelto e' gia' di qualcun altro **su questo server**.
   *
   * E' la cosa che rende sopportabile avere piu' server: il nome con cui si
   * entra e' una faccenda del singolo server, e due server che non si
   * conoscono possono benissimo avere due `marco` diversi. Si chiede appena
   * c'e' un codice e un nome, invece di scoprirlo da un 409 dopo aver scelto
   * la password — che era il modo peggiore, perche' costringe a rifare tutto
   * il modulo per cambiare una parola.
   */
  const [preso, setPreso] = useState<{ nome: string; proposte: string[] } | null>(null)

  useEffect(() => {
    if (modo !== 'registra') return setPreso(null)
    const base = normalizzaIndirizzo(server)
    const scelto = utente.trim().toLowerCase()
    if (!base || !codice.trim() || scelto.length < 3) return setPreso(null)

    let vivo = true
    // Mezzo secondo di silenzio prima di chiedere: senza, si manderebbe una
    // richiesta per ogni lettera digitata.
    const attesa = window.setTimeout(() => {
      void new Api(base, null)
        .nomeLibero(codice.trim(), scelto)
        .then(({ libero }) => {
          if (!vivo) return
          setPreso(
            libero ? null : { nome: scelto, proposte: nomiVicini(scelto, nomeDaIndirizzo(base)) }
          )
        })
        .catch(() => {
          // Il codice non vale, o il server e' rimasto indietro e la rotta non
          // ce l'ha: in entrambi i casi non si sa niente, e non sapere niente
          // si dice non dicendo niente. Il riscatto poi rispondera' comunque.
          if (vivo) setPreso(null)
        })
    }, 500)

    return () => {
      vivo = false
      window.clearTimeout(attesa)
    }
  }, [modo, server, codice, utente])

  const prova = async (): Promise<void> => {
    setErrore(null)

    // Non dovrebbe succedere: a questo modulo ci si arriva solo dopo che un
    // indirizzo e' stato scritto *e* verificato nella schermata prima, e altre
    // strade non ce ne sono. Il controllo resta perche' costa una riga, e
    // l'alternativa e' un pulsante che premuto non fa niente.
    const base = normalizzaIndirizzo(server)
    if (!base) return setErrore(t('The server address is missing: go back and pick one.'))

    if (modo === 'accedi') {
      if (!utente.trim() || !password) return setErrore(t('Username and password are both required.'))
    } else {
      if (!codice.trim()) return setErrore(t('The invite code is required.'))
      if (!utente.trim()) return setErrore(t('Choose a username.'))
      if (password !== conferma) return setErrore(t('The two passwords do not match.'))
    }

    setInCorso(true)
    try {
      const api = new Api(base, null)
      const esito =
        modo === 'accedi'
          ? await api.accedi(utente.trim(), password)
          : await api.riscatta({
              codice: codice.trim(),
              utente: utente.trim(),
              password,
              nome: nome.trim() || undefined
            })

      await quandoEntra({ indirizzo: base, token: esito.token, utente: esito.utente })
    } catch (e) {
      const problema = e as ErroreApi

      // 409 sul riscatto vuol dire una cosa sola: il nome e' gia' di qualcuno
      // qui. Non e' un errore da leggere e basta — e' una domanda, e la si fa
      // con le proposte accanto invece di lasciare il campo com'e'.
      if (problema.stato === 409 && modo === 'registra') {
        const scelto = utente.trim().toLowerCase()
        setPreso({ nome: scelto, proposte: nomiVicini(scelto, nomeDaIndirizzo(base)) })
        setErrore(null)
      } else {
        setErrore(
          problema.stato === 403 && modo === 'registra'
            ? t('The code is not valid, or it has already been used. Codes work once: ask for another one.'
              )
            : problema.message
        )
      }
    } finally {
      setInCorso(false)
    }
  }

  const alInvio = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && !inCorso) void prova()
  }

  const azione =
    etichettaAzione ?? { accedi: t('Sign in'), registra: t('Create the account') }
  const nomePreso = preso?.nome === utente.trim().toLowerCase() ? preso : null

  if (recupero) {
    return <Recupero server={server} indietro={() => setRecupero(false)} />
  }

  if (conCodice) {
    return (
      <ConCodice
        server={server}
        indietro={() => setConCodice(false)}
        quandoEntra={quandoEntra}
      />
    )
  }

  return (
    <>
      <div className="space-y-4 rounded-xl border border-bordo bg-fondo-2 p-5">
        {motivo && <Avviso tono="attenzione">{t(motivo)}</Avviso>}

        {modo === 'registra' && (
          <Campo
            etichetta={t('Invite code')}
            aiuto={t('Whoever administers the server gives it to you. It works once.')}
          >
            <input
              className={classiInput}
              value={codice}
              onChange={(e) => setCodice(e.target.value)}
              onKeyDown={alInvio}
              placeholder={t('paste it here')}
              autoFocus
              spellCheck={false}
            />
          </Campo>
        )}

        <Campo
          etichetta={t('Username')}
          aiuto={
            modo === 'registra'
              ? t('Lowercase, no spaces. It is the one you will sign in with from now on.')
              : undefined
          }
        >
          <input
            className={`${classiInput} ${nomePreso ? 'border-attenzione focus:border-attenzione' : ''}`}
            value={utente}
            onChange={(e) => setUtente(e.target.value)}
            onKeyDown={alInvio}
            placeholder="marco"
            autoFocus={modo === 'accedi'}
            autoComplete="username"
            spellCheck={false}
          />
        </Campo>

        {nomePreso && (
          <div className="riga-comparsa space-y-2 rounded-lg border border-attenzione/40 bg-attenzione/10 p-3">
            <p className="text-sm leading-relaxed text-attenzione">
              {t('On this server')} <strong>{nomePreso.nome}</strong>{' '}
              {t('already belongs to someone else. It is not a problem with your account: every server has its own list of names, and here this one is taken. Pick another — it stays yours on this server only.')}
            </p>
            {nomePreso.proposte.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {nomePreso.proposte.map((proposta) => (
                  <button
                    key={proposta}
                    type="button"
                    onClick={() => {
                      setUtente(proposta)
                      setPreso(null)
                    }}
                    className="rounded-lg border border-bordo bg-fondo px-2.5 py-1 text-xs text-testo-2 transition-colors hover:border-vivo hover:text-vivo"
                  >
                    {proposta}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {modo === 'registra' && (
          <Campo
            etichetta={t('Display name')}
            aiuto={t('How other people see you. Optional: without it, your username is used.')}
          >
            <input
              className={classiInput}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              onKeyDown={alInvio}
              placeholder={t('Jane Smith')}
            />
          </Campo>
        )}

        <Campo
          etichetta={t('Password')}
          aiuto={modo === 'registra' ? t('At least 10 characters.') : undefined}
        >
          <input
            className={classiInput}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={alInvio}
            autoComplete={modo === 'accedi' ? 'current-password' : 'new-password'}
          />
        </Campo>

        {modo === 'registra' && (
          <Campo etichetta={t('Repeat the password')}>
            <input
              className={classiInput}
              type="password"
              value={conferma}
              onChange={(e) => setConferma(e.target.value)}
              onKeyDown={alInvio}
              autoComplete="new-password"
            />
          </Campo>
        )}

        {errore && <Avviso>{t(errore)}</Avviso>}

        <Bottone
          tono="vivo"
          className="w-full"
          disabled={inCorso || !!nomePreso}
          onClick={() => void prova()}
        >
          {inCorso ? t('one moment…') : modo === 'accedi' ? azione.accedi : azione.registra}
        </Bottone>

        {/* Solo entrando: in registrazione una password da dimenticare non
            c'e' ancora, e l'offerta sarebbe una porta che non va da nessuna
            parte. */}
        {modo === 'accedi' && (
          <button
            onClick={() => {
              setErrore(null)
              setRecupero(true)
            }}
            className="w-full text-center text-xs text-testo-3 underline underline-offset-2 hover:text-testo-2"
          >
            {t('I forgot my password')}
          </button>
        )}

        {modo === 'accedi' && (
          <button
            onClick={() => {
              setErrore(null)
              setConCodice(true)
            }}
            className="w-full text-center text-xs text-testo-3 underline underline-offset-2 hover:text-testo-2"
          >
            {t('I have a code from another device')}
          </button>
        )}
      </div>

      <p className="mt-4 text-center text-sm text-testo-3">
        {modo === 'accedi' ? t('Got an invite code?') : t('Already have an account here?')}{' '}
        <button
          onClick={() => {
            const prossimo = modo === 'accedi' ? 'registra' : 'accedi'
            setModo(prossimo)
            quandoCambiaModo?.(prossimo)
            setErrore(null)
            setPreso(null)
            setPassword('')
            setConferma('')
          }}
          className="text-vivo underline underline-offset-2 hover:text-vivo-2"
        >
          {modo === 'accedi' ? t('Create an account') : t('Sign in')}
        </button>
      </p>
    </>
  )
}

export default function Accesso({
  impostazioni,
  serverScelto,
  salva,
  quandoEntra,
  tornaAllaScelta,
  motivo = null
}: {
  impostazioni: Impostazioni
  /**
   * Il server scelto nella schermata di prima, quando non ce n'e' ancora uno
   * collegato.
   *
   * Nelle impostazioni `server` compare solo dopo il primo accesso riuscito —
   * e' un campo derivato dall'elenco dei server collegati, e un collegamento
   * ha un token dentro. Fino ad allora l'indirizzo sta qui: e' lo stesso su cui
   * si sta per creare l'account, ed e' quello che va mostrato invece di un
   * campo vuoto.
   */
  serverScelto?: string
  salva: (modifiche: Partial<Impostazioni>) => Promise<Impostazioni>
  quandoEntra: (utente: Utente) => void
  /**
   * Torna alla schermata che chiede l'indirizzo.
   *
   * Arriva solo quando serve, cioe' al primo avvio: con almeno un server gia'
   * collegato lo stesso mestiere lo fa il quadratino in alto a sinistra, che
   * apre l'elenco vero. Due porte per la stessa stanza sono due porte da
   * tenere d'accordo.
   */
  tornaAllaScelta?: () => void
  /**
   * Perche' si e' finiti qui invece che dentro.
   *
   * Vuoto quando si apre l'applicazione senza aver mai fatto l'accesso. Pieno
   * quando una sessione che c'era non vale piu': senza questa riga, chi viene
   * buttato fuori da una revoca si ritrova davanti al modulo di accesso senza
   * sapere se ha sbagliato qualcosa lui.
   */
  motivo?: string | null
}): React.JSX.Element {
  // Un link di invito porta il codice nella query: `?invito=...`. Se c'e', si
  // parte gia' sul modulo di registrazione con il codice dentro — chi ha
  // ricevuto un link non deve capire che esistono due modi di entrare.
  const invitoDalLink =
    typeof location !== 'undefined' ? new URLSearchParams(location.search).get('invito') : null

  const { t } = usaT()
  const [avvertenza, setAvvertenza] = useState<string | null>(null)
  const [modo, setModo] = useState<Modo>(invitoDalLink ? 'registra' : 'accedi')

  const indirizzo = serverScelto || impostazioni.server
  // Nel browser il server e' l'origine da cui la pagina e' arrivata: dirglielo
  // sarebbe raccontare a qualcuno l'indirizzo che ha appena aperto.
  const dove = ponte.elettrone || ponte.android ? nomeDaIndirizzo(indirizzo) : ''

  return (
    <div className="flex h-full items-center justify-center overflow-y-auto p-4 sm:p-8">
      <div className="pannello w-full max-w-md py-4 sm:py-8">
        {/* Dove si sta entrando, detto qui e non nel modulo.

            Non e' pignoleria: un account esiste dentro a un server e non
            prima, quindi "Bentornato" da solo non basta a sapere *dove* si sta
            tornando — e chi ha due server sa benissimo che le due password
            sono due. Prima l'indirizzo stava fra i campi, come una cosa da
            riempire; ma qui non c'e' piu' niente da scegliere, la scelta e'
            gia' stata fatta e verificata nella schermata prima. Quindi si dice
            e basta: e' un'etichetta, non un comando. */}
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight">PulseTalk</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-testo-2">
            {modo === 'accedi'
              ? t('Welcome back.')
              : t('An invite code, and the credentials are yours.')}
          </p>
          {dove && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-testo-3">
              <Globo className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 truncate" title={indirizzo}>
                {t('on')} <span className="text-testo-2">{dove}</span>
              </span>
            </p>
          )}
        </div>

        <ModuloAccesso
          modoIniziale={modo}
          quandoCambiaModo={setModo}
          serverIniziale={serverScelto || impostazioni.server}
          utenteIniziale={impostazioni.utenteRicordato}
          codiceIniziale={invitoDalLink}
          motivo={motivo}
          quandoEntra={async ({ indirizzo, token, utente }) => {
            // Il server entra nell'elenco dei collegati e diventa quello
            // attivo, con il suo token accanto. Una chiamata sola: separarla
            // in due vorrebbe dire un istante in cui il token appena ottenuto
            // sta sotto l'indirizzo di un altro server.
            const { errore: avviso } = await ponte.collegaServer({
              indirizzo,
              token,
              utente: utente.utente,
              nomeVisibile: utente.nome
            })
            await salva({ nome: utente.nome, utenteRicordato: utente.utente })
            if (avviso) setAvvertenza(avviso)
            quandoEntra(utente)
          }}
        />

        {avvertenza && (
          <div className="mt-4">
            <Avviso tono="attenzione">{avvertenza}</Avviso>
          </div>
        )}

        {/* Fuori dalla scatola dei campi, e in fondo.

            Dentro sarebbe di nuovo il difetto di prima: una cosa che si tocca
            in mezzo a quelle da compilare, come se l'indirizzo fosse il terzo
            campo del modulo. Qui e' quello che e' — tornare indietro di un
            passo — e sta dopo il pulsante che porta avanti, non prima. */}
        {tornaAllaScelta && (
          <p className="mt-6 text-center text-xs text-testo-3">
            {t('Not the right server?')}{' '}
            <button
              onClick={tornaAllaScelta}
              className="text-vivo underline underline-offset-2 hover:text-vivo-2"
            >
              {t('Change it')}
            </button>
          </p>
        )}

        {!ponte.elettrone && !ponte.android && (
          <p className="mt-6 text-center text-xs leading-relaxed text-testo-3">
            {t('You are using the web version. It works, but the installed app can also send system audio along with your screen, and it keeps the token encrypted instead of in browser storage.'
            )}
          </p>
        )}
        {ponte.android && (
          <p className="mt-6 text-center text-xs leading-relaxed text-testo-3">
            {t('Android app. Microphone, camera, messages and calls talk straight to your PulseTalk server.'
            )}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * Lo schermo per chi ha un account nato prima delle password.
 *
 * Non e' un caso ipotetico: sono gli utenti creati dalla prima versione, che
 * hanno un token che funziona e nient'altro. Buttarli fuori sarebbe scortese;
 * lasciarli senza credenziali significherebbe che il giorno che perdono il
 * token devono farsi rifare un invito.
 */
export function Completa({
  api,
  quandoFatto
}: {
  api: Api
  quandoFatto: (utente: Utente) => void
}): React.JSX.Element {
  const { t } = usaT()
  const [utente, setUtente] = useState('')
  const [password, setPassword] = useState('')
  const [conferma, setConferma] = useState('')
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  const prova = async (): Promise<void> => {
    setErrore(null)
    if (password !== conferma) return setErrore(frase('The two passwords do not match.'))

    setInCorso(true)
    try {
      const { utente: aggiornato } = await api.completa(utente.trim(), password)
      quandoFatto(aggiornato)
    } catch (e) {
      setErrore((e as ErroreApi).message)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="pannello w-full max-w-md">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t('Choose your credentials')}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-testo-2">
            {t('Your account was born before passwords existed. Pick one now: from here on you will get in from any device without having to be invited again.'
            )}
          </p>
        </div>

        <div className="space-y-4 rounded-xl border border-bordo bg-fondo-2 p-5">
          <Campo etichetta={t('Username')} aiuto={t('Lowercase, no spaces.')}>
            <input
              className={classiInput}
              value={utente}
              onChange={(e) => setUtente(e.target.value)}
              placeholder="filippo"
              autoFocus
              spellCheck={false}
            />
          </Campo>
          <Campo etichetta={t('Password')} aiuto={t('At least 10 characters.')}>
            <input
              className={classiInput}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </Campo>
          <Campo etichetta={t('Repeat the password')}>
            <input
              className={classiInput}
              type="password"
              value={conferma}
              onChange={(e) => setConferma(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !inCorso && void prova()}
              autoComplete="new-password"
            />
          </Campo>

          {errore && <Avviso>{t(errore)}</Avviso>}

          <Bottone tono="vivo" className="w-full" disabled={inCorso} onClick={() => void prova()}>
            {inCorso ? t('one moment…') : t('Save')}
          </Bottone>
        </div>
      </div>
    </div>
  )
}

/**
 * Rientrare avendo dimenticato la password.
 *
 * Due passi, e il secondo non arriva mai da solo: si chiede il codice a una
 * casella, e chi la apre lo riporta qui dentro. E' la stessa idea dell'invito
 * — dimostrare di possedere qualcosa invece di sapere qualcosa — con la
 * differenza che qui la cosa da possedere l'ha dichiarata l'interessato.
 *
 * LA RISPOSTA E' SEMPRE LA STESSA, anche per un indirizzo che qui dentro non
 * esiste, e la schermata deve dire la stessa cosa: "se quell'indirizzo e'
 * collegato a un account, il codice e' partito". Scrivere "indirizzo non
 * trovato" renderebbe questo modulo il modo piu' comodo per sapere chi
 * frequenta il server, e vanificherebbe la cautela che sta nella rotta.
 *
 * NON SI ENTRA DA QUI. Finito, si torna al modulo di accesso e si entra con la
 * password appena scelta: e' un passaggio in piu' e serve, perche' e' il
 * momento in cui si scopre di averla scritta come si credeva — mentre la si
 * ha ancora in mente, invece che alla prossima apertura.
 */
function Recupero({
  server,
  indietro
}: {
  server: string
  indietro: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const [passo, setPasso] = useState<'chiedo' | 'riscatto' | 'fatto'>('chiedo')
  const [indirizzo, setIndirizzo] = useState('')
  const [codice, setCodice] = useState('')
  const [password, setPassword] = useState('')
  const [conferma, setConferma] = useState('')
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  const api = (): Api => new Api(normalizzaIndirizzo(server) ?? '', null)

  const chiedi = async (): Promise<void> => {
    setErrore(null)
    if (!indirizzo.trim()) return setErrore(frase('The email address is needed.'))
    setInCorso(true)
    try {
      await api().chiediRecupero(indirizzo.trim())
      setPasso('riscatto')
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  const riscatta = async (): Promise<void> => {
    setErrore(null)
    if (password !== conferma) return setErrore(frase('The two passwords do not match.'))
    setInCorso(true)
    try {
      await api().riscattaRecupero(indirizzo.trim(), codice.trim(), password)
      setPasso('fatto')
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <>
      <div className="space-y-4">
        {passo === 'chiedo' && (
          <>
            <p className="text-sm text-testo-2">
              {t('Enter the email address linked to your account: a code arrives so you can pick a new one.'
              )}
            </p>
            <Campo etichetta={t('Email address')}>
              <input
                className={classiInput}
                type="email"
                value={indirizzo}
                onChange={(e) => setIndirizzo(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !inCorso && void chiedi()}
                autoComplete="email"
                autoFocus
              />
            </Campo>
            {errore && <Avviso>{t(errore)}</Avviso>}
            <Bottone tono="vivo" className="w-full" disabled={inCorso} onClick={() => void chiedi()}>
              {inCorso ? t('one moment…') : t('Send me the code')}
            </Bottone>
          </>
        )}

        {passo === 'riscatto' && (
          <>
            {/* Il condizionale non e' timidezza: e' la stessa frase che il
                server dice a chiunque, ed e' cio' che impedisce di usare
                questo modulo per scoprire chi ha un account qui. */}
            <Avviso tono="neutro">
              {t('If {indirizzo} is linked to an account, the code is on its way. It is valid for a quarter of an hour.', { indirizzo: indirizzo.trim() })}
            </Avviso>
            <Campo etichetta={t('The code')} aiuto={t('Six characters, from the email.')}>
              <input
                className={`${classiInput} numeri tracking-[0.3em] uppercase`}
                value={codice}
                maxLength={6}
                onChange={(e) => setCodice(e.target.value.toUpperCase())}
                autoFocus
              />
            </Campo>
            <Campo etichetta={t('New password')} aiuto={t('At least 10 characters.')}>
              <input
                className={classiInput}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </Campo>
            <Campo etichetta={t('Repeat the new password')}>
              <input
                className={classiInput}
                type="password"
                value={conferma}
                onChange={(e) => setConferma(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !inCorso && void riscatta()}
                autoComplete="new-password"
              />
            </Campo>
            {errore && <Avviso>{t(errore)}</Avviso>}
            <Bottone
              tono="vivo"
              className="w-full"
              disabled={inCorso}
              onClick={() => void riscatta()}
            >
              {inCorso ? t('one moment…') : t('Set the password again')}
            </Bottone>
          </>
        )}

        {passo === 'fatto' && (
          <>
            <Avviso tono="neutro">
              {t('Done. Every session open with this account has been closed, on other devices too.'
              )}
            </Avviso>
            <Bottone tono="vivo" className="w-full" onClick={indietro}>
              {t('Sign in with the new password')}
            </Bottone>
          </>
        )}
      </div>

      <p className="mt-4 text-center text-sm text-testo-3">
        <button
          onClick={indietro}
          className="text-vivo underline underline-offset-2 hover:text-vivo-2"
        >
          {t('Go back')}
        </button>
      </p>
    </>
  )
}

/**
 * Entrare con un codice letto su un dispositivo dove si e' gia' dentro.
 *
 * E' la strada per il telefono, e la ragione per cui esiste e' che la password
 * su una tastiera di vetro e' un supplizio — che e' anche il motivo per cui le
 * password scelte sui telefoni sono corte. Qui non ne passa nessuna: il codice
 * vive due minuti, vale una volta, e vale come credenziale.
 *
 * Nessun campo per il nome utente, di proposito: il codice dice gia' di chi e'.
 * Chiederlo comunque sembrerebbe piu' sicuro e non lo sarebbe — sarebbe solo
 * un secondo modo di sbagliare.
 */
function ConCodice({
  server,
  indietro,
  quandoEntra
}: {
  server: string
  indietro: () => void
  quandoEntra: (entrata: Entrata) => Promise<void> | void
}): React.JSX.Element {
  const { t } = usaT()
  const [codice, setCodice] = useState('')
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  const entra = async (): Promise<void> => {
    setErrore(null)
    const base = normalizzaIndirizzo(server)
    if (!base) return setErrore(frase('The server address is needed.'))

    setInCorso(true)
    try {
      const esito = await new Api(base, null).collegaConCodice(codice.trim())
      await quandoEntra({ indirizzo: base, token: esito.token, utente: esito.utente })
    } catch (e) {
      setErrore((e as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <>
      <div className="space-y-4">
        <p className="text-sm text-testo-2">
          {t('On a device where you are already signed in, open')}{' '}
          <span className="text-testo">
            {t('Settings → Account → Connect a device')}
          </span>{' '}
          {t('and type in the code that appears.')}
        </p>

        <Campo etichetta={t('The code')} aiuto={t('Eight characters. Good for two minutes.')}>
          <input
            className={`${classiInput} numeri text-center text-lg tracking-[0.3em] uppercase`}
            value={codice}
            maxLength={8}
            onChange={(e) => setCodice(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === 'Enter' && !inCorso && void entra()}
            autoFocus
            spellCheck={false}
          />
        </Campo>

        {errore && <Avviso>{t(errore)}</Avviso>}

        <Bottone tono="vivo" className="w-full" disabled={inCorso} onClick={() => void entra()}>
          {inCorso ? t('one moment…') : t('Sign in')}
        </Bottone>
      </div>

      <p className="mt-4 text-center text-sm text-testo-3">
        <button
          onClick={indietro}
          className="text-vivo underline underline-offset-2 hover:text-vivo-2"
        >
          {t('Go back')}
        </button>
      </p>
    </>
  )
}
