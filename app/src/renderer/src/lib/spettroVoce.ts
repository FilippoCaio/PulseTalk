/** Bande abbastanza strette da conservare le differenze perse nei quattro rapporti. */
export const BANDE_VOCE = [100, 200, 300, 430, 580, 780, 1000, 1300, 1600, 2000, 2500, 3100, 3900, 5000, 6500, 8500, 11000]
export const DIMENSIONI_SPETTRO = BANDE_VOCE.length - 1
export const DB_MINIMO = -100
export const DB_MASSIMO = -10

/** Stessa scala, risoluzione e latenza in prova, microfono e tracce ricevute. */
export function configuraAnalizzatoreVoce(nodo: AnalyserNode): void {
  nodo.fftSize = 2048
  nodo.minDecibels = DB_MINIMO
  // Il limite di serie (-30 dB) tagliava le punte delle vocali forti.
  nodo.maxDecibels = DB_MASSIMO
  nodo.smoothingTimeConstant = 0
}

export function profiloValido(profilo: unknown): profilo is number[] {
  return Array.isArray(profilo) && profilo.length === DIMENSIONI_SPETTRO &&
    profilo.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
}

export function profiloDaSpettro(spettro: Uint8Array, hz: number): number[] {
  if (!Number.isFinite(hz) || hz <= 0) return Array(DIMENSIONI_SPETTRO).fill(0)
  let picco = 0
  for (let i = 1; i < spettro.length; i++) picco = Math.max(picco, spettro[i])
  const finestra = 50 * 255 / (DB_MASSIMO - DB_MINIMO)
  const profilo = BANDE_VOCE.slice(0, -1).map((da, banda) => {
    const primo = Math.max(1, Math.ceil(da / hz))
    const ultimo = Math.min(spettro.length, Math.ceil(BANDE_VOCE[banda + 1] / hz))
    let energia = 0
    for (let i = primo; i < ultimo; i++) {
      // Un byte zero e' sotto il fondo misurabile, anche con un picco debole.
      const relativo = spettro[i] === 0 ? 0 : Math.max(0, 1 - (picco - spettro[i]) / finestra)
      energia += relativo * relativo
    }
    return Math.sqrt(energia / Math.max(1, ultimo - primo))
  })
  const massimo = Math.max(...profilo, 1e-9)
  return profilo.map((v) => v / massimo)
}
