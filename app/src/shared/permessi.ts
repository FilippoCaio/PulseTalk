/**
 * I permessi, con le parole che si vedono.
 *
 * Le chiavi sono le stesse del server (server/src/permessi/catalogo.mjs) e sono
 * in inglese perche' sono nomi macchina: viaggiano dentro al JSON salvato sul
 * disco, e cambiarli vorrebbe dire riscrivere righe gia' scritte. Qui accanto
 * ci stanno le parole che le persone leggono, in inglese come ogni altra chiave
 * di traduzione: `frase()` le segna e basta, quindi chi le mostra le passa da
 * `t()`.
 *
 * Questo file NON decide niente. Serve a disegnare i pannelli e a nascondere i
 * pulsanti che non si possono premere; a dire di no e' il server, che rifa' lo
 * stesso calcolo su ogni richiesta. Un client modificato che si desse tutti i
 * permessi non otterrebbe altro che vedere pulsanti che rispondono 403.
 *
 * L'elenco puo' restare indietro rispetto al server, ed e' previsto: un
 * permesso sconosciuto si mostra con la sua chiave invece di sparire.
 */

import { frase } from './lingue'

export type Permesso = string

export interface GruppoPermessi {
  id: string
  nome: string
  /** Cosa raggruppa, in una riga, per chi apre il pannello la prima volta. */
  sotto: string
  permessi: { chiave: Permesso; nome: string; sotto: string }[]
}

export const GRUPPI_PERMESSI: GruppoPermessi[] = [
  {
    id: 'server',
    nome: frase('Server'),
    sotto: frase('Who is in charge, and how far.'),
    permessi: [
      {
        chiave: 'manageServer',
        nome: frase('Administer the server'),
        sotto: frase('Grants everything else. It is the one permission that is hard to take back.')
      },
      {
        chiave: 'manageServerSettings',
        nome: frase('Edit the settings'),
        sotto: frase('Name, icon, description, rules and preferences.')
      },
      { chiave: 'manageRoles', nome: frase('Manage roles'), sotto: frase('Create roles and assign them.') },
      {
        chiave: 'managePermissions',
        nome: frase('Manage permissions'),
        sotto: frase('The exceptions on categories and channels.')
      },
      { chiave: 'manageMembers', nome: frase('Manage members'), sotto: frase('Add people to the space.') },
      { chiave: 'kickMembers', nome: frase('Kick members'), sotto: frase('They are put out, and can come back.') },
      { chiave: 'banMembers', nome: frase('Ban members'), sotto: frase('They are put out, and cannot come back.') },
      {
        chiave: 'createInvites',
        nome: frase('Create invites'),
        sotto: frase('Generate the codes that let other people in.')
      }
    ]
  },
  {
    id: 'struttura',
    nome: frase('Categories and channels'),
    sotto: frase('Who can change the shape of the column on the left.'),
    permessi: [
      { chiave: 'createCategories', nome: frase('Create categories'), sotto: '' },
      { chiave: 'editCategories', nome: frase('Edit categories'), sotto: frase('Rename and reorder.') },
      { chiave: 'deleteCategories', nome: frase('Delete categories'), sotto: frase('The channels inside stay.') },
      { chiave: 'createTextChannels', nome: frase('Create text channels'), sotto: '' },
      { chiave: 'editTextChannels', nome: frase('Edit text channels'), sotto: '' },
      { chiave: 'deleteTextChannels', nome: frase('Delete text channels'), sotto: '' },
      { chiave: 'createVoiceChannels', nome: frase('Create voice channels'), sotto: '' },
      { chiave: 'editVoiceChannels', nome: frase('Edit voice channels'), sotto: '' },
      { chiave: 'deleteVoiceChannels', nome: frase('Delete voice channels'), sotto: '' }
    ]
  },
  {
    id: 'testo',
    nome: frase('Text'),
    sotto: frase('They can be changed channel by channel.'),
    permessi: [
      {
        chiave: 'viewChannel',
        nome: frase('See the channel'),
        sotto: frase('Without it that channel does not exist: it is not listed, does not open, and no search finds it.')
      },
      { chiave: 'sendMessages', nome: frase('Send messages'), sotto: '' },
      {
        chiave: 'pinMessages',
        nome: frase('Pin messages'),
        sotto: frase('Keep the things that must stay within reach at the top of the channel.')
      }
    ]
  },
  {
    id: 'voce',
    nome: frase('Voice'),
    sotto: frase('These too can be changed channel by channel.'),
    permessi: [
      { chiave: 'connect', nome: frase('Join voice channels'), sotto: '' },
      { chiave: 'speak', nome: frase('Speak'), sotto: frase('Without it, you join and listen.') },
      { chiave: 'stream', nome: frase('Stream'), sotto: frase('Screen, camera, and the sessions to watch together.') },
      { chiave: 'muteMembers', nome: frase('Mute other people'), sotto: '' },
      { chiave: 'deafenMembers', nome: frase('Deafen other people'), sotto: '' },
      {
        chiave: 'manageVoiceMembers',
        nome: frase('Moderate voice'),
        sotto: frase('Remove from the room whoever is inside.')
      }
    ]
  },
  {
    id: 'eventi',
    nome: frase('Events'),
    sotto: frase('The calendar of the space.'),
    permessi: [
      { chiave: 'createEvents', nome: frase('Create events'), sotto: frase('And edit their own.') },
      { chiave: 'manageEvents', nome: frase('Manage events'), sotto: frase('Including the ones made by others.') }
    ]
  }
]

