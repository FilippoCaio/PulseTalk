import { useEffect, useRef, useState } from 'react'
import { avviaProva, type ComeLaChiamata, type Prova } from './provaMicrofono'
import { catenaViva, livelloMicrofono, microfonoPassa, suCambioCatena } from './microfono'

/**
 * Il livello del microfono, da qualunque parte arrivi.
 *
 * Due sorgenti e una regola sola: **mai due catture dello stesso dispositivo**.
 *
 *   in chiamata   il microfono e' gia' aperto e la sua catena ha gia' un
 *                 analizzatore prima del guadagno. Si legge quello. Aprire un
 *                 secondo getUserMedia sullo stesso dispositivo, su Windows,
 *                 non e' solo spreco: certe schede lo consegnano con impostazioni
 *                 diverse, e il misuratore mostrerebbe un livello che non e'
 *                 quello che sta uscendo davvero.
 *
 *   fuori         non c'e' nessuna catena, quindi se ne apre una di prova. E'
 *                 il caso di chi regola la soglia prima di entrare da qualche
 *                 parte, che e' poi il momento in cui uno la regola.
 *
 * Il valore NON passa da uno stato React. Chi disegna riceve un `attacca` da
 * mettere sulla barra e la muove scrivendo `style.width` a ogni fotogramma:
 * sessanta `setState` al secondo per un rettangolo che si allunga farebbero
 * ridisegnare l'intero pannello delle impostazioni sessanta volte al secondo,
 * cursori compresi.
 */
export interface Misuratore {
  /** Il livello adesso, da 0 a 1. Da leggere dentro a un requestAnimationFrame. */
  livello(): number
  /** Se il cancello dell'automute sta lasciando passare la voce. */
  passa(): boolean
  /** Vero quando si sta usando il microfono della chiamata invece di uno nuovo. */
  daChiamata: boolean
  /**
   * Il ritorno in cuffia, solo sul microfono di prova.
   *
   * Sta qui e non in una seconda prova accanto, ed e' la stessa regola di
   * sopra: prima il pannello apriva un getUserMedia per la barra e un altro per
   * il ritorno, due catture dello stesso dispositivo con due elaborazioni
   * che non erano dette essere uguali.
   */
  sentiti?(acceso: boolean): void
  chiudi(): Promise<void>
}

/**
 * Quanto il cancello resta aperto dopo l'ultima sillaba sopra soglia.
 *
 * Lo stesso valore della catena vera (microfono.ts): il misuratore deve mostrare
 * la stessa cosa che succede, non una sua approssimazione piu' nervosa.
 */
const CODA_MS = 350

/**
 * Come aprire il microfono di prova, e con che manopola leggerlo.
 *
 * `guadagno` e' una funzione per la stessa ragione della soglia: si muove a
 * pannello aperto, e non deve riaprire il dispositivo.
 */
export interface ComeMisurare extends Omit<ComeLaChiamata, 'soglia'> {
  guadagno: () => number
}

export async function apriMisuratore(
  dispositivoId: string | null,
  dispositivoNome: string | null,
  soglia: () => number,
  come?: ComeMisurare
): Promise<Misuratore> {
  if (catenaViva()) {
    return {
      livello: livelloMicrofono,
      passa: microfonoPassa,
      daChiamata: true,
      // Non si chiude niente: quella catena e' della chiamata, e spegnerla
      // qui vorrebbe dire zittire chi sta parlando per aver chiuso un pannello.
      async chiudi() {}
    }
  }

  // Con la stessa elaborazione della chiamata, RNNoise compreso: la soglia si
  // tara qui, e deve valere di la'. Senza `come` resta la prova grezza di
  // prima, per chi la chiede apposta.
  const prova: Prova = come
    ? await avviaProva(dispositivoId, dispositivoNome, {
        modo: come.modo,
        eco: come.eco,
        rumore: come.rumore,
        soglia: soglia(),
        canale: come.canale
      })
    : await avviaProva(dispositivoId, dispositivoNome)
  let apertoFino = 0

  return {
    livello() {
      // Per la manopola, come `livelloMicrofono`: la soglia e il misuratore
      // vivono sulla scala di cio' che esce, non di cio' che entra. Senza,
      // con il volume d'entrata al cinquanta per cento la barra fuori dalla
      // chiamata mostrava il doppio di quello che poi passava il cancello.
      const valore = Math.min(1, prova.livello() * (come ? come.guadagno() : 1))
      if (valore >= soglia() && soglia() > 0) apertoFino = performance.now() + CODA_MS
      return valore
    },
    passa() {
      return soglia() <= 0 || performance.now() < apertoFino
    },
    daChiamata: false,
    sentiti: (acceso) => prova.sentiti(acceso),
    chiudi: () => prova.chiudi()
  }
}

