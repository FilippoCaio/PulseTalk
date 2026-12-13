import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Impostazioni } from '@shared/tipi'
import { MIXER_ASSENTE, type StatoPulseMixer, type TimbroMixer } from '@shared/pulseMixer'
import { ponte } from '../ponte'
import { creaFiloMuto, sovrapponi, type Chiamata, type Sovrapposte } from './filoMixer'
import { usaDispositivi } from './usaDispositivi'
import { impostaTimbroMicrofono } from './microfono'

/**
 * Lo stato del mixer, uno per tutta la finestra.
 *
 * Fuori da React perche' lo leggono in cinque, e due sono tendine che si
 * aprono e si chiudono: con uno stato a testa ognuna comincerebbe dal mixer
 * assente, e per un istante mostrerebbe i valori salvati al posto di quelli
 * veri.
 */
let stato = MIXER_ASSENTE
const ascoltatori = new Set<() => void>()

function aggiornaStato(nuovo: StatoPulseMixer): void {
  stato = nuovo
  for (const avvisa of ascoltatori) avvisa()
}

if (ponte.pulseMixer) {
  ponte.pulseMixer.ascolta(aggiornaStato)
  void ponte.pulseMixer.stato().then(aggiornaStato)
}

function iscriviti(avvisa: () => void): () => void {
  ascoltatori.add(avvisa)
  return () => {
    ascoltatori.delete(avvisa)
  }
}

/** Vero se in questo istante Pulse Mixer vuole il microfono chiuso. */
export function mutoDalMixer(): boolean {
  return stato.collegato && stato.muto === true
}

/** Pulse Mixer, dal vivo. Sempre assente nel browser e su Android. */
export function usaPulseMixer(): StatoPulseMixer {
  return useSyncExternalStore(iscriviti, () => stato)
}

/**
 * Le impostazioni che valgono adesso, e quali di loro le decide il mixer.
 *
 * **Non vanno mai passate a `salva`**, ne' a chi salva per conto suo come
 * `usaRiallineaDispositivi`: scritte su disco, le scelte fatte qui sarebbero
 * perse e alla chiusura del mixer non ci sarebbe niente a cui tornare.
 */
export function usaSovrapposte(impostazioni: Impostazioni): Sovrapposte
export function usaSovrapposte(impostazioni: Impostazioni | null): Sovrapposte | null
export function usaSovrapposte(impostazioni: Impostazioni | null): Sovrapposte | null {
  const mixer = usaPulseMixer()
  const { tutti } = usaDispositivi({ nomi: false })
  return useMemo(
    () => (impostazioni ? sovrapponi(impostazioni, mixer, tutti) : null),
    [impostazioni, mixer, tutti]
  )
}

/**
 * Porta nella catena del microfono il timbro scelto nel mixer.
 *
 * Non passa dalle impostazioni come il resto: PulseTalk non ha niente di suo
 * da rimettere al suo posto quando il mixer si chiude.
 */
export function usaTimbroDelMixer(timbro: TimbroMixer | null): void {
  useEffect(() => impostaTimbroMicrofono(timbro), [timbro])
}

/** Il muto nei due versi, e il racconto della chiamata al mixer. */
export function usaMutoDelMixer(
  chiamata: Chiamata & { impostaMicrofono: (acceso: boolean) => Promise<void> }
): void {
  const mixer = usaPulseMixer()
  const azione = useRef(chiamata.impostaMicrofono)
  azione.current = chiamata.impostaMicrofono

  // Un comando finito fa un disegno in piu': e' li' che la chiamata si rilegge
  // com'e' dopo, e che quel comando si puo' dichiarare applicato.
  const [giro, setGiro] = useState(0)
  const [filo] = useState(() =>
    creaFiloMuto({
      impostaMicrofono: (acceso) => azione.current(acceso),
      manda: (mio) => ponte.pulseMixer?.manda(mio),
      finito: () => setGiro((n) => n + 1)
    })
  )

  const { inChiamata, muto, sordina, parla, condivideAudioDiSistema, premiPerParlare } = chiamata
  useEffect(() => {
    filo.aggiorna(mixer, {
      inChiamata,
      muto,
      sordina,
      parla,
      condivideAudioDiSistema,
      premiPerParlare
    })
  }, [
    filo,
    giro,
    mixer,
    inChiamata,
    muto,
    sordina,
    parla,
    condivideAudioDiSistema,
    premiPerParlare
  ])
}
