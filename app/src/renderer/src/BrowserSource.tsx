import { useState } from 'react'
import type { Sorgenti } from './lib/usaBrowserSource'
import { Bottone, Interruttore, Sezione } from './ui'
import { Catena } from './icone'
import { usaT } from './lib/usaLingua'

/**
 * La scheda delle browser source: chi c'e' in chiamata, e chi ha detto di si'.
 *
 * ## A cosa serve, per chi non ha mai aperto OBS
 *
 * Una browser source e' un indirizzo che OBS apre come fosse un sito, e ne
 * mette il contenuto dentro a una scena. Qui l'indirizzo mostra **una persona
 * della chiamata** su fondo trasparente: la sua camera se ce l'ha accesa,
 * altrimenti la sua immagine o il suo personaggio con la bocca che si muove.
 * Chi trasmette compone la scena come vuole — tre facce in fila, una grande e
 * due piccole, quello che gli pare — invece di riprendere la finestra intera
 * di PulseTalk con dentro anche i suoi menu.
 *
 * ## Perche' una scheda e non un pulsante in chiamata
 *
 * Perche' questo si prepara **prima**. Chi fa una diretta apre OBS, incolla
 * gli indirizzi, sistema i riquadri, e solo dopo comincia: farlo dal menu del
 * tasto destro un riquadro per volta vorrebbe dire chiedere il permesso a
 * cinque persone in cinque momenti diversi, mentre la trasmissione e' gia'
 * partita. Qui si chiede a tutti in una volta, si guarda chi ha risposto, e si
 * copiano i link.
 *
 * Il menu del tasto destro resta, ed e' l'altra meta': quando manca **un**
 * link, o quando qualcuno entra a diretta cominciata.
 *
 * ## L'interruttore
 *
 * Spenta, questa scheda non fa niente e — soprattutto — questo client non
 * mostra la domanda a nessuno e non se la vede arrivare. E' voluto: chi non
 * trasmette non deve trovarsi una finestra che chiede un permesso per una cosa
 * di cui non sa niente, ogni volta che qualcun altro in stanza preme un
 * pulsante.
 */
export default function SchedaBrowserSource({
  accesa,
  cambia,
  sorgenti,
  persone,
  inChiamata
}: {
  accesa: boolean
  cambia: (valore: boolean) => void
  sorgenti: Sorgenti
  persone: { identita: string; nome: string; locale: boolean }[]
  inChiamata: boolean
}): React.JSX.Element {
  const { t } = usaT()
  /** L'ultimo link copiato, per dirlo invece di lasciarlo indovinare. */
  const [copiato, setCopiato] = useState<string | null>(null)

  const copia = (identita: string, link: string): void => {
    void navigator.clipboard.writeText(link)
    setCopiato(identita)
    window.setTimeout(() => setCopiato((c) => (c === identita ? null : c)), 2500)
  }

  return (
    <>
      <Sezione
        titolo={t('Browser source')}
        sotto={t('One address per person in the call, to paste into OBS. It shows what they are showing -- camera, image or character -- on a transparent background, with no tiles and no names.')}
      >
        <Interruttore
          acceso={accesa}
          cambia={cambia}
          titolo={t('Use the browser sources')}
          sotto={t('Off, you ask nobody anything and nobody asks you. Switch it on only if you broadcast.')}
        />
      </Sezione>

      {accesa && (
        <Sezione
          titolo={t('Who is in the call')}
          sotto={t('Everyone gives permission for themselves, and it holds for this call. Whoever leaves takes it with them: coming back, it has to be asked again.')}
        >
          {!inChiamata ? (
            <p className="text-xs leading-relaxed text-testo-3">
              {t('You are not in a call. Join a voice channel and this list fills itself.'
              )}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Bottone tono="vivo" onClick={sorgenti.chiediATutti}>
                  {t('Ask everyone for permission')}
                </Bottone>
                <span className="text-xs text-testo-3">
                  {t('{si} of {tutti} said yes', { si: sorgenti.chiavi.size, tutti: persone.length })}
                </span>
              </div>

              <div className="space-y-1.5">
                {persone.map((p) => {
                  const link = sorgenti.linkDi(p.identita)
                  const no = sorgenti.rifiutano.has(p.identita)
                  return (
                    <div
                      key={p.identita}
                      className="flex items-center gap-3 rounded-xl border border-bordo bg-fondo px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm text-testo">
                        {p.nome}
                        {p.locale && <span className="text-testo-3"> — {t('you')}</span>}
                      </span>

                      {/* Tre stati e tre frasi diverse, perche' sono tre
                          situazioni diverse e chi le legge deve sapere quale
                          delle tre e' la sua: uno aspetta una risposta, uno ha
                          avuto un no, uno ha il link pronto. Un unico
                          "non disponibile" li avrebbe fatti sembrare lo stesso
                          guasto. */}
                      {link ? (
                        <Bottone tono="acceso" onClick={() => copia(p.identita, link)}>
                          <Catena className="h-4 w-4" />
                          {copiato === p.identita ? t('Copied') : t('Copy the link')}
                        </Bottone>
                      ) : (
                        <span
                          className={`shrink-0 text-xs ${no ? 'text-male' : 'text-testo-3'}`}
                        >
                          {no ? t('They said no') : t('Waiting for an answer')}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>

              {sorgenti.errore && <p className="text-xs text-male">{t(sorgenti.errore)}</p>}
            </>
          )}
        </Sezione>
      )}

      {accesa && (
        <Sezione
          titolo={t('How to use it in OBS')}
          sotto={t('Three steps, and then you never touch it again.')}
        >
          <ol className="space-y-1.5 text-xs leading-relaxed text-testo-3">
            <li>
              <span className="text-testo-2">1.</span>{' '}
              {t('In OBS: Sources → + → Browser, and paste the address copied above.')}
            </li>
            <li>
              <span className="text-testo-2">2.</span>{' '}
              {t('Width and height as you like — the drawing adapts. The background is already transparent: no chroma key needed.')}
            </li>
            <li>
              <span className="text-testo-2">3.</span>{' '}
              {t('Leave «Control audio via OBS» ticked only if you want the voice from here. By default the window is silent, because whoever streams the call’s voice almost always has it from somewhere else already, and hearing it twice echoes. To have it, add')}{' '}
              <span className="numeri">?suono=1</span> {t('before the hash in the address.')}
            </li>
          </ol>
          <p className="text-xs leading-relaxed text-testo-3">
            {t('The addresses expire after half a day: after that the window stays empty and permission has to be asked again. In the OBS window the character looks straight ahead — in a call the eyes follow whoever is speaking, but in there is no grid to look at.'
            )}
          </p>
        </Sezione>
      )}
    </>
  )
}
