import { useMemo } from 'react'
import type { Canale, Chiamata, Conversazione, Utente } from '@shared/tipi'
import type { Api } from '../lib/api'
import type { usaChat } from '../lib/usaChat'
import Chat from '../chat/Chat'
import { BottoneIcona } from '../ui'
import { Telefono, TelefonoGiu } from '../icone'
import { usaT } from '../lib/usaLingua'

/**
 * Una conversazione a due.
 *
 * Sotto e' un canale come tutti gli altri — stessa chat, stessi allegati,
 * stesse reazioni, stessa ricerca dei non letti — e questo componente
 * aggiunge le due cose che un canale non ha: una faccia in cima e un pulsante
 * per telefonare.
 *
 * La chat vera e' `Chat`, con l'intestazione sostituita. Un secondo componente
 * di chat identico tranne che nella prima riga sarebbe stato quattrocento
 * righe da tenere allineate a ogni correzione.
 */
export default function Diretto({
  api,
  conversazione,
  chat,
  io,
  profili,
  chiamata,
  chiamando,
  telefona,
  riaggancia,
  mostraAnteprimeLink = true
}: {
  api: Api
  conversazione: Conversazione
  chat: ReturnType<typeof usaChat>
  io: Utente
  profili: Map<number, { nome: string; avatar: string | null }>
  /** La chiamata in corso su QUESTA conversazione, se c'e'. */
  chiamata: Chiamata | null
  /** Vero mentre si sta chiedendo la linea: il pulsante non si preme due volte. */
  chiamando: boolean
  telefona: () => void
  riaggancia: () => void
  mostraAnteprimeLink?: boolean
}): React.JSX.Element {
  const { t } = usaT()
  // Un canale finto per la chat: quello vero e' un canale privato dentro allo
  // spazio di sistema, e i suoi campi — categoria, argomento, presenti — non
  // vogliono dire niente qui. Cio' che serve alla chat e' l'id.
  //
  // Tenuto fermo fra un render e l'altro: `conversazione` arriva da un elenco
  // che si rilegge a ogni evento del server, e un oggetto nuovo ogni volta
  // farebbe ripartire tutto cio' che sta a valle e guarda l'identita'.
  const canale: Canale = useMemo(
    () => ({
      id: conversazione.canale,
      chiave: `dm-${conversazione.id}`,
      nome: conversazione.con.nome,
      icona: null,
      tipo: 'testo',
      argomento: '',
      categoria: null,
      posizione: 0,
      soloAscolto: false,
      privato: true,
      creato: 0,
      creatoDa: null,
      scade: null,
      restanoMs: null,
      nonLetti: conversazione.nonLetti,
      presenti: []
    }),
    [conversazione.canale, conversazione.id, conversazione.con.nome, conversazione.nonLetti]
  )

  const inCorso = chiamata?.stato === 'in corso' || chiamata?.stato === 'squilla'

  return (
    <Chat
      api={api}
      canale={canale}
      chat={chat}
      io={io}
      profili={profili}
      nomeVisibile={t('the conversation with {nome}', { nome: conversazione.con.nome })}
      // In una conversazione a due non c'e' nessuno che curi niente per conto
      // di altri: nessun ruolo, nessun permesso da chiedere. Fissano tutt'e
      // due, come sul server.
      puoFissare
      accantoAllaLinguetta
      mostraAnteprimeLink={mostraAnteprimeLink}
      intestazione={
        /* Solo il pulsante per chiamare, appoggiato a destra.

           Qui c'erano avatar, nome e nome utente, e sotto una riga divisoria.
           Dicevano una terza volta cio' che si legge gia' nella colonna a
           sinistra — la conversazione selezionata, con quella faccia e quel
           nome — e si prendevano una striscia in cima ai messaggi, che sono
           l'unica cosa di questa schermata che non sta scritta altrove.

           Il bordo se n'e' andato con loro: senza due cose da separare, una
           linea divisoria separa il vuoto dal contenuto. */
        <header className="flex items-center justify-end px-5 pt-2 pb-0">
          {inCorso ? (
            <BottoneIcona
              tono="male"
              title={chiamata?.stato === 'squilla' ? t('Cancel the call') : t('Hang up again')}
              onClick={riaggancia}
            >
              <TelefonoGiu className="h-4 w-4" />
            </BottoneIcona>
          ) : (
            <BottoneIcona
              tono="fantasma"
              title={t('Call {nome}', { nome: conversazione.con.nome })}
              disabled={chiamando}
              onClick={telefona}
            >
              <Telefono className="h-4 w-4" />
            </BottoneIcona>
          )}
        </header>
      }
    />
  )
}
