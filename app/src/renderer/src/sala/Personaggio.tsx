import { useEffect, useId, useRef, useState } from 'react'
import type { AtlanteBocca } from '@shared/tipi'
import { cellaDi, dovEla } from '../lib/atlante'
import { coloreDi } from '../lib/avatar'
import { versoDi, type Verso } from '../lib/sguardo'
import {
  BOCCA_ALTA_MAX,
  BOCCA_LARGA_MAX,
  BOCCA_ZITTA,
  type Bocca
} from '../lib/bocche'

/**
 * Il personaggio che apre la bocca quando parli.
 *
 * ## Perche' e' disegnato qui invece di essere un'immagine
 *
 * Stessa ragione delle icone (vedi `icone.tsx`), piu' due che valgono solo per
 * questo. Il colore cambia da persona a persona, e cambiare il colore di un
 * disegno e' un attributo in SVG e un problema in un PNG. E la bocca deve
 * **respirare** invece di saltare fra quattro fotogrammi: dentro a un path e'
 * un numero che scorre, con delle immagini sarebbero quattro file da caricare
 * per ottenere di peggio.
 *
 * In piu' il riquadro va dal francobollo nella striscia al tutto schermo, e un
 * `viewBox` copre tutte e due le misure senza che nessuno faccia conti.
 *
 * ## Niente passa dalla rete
 *
 * Il livello della voce lo misura gia' ogni client per conto suo, sull'audio
 * decodificato che ha in mano (vedi `lib/vociAttive.ts`): la bocca si muove
 * sulla voce che stai davvero sentendo, non su un numero che ha viaggiato per
 * conto suo e arriva mezzo secondo dopo. Lo sguardo, uguale: la griglia la
 * dispone il client, quindi la direzione si calcola dove si disegna (vedi
 * `lib/sguardo.ts`).
 *
 * Quindi: nessuna traccia video in piu', nessuna banda, niente da chiedere al
 * server. E' lo stesso trucco dei robottini di R.E.P.O.
 *
 * ## Perche' non passa nemmeno da React
 *
 * Bocca, occhi e tremori si muovono a sessanta fotogrammi al secondo. Con uno
 * stato, venti persone in stanza vorrebbero dire milleduecento ridisegni al
 * secondo della sala per muovere qualche ellisse. Qui il disegno nasce una
 * volta e poi si scrivono gli attributi a mano dentro a un
 * `requestAnimationFrame` — la stessa scelta del misuratore del microfono
 * nelle impostazioni.
 *
 * I pezzi si ritrovano per classe e non con un `ref` ciascuno: sono otto, e
 * otto `useRef` in cima alla funzione sarebbero otto righe che dicono soltanto
 * «questo elemento esiste».
 */

/**
 * Il modello della bocca: la forma la fa il suono, il volume la ingrandisce.
 *
 * ## Cos'era, e perche' non poteva reggere
 *
 * Il volume portava la bocca **dalla riga chiusa fino alla lettera**: a voce
 * piena la «i» era una «i», a mezza voce era mezza strada fra una «i» e una
 * riga, e sussurrando era una riga. Cioe' l'espressione esisteva solo a
 * volume alto, ed era la stessa cosa che dire che a bassa voce la faccia non
 * dice niente.
 *
 * C'era anche un cerotto — la larghezza correva tre volte piu' in fretta
 * dell'altezza, per far arrivare almeno le labbra in posizione — e quel
 * cerotto era la prova: due assi che dovevano viaggiare insieme e uno dei due
 * arrivava tardi, quindi ogni bocca a mezza voce aveva le proporzioni
 * sbagliate. Non un po' piccola: sbagliata, cioe' un'altra lettera.
 *
 * ## Cos'e' adesso
 *
 * Due cose separate, e si moltiplicano.
 *
 *   la **forma**     due ratei, larghezza e altezza, fra zero e uno. Li decide
 *                    il suono e stanno nella tabella (`lib/bocche.ts`). La «i»
 *                    e' 0,95 × 0,10, una fessura tirata; la «u» 0,22 × 0,55,
 *                    la stessa bocca in piedi.
 *   l'**enfasi**     un numero solo, che viene dal volume e moltiplica tutti e
 *                    due i ratei — e anche gli occhi.
 *
 * Le proporzioni quindi non dipendono dal volume: una «i» sussurrata e una
 * gridata sono la stessa bocca in due misure. E' come funziona una faccia
 * vera — sussurrando non si dice «i» con la bocca a «o» — ed e' anche cio' che
 * rende leggibile chi parla piano, che e' la maggioranza delle persone in una
 * chiamata.
 *
 * `RX_CHIUSA` e `RY_CHIUSA` non fanno piu' parte del conto: sono i valori
 * scritti nell'SVG, cioe' la bocca disegnata nel primo fotogramma prima che il
 * ciclo la riscriva. Restano perche' un personaggio senza voce dietro — una
 * miniatura, un'anteprima — non deve nascere con la bocca a zero.
 */
const RX_CHIUSA = 15
const RY_CHIUSA = 2.5

/**
 * Dove sta la bocca chiusa, e di quanto scende aprendosi.
 *
 * I numeri escono da un vincolo, non dal gusto: il viso e' un'ellisse a
 * `cy 88` con `ry 46`, quindi il mento cade a 134, e sotto c'e' il collo, che
 * e' color pelle. Una bocca che sfonda quel bordo non finisce nel vuoto —
 * finisce *addosso al collo*, e si vede benissimo.
 *
 * Il conto da rispettare e' `BOCCA_Y + alta * BOCCA_SCENDE + alta <= 134`, con
 * un margine per il tremore, che sposta fino a `TREMORE_MAX` in ogni
 * direzione.
 *
 * E c'e' un secondo vincolo, in cima: sopra ci sono gli occhi. Il bordo basso
 * di un occhio col suo contorno arriva a 98,5 — e non piu' in giu', perche' gli
 * occhi si spalancano **verso l'alto** apposta per lasciare qui sotto lo
 * spazio in cui la bocca cresce. Il tetto della bocca spalancata sta a 100,2:
 * un'unita' e mezza d'aria, che a schermo e' il filo di pelle fra la palpebra e
 * il labbro.
 *
 * Con questi numeri la bocca spalancata occupa da 100,2 a 132,2, e col tremore
 * al massimo tocca 136,2 — oltre il mento, ma li' sotto c'e' il collo, che e'
 * dello stesso colore. Un'unghia oltre il bordo per un istante non si vede;
 * quindici unita' addosso al collo si vedrebbero.
 */
