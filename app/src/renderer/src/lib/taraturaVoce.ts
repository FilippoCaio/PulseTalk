import { ASSI, distanze, type SuonoBocca } from './bocche'
import type { Rapporti } from './vociAttive'
import { profiloValido } from './spettroVoce'
import { traduciOra } from './usaLingua'

export const MINIMO_FOTOGRAMMI = 12

function distanza(a: number[], b: number[]): number {
  return a.reduce((somma, v, i) => somma + (v - b[i]) ** 2, 0) / a.length
}

function vettore(r: Rapporti): number[] {
  return [...ASSI.map((a) => r[a]), ...(r.spettro ?? [])]
}

function mediana(v: number[]): number {
  const ordinati = [...v].sort((a, b) => a - b)
  return ordinati[Math.floor(ordinati.length / 2)] ?? 0
}

/** Un fotogramma reale vicino al centro, senza inventare una combinazione di formanti. */
function rappresentante(presa: Rapporti[]): Rapporti {
  const vettori = presa.map(vettore)
  const centro = vettori[0].map((_, i) => mediana(vettori.map((v) => v[i])))
  let migliore = 0
  for (let i = 1; i < presa.length; i++) {
    if (distanza(vettori[i], centro) < distanza(vettori[migliore], centro)) migliore = i
  }
  return presa[migliore]
}

/** Mantiene il centro delle emissioni, eliminando pause, attacchi e code della FFT. */
export function preparaPresa(fotogrammi: (Rapporti | null)[]): Rapporti[] {
  const stabili: Rapporti[] = []
  let tratto: Rapporti[] = []
  const chiudi = (): void => {
    if (tratto.length >= 6) stabili.push(...tratto.slice(2, -1))
    tratto = []
  }
  for (const r of [...fotogrammi, null]) {
    if (r && ASSI.every((a) => Number.isFinite(r[a])) && profiloValido(r.spettro)) tratto.push(r)
    else chiudi()
  }
  if (stabili.length < MINIMO_FOTOGRAMMI) return []
  const centro = vettore(rappresentante(stabili))
  return stabili.sort((a, b) => distanza(vettore(a), centro) - distanza(vettore(b), centro))
    .slice(0, Math.max(MINIMO_FOTOGRAMMI, Math.ceil(stabili.length * 0.8)))
}

export function taraSuono(suono: SuonoBocca, prese: Rapporti[][]): SuonoBocca {
  const centri = prese.map(rappresentante)
  return {
    ...suono,
    impronta: ASSI.map((a) => centri[0][a]),
    prese: centri.map((r) => ASSI.map((a) => r[a])),
    spettri: centri.map((r) => r.spettro!),
    scarto: undefined
  }
}

/** Prova ogni registrazione usando solo le ALTRE prese della stessa lettera. */
export function verificaTaratura(suoni: SuonoBocca[], raccolta: Record<string, Rapporti[][]>): string[] {
  const avvisi: string[] = []
  for (const suono of suoni) {
    const prese = raccolta[suono.chiave]
    if (!prese || prese.length < 2) continue
    let giusti = 0
    let totale = 0
    const confuse = new Map<string, number>()
    for (let i = 0; i < prese.length; i++) {
      const prova = suoni.map((s) => s.chiave === suono.chiave
        ? taraSuono(s, prese.filter((_, j) => i !== j)) : s)
      for (const r of prese[i]) {
        const vincente = distanze(r, prova)[0]?.chiave
        totale++
        if (vincente === suono.chiave) giusti++
        else if (vincente) confuse.set(vincente, (confuse.get(vincente) ?? 0) + 1)
      }
    }
    if (giusti / totale < 0.7) {
      const altra = [...confuse].sort((a, b) => b[1] - a[1])[0]?.[0]
      avvisi.push(
        traduciOra('{suono} confused with {altro} ({percento}% recognised in the other takes)', {
          suono: suono.chiave.toUpperCase(),
          altro: altra?.toUpperCase() ?? '?',
          percento: Math.round((100 * giusti) / totale)
        })
      )
    }
  }
  return avvisi
}
