import { useEffect, useState } from 'react'
import type { Canale, Presente, Spazio } from '@shared/tipi'
import MenuRiquadro from '../sala/MenuRiquadro'
import { nomeRestrizione } from '../lib/usaRestrizioni'
import type { PersonaInVoce } from './personaInVoce'
import { puo } from '@shared/permessi'
import { inizialiDi } from '../lib/avatar'
import { scriviTempoInsieme } from '../lib/usaTempoInsieme'
import {
  Avviso,
  Bottone,
  Campo,
  Didascalia,
  Iniziali,
  Numero,
  Pastiglia,
  Tendina,
  Titoletto,
  classiInput
} from '../ui'
import { usaT } from '../lib/usaLingua'
import {
  Altoparlante,
  Cancelletto,
  Chevron,
  Cestino,
  Chiudi,
  Cuffie,
  Esci,
  Fumetto,
  Lente,
  Lucchetto,
  Matita,
  CuffieSpente,
  MicrofonoSpento,
  Piu,
  SchermoCondividi,
  Spunta,
  Utenti
} from '../icone'

/**
 * La colonna dei canali.
 *
 * Sotto ai canali vocali compare chi c'e' dentro, com'e' giusto che sia: la
 * domanda vera guardando quella colonna non e' "quali canali esistono" ma
 * "dove sono gli altri". Con i nomi visibili si entra dove c'e' qualcuno senza
 * doverci entrare per scoprirlo.
 */