const BOCCA_Y = 111

/**
 * Da che parte cresce la bocca aprendosi, e dipende dalla mandibola.
 *
 * Non e' una direzione sola. Una «a» si fa **calando la mandibola**: la bocca
 * si allunga verso il mento, e il labbro di sopra resta dov'e'. Una «u» no —
 * la mandibola sta quasi chiusa e le labbra si sporgono: il buchino si stira
 * **verso l'alto**, non verso il basso.
 *
 * Quindi il numero cambia segno. Negativo a mandibola chiusa (la bocca sale),
 * positivo a mandibola aperta (scende). Con un valore fisso e positivo la «u»
 * scendeva verso il mento come una «a», che e' proprio la smorfia che non
 * torna.
 *
 * I due estremi rispettano il mento e gli occhi come prima: spalancata sta fra
 * 99,8 e 131,8 — l'occhio col contorno arriva a 98,5 e il mento e' a 134 —
 * mentre socchiusa sta fra 105,8 e 113,8, tutta dentro.
 */
const BOCCA_SALE = -0.3
const BOCCA_SCENDE = 0.3

/**
 * Quanto sono aperti gli occhi stando zitti, e quanto si spalancano gridando.
 *
 * A riposo **non** sono spalancati, ed e' la differenza fra una faccia e una
 * faccia sorpresa: un occhio tondo aperto al massimo per tutta la sera legge
 * come stupore permanente, che addosso a chi sta ascoltando in silenzio non
 * vuol dire niente. Da fermi sono socchiusi, e si aprono con la voce.
 *
 * Si muove solo il raggio verticale: l'occhio non diventa **piu' piccolo**,
 * diventa **piu' chiuso**, che sono due cose diverse. Scalando anche `rx`
 * sarebbe sembrato un occhio che si allontana.
 *
 * ## Si aprono verso l'alto
 *
 * Il bordo **basso** resta dov'e' e a salire e' solo quello di sopra, che e'
 * come si spalanca un occhio vero — la palpebra che si alza, non la guancia
 * che scende. E risolve anche un vincolo: sotto agli occhi c'e' la bocca, che
 * si apre anche lei quando si alza la voce, e le due cose crescono nello
 * stesso istante. Crescendo in tutte e due le direzioni si sarebbero
 * incontrate a meta' guancia.
 *
 * Sopra invece c'e' posto: la frangia dei capelli scende fino a 58 circa, e un
 * occhio spalancato arriva a 64,5.
 *
 * ## E si aprono di scatto, non in proporzione
 *
 * L'apertura segue `voce` elevata a `OCCHIO_CURVA`, non `voce`. Dritta, a
 * parlare normale gli occhi erano gia' a meta' strada verso lo stupore, e
 * l'espressione «spalancato» finiva addosso a chi stava semplicemente
 * raccontando qualcosa. Con la curva restano socchiusi quasi fino in fondo e
 * si aprono di colpo negli ultimi due quinti — che e' esattamente quando si
 * sta gridando.
 *
 * ## Questi tre numeri adesso sono il ripiego
 *
 * Chi passa una `curvaOcchi` disegna quella forma invece di ereditarla, e la
 * formula qui sotto non gira nemmeno. Restano perche' un personaggio si
 * disegna anche dove non c'e' nessuna impostazione dietro — l'anteprima
 * dell'aspetto, per dirne una — e li' deve venire fuori la faccia di sempre,
 * non un occhio a zero.
 */
const OCCHIO_RIPOSO = 8.5
const OCCHIO_SPALANCATO = 16
const OCCHIO_CURVA = 2.5

/**
 * Dove sta il bordo basso dell'occhio: quello che non si muove mai.
 *
 * Ricavato e non scritto a mano: e' il centro a riposo piu' il raggio a
 * riposo. Cambiando `OCCHIO_RIPOSO` l'occhio resta appoggiato dov'era invece
 * di scivolare, e il disegno non ha bisogno di un secondo ritocco.
 */
const OCCHIO_CY = 88
const OCCHIO_FONDO = OCCHIO_CY + OCCHIO_RIPOSO

/** Quanto resta aperto un occhio nel punto piu' chiuso di un battito. */
const OCCHIO_BATTITO = 0.06

/**
 * Un battito di ciglia: quanto dura, e ogni quanto ne parte uno.
 *
 * L'intervallo e' a caso fra i due estremi e si ripesca a ogni battito. A
 * intervallo fisso due personaggi affiancati sbattono le palpebre insieme — e
 * due facce sincronizzate si leggono subito come un meccanismo, che e'
 * esattamente cio' che questo disegno non deve sembrare.
 *
 * Centosessanta millisecondi sono la durata di un battito vero. Piu' lungo
 * diventa un ammiccamento, che vuol dire un'altra cosa.
 */
const BATTITO_MS = 160
const BATTITO_MIN_MS = 2200
const BATTITO_MAX_MS = 6500

/**
 * Da dove in su la bocca si mette a tremare.
 *
 * Sopra questa soglia non si sta parlando: si sta gridando, o si sta ridendo
 * forte. Il tremore della bocca e' l'unica cosa in tutto il disegno che non
 * racconta *se* stai parlando ma *quanto*, ed e' per questo che comincia tardi
 * — se partisse a meta' scala sarebbe addosso a tutta la conversazione e non
 * direbbe piu' niente.
 *
 * La scala e' quella normalizzata di `vociAttive`, dove uno e' un valore
 * efficace di 0,25: qui siamo attorno a 0,18, che a un microfono normale
 * corrisponde a una voce alzata sul serio.
 */
const SOGLIA_TREMORE = 0.72

/** Di quanto arriva a saltare la bocca, al massimo, nella griglia del disegno. */
const TREMORE_MAX = 4