/**
 * Il misuratore acceso finche' serve, con il ritorno in cuffia.
 *
 * `attivo` decide se sta aperto. Il ritorno ("sentiti") esiste solo sulla
 * catena di prova: durante una chiamata mandarsi il proprio microfono in cuffia
 * significherebbe sentirsi due volte, una dalla catena e una dal ritorno della
 * stanza.
 */
export function usaMisuratore(
  attivo: boolean,
  dispositivoId: string | null,
  dispositivoNome: string | null,
  soglia: number,
  /** Come la chiamata: modo, eco, rumore e manopola. Senza, la prova grezza. */
  come?: { modo: ComeMisurare['modo']; eco: ComeMisurare['eco']; rumore: ComeMisurare['rumore']; canale?: ComeMisurare['canale']; guadagno: number },
  /**
   * Se c'e' una chiamata aperta. Cambiando, il misuratore si riapre: una
   * prova rimasta accesa mentre parte una chiamata e' la seconda cattura
   * dello stesso dispositivo, proprio quella che qui sopra non deve esserci.
   */
  inChiamata = false
): {
  misuratore: Misuratore | null
  errore: string | null
} {
  const [misuratore, setMisuratore] = useState<Misuratore | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  // La soglia cambia mentre il misuratore e' aperto: si legge da un ref, cosi'
  // spostare il cursore non richiude e riapre il microfono a ogni pixel.
  const sogliaRef = useRef(soglia)
  sogliaRef.current = soglia
  const guadagnoRef = useRef(come?.guadagno ?? 1)
  guadagnoRef.current = come?.guadagno ?? 1
  const modo = come?.modo
  const eco = come?.eco
  const rumore = come?.rumore
  const canale = come?.canale
  // Accendere o spegnere l'automute cambia il guadagno automatico, che si
  // decide aprendo: quello si', riapre. Muovere la soglia no.
  const cancelloAcceso = soglia > 0

  // La catena della chiamata nasce un istante dopo che la chiamata risulta
  // aperta — il microfono si apre a collegamento fatto — e muore un istante
  // dopo che e' chiusa. Riaprire solo su `inChiamata` cadrebbe quasi sempre
  // nel momento sbagliato: si ritroverebbe senza catena, e riaprirebbe la
  // prova. Allora si guarda anche lei, e si riapre quando il misuratore
  // aperto non e' piu' del tipo giusto.
  const [giro, setGiro] = useState(0)
  const daChiamataRef = useRef<boolean | null>(null)
  useEffect(() => {
    if (!attivo) return
    return suCambioCatena(() => {
      const aperto = daChiamataRef.current
      if (aperto !== null && aperto !== catenaViva()) setGiro((g) => g + 1)
    })
  }, [attivo])

  useEffect(() => {
    if (!attivo) return

    let vivo = true
    let aperto: Misuratore | null = null

    const scelta: ComeMisurare | undefined =
      modo && eco && rumore ? { modo, eco, rumore, canale, guadagno: () => guadagnoRef.current } : undefined
    void apriMisuratore(dispositivoId, dispositivoNome, () => sogliaRef.current, scelta)
      .then((nuovo) => {
        aperto = nuovo
        // Chiuso mentre si apriva: si spegne subito, o resterebbe acceso il
        // microfono di un pannello che non c'e' piu'.
        if (!vivo) return void nuovo.chiudi()
        daChiamataRef.current = nuovo.daChiamata
        setMisuratore(nuovo)
        setErrore(null)
      })
      .catch((e) => {
        if (vivo) setErrore((e as Error).message)
      })

    return () => {
      vivo = false
      daChiamataRef.current = null
      setMisuratore(null)
      void aperto?.chiudi()
    }
  }, [attivo, dispositivoId, dispositivoNome, modo, eco, rumore, canale, cancelloAcceso, inChiamata, giro])

  return { misuratore, errore }
}
