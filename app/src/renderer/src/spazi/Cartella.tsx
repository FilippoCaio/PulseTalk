import { useEffect, useRef, useState } from 'react'
import type { CartellaSpazi, Spazio } from '@shared/tipi'
import { coloreDi, inizialiDi } from '../lib/avatar'
import { COLORI_CARTELLA, NOME_PREDEFINITO } from '../lib/cartelleSpazi'
import { Cartella as IconaCartella, Cestino, Chiudi, Spunta } from '../icone'
import { usaT } from '../lib/usaLingua'
import { Didascalia, Etichetta } from '../ui'

/**
 * La cartella nella barra: chiusa e' un'icona, aperta e' una fila.
 *
 * ## Chiusa: quattro icone dentro a una
 *
 * Grande esattamente quanto un server — quaranta per quaranta — e dentro una
 * griglia due per due con i primi quattro. Non e' un vezzo: e' l'unico modo
 * perche' una cartella si riconosca *senza aprirla*. Un'icona generica di
 * cartella direbbe «qui dentro c'e' qualcosa» e costringerebbe ad aprire per
 * sapere cosa; quattro quadratini colorati dicono **quali**, e con la coda
 * dell'occhio bastano.
 *
 * Quattro e non tutti: a sei i quadratini scendono sotto ai dieci pixel e
 * diventano rumore. Quando ce ne sono di piu', il quarto posto porta il numero
 * di quelli che restano fuori.
 *
 * ## Aperta: la fila, sopra a un fondo colorato
 *
 * Gli spazi dentro escono in riga accanto alla cartella, appoggiati a una
 * striscia del colore scelto. La striscia e' la cosa che dice dove finisce la
 * cartella e ricomincia la barra: senza, una cartella aperta sarebbe
 * indistinguibile da quattro server messi li' di fianco.
 *
 * ## Il colore si sceglie, e serve
 *
 * Due cartelle chiuse una accanto all'altra hanno la stessa forma. Il colore
 * e' l'unica cosa che le separa da lontano, ed e' per questo che una cartella
 * nuova ne prende uno a caso invece di nascere grigia.
 */
export function TesseraCartella({
  cartella,
  spazi,
  raggio,
  daLeggere,
  inVoce,
  alterna,
  menu,
  quandoCade,
  quandoTrascina
}: {
  cartella: CartellaSpazi
  spazi: Spazio[]
  /** Le classi del raggio, le stesse dei server: le decide la barra. */
  raggio: string
  /** Quanti messaggi non letti ci sono, in tutta la cartella. */
  daLeggere: number
  /** Vero se in uno degli spazi dentro c'e' la chiamata di adesso. */
  inVoce: boolean
  alterna: () => void
  /** Tasto destro: apre il pannello della cartella. */
  menu: (dove: { x: number; y: number }) => void
  /** Ci e' stato trascinato sopra uno spazio. */
  quandoCade: (spazio: number) => void
  /** Vero mentre si sta trascinando qualcosa nella barra. */
  quandoTrascina: boolean
}): React.JSX.Element {
  const { t } = usaT()
  const [sopra, setSopra] = useState(false)
  const primi = spazi.slice(0, 4)
  const restanti = spazi.length - primi.length

  return (
    <button
      onClick={alterna}
      onContextMenu={(e) => {
        e.preventDefault()
        menu({ x: e.clientX, y: e.clientY })
      }}
      onDragOver={(e) => {
        if (!quandoTrascina) return
        e.preventDefault()
        setSopra(true)
      }}
      onDragLeave={() => setSopra(false)}
      onDrop={(e) => {
        e.preventDefault()
        setSopra(false)
        const quale = Number(e.dataTransfer.getData('text/pulsetalk-spazio'))
        if (Number.isFinite(quale) && quale > 0) quandoCade(quale)
      }}
      title={t('{nome} — {quanti} spaces', { nome: cartella.nome || t(NOME_PREDEFINITO), quanti: spazi.length })}
      aria-label={cartella.nome || t(NOME_PREDEFINITO)}
      aria-expanded={cartella.aperta}
      className="group relative flex h-10 w-10 shrink-0 items-center justify-center"
    >
      <span
        className={`relative flex h-10 w-10 items-center justify-center p-1 transition-all ${raggio} ${
          sopra ? 'ring-4 ring-vivo' : 'ring-0 ring-testo/20 group-hover:ring-4'
        }`}
        style={{
          // Il fondo e' il colore della cartella molto diluito: da chiusa
          // dev'essere una tinta, non una macchia — i quattro quadratini
          // dentro sono la cosa da guardare, e un fondo pieno se li mangia.
          background: `color-mix(in srgb, ${cartella.colore} 22%, var(--color-fondo-3))`
        }}
      >
        {cartella.aperta ? (
          // Aperta, i quadratini sarebbero la copia di cio' che si vede gia'
          // accanto: resta il simbolo, che dice «questa e' la cartella da cui
          // esce quella fila».
          <IconaCartella className="h-5 w-5" style={{ color: cartella.colore }} />
        ) : (
          <span className="grid h-full w-full grid-cols-2 grid-rows-2 gap-[2px]">
            {primi.map((spazio, indice) => (
              <span
                key={spazio.id}
                className="flex items-center justify-center rounded-[3px] text-[calc(8px*var(--pt-testo-scala))] leading-none font-semibold"
                style={{
                  background: coloreDi(`s${spazio.id}`),
                  color: 'var(--color-fondo)'
                }}
              >
                {/* L'ultimo dei quattro cede il posto al conto di quelli che
                    non ci stanno: «+3» dice che la cartella e' piu' grande di
                    cio' che si vede, e senza sembrerebbe di quattro. */}
                {indice === 3 && restanti > 0
                  ? `+${restanti}`
                  : (spazio.icona || inizialiDi(spazio.nome).slice(0, 1))}
              </span>
            ))}
          </span>
        )}

        {inVoce && (
          <span
            className={`pointer-events-none absolute inset-0 border-2 border-ok ${raggio}`}
          />
        )}
      </span>

      {/* Da leggere: il punto sull'angolo, come sui server. Da aperta non c'e':
          li' i punti stanno sulle icone dentro, che dicono anche quali. */}
      {daLeggere > 0 && !cartella.aperta && (
        <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-testo ring-2 ring-fondo-2" />
      )}
    </button>
  )
}