/**
 * E di quanto trema tutto il resto.
 *
 * Sono due tremori diversi e non uno piu' grande e uno piu' piccolo. Quello
 * della bocca ha una soglia: sotto non c'e', sopra c'e' tutto, e serve a dire
 * «questa persona sta gridando». Questo non ce l'ha e cresce con la voce dal
 * primo sussurro — non e' un avvertimento, e' il corpo che risponde a quello
 * che sta facendo.
 *
 * La bocca sta dentro al gruppo che si scuote, quindi a voce alta si muove di
 * tutti e due: una bocca su una testa che si scuote si scuote con la testa.
 *
 * ## Al quadrato, e non dritto
 *
 * Cresceva in proporzione alla voce, e a parlare normale era gia' a meta'
 * corsa: una faccia che vibra per tutta la conversazione, che non e' quello
 * che questo tremore vuole dire. Al quadrato il centro della scala si abbassa
 * — parlando dimezza — e il massimo resta dov'era, perche' uno al quadrato fa
 * sempre uno. Cioe' esattamente il ritocco che serviva: piu' calmo a parlare,
 * uguale a gridare.
 */
const TREMORE_CORPO = 1.5

/**
 * Legge la curva del tremore: da un volume, quanto spostamento.
 *
 * I punti sono equidistanti sulla scala del volume — cinque punti, quattro
 * intervalli da un quarto — e in mezzo si tira dritto. Non serve niente di
 * piu' morbido: e' una vibrazione fatta di numeri a caso, e la differenza fra
 * una spezzata e una curva dolce non la vede nessuno.
 *
 * Sopra il fondo scala resta l'ultimo punto: il volume di una voce non passa
 * mai uno, e i cursori del banco di prova che ci vanno oltre servono a vedere
 * la faccia, non a estrapolare una curva che nessuno ha disegnato.
 */
function leggiCurva(curva: number[], dove: number): number {
  if (curva.length < 2) return curva[0] ?? 0
  const ultimo = curva.length - 1
  const passo = 1 / ultimo
  if (dove <= 0) return curva[0]
  if (dove >= 1) return curva[ultimo]
  const quale = Math.min(ultimo - 1, Math.floor(dove / passo))
  const dentro = (dove - quale * passo) / passo
  return curva[quale] + (curva[quale + 1] - curva[quale]) * dentro
}

/**
 * Quanto vale l'enfasi a bocca chiusa, cioe' il pavimento del moltiplicatore.
 *
 * Non zero, ed e' il punto di tutto: a zero, a volume zero non ci sarebbe
 * faccia. La forma della lettera deve **esserci sempre**, e il volume la
 * ingrandisce da qui in su. Poco piu' di mezzo e' la misura in cui una «u»
 * sussurrata si legge ancora come una «u» senza che una faccia in ascolto
 * sembri gia' in procinto di parlare.
 */
const ENFASI_ZITTO = 0.55

/**
 * L'enfasi: da un volume, di quanto ingrandire la bocca.
 *
 * UN NUMERO SOLO PER TUTTI E DUE I RATEI, e li' sta il modello: moltiplicando
 * larghezza e altezza per lo stesso valore cambia la misura e mai la forma.
 * Un fattore per asse — che e' cio' che c'era, con la larghezza tre volte piu'
 * svelta — vuol dire una lettera diversa a ogni volume.
 *
 * La salita e' dritta e non ha una curva sua, apposta. La curva degli occhi
 * esiste perche' agli occhi serve **restare fermi** fino a che uno non grida;
 * alla bocca serve il contrario — a volume di conversazione deve gia' essere
 * quasi tutta li', perche' e' li' che si parla. Provata sulla curva degli
 * occhi, a mezza voce la bocca stava al sessanta per cento: leggibile per
 * modo di dire, e comunque piu' piccola di quella di prima proprio nel punto
 * in cui la gente parla.
 *
 * Oltre il fondo scala continua a salire col volume nudo: serve al banco di
 * prova, che arriva a uno e mezzo apposta per far vedere dove sta il muro. Il
 * muro poi lo mettono i limiti del disegno, non questo numero.
 */
function enfasiDa(voce: number): number {
  return (ENFASI_ZITTO + Math.min(1, voce) * (1 - ENFASI_ZITTO)) * Math.max(1, voce)
}

/**
 * Sotto questo spostamento il corpo sta fermo del tutto.
 *
 * Non e' una soglia come quella della bocca: e' il punto in cui il movimento
 * diventa cosi' piccolo da essere solo un attributo riscritto sessanta volte
 * al secondo per non far vedere niente. Si misura sullo spostamento e non
 * sulla voce, perche' e' lo spostamento la cosa che si vede o non si vede — e
 * col quadrato di mezzo i due numeri non sono piu' la stessa cosa.
 */
const CORPO_MINIMO_SPOSTAMENTO = 0.05

/**
 * Fin dove si puo' spingere un valore, oltre a quello che arriva da una voce.
 *
 * Dal microfono non esce mai piu' di uno — il rilevatore normalizza — ma il
 * banco di prova arriva a uno e mezzo apposta: serve a vedere **dove sta il
 * muro** prima di decidere quanto marcare le espressioni. Un cursore che si
 * ferma esattamente dove finisce la scala normale non risponde alla domanda
 * «e se fosse di piu'?».
 */

/**
 * La fascia di faccia in cui la bocca puo' stare, qualunque numero le arrivi.
 *
 * Sopra ci sono gli occhi — il contorno del piu' basso arriva a 98,5 — e sotto
 * c'e' il mento a 134, con il collo color pelle appena dietro. Fin qui i conti
 * tornavano perche' i valori non passavano mai uno; potendo arrivare a uno e
 * mezzo non tornano piu', e una bocca che sfonda il mento non e' un'espressione
 * forte, e' un disegno rotto.
 *
 * Quindi invece di limitare cio' che entra si limita cio' che esce: si spinge
 * finche' c'e' posto e li' si ferma. Chi guarda vede l'espressione crescere e
 * poi smettere di crescere, che e' l'informazione che serve per scegliere il
 * numero giusto.
 */
/**
 * Fin dove si puo' spingere il volume, oltre a quello che arriva da una voce.
 *
 * Dal microfono non esce mai piu' di uno; il banco di prova arriva a uno e
 * mezzo apposta, per vedere dove sta il muro prima di decidere quanto marcare
 * le espressioni.
 */
const MASSIMO = 1.5


const BOCCA_CIELO = 99.5
const BOCCA_SUOLO = 133

