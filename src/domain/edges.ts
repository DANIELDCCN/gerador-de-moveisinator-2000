import type { EdgeBands } from "./types"

export const NO_BANDS: EdgeBands = { a0: false, a1: false, b0: false, b1: false }

export function edgeBandLength(aMm: number, bMm: number, bands: EdgeBands): number {
  return (bands.a0 ? bMm : 0) + (bands.a1 ? bMm : 0) + (bands.b0 ? aMm : 0) + (bands.b1 ? aMm : 0)
}