/**
 * Il pannello del tasto destro: nome, colore, scioglimento.
 *
 * Tre cose e nient'altro, perche' tre sono quelle che una cartella ha. In
 * posizione fissa e ancorato al puntatore: la barra scorre e ritaglia cio' che
 * le esce, quindi un pannello disegnato dentro di lei si vedrebbe a meta'.
 *
 * Il nome si salva **mentre si scrive** e non con un pulsante: e' un campo
 * solo, e un pulsante «salva» accanto a un campo solo e' un pulsante che si
 * dimentica di premere. La spunta a destra chiude e basta.
 */
export function MenuCartella({
  cartella,
  dove,
  ritocca,
  sciogli,
  chiudi
}: {
  cartella: CartellaSpazi
  dove: { x: number; y: number }
  ritocca: (modifiche: Partial<Pick<CartellaSpazi, 'nome' | 'colore'>>) => void
  sciogli: () => void
  chiudi: () => void
}): React.JSX.Element {
  const { t } = usaT()
  const scatola = useRef<HTMLDivElement>(null)
  const [nome, setNome] = useState(cartella.nome)

  useEffect(() => {
    const tasto = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') chiudi()
    }
    const fuori = (e: MouseEvent): void => {
      if (!scatola.current?.contains(e.target as Node)) chiudi()
    }
    window.addEventListener('keydown', tasto)
    window.addEventListener('mousedown', fuori)
    return () => {
      window.removeEventListener('keydown', tasto)
      window.removeEventListener('mousedown', fuori)
    }
  }, [chiudi])

  return (
    <div
      ref={scatola}
      role="menu"
      // Ancorato al puntatore e tenuto dentro alla finestra: aperto sull'ultima
      // icona a destra, un pannello largo 240 uscirebbe dallo schermo.
      style={{
        position: 'fixed',
        left: Math.min(dove.x, window.innerWidth - 276),
        top: dove.y + 6,
        zIndex: 70
      }}
      className="menu-comparsa w-64 rounded-xl border border-bordo bg-fondo-2 p-3 shadow-xl shadow-black/50"
    >
      <div className="flex items-center gap-2">
        <input
          value={nome}
          onChange={(e) => {
            setNome(e.target.value.slice(0, 30))
            ritocca({ nome: e.target.value.slice(0, 30) })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') chiudi()
          }}
          placeholder={NOME_PREDEFINITO}
          aria-label={t('Folder name')}
          autoFocus
          className="min-w-0 flex-1 rounded-lg border border-bordo bg-fondo px-2.5 py-1.5 text-xs text-testo outline-none focus:border-vivo"
        />
        <button
          onClick={chiudi}
          title={t('Done')}
          aria-label={t('Done')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-vivo text-fondo transition-opacity hover:opacity-90 [&>svg]:h-3.5 [&>svg]:w-3.5"
        >
          <Spunta />
        </button>
      </div>

      <div className="mt-3">
        <Etichetta>
          {t('Colour')}
        </Etichetta>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {COLORI_CARTELLA.map((colore) => (
            <button
              key={colore}
              onClick={() => ritocca({ colore })}
              title={colore}
              aria-label={t('Colour {colore}', { colore })}
              className={`h-6 w-6 rounded-full transition-transform hover:scale-110 ${
                cartella.colore === colore ? 'ring-2 ring-testo ring-offset-2 ring-offset-fondo-2' : ''
              }`}
              style={{ background: colore }}
            />
          ))}
        </div>
      </div>

      <button
        onClick={() => {
          sciogli()
          chiudi()
        }}
        className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-testo-2 transition-colors hover:bg-male/15 hover:text-male [&>svg]:h-4 [&>svg]:w-4"
      >
        <Cestino />
        {t('Break up the folder')}
      </button>

      <Didascalia come="p" misura={10} className="mt-1 px-2 leading-relaxed">
        {t('The spaces stay where they are: the old row comes back.')}
      </Didascalia>

      <button
        onClick={chiudi}
        title={t('Close')}
        aria-label={t('Close')}
        className="absolute top-2 right-2 hidden text-testo-3 hover:text-testo [&>svg]:h-3 [&>svg]:w-3"
      >
        <Chiudi />
      </button>
    </div>
  )
}