/** L'occhio non puo' salire oltre: sopra c'e' la frangia, che comincia a 58. */
const OCCHIO_MASSIMO = 18


/** Di quanto si avvicina ciascuna mano, dal punto in cui sta aperta. */
const MANO_CORSA = 8

/**
 * Quanto le mani restano in vista dopo l'ultimo colpo.
 *
 * Il numero che arriva da fuori e' **un colpo solo** — sale e torna a zero in
 * quattro decimi di secondo — quindi da solo farebbe sparire e ricomparire le
 * mani a ogni battuta. Qui si tiene un'ombra di quel valore che scende piano:
 * fra un colpo e l'altro le mani restano su, e se ne vanno mezzo secondo dopo
 * l'ultimo.
 */
const MANI_RESTANO = 0.055

/** Guardare dritto davanti a se': il bersaglio di chi non guarda nessuno. */
const FERMO: Verso = { x: 0, y: 0 }

export default function Personaggio({
  identita,
  zittito = false,
  livello,
  bocca,
  applauso,
  curva,
  curvaOcchi,
  atlante = null,
  sguardoFermo = false
}: {
  identita: string
  /** Di uno zittito la bocca resta chiusa: da li' non sta arrivando voce. */
  zittito?: boolean
  /** Quanto sta parlando adesso, da 0 a 1. Letta a ogni fotogramma. */
  livello: (identita: string) => number
  /**
   * Che bocca fare: larghezza, altezza e verso, gia' scelti dal suono.
   *
   * Facoltativa: senza, la bocca resta quella chiusa e si apre col solo
   * volume, senza distinguere una «u» da una «i».
   */
  bocca?: (identita: string) => Bocca
  /**
   * Quanto sembra stare applaudendo, da 0 a 1.
   *
   * Facoltativa: senza, le mani non compaiono mai — che e' il comportamento
   * giusto per un'anteprima o per un riquadro senza una sessione dietro.
   */
  applauso?: (identita: string) => number
  /**
   * La curva del tremore del corpo: cinque punti, uno ogni quarto di volume.
   *
   * Facoltativa: senza, vale la formula di prima — il volume al quadrato.
   */
  curva?: number[]
  /**
   * E quella degli occhi: quanto sono aperti, agli stessi cinque volumi.
   *
   * Stessa forma, contenuto diverso. Quella del tremore dice **di quanto si
   * sposta** una faccia che sta ferma; questa dice **quanto misura** il raggio
   * dell'occhio, nella stessa griglia in cui e' disegnato tutto il resto — otto
   * e mezzo socchiuso, sedici spalancato.
   *
   * Facoltativa: senza, vale la formula di prima — il volume elevato a due e
   * mezzo, fra socchiuso e spalancato.
   */
  curvaOcchi?: number[]
  /**
   * L'atlante delle bocche, quando la bocca non e' disegnata ma scelta.
   *
   * Presente: al posto della forma vettoriale si mostra una casella
   * dell'immagine, quella del suono che ha vinto (`Bocca.chiave`). Assente: il
   * disegno di sempre.
   *
   * Il resto della faccia non cambia — occhi, tremore, sguardo, mani —, e non
   * cambia nemmeno cio' che sta a monte: stessa misura dello spettro, stessa
   * taratura, stessa tabella dei sette suoni. Cambia solo l'ultimo passo.
   */
  atlante?: AtlanteBocca | null
  /**
   * Le pupille restano dritte: guardano avanti e non verso nessuno.
   *
   * Esiste per le browser source. Lo sguardo si calcola dalla **griglia** — si
   * guarda verso il riquadro di chi parla, e la direzione dipende da dove
   * quel riquadro sta sullo schermo di chi guarda (vedi `lib/sguardo.ts`). In
   * una finestra di OBS non c'e' nessuna griglia: c'e' una faccia sola su
   * fondo trasparente, e gli occhi si metterebbero a puntare l'angolo in cui
   * per caso e' finito un riquadro dentro all'applicazione di qualcun altro.
   *
   * Fermi non vuol dire spenti: continuano ad aprirsi con la voce e a
   * sbattere le palpebre. E' solo la direzione a non avere piu' senso.
   */
  sguardoFermo?: boolean
}): React.JSX.Element {
  const radice = useRef<SVGSVGElement>(null)

  /**
   * Quanto e' larga una casella rispetto a quanto e' alta.
   *
   * Si scopre caricando l'immagine, che e' l'unica che lo sappia: nelle
   * impostazioni ci sono le colonne e le righe, non i pixel. Finche' non si sa,
   * vale uno — una casella quadrata — e appena si sa la bocca si riassesta.
   * Sono i millisecondi in cui il browser decodifica un data URL che ha gia' in
   * mano, e succede una volta per atlante.
   */
  const [proporzione, setProporzione] = useState(1)
  useEffect(() => {
    if (!atlante?.immagine) return
    let vivo = true
    const img = new Image()
    img.onload = () => {
      if (!vivo) return
      const larga = img.naturalWidth / Math.max(1, atlante.colonne)
      const alta = img.naturalHeight / Math.max(1, atlante.righe)
      if (larga > 0 && alta > 0) setProporzione(larga / alta)
    }
    img.src = atlante.immagine
    return () => {
      vivo = false
    }
  }, [atlante?.immagine, atlante?.colonne, atlante?.righe])

  /**
   * La finestrella in cui si vede una casella sola, in unita' del disegno.
   *
   * Larga cinquantadue: quattro piu' della bocca disegnata piu' larga, perche'
   * una bocca disegnata a mano ha quasi sempre un contorno che sporge e
   * tagliarlo si vedrebbe. L'altezza esce dalle proporzioni della casella, cosi'
   * l'immagine non si schiaccia mai.
   */
  const cellaLarga = 52
  const cellaAlta = cellaLarga / Math.max(0.2, proporzione)

  /*
   * Gli identificatori dei ritagli devono essere unici nel documento, e qui
   * dentro ci sono venti personaggi insieme. Con un nome scritto a mano il
   * secondo riquadro userebbe le palpebre del primo, e venti facce
   * sbatterebbero tutte insieme con quelle della prima.
   */
  const chiave = useId().replace(/:/g, '')

  useEffect(() => {
    const svg = radice.current
    if (!svg) return

    /*
     * Il movimento ridotto spegne lo sguardo, i tremori e il battito di
     * ciglia; la bocca resta.
     *
     * La bocca **e'** l'informazione — dice chi sta parlando, ed e' la ragione
     * per cui questo disegno esiste. Tutto il resto e' vita addosso a un
     * disegno, e una vibrazione ad alta frequenza e' esattamente cio' da cui
     * quella preferenza esiste per proteggere. Gli occhi restano socchiusi
     * dove stanno: fermi, non chiusi.
     */
    const fermi = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    const occhi = svg.querySelectorAll<SVGEllipseElement>('.occhio')
    const pupille = svg.querySelectorAll<SVGGElement>('.pupilla')
    // `laBocca` e non `bocca`: quello e' il nome della funzione che dice **che**
    // bocca fare, e qui serve l'ellisse su cui disegnarla. Due cose diverse a
    // due righe di distanza.
    const laBocca = svg.querySelector<SVGEllipseElement>('.bocca')
    // I due pezzi dell'atlante: la scatola che si ingrandisce col volume, e il
    // foglio che scorre dentro finche' la casella giusta cade in vista.
    const scatolaAtlante = svg.querySelector<SVGGElement>('.bocca-scatola')
    const foglioAtlante = svg.querySelector<SVGImageElement>('.bocca-foglio')
    const corpo = svg.querySelector<SVGGElement>('.corpo')
    const mani = svg.querySelector<SVGGElement>('.mani')
    const manoSx = svg.querySelector<SVGGElement>('.mano-sx')
    const manoDx = svg.querySelector<SVGGElement>('.mano-dx')

    let vivo = true
    let disegno = 0

    // Cio' che c'e' scritto adesso: si riscrive solo se cambia davvero. Con
    // nessuno che parla questo ciclo quasi non tocca il documento.
    let enfasiOra = -1
    let largaOra = -1
    let altaOra = -1
    let versoOra = -9
    let cellaOra = -1
    let scalaOra = -1
    let occhiOra = -1
    let maniOra = -1
    let presenza = 0
    // I tremori invece vanno riscritti a ogni fotogramma finche' durano — e una
    // volta di piu' quando finiscono, per togliere di mezzo l'ultima scossa e
    // lasciare la faccia ferma dov'era.
    let tremavaBocca = false
    let tremavaCorpo = false
    let sguardoX = 0
    let sguardoY = 0

    const fraUnPo = (): number =>
      performance.now() + BATTITO_MIN_MS + Math.random() * (BATTITO_MAX_MS - BATTITO_MIN_MS)

    let prossimoBattito = fraUnPo()
    let battitoDa = 0

    /*
     * Il tremore e' rumore vero, non un'oscillazione.
     *
     * Una sinusoide a frequenza fissa si legge come un'animazione — una cosa
     * che qualcuno ha programmato. Due numeri a caso per fotogramma si leggono
     * come una vibrazione, che e' quello che fa una bocca che urla.
     */
    const scuoti = (chi: SVGElement | null, quanto: number): void => {
      if (!chi) return
      if (quanto <= 0) return void chi.removeAttribute('transform')
      const dx = (Math.random() * 2 - 1) * quanto
      const dy = (Math.random() * 2 - 1) * quanto
      chi.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`)
    }

    const passo = (): void => {
      if (!vivo) return
      disegno = requestAnimationFrame(passo)

      const adesso = performance.now()
      const voce = zittito ? 0 : Math.min(MASSIMO, Math.max(0, livello(identita)))

      /*
       * -- Le mani, e cosa fanno alla bocca.
       *
       * Un applauso e' forte, quindi il livello e' alto, quindi senza far
       * niente la bocca si spalancherebbe e si metterebbe a tremare: una
       * faccia a bocca aperta che applaude, che non e' una cosa che si vede.
       * `voceBocca` e' la voce meno le mani — comparendo le mani, la bocca si
       * chiude — e da li' in giu' la bocca usa quella invece del livello vero.
       *
       * Il corpo no: quello continua a tremare sul livello vero, perche' uno
       * che applaude si muove davvero.
       */
      /*
       * Il colpo e la presenza sono due cose diverse.
       *
       * Da fuori arriva **un colpo**: sale di scatto e si riapre, una premuta
       * per volta. E' quello che muove le mani, ed e' giusto che sia cosi' —
       * il ritmo dell'applauso lo fa chi preme, non un'oscillazione finta che
       * dopo mezzo secondo si sfasa da cio' che l'utente sta facendo.
       *
       * Ma le mani devono **restare** fra un colpo e l'altro, altrimenti
       * sparirebbero e ricomparirebbero a ogni battuta. Quindi accanto al
       * colpo si tiene un'ombra che scende piano: e' lei a decidere se le mani
       * si vedono.
       */
      const colpo = applauso ? Math.min(1, Math.max(0, applauso(identita))) : 0
      presenza = colpo > presenza ? colpo : presenza + (colpo - presenza) * MANI_RESTANO
      if (presenza < 0.01) presenza = 0

      const voceBocca = voce * (1 - presenza)

      if (presenza > 0 || maniOra > 0) {
        maniOra = presenza
        // L'opacita' arriva a uno molto prima della presenza: le mani non
        // devono entrare in dissolvenza a ogni colpo, devono esserci.
        mani?.setAttribute('opacity', Math.min(1, presenza * 3).toFixed(2))
        if (presenza > 0) {
          // Col movimento ridotto le mani restano unite e ferme: dicono una
          // cosa vera — questa persona sta applaudendo — e quella non e'
          // decorazione. A sbattere e' il colpo, e quello si' e' movimento.
          const dentro = (fermi ? 1 : colpo) * MANO_CORSA
          // Entrando salgono da sotto invece di comparire dove staranno: e'
          // il gesto di alzare le mani per applaudire.
          const su = (1 - Math.min(1, presenza * 3)) * 16
          manoSx?.setAttribute('transform', `translate(${dentro.toFixed(2)} ${su.toFixed(2)})`)
          manoDx?.setAttribute('transform', `translate(${(-dentro).toFixed(2)} ${su.toFixed(2)})`)
        }
      }

      // -- La bocca: il suono sceglie dove puntare, il volume quanto arrivarci.
      /*
       * Il bersaglio arriva **gia' fatto**.
       *
       * Qui c'erano tre assi e quattro formule che li trasformavano in una
       * larghezza e un'altezza. Le formule le avevo scritte io e sbagliavano a
       * turno una vocale per volta — vedi `lib/bocche.ts`, dove c'e' scritto
       * perche' non potevano funzionare. Adesso chi misura la voce sceglie
       * anche la bocca, fondendo fra quelle dei suoni tarati, e qui resta solo
       * il mestiere di questo file: metterla a schermo senza sfondare la faccia.
       */
      const meta = bocca ? bocca(identita) : BOCCA_ZITTA

      /*
       * L'enfasi si legge su `voceBocca` — la voce meno le mani — e non sul
       * livello vero: chi applaude non deve spalancare la bocca. Gli occhi
       * invece stanno sul livello vero, perche' chi applaude guarda eccome.
       */
      const enfasiBocca = enfasiDa(voceBocca)

      if (
        Math.abs(enfasiBocca - enfasiOra) > 0.005 ||
        Math.abs(meta.larga - largaOra) > 0.002 ||
        Math.abs(meta.alta - altaOra) > 0.002 ||
        Math.abs(meta.verso - versoOra) > 0.01
      ) {
        enfasiOra = enfasiBocca
        largaOra = meta.larga
        altaOra = meta.alta
        versoOra = meta.verso

        // I due ratei moltiplicati per lo stesso numero: la misura cambia, le
        // proporzioni no. E' tutto il modello, ed e' questa riga.
        const larga = Math.min(BOCCA_LARGA_MAX, meta.larga * BOCCA_LARGA_MAX * enfasiBocca)

        // E da che parte cresce: verso il mento se la mandibola cala, verso
        // l'alto se resta chiusa e a muoversi sono solo le labbra.
        // Da che parte cresce lo dice il suono, come tutto il resto. Si limita
        // agli estremi previsti perche' la guardia geometrica qui sotto e'
        // calcolata su quelli: un verso fuori scala la renderebbe sbagliata.
        const verso = Math.max(BOCCA_SALE, Math.min(BOCCA_SCENDE, meta.verso))

        // L'altezza si ferma dove finisce la faccia. I due conti sono i bordi
        // dell'ellisse — `BOCCA_Y + alta * (verso ∓ 1)` — risolti per `alta`:
        // il denominatore sta fra 0,7 e 1,3, quindi non c'e' nessuna divisione
        // per zero da temere.
        const tetto = (BOCCA_Y - BOCCA_CIELO) / (1 - verso)
        const pavimento = (BOCCA_SUOLO - BOCCA_Y) / (1 + verso)
        const alta = Math.min(tetto, pavimento, meta.alta * BOCCA_ALTA_MAX * enfasiBocca)

        laBocca?.setAttribute('ry', alta.toFixed(1))
        laBocca?.setAttribute('rx', larga.toFixed(1))
        laBocca?.setAttribute('cy', (BOCCA_Y + alta * verso).toFixed(1))
      }

      /*
       * -- L'atlante, quando c'e'.
       *
       * Due scritture e nessun conto: la scatola si ingrandisce col volume —
       * cosi' anche una bocca disegnata a mano cresce quando si alza la voce —
       * e il foglio si sposta di una casella per volta.
       *
       * La casella si riscrive solo quando cambia davvero. E' la differenza fra
       * toccare il documento sessanta volte al secondo e toccarlo cinque volte
       * a parola: la casella cambia col **suono**, non col volume, e i suoni in
       * una frase sono pochi.
       */
      if (atlante && foglioAtlante) {
        // Il rilevatore ha gia' scelto la lettera. Mostrala al prossimo frame:
        // un'altra attesa qui ritardava il parlato e cancellava i suoni brevi.
        const cella = cellaDi(atlante, meta.chiave)
        if (cella !== cellaOra) {
          cellaOra = cella
          const { colonna, riga } = dovEla(atlante, cella)
          foglioAtlante.setAttribute(
            'transform',
            `translate(${(-colonna * cellaLarga).toFixed(2)} ${(-riga * cellaAlta).toFixed(2)})`
          )
        }
        // La scatola segue il volume, ma non a ogni fotogramma: sotto ai
        // cinque millesimi non si vede, e il documento si tocca per niente.
        if (Math.abs(enfasiBocca - scalaOra) > 0.005) {
          scalaOra = enfasiBocca
          scatolaAtlante?.setAttribute('transform', `scale(${enfasiBocca.toFixed(3)})`)
        }
      }

      // -- Gli occhi: quanto sono aperti, meno il battito che ci passa sopra.
      // Quanto e' calata la palpebra: zero occhio aperto, uno chiuso. Si
      // chiama cosi' e non `chiusura` perche' quella adesso e' la chiusura
      // delle labbra, che e' un'altra cosa a due centimetri di distanza.
      let palpebra = 0
      if (!fermi) {
        if (!battitoDa && adesso >= prossimoBattito) battitoDa = adesso
        if (battitoDa) {
          const quanto = (adesso - battitoDa) / BATTITO_MS
          if (quanto >= 1) {
            battitoDa = 0
            prossimoBattito = fraUnPo()
          } else {
            // Giu' e su dentro allo stesso battito: mezza sinusoide chiude e
            // riapre senza che serva ricordarsi in quale meta' si e'.
            palpebra = Math.sin(quanto * Math.PI)
          }
        }
      }

      /*
       * Quanto sono aperti: il volume dice la misura, la lettera la scala.
       *
       * La curva resta degli occhi e non e' diventata quella della bocca: le
       * due cose vogliono due andamenti diversi — la bocca quasi tutta li' a
       * voce di conversazione, gli occhi fermi fino a che non si grida — e
       * fonderle avrebbe voluto dire scegliere quale delle due rovinare.
       *
       * Cio' che invece e' cambiato e' lo scarto della lettera: **si
       * moltiplica**, e prima si sommava. Prima una «m» che chiudeva gli occhi
       * di due li chiudeva di due anche sussurrando, cioe' su un occhio piccolo
       * pesava il doppio che su uno spalancato; adesso vale la stessa
       * percentuale a ogni volume, che e' cio' che serve perche' la faccia si
       * ingrandisca invece di deformarsi. Il numero resta scritto in unita' di
       * occhio — sei sono tre quarti di un occhio socchiuso — e diventa
       * percentuale dividendo per l'occhio spalancato.
       *
       * Il tetto e' la frangia, il pavimento e' zero: uno scarto negativo forte
       * porterebbe l'occhio sotto zero, e un raggio negativo non e' un occhio
       * chiuso — e' un attributo che il browser rifiuta.
       */
      const daVolume = curvaOcchi
        ? leggiCurva(curvaOcchi, voce)
        : OCCHIO_RIPOSO + voce ** OCCHIO_CURVA * (OCCHIO_SPALANCATO - OCCHIO_RIPOSO)
      const aperti = fermi
        ? OCCHIO_RIPOSO
        : Math.max(
            0,
            Math.min(OCCHIO_MASSIMO, daVolume * (1 + meta.occhi / OCCHIO_SPALANCATO))
          )
      const alto = aperti * (1 - palpebra * (1 - OCCHIO_BATTITO))
      // Il fondo dell'occhio non si muove: cresce solo il bordo di sopra,
      // quindi il centro sale di quanto cresce il raggio.
      const centro = OCCHIO_FONDO - alto
      if (Math.abs(alto - occhiOra) > 0.05) {
        occhiOra = alto
        const misura = alto.toFixed(2)
        const dove = centro.toFixed(2)
        // Quattro ellissi: i due occhi che si vedono e i due ritagli che fanno
        // da palpebra alle pupille. Vanno mosse insieme, altrimenti la pupilla
        // resta fuori da un occhio che si e' chiuso.
        for (const occhio of occhi) {
          occhio.setAttribute('ry', misura)
          occhio.setAttribute('cy', dove)
        }
      }

      // -- Lo sguardo.
      if (!fermi) {
        // Le pupille non saltano nel punto giusto: ci scivolano. Un ottavo
        // della distanza per fotogramma sono circa due decimi di secondo per
        // arrivare, che e' il tempo di un colpo d'occhio.
        // Fermo, il bersaglio e' il centro: le pupille ci **scivolano**
        // invece di saltarci, come fanno sempre. Cosi' una faccia che entra in
        // una browser source mentre stava guardando qualcuno raddrizza lo
        // sguardo in due decimi di secondo, che e' un gesto, invece di
        // scattare, che sarebbe un difetto.
        const meta = sguardoFermo ? FERMO : versoDi(identita)
        sguardoX += (meta.x - sguardoX) * 0.12
        sguardoY += (meta.y - sguardoY) * 0.12
        // La pupilla segue anche l'occhio che si alza, altrimenti spalancando
        // si ritroverebbe schiacciata sul bordo basso — che si legge come uno
        // che guarda in giu', non come uno che sgrana gli occhi.
        const su = centro - OCCHIO_CY
        const dove = `translate(${(sguardoX * 4.2).toFixed(2)} ${(sguardoY * 5 + su).toFixed(2)})`
        for (const pupilla of pupille) pupilla.setAttribute('transform', dove)
      }

      // -- I due tremori.
      const forzaBocca = fermi
        ? 0
        : Math.max(0, (voceBocca - SOGLIA_TREMORE) / (1 - SOGLIA_TREMORE))
      if (forzaBocca > 0 || tremavaBocca) {
        tremavaBocca = forzaBocca > 0
        scuoti(laBocca, forzaBocca * TREMORE_MAX)
      }

      const scossaCorpo = fermi ? 0 : curva ? leggiCurva(curva, voce) : voce * voce * TREMORE_CORPO
      const corpoTrema = scossaCorpo >= CORPO_MINIMO_SPOSTAMENTO
      if (corpoTrema || tremavaCorpo) {
        tremavaCorpo = corpoTrema
        scuoti(corpo, corpoTrema ? scossaCorpo : 0)
      }
    }

    disegno = requestAnimationFrame(passo)
    return () => {
      vivo = false
      cancelAnimationFrame(disegno)
    }
  }, [
    identita,
    livello,
    bocca,
    applauso,
    curva,
    curvaOcchi,
    sguardoFermo,
    zittito,
    // L'atlante e le misure della casella: cambiando immagine o griglia il
    // ciclo va rifatto, o continuerebbe a spostare il foglio di quanto era
    // largo quello di prima.
    atlante,
    cellaLarga,
    cellaAlta
  ])

  // Lo stesso colore che l'avatar a iniziali usa gia' per questa persona:
  // ricavato dall'identita', quindi sempre suo. Casuale a ogni ingresso
  // sarebbe stato piu' allegro e meno utile - il colore serve a riconoscere
  // qualcuno con la coda dell'occhio, e per farlo deve essere sempre quello.
  const colore = coloreDi(identita)

  return (
    <svg
      ref={radice}
      viewBox="0 0 200 200"
      className="h-full w-full select-none"
      aria-hidden="true"
    >
      {/* Le palpebre, che sono ritagli e non disegni.

          La pupilla e' un cerchio pieno grande meta' occhio: senza un ritaglio,
          chiudendo l'occhio resterebbe li' a mezz'aria sopra alla guancia.
          Ritagliata dalla stessa ellisse che si sta chiudendo, sparisce
          esattamente come sparisce sotto a una palpebra vera.

          Il ritaglio sta **sopra** al gruppo che porta lo sguardo, non sotto:
          un `clipPath` si risolve nel sistema di riferimento di chi lo usa,
          quindi appeso alla pupilla si sarebbe spostato insieme a lei — e una
          palpebra che segue l'occhio non e' una palpebra. */}
      <defs>
        <clipPath id={`sx-${chiave}`}>
          <ellipse className="occhio" cx="82" cy={OCCHIO_CY} rx="11" ry={OCCHIO_RIPOSO} />
        </clipPath>
        <clipPath id={`dx-${chiave}`}>
          <ellipse className="occhio" cx="118" cy={OCCHIO_CY} rx="11" ry={OCCHIO_RIPOSO} />
        </clipPath>
      </defs>

      {/* Tutto dentro a un gruppo solo, perche' tutto trema insieme.

          La bocca sta qui dentro e ha il suo tremore addosso: i due si sommano,
          ed e' giusto cosi'. Una bocca che urla su una testa che si scuote si
          scuote anche lei — tenerla ferma rispetto alla finestra mentre la
          faccia si muove sarebbe la cosa che si nota. */}
      <g className="corpo">
        {/* La felpa finisce quattro unita' sotto al riquadro, e non e' un
            errore di misura: il gruppo si scuote, e scuotendosi verso l'alto un
            fondo appoggiato esattamente a 200 aprirebbe una fessura sul bordo
            basso — una riga di sfondo che compare e sparisce mentre uno parla.
            I punti di controllo sono gli stessi di prima, quindi la sagoma che
            si vede non e' cambiata di un pixel: e' solo piu' lunga dove nessuno
            la guarda. */}
        <path d="M28 204c0-38 20-56 44-62h56c24 6 44 24 44 62z" fill="#16213e" />
        <path d="M72 142h56l-28 34z" fill={colore} />
        <rect x="86" y="122" width="28" height="28" rx="10" fill="#f6dcc8" />
        <ellipse cx="100" cy="88" rx="42" ry="46" fill="#f6dcc8" />
        {/* I capelli sono una calotta e non una chioma: a quaranta pixel nella
            striscia ogni ciocca diventa una macchia. */}
        <path
          d="M58 84c0-28 18-44 42-44s42 16 42 44c0-16-6-22-14-24-10 8-46 10-56-2-8 4-14 10-14 26z"
          fill="#16213e"
        />
        <path
          d="M56 82a44 44 0 0 1 88 0"
          fill="none"
          stroke={colore}
          strokeWidth="11"
          strokeLinecap="round"
        />
        <rect x="40" y="76" width="20" height="34" rx="9" fill={colore} />
        <rect x="140" y="76" width="20" height="34" rx="9" fill={colore} />
        <path
          d="M150 108c0 16-10 24-20 26"
          fill="none"
          stroke="#16213e"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="128" cy="134" r="7" fill="#16213e" />

        {/* Occhi bianchi con la pupilla dentro, e non due dischi pieni: senza il
            bianco intorno una pupilla che si sposta non si vede spostarsi. */}
        <ellipse
          className="occhio"
          cx="82"
          cy={OCCHIO_CY}
          rx="11"
          ry={OCCHIO_RIPOSO}
          fill="#fbfbfd"
          stroke="#16213e"
          strokeWidth="4"
        />
        <ellipse
          className="occhio"
          cx="118"
          cy={OCCHIO_CY}
          rx="11"
          ry={OCCHIO_RIPOSO}
          fill="#fbfbfd"
          stroke="#16213e"
          strokeWidth="4"
        />
        <g clipPath={`url(#sx-${chiave})`}>
          <g className="pupilla">
            <circle cx="82" cy={OCCHIO_CY} r="5.5" fill="#16213e" />
          </g>
        </g>
        <g clipPath={`url(#dx-${chiave})`}>
          <g className="pupilla">
            <circle cx="118" cy={OCCHIO_CY} r="5.5" fill="#16213e" />
          </g>
        </g>

        {/* LA BOCCA, in uno dei due modi.

            Disegnata: un'ellisse a cui il ciclo riscrive tre attributi. Fra
            una lettera e l'altra passa per tutte le forme in mezzo, e quello e'
            il suo pregio — respira invece di sillabare.

            Ad atlante: una finestrella grande quanto una casella, e dentro
            l'immagine intera che scorre finche' la casella giusta ci cade
            dentro. Nessun ritaglio e nessun disegno: due `transform`, che e' la
            stessa tecnica degli atlas di Unity e degli sprite CSS.

            Il ritaglio e' obbligatorio e non decorativo: senza, si vedrebbe
            tutta la griglia — dieci bocche in mezzo alla faccia. */}
        {atlante?.immagine ? (
          <g transform={`translate(100 ${BOCCA_Y})`}>
            <g className="bocca-scatola">
              <clipPath id={`cella-${chiave}`}>
                <rect
                  x={-cellaLarga / 2}
                  y={-cellaAlta / 2}
                  width={cellaLarga}
                  height={cellaAlta}
                />
              </clipPath>
              <g clipPath={`url(#cella-${chiave})`}>
                <image
                  className="bocca-foglio"
                  href={atlante.immagine}
                  x={-cellaLarga / 2}
                  y={-cellaAlta / 2}
                  width={cellaLarga * Math.max(1, atlante.colonne)}
                  height={cellaAlta * Math.max(1, atlante.righe)}
                  /* `none`: le proporzioni le abbiamo gia' fatte tornare noi
                     misurando l'immagine, e lasciandogliele aggiustare da solo
                     il browser centrerebbe la griglia intera dentro alla
                     finestrella invece di riempirla. */
                  preserveAspectRatio="none"
                />
              </g>
            </g>
          </g>
        ) : (
          <ellipse
            className="bocca"
            cx="100"
            cy={BOCCA_Y}
            rx={RX_CHIUSA}
            ry={RY_CHIUSA}
            fill="#16213e"
          />
        )}

        {/* Le mani, davanti al petto e non ai lati della faccia.

            Sono due guanti senza dita: a quaranta pixel nella striscia cinque
            dita sono cinque macchie, e il gesto lo fa il movimento — due forme
            che si incontrano — non il disegno. Inclinate una verso l'altra
            perche' i palmi si guardino: due rettangoli dritti sembrerebbero due
            mattoni che si urtano.

            Il taglio del contorno e' quello della felpa e non un nero a caso:
            si staccano dal fondo scuro senza aggiungere un colore al disegno.

            Nascoste di partenza — `opacity` a zero — e non assenti: entrano e
            escono di continuo, e montarle e smontarle a ogni battimano
            vorrebbe dire chiedere a React di ridisegnare mentre il ciclo di
            animazione sta gia' scrivendo qui sopra. */}
        <g className="mani" opacity="0">
          <g className="mano-sx">
            <rect
              x="66"
              y="150"
              width="26"
              height="36"
              rx="13"
              fill="#f6dcc8"
              stroke="#16213e"
              strokeWidth="3"
              transform="rotate(-14 79 168)"
            />
          </g>
          <g className="mano-dx">
            <rect
              x="108"
              y="150"
              width="26"
              height="36"
              rx="13"
              fill="#f6dcc8"
              stroke="#16213e"
              strokeWidth="3"
              transform="rotate(14 121 168)"
            />
          </g>
        </g>
      </g>
    </svg>
  )
}