/** L'elenco piatto, nell'ordine del catalogo. */
export const PERMESSI: Permesso[] = GRUPPI_PERMESSI.flatMap((g) => g.permessi.map((p) => p.chiave))

/** Quelli che ha senso cambiare dentro a una categoria o a un canale. */
export const PERMESSI_DI_CANALE: Permesso[] = [
  'viewChannel',
  'sendMessages',
  'pinMessages',
  'connect',
  'speak',
  'stream',
  'muteMembers',
  'deafenMembers',
  'manageVoiceMembers',
  'createEvents',
  'createInvites'
]

const PER_CHIAVE = new Map(
  GRUPPI_PERMESSI.flatMap((g) => g.permessi).map((p) => [p.chiave, p])
)

/** Il nome di un permesso, da passare a `t()`. Uno sconosciuto torna com'e' scritto. */
export function nomePermesso(chiave: Permesso): string {
  return PER_CHIAVE.get(chiave)?.nome ?? chiave
}

export function sottoPermesso(chiave: Permesso): string {
  return PER_CHIAVE.get(chiave)?.sotto ?? ''
}

/**
 * Ho questo permesso, qui?
 *
 * Una funzione e non un `array.includes` sparso ovunque, per un motivo che si
 * vede solo dopo: la domanda ricorre in venti componenti, e il giorno in cui
 * arriva un caso particolare — un permesso che ne implica un altro, una
 * modalita' di sola lettura — si cambia qui invece che in venti posti.
 */
export function puo(permessi: readonly Permesso[] | undefined, chiave: Permesso): boolean {
  return !!permessi?.includes(chiave)
}

/** Almeno uno dei permessi indicati: serve a decidere se un menu ha voci. */
export function puoQualcosa(
  permessi: readonly Permesso[] | undefined,
  chiavi: readonly Permesso[]
): boolean {
  return chiavi.some((c) => puo(permessi, c))
}

/** I permessi che aprono una qualunque sezione delle impostazioni del server. */
export const PERMESSI_DI_GESTIONE: Permesso[] = [
  'manageServer',
  'manageServerSettings',
  'manageRoles',
  'managePermissions',
  'manageMembers',
  'kickMembers',
  'banMembers',
  'createCategories',
  'editCategories',
  'deleteCategories',
  'createTextChannels',
  'editTextChannels',
  'deleteTextChannels',
  'createVoiceChannels',
  'editVoiceChannels',
  'deleteVoiceChannels',
  'manageEvents'
]