export default function ColonnaCanali({
  spazio,
  apertoId,
  inVoce,
  entrandoIn = null,
  scegli,
  entraInVoce,
  esciDallaVoce,
  crea,
  elimina,
  modificaCanale,
  apriRicerca,
  gestisciIscritti,
  profili,
  microfoniSpenti,
  sordine,
  parlanti,
  persona,
  menu,
  menuAperto = false,
  alternaMenu
}: {
  spazio: Spazio
  apertoId: number | null
  /** Il canale vocale in cui si sta parlando adesso, se ce n'e' uno. */
  inVoce: number | null
  /** Il canale vocale in cui si sta entrando: il clic e' arrivato, la stanza non ancora. */
  entrandoIn?: number | null
  scegli: (canale: Canale) => void
  entraInVoce: (canale: Canale) => void
  esciDallaVoce: () => void
  crea: (dati: {
    nome: string
    tipo: 'testo' | 'voce'
    soloAscolto: boolean
    privato: boolean
    durataMinuti: number | null
  }) => Promise<void>
  elimina: (canale: Canale) => Promise<void>
  /** Rinomina, cambia icona e argomento. */
  modificaCanale: (
    canale: Canale,
    modifiche: { nome: string; icona: string; argomento: string; durataMinuti?: number | null }
  ) => Promise<void>
  apriRicerca: () => void
  /** Apre l'elenco di chi sta dentro a un canale privato. */
  gestisciIscritti: (canale: Canale) => void
  /**
   * Nome e foto di ognuno, per id.
   *
   * Le presenze che arrivano dal server portano solo il nome: la foto sta qui,
   * ed e' il motivo per cui prima in questa colonna si vedevano le iniziali
   * anche a chi un'immagine ce l'aveva caricata.
   */
  profili?: Map<number, { nome: string; avatar: string | null }>
  /**
   * Chi ha il microfono spento adesso, dal vivo.
   *
   * Ha la precedenza su quello che dicono le presenze: quelle vengono da una
   * fotografia della SFU che non si riscatta a ogni muto, e mostrare il
   * simbolo sulla persona sbagliata e' peggio che non mostrarlo.
   */
  microfoniSpenti?: Set<string>
  /**
   * Chi ha spento tutto: non sente e non parla.
   *
   * Separata dai microfoni spenti perche' le due cose insieme dicono una terza
   * cosa. Il microfono barrato da solo e' "adesso non parla"; le cuffie barrate
   * accanto sono "non e' qui": puo' restarci mezz'ora senza accorgersi di
   * niente, e chi glielo sta chiedendo dall'altra parte deve poterlo vedere
   * prima di ripetere la domanda tre volte.
   */
  sordine?: Set<string>
  /**
   * Chi sta parlando adesso, per identita'.
   *
   * Arriva dalla sessione vocale, che vive in App e continua a girare anche
   * mentre si legge una chat. E' l'unico modo per sapere chi sta parlando senza
   * tornare a guardare la griglia — che e' esattamente il momento in cui uno
   * vorrebbe saperlo.
   */
  parlanti?: Set<string>
  /**
   * Cosa si puo' fare a una persona elencata sotto a un canale vocale.
   *
   * Arriva da fuori tutto insieme perche' e' roba che questa colonna non ha e
   * non deve avere: i volumi vivono nella sessione RTC, i diretti nel loro
   * hook, i provvedimenti nei permessi del canale. Qui si sa soltanto dove
   * disegnare la riga e chi c'e' sopra.
   */
  persona?: PersonaInVoce
  /**
   * Il menu del server, gia' costruito da chi sta sopra.
   *
   * Arriva come nodo invece che come elenco di richiami: le sue voci
   * dipendono da cose che questa colonna non ha — le impostazioni locali, gli
   * eventi, il pannello di gestione — e passarle tutte una per una avrebbe
   * fatto crescere questa firma di dieci righe per un pulsante.
   */
  menu?: React.ReactNode
  menuAperto?: boolean
  alternaMenu?: () => void
}): React.JSX.Element {
  const [creando, setCreando] = useState<'testo' | 'voce' | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const { t } = usaT()

  // I pulsanti seguono i permessi risolti dal server, non il ruolo grosso:
  // chi puo' creare canali di testo ma non vocali vede un pulsante solo.
  const amministra = spazio.ruoloMio === 'admin'
  const puoCreareTesto = puo(spazio.permessiMiei, 'createTextChannels')
  const puoCreareVoce = puo(spazio.permessiMiei, 'createVoiceChannels')
  const perCategoria = (id: number | null): Canale[] =>
    spazio.canali.filter((c) => c.categoria === id).sort((a, b) => a.posizione - b.posizione)

  const gruppi: { id: number | null; nome: string | null; canali: Canale[] }[] = [
    { id: null, nome: null, canali: perCategoria(null) },
    ...spazio.categorie
      .slice()
      .sort((a, b) => a.posizione - b.posizione)
      .map((c) => ({ id: c.id, nome: c.nome, canali: perCategoria(c.id) }))
  ]

  return (
    // `flex-1` e non un'altezza propria: la colonna deve occupare tutto quello
    // che resta fino in fondo, con la barra della voce appoggiata sotto. Con
    // l'altezza data dal contenuto si fermava dov'era finito l'ultimo canale, e
    // sotto restava un rettangolo vuoto con il bordo interrotto a meta'.
    <div className="flex min-h-0 flex-1 flex-col">
      {/* `relative` e' l'ancora del menu del server, che scende da qui. */}
      <header className="relative flex items-center justify-between gap-2 border-b border-bordo px-4 py-3">
        {/* Il nome del server e' anche il pulsante del suo menu: e' il posto in
            cui la mano va da sola, ed e' come funziona ovunque. */}
        <button
          onClick={alternaMenu}
          disabled={!alternaMenu}
          title={alternaMenu ? t('Settings of {nome}', { nome: spazio.nome }) : spazio.nome}
          aria-haspopup={alternaMenu ? 'menu' : undefined}
          aria-expanded={alternaMenu ? menuAperto : undefined}
          data-menu-spazio-trigger
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left disabled:cursor-default"
        >
          <h2 className="min-w-0 truncate font-medium">{spazio.nome}</h2>
          {alternaMenu && (
            <Chevron
              className={`h-3.5 w-3.5 shrink-0 text-testo-3 transition-transform ${
                menuAperto ? 'rotate-180' : ''
              }`}
            />
          )}
        </button>
        <button
          onClick={apriRicerca}
          title={t('Search the messages')}
          aria-label={t('Search the messages')}
          className="shrink-0 text-testo-3 hover:text-testo"
        >
          <Lente className="h-4 w-4" />
        </button>

        {menuAperto && menu}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {errore && <Avviso>{t(errore)}</Avviso>}

        {gruppi.map((gruppo) =>
          gruppo.canali.length === 0 && gruppo.id !== null ? null : (
            <section key={gruppo.id ?? 'sciolti'} className="mb-3">
              {gruppo.nome && (
                <Titoletto come="p" className="px-2 py-1">
                  {gruppo.nome}
                </Titoletto>
              )}

              {gruppo.canali.map((canale) => (
                <RigaCanale
                  key={canale.id}
                  canale={canale}
                  aperto={canale.id === apertoId}
                  inVoce={canale.id === inVoce}
                  entrando={canale.id === entrandoIn}
                  amministra={amministra}
                  scegli={() => (canale.tipo === 'voce' ? entraInVoce(canale) : scegli(canale))}
                  esci={esciDallaVoce}
                  gestisciIscritti={() => gestisciIscritti(canale)}
                  modifica={(m) => modificaCanale(canale, m)}
                  profili={profili}
                  microfoniSpenti={canale.id === inVoce ? microfoniSpenti : undefined}
                  sordine={canale.id === inVoce ? sordine : undefined}
                  parlanti={canale.id === inVoce ? parlanti : undefined}
                  persona={persona}
                  inQuestoVocale={canale.id === inVoce}
                  elimina={async () => {
                    try {
                      await elimina(canale)
                    } catch (e) {
                      setErrore((e as Error).message)
                    }
                  }}
                />
              ))}
            </section>
          )
        )}

        {(puoCreareTesto || puoCreareVoce) && (
          <div className="mt-2 flex gap-1 px-1">
            {puoCreareTesto && (
            <button
              onClick={() => setCreando('testo')}
              title={t('New text channel')}
              aria-label={t('New text channel')}
              className="flex flex-1 items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-bordo py-1.5 text-testo-3 hover:border-vivo hover:text-vivo"
            >
              <Piu className="h-3.5 w-3.5" />
              <Cancelletto className="h-4 w-4" />
            </button>
            )}
            {puoCreareVoce && (
            <button
              onClick={() => setCreando('voce')}
              title={t('New voice channel')}
              aria-label={t('New voice channel')}
              className="flex flex-1 items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-bordo py-1.5 text-testo-3 hover:border-vivo hover:text-vivo"
            >
              <Piu className="h-3.5 w-3.5" />
              <Altoparlante className="h-4 w-4" />
            </button>
            )}
          </div>
        )}
      </div>

      {creando && (
        <ModuloCanale
          tipo={creando}
          chiudi={() => setCreando(null)}
          crea={async (dati) => {
            try {
              await crea(dati)
              setCreando(null)
            } catch (e) {
              setErrore((e as Error).message)
            }
          }}
        />
      )}
    </div>
  )
}

function RigaCanale({
  canale,
  aperto,
  inVoce,
  entrando,
  amministra,
  scegli,
  esci,
  elimina,
  gestisciIscritti,
  modifica,
  profili,
  microfoniSpenti,
  sordine,
  parlanti,
  persona,
  inQuestoVocale = false
}: {
  canale: Canale
  aperto: boolean
  inVoce: boolean
  entrando: boolean
  amministra: boolean
  scegli: () => void
  esci: () => void
  elimina: () => Promise<void>
  gestisciIscritti: () => void
  modifica: (m: { nome: string; icona: string; argomento: string; durataMinuti?: number | null }) => Promise<void>
  profili?: Map<number, { nome: string; avatar: string | null }>
  microfoniSpenti?: Set<string>
  /** Valorizzata solo per il canale in cui si sta parlando adesso. */
  sordine?: Set<string>
  /** Valorizzato solo per il canale in cui si sta parlando adesso. */
  parlanti?: Set<string>
  persona?: PersonaInVoce
  /** Vero solo per il canale in cui si sta parlando: li' i volumi hanno senso. */
  inQuestoVocale?: boolean
}): React.JSX.Element {
  const [conferma, setConferma] = useState(false)
  const [modificaAperta, setModificaAperta] = useState(false)
  const { t } = usaT()
  /** Su chi e' aperto il pannellino, e dove. Uno solo alla volta. */
  const [aperta, setAperta] = useState<{
    identita: string
    x: number
    y: number
    /** Il centro verticale della riga: e' li' che punta la freccetta. */
    centro: number
  } | null>(null)

  return (
    <div>
      <div
        className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm transition-colors ${
          entrando
            ? 'bg-ok/15 text-ok ring-1 ring-ok/40'
            : aperto
              ? 'bg-fondo-3 text-testo'
              : 'text-testo-2 hover:bg-fondo-3/60 hover:text-testo'
        }`}
      >
        <button onClick={scegli} aria-busy={entrando} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          {/* L'icona scelta prende il posto del simbolo del tipo. Il tipo
              resta leggibile lo stesso: un canale vocale ha le persone
              elencate sotto, e uno di testo no. */}
          <span className={`shrink-0 ${entrando ? 'respiro text-ok' : 'text-testo-3'}`}>
            {canale.icona ? (
              <span className="block w-4 text-center text-sm leading-4">{canale.icona}</span>
            ) : canale.tipo === 'voce' ? (
              <Altoparlante className="h-4 w-4" />
            ) : (
              <Cancelletto className="h-4 w-4" />
            )}
          </span>
          <span className="min-w-0 flex-1 truncate">{canale.nome}</span>
          {/* Da quanto si sta insieme qui dentro.

              Solo sul canale in cui si e', e non su tutti quelli con qualcuno
              dentro: l'ora d'ingresso ce l'hanno anche gli altri, ma una
              colonna con cinque cronometri che corrono e' una colonna che si
              smette di leggere. Qui invece risponde alla domanda che ci si fa
              davvero - da quanto stiamo parlando - e sta nel punto in cui gia'
              si guarda per sapere dove si e'. */}
          {entrando && (
            <span className="respiro shrink-0 text-xs font-medium text-ok">{t('joining…')}</span>
          )}
          {inVoce && !entrando && <TempoNelCanale presenti={canale.presenti} />}
          {typeof canale.restanoMs === 'number' && Number.isFinite(canale.restanoMs) && (
            <ScadenzaCanale restanoMs={canale.restanoMs} />
          )}
          {canale.privato && (
            <span title={t('Private: only invited people see it')} className="shrink-0 text-attenzione">
              <Lucchetto className="h-3 w-3" />
            </span>
          )}
          {canale.soloAscolto && (
            <span
              className="shrink-0 text-attenzione"
              title={t('Stage: admins speak, everyone else listens')}
            >
              <Cuffie className="h-3.5 w-3.5" />
            </span>
          )}
          {canale.nonLetti > 0 && (
            <Pastiglia className="shrink-0 px-1.5 py-0.5">
              {canale.nonLetti > 99 ? '99+' : canale.nonLetti}
            </Pastiglia>
          )}
        </button>

        {inVoce && (
          <button
            onClick={esci}
            title={t('Leave the voice channel')}
            aria-label={t('Leave the voice channel')}
            className="-my-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-male opacity-0 transition-colors group-hover:opacity-100 hover:bg-male/20 hover:ring-1 hover:ring-male/50 focus-visible:opacity-100"
          >
            <Esci className="h-4 w-4" />
          </button>
        )}

        {canale.privato && (
          <button
            onClick={gestisciIscritti}
            title={t('Who can see {nome}', { nome: canale.nome })}
            aria-label={t('Who can see {nome}', { nome: canale.nome })}
            className="shrink-0 text-testo-3 opacity-0 group-hover:opacity-100 hover:text-testo"
          >
            <Utenti className="h-4 w-4" />
          </button>
        )}

        {amministra && !inVoce && !conferma && (
          <button
            onClick={() => setModificaAperta(true)}
            title={t('Edit {nome}', { nome: canale.nome })}
            aria-label={t('Edit {nome}', { nome: canale.nome })}
            className="shrink-0 text-testo-3 opacity-0 group-hover:opacity-100 hover:text-testo"
          >
            <Matita className="h-4 w-4" />
          </button>
        )}

        {amministra &&
          !inVoce &&
          (conferma ? (
            <span className="flex shrink-0 gap-1">
              <button
                className="text-male"
                onClick={() => void elimina()}
                title={t('Delete {nome}: there is no going back', { nome: canale.nome })}
                aria-label={t('Delete {nome}', { nome: canale.nome })}
              >
                <Spunta className="h-4 w-4" />
              </button>
              <button
                className="text-testo-3 hover:text-testo"
                onClick={() => setConferma(false)}
                title={t('Leave it')}
                aria-label={t('Leave it')}
              >
                <Chiudi className="h-4 w-4" />
              </button>
            </span>
          ) : (
            <button
              onClick={() => setConferma(true)}
              title={t('Delete the channel {nome}', { nome: canale.nome })}
              aria-label={t('Delete the channel {nome}', { nome: canale.nome })}
              className="shrink-0 text-testo-3 opacity-0 group-hover:opacity-100 hover:text-male"
            >
              <Cestino className="h-4 w-4" />
            </button>
          ))}
      </div>

      {modifica && modificaAperta && (
        <ModuloModifica
          canale={canale}
          salva={async (m) => {
            await modifica(m)
            setModificaAperta(false)
          }}
          annulla={() => setModificaAperta(false)}
        />
      )}

      {/* Chi sta dentro al canale vocale, sotto al suo nome.
          Aria fra una riga e l'altra, e non per gusto: senza, le pastiglie
          colorate si toccano e l'elenco diventa una colonna unica di colore in
          cui le facce non si distinguono piu' l'una dall'altra. */}
      {canale.tipo === 'voce' && canale.presenti.length > 0 && (
        <div className="mt-1 mb-2 ml-6 space-y-2">
          {canale.presenti.map((riga) => {
            // L'identita' sulla SFU e' `u<id>`: e' l'unica chiave su cui una
            // presenza e un profilo combaciano.
            const foto = profili?.get(Number(riga.identita.slice(1)))?.avatar ?? null
            const parla = parlanti?.has(riga.identita) ?? false
            const sordo = sordine?.has(riga.identita) ?? false

            const chi = Number(riga.identita.slice(1))
            const sue = persona?.restrizioni(canale.id, chi)

            // Apre e chiude il pannellino di questa persona.
            //
            // Una funzione sola per i due modi di chiederlo — il tasto destro e
            // la tastiera — perche' e' la stessa cosa chiesta due volte: il
            // riquadro nella sala si apre col destro, e una riga che si apriva
            // col sinistro faceva credere che i due elenchi rispondessero a due
            // gesti diversi. Il sinistro qui non fa piu' niente.
            const alterna = (riferimento: HTMLElement): void => {
              // Premuto una seconda volta si richiude. Prima si riapriva e
              // basta: il pannello copre la colonna, e l'unico modo di
              // toglierlo era andare a cliccare da qualche altra parte —
              // cioe' su qualcosa che nel frattempo fa altro.
              if (aperta?.identita === riga.identita) return setAperta(null)
              // Le restrizioni di questa stanza si chiedono adesso, non
              // all'avvio: sono tante quante i canali vocali, e quasi nessuno
              // le guarda. Chiamarla a ogni apertura non costa una richiesta
              // a ogni apertura — la seconda volta e' gia' saputa.
              persona?.assicura(canale.id)
              const misura = riferimento.getBoundingClientRect()
              // Ancorato alla riga e non al puntatore: aperto da tastiera un
              // puntatore non c'e', e il pannello comparirebbe nell'angolo in
              // alto a sinistra dello schermo. Vale anche col destro — la riga
              // e' alta sei pixel piu' del suo contenuto, e il pannello cade
              // sempre nello stesso posto invece che dove capita il puntatore.
              //
              // La cima del pannello sale quanto basta perche' la sua
              // intestazione - faccia e nome della stessa persona - stia sulla
              // stessa linea della riga: ventisette pixel e' il centro di
              // quell'intestazione (bordo, imbottitura, ritratto da 32). Allineato
              // alla cima della riga, invece, la punta cadeva a ridosso
              // dell'angolo arrotondato e la faccia nel pannello stava mezza
              // riga piu' in basso di quella nella colonna.
              const centro = misura.top + misura.height / 2
              setAperta({
                identita: riga.identita,
                x: misura.right + 6,
                y: centro - 27,
                centro
              })
            }

            return (
            <button
              key={riga.identita}
              type="button"
              aria-haspopup="menu"
              aria-expanded={aperta?.identita === riga.identita}
              disabled={!persona}
              // Il menu non si chiude per il clic su questa riga: ci pensano i
              // due gestori qui sotto. Vedi `data-apre-menu` in MenuRiquadro.
              data-apre-menu
              onContextMenu={(e) => {
                // Senza questo esce anche il menu di Chromium.
                e.preventDefault()
                if (!persona) return
                alterna(e.currentTarget)
              }}
              onClick={(e) => {
                // Solo da tastiera. Un Invio su un bottone arriva qui come un
                // clic con `detail` a zero, e un clic col mouse non ce l'ha mai
                // a zero: e' l'unico punto in cui i due si distinguono, e serve
                // a non perdere il menu per chi non usa il mouse ora che il
                // tasto sinistro non lo apre piu'.
                if (e.detail !== 0) return
                alterna(e.currentTarget)
              }}
              className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left text-xs text-testo-2 transition-colors enabled:hover:bg-fondo-3/60 enabled:hover:text-testo disabled:cursor-default">
              {/* L'anello sta DENTRO l'icona, non fuori.
                  
                  Fuori — con ring-offset — ogni faccia si portava dietro due
                  pixel di corona, e con tre persone che parlano insieme le
                  corone si toccavano fra loro e con i nomi. Dentro occupa
                  zero spazio in piu': l'elenco non si muove quando qualcuno
                  attacca a parlare.
                  
                  E' un elemento sovrapposto e non un `ring-inset`, perche' un
                  bordo interno disegnato con l'ombra finisce sotto al
                  contenuto e su una foto profilo non si vedrebbe. */}
              <span className="relative h-6 w-6 shrink-0">
              {foto ? (
                <img
                  src={foto}
                  alt=""
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <Iniziali identita={riga.identita} misura="piccola">
                  {inizialiDi(riga.nome)}
                </Iniziali>
              )}
                <span
                  className={`pointer-events-none absolute inset-0 rounded-full border-2 transition-colors duration-100 ${
                    parla ? 'border-ok' : 'border-transparent'
                  }`}
                />
              </span>
              <span className="min-w-0 flex-1 truncate">{riga.nome}</span>
              {/* Cio' che gli e' stato tolto, sulla riga: chi apre la colonna
                  deve poter vedere che quel microfono e' bloccato senza dover
                  aprire il pannello di ognuno. */}
              {sue && sue.length > 0 && (
                <span
                  className="shrink-0 text-attenzione"
                  title={t('Taken away from them: {cosa}', { cosa: sue.map((r) => nomeRestrizione(r.genere)).join(', ') })}
                >
                  <Lucchetto className="h-3 w-3" />
                </span>
              )}
              {(microfoniSpenti ? microfoniSpenti.has(riga.identita) : !riga.microfono) && (
                <span
                  className={`shrink-0 ${sordo ? 'text-male/70' : 'text-testo-3'}`}
                  title={sordo ? t('Neither speaks nor hears') : t('Microphone off')}
                >
                  <MicrofonoSpento className="h-3.5 w-3.5" />
                </span>
              )}
              {/* Le due insieme, e in quest'ordine: prima cio' che non esce,
                  poi cio' che non entra. Una sola delle due si legge male —
                  il microfono barrato da solo e' uno che sta ascoltando — e
                  sono proprio le due insieme a dire l'unica cosa che serve
                  sapere: che non e' il caso di parlargli. */}
              {sordo && (
                <span className="shrink-0 text-male/70" title={t('Neither speaks nor hears')}>
                  <CuffieSpente className="h-3.5 w-3.5" />
                </span>
              )}
              {riga.schermi > 0 && (
                <span className="shrink-0 text-ok" title={t('Sharing right now')}>
                  <SchermoCondividi className="h-3.5 w-3.5" />
                </span>
              )}
            </button>
            )
          })}
        </div>
      )}

      {/* Il pannellino sulla persona.
          E' lo STESSO componente del menu del tasto destro nella sala, e non un
          secondo meccanismo di comparsa: stesse regole per restare dentro alla
          finestra, stesso Escape, stesso clic fuori, stesso ritorno del fuoco.
          Anche le voci sono le stesse, perche' sono le stesse cose fatte alla
          stessa persona — cambiare menu cambiando colonna vorrebbe dire due
          menu da imparare per una cosa sola. */}
      {aperta && persona && (() => {
        const chi = Number(aperta.identita.slice(1))
        const dentro = canale.presenti.find((p) => p.identita === aperta.identita)
        if (!dentro) return null
        const mio = persona.io === chi
        const foto = profili?.get(chi)?.avatar ?? null

        return (
          <MenuRiquadro
            x={aperta.x}
            y={aperta.y}
            titolo={dentro.nome}
            cosa={t('the voice')}
            // Il pannello nasce a destra della riga, quindi la riga gli sta a
            // sinistra: la punta guarda di la'.
            ancora={{ verso: 'sinistra', punto: aperta.centro }}
            intestazione={
              <div className="flex items-center gap-2 px-1.5 pt-0.5 pb-2">
                {foto ? (
                  <img src={foto} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                ) : (
                  <Iniziali identita={dentro.identita} misura="grande">
                    {inizialiDi(dentro.nome)}
                  </Iniziali>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-testo">
                    {dentro.nome}
                  </span>
                  <Didascalia className="block truncate">
                    {sordine?.has(dentro.identita)
                      ? t('neither speaks nor hears')
                      : (microfoniSpenti ? microfoniSpenti.has(dentro.identita) : !dentro.microfono)
                        ? t('microphone off')
                        : parlanti?.has(dentro.identita)
                          ? t('speaking')
                          : t('in {canale}', { canale: canale.nome })}
                  </Didascalia>
                </span>
              </div>
            }
            // I cursori sono impostazioni locali di chi guarda, e ci sono solo
            // dove c'e' una voce da regolare: nel canale in cui si sta
            // parlando. Sulla propria riga nemmeno li': il proprio volume in
            // entrata non esiste.
            voci={inQuestoVocale && !mio ? persona.volumi(dentro.identita) : []}
            azioni={
              mio
                ? undefined
                : [
                    {
                      icona: <Fumetto />,
                      testo: t('Send a direct message'),
                      fai: () => persona.scrivi(chi)
                    },
                    {
                      icona: <Utenti />,
                      testo: t('Go to direct messages'),
                      fai: () => persona.vaiAiDiretti(chi)
                    }
                  ]
            }
            moderazione={mio ? undefined : persona.moderazione(canale.id, chi)}
            restrizioniAddosso={persona.restrizioni(canale.id, chi)}
            caccia={
              mio || !persona.caccia
                ? undefined
                : () => persona.caccia!(canale.id, dentro.identita)
            }
            chiudi={() => setAperta(null)}
          />
        )
      })()}
    </div>
  )
}

function ModuloCanale({
  tipo,
  crea,
  chiudi
}: {
  tipo: 'testo' | 'voce'
  crea: (dati: {
    nome: string
    tipo: 'testo' | 'voce'
    soloAscolto: boolean
    privato: boolean
    durataMinuti: number | null
  }) => Promise<void>
  chiudi: () => void
}): React.JSX.Element {
  const [nome, setNome] = useState('')
  const [palco, setPalco] = useState(false)
  const [privato, setPrivato] = useState(false)
  const [durata, setDurata] = useState('0')
  const [personalizzata, setPersonalizzata] = useState('60')
  const { t } = usaT()
  const [inCorso, setInCorso] = useState(false)

  const conferma = async (): Promise<void> => {
    if (!nome.trim()) return
    setInCorso(true)
    try {
      const durataMinuti = durata === 'custom' ? Number(personalizzata) : Number(durata)
      await crea({ nome: nome.trim(), tipo, soloAscolto: palco, privato, durataMinuti })
    } finally {
      setInCorso(false)
    }
  }

  return (
    <div
      className="velo absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
      onClick={chiudi}
    >
      <div
        className="pannello w-full max-w-sm space-y-4 rounded-2xl border border-bordo bg-fondo-2 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Due titoli interi e non uno con la parola scambiata in fondo:
            «vocale» e «di testo» da soli non sono traducibili, perche' in
            un'altra lingua l'aggettivo puo' cadere prima del sostantivo. */}
        <h2 className="font-semibold">
          {tipo === 'voce' ? t('New voice channel') : t('New text channel')}
        </h2>

        <Campo etichetta={t('Name')}>
          <input
            className={classiInput}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void conferma()}
            placeholder={tipo === 'voce' ? t('Workshop') : t('general')}
            autoFocus
          />
        </Campo>

        <DurataCanale
          valore={durata}
          personalizzata={personalizzata}
          cambia={setDurata}
          cambiaPersonalizzata={setPersonalizzata}
        />

        {tipo === 'voce' && (
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 accent-vivo"
              checked={palco}
              onChange={(e) => setPalco(e.target.checked)}
            />
            <span>
              {t('Stage channel')}
              <span className="mt-0.5 block text-xs text-testo-3">
                {t('Only admins broadcast, everyone else watches and writes.')}
              </span>
            </span>
          </label>
        )}

        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 accent-vivo"
            checked={privato}
            onChange={(e) => setPrivato(e.target.checked)}
          />
          <span>
            {t('Private')}
            <span className="mt-0.5 block text-xs text-testo-3">
              {t('Only the people you invite see it: for everyone else this channel does not exist, neither in the list nor when searching the messages. Whoever administers the space sees it anyway.'
              )}
            </span>
          </span>
        </label>

        <div className="flex gap-2">
          <Bottone tono="vivo" disabled={inCorso || !nome.trim()} onClick={() => void conferma()}>
            {t('Create')}
          </Bottone>
          <Bottone tono="fantasma" onClick={chiudi}>
            {t('Cancel')}
          </Bottone>
        </div>
      </div>
    </div>
  )
}

/**
 * Rinomina un canale, gli mette un'icona, gli cambia argomento.
 *
 * Inline sotto alla riga e non in una finestra sopra a tutto: si sta
 * modificando una voce di un elenco, e vedere le altre intorno mentre si
 * sceglie il nome e' cio' che impedisce di chiamarne due allo stesso modo.
 */
function ModuloModifica({
  canale,
  salva,
  annulla
}: {
  canale: Canale
  salva: (m: { nome: string; icona: string; argomento: string; durataMinuti?: number | null }) => Promise<void>
  annulla: () => void
}): React.JSX.Element {
  const [nome, setNome] = useState(canale.nome)
  const { t } = usaT()
  const [icona, setIcona] = useState(canale.icona ?? '')
  const [argomento, setArgomento] = useState(canale.argomento)
  const [durata, setDurata] = useState('invariata')
  const [personalizzata, setPersonalizzata] = useState('60')
  const [errore, setErrore] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const invia = async (): Promise<void> => {
    const pulito = nome.trim()
    if (!pulito) {
      setErrore(t('The name cannot be left empty.'))
      return
    }
    setSalvando(true)
    setErrore(null)
    try {
      const durataMinuti =
        durata === 'invariata' ? undefined : durata === 'custom' ? Number(personalizzata) : Number(durata)
      await salva({ nome: pulito, icona: icona.trim(), argomento, durataMinuti })
    } catch (e) {
      setErrore((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <div className="mt-1 mb-2 ml-6 space-y-2 rounded-lg border border-bordo bg-fondo-2 p-2">
      <div className="flex gap-1.5">
        {/* Il campo dell'icona e' largo quanto un'emoji: cosi' si capisce da
            solo che li' non ci va una parola. */}
        <input
          value={icona}
          onChange={(e) => setIcona(e.target.value)}
          placeholder="🎮"
          maxLength={4}
          aria-label={t('Icon')}
          className="w-10 shrink-0 rounded-md border border-bordo bg-fondo px-1 py-1 text-center text-sm"
        />
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void invia()
            if (e.key === 'Escape') annulla()
          }}
          maxLength={40}
          aria-label={t('Channel name')}
          autoFocus
          className="min-w-0 flex-1 rounded-md border border-bordo bg-fondo px-2 py-1 text-sm"
        />
      </div>

      <input
        value={argomento}
        onChange={(e) => setArgomento(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void invia()
          if (e.key === 'Escape') annulla()
        }}
        placeholder={t('Topic (optional)')}
        maxLength={200}
        aria-label={t('Topic')}
        className="w-full rounded-md border border-bordo bg-fondo px-2 py-1 text-xs"
      />

      <DurataCanale
        valore={durata}
        personalizzata={personalizzata}
        cambia={setDurata}
        cambiaPersonalizzata={setPersonalizzata}
        consentiInvariata
      />

      {errore && <p className="text-xs text-male">{t(errore)}</p>}

      <div className="flex gap-1.5">
        <button
          onClick={() => void invia()}
          disabled={salvando}
          className="rounded-md bg-vivo px-2 py-1 text-xs font-medium text-fondo disabled:opacity-50"
        >
          {salvando ? t('Saving…') : t('Save')}
        </button>
        <button onClick={annulla} className="rounded-md px-2 py-1 text-xs text-testo-3 hover:text-testo">
          {t('Cancel')}
        </button>
      </div>
    </div>
  )
}

function DurataCanale({
  valore,
  personalizzata,
  cambia,
  cambiaPersonalizzata,
  consentiInvariata = false
}: {
  valore: string
  personalizzata: string
  cambia: (valore: string) => void
  cambiaPersonalizzata: (valore: string) => void
  consentiInvariata?: boolean
}): React.JSX.Element {
  const { t } = usaT()
  return (
    <Campo etichetta={t('Duration')}>
      <div className="flex gap-2">
        <Tendina className={classiInput} valore={valore} cambia={(v) => cambia(v)}>
          {consentiInvariata && <option value="invariata">{t('Leave unchanged')}</option>}
          <option value="0">{t('Permanent')}</option>
          <option value="30">{t('30 minutes')}</option>
          <option value="60">{t('1 hour')}</option>
          <option value="180">{t('3 hours')}</option>
          <option value="360">{t('6 hours')}</option>
          <option value="720">{t('12 hours')}</option>
          <option value="1440">{t('24 hours')}</option>
          <option value="custom">{t('Custom')}</option>
        </Tendina>
        {valore === 'custom' && (
          <input
            className={`${classiInput} w-28`}
            type="number"
            min={1}
            max={2880}
            value={personalizzata}
            onChange={(e) => cambiaPersonalizzata(e.target.value)}
            aria-label={t('Custom duration in minutes')}
          />
        )}
      </div>
      {valore === 'custom' && (
        <span className="mt-1 block text-xs text-testo-3">{t('From 1 minute to 48 hours.')}</span>
      )}
    </Campo>
  )
}

/**
 * Da quando e' entrato il primo, in verde.
 *
 * L'ora d'ingresso di ognuno la mette la SFU e arriva gia' dentro alle
 * presenze: il piu' piccolo di quei numeri e' l'inizio della conversazione. Non
 * c'e' niente da salvare da nessuna parte - quando l'ultimo esce, quei numeri
 * escono con lui, e chi entra dopo trova solo il proprio. Il cronometro si
 * azzera da solo perche' non resta piu' niente da cui contare.
 *
 * Batte ogni secondo perche' sotto il minuto e' li' che si vede muovere; dopo
 * un'ora la cifra cambia lo stesso una volta al minuto, e nessuno guarda i
 * secondi di una riunione lunga - ma un cronometro fermo per cinquantanove
 * secondi appena entrati sembra rotto.
 */
function TempoNelCanale({ presenti }: { presenti: Presente[] }): React.JSX.Element | null {
  const da = presenti.reduce<number | null>(
    (primo, p) =>
      typeof p.entrato === 'number' && p.entrato > 0 && (primo === null || p.entrato < primo)
        ? p.entrato
        : primo,
    null
  )

  const [adesso, setAdesso] = useState(() => Date.now())
  const { t } = usaT()

  useEffect(() => {
    if (da === null) return
    setAdesso(Date.now())
    const passo = window.setInterval(() => setAdesso(Date.now()), 1000)
    return () => window.clearInterval(passo)
  }, [da])

  if (da === null) return null

  return (
    <Numero misura={10} tono="ok" className="shrink-0" title={t('Since the first person came in. It resets when the channel empties out.')}>
      {scriviTempoInsieme(Math.max(0, Math.floor((adesso - da) / 1000)))}
    </Numero>
  )
}

function ScadenzaCanale({ restanoMs }: { restanoMs: number }): React.JSX.Element {
  const { t } = usaT()
  const [restano, setRestano] = useState(restanoMs)

  useEffect(() => {
    const partenza = performance.now()
    const aggiorna = (): void => setRestano(Math.max(0, restanoMs - (performance.now() - partenza)))
    aggiorna()
    const timer = window.setInterval(aggiorna, 30_000)
    return () => window.clearInterval(timer)
  }, [restanoMs])

  const minuti = Math.ceil(restano / 60_000)
  const testo =
    minuti < 60
      ? t('{quanti}m', { quanti: minuti })
      : minuti < 1440
        ? t('{quanti}h', { quanti: Math.ceil(minuti / 60) })
        : t('{quanti}d', { quanti: Math.ceil(minuti / 1440) })
  return (
    <Numero misura={10} tono="attenzione" className="shrink-0" title={t('Expires in {quando}', { quando: testo })}>
      {testo}
    </Numero>
  )
}
