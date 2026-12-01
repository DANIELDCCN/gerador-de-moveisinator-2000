import { formatMm } from "./format"
import { edgeBandLength } from "./edges"
import type { CutPart, EdgeBands, FieldError, PartJoint } from "./types"

export interface SplitOptions {
  sheetLengthMm: number
  sheetWidthMm: number
  marginMm: number
  minPartMm: number
}

const EPS = 0.05

function axisLabels(axisNote: string): [string, string] {
  const parts = axisNote.split("×").map((item) => item.trim())
  return [parts[0] || "medida A", parts[1] || "medida B"]
}

function fits(aMm: number, bMm: number, minSide: number, maxSide: number): boolean {
  const long = Math.max(aMm, bMm)
  const short = Math.min(aMm, bMm)
  return long <= maxSide + EPS && short <= minSide + EPS
}

/** Divide em trechos iguais, cada um até o limite. A emenda fica explícita no meio quando são dois. */
export function divideLength(length: number, limit: number): number[] {
  if (length <= limit + EPS) return [length]
  const count = Math.ceil((length - EPS) / limit)
  const size = length / count
  return Array.from({ length: count }, () => size)
}

function cellsFit(aCuts: number[], bCuts: number[], minSide: number, maxSide: number): boolean {
  return aCuts.every((aMm) => bCuts.every((bMm) => fits(aMm, bMm, minSide, maxSide)))
}

function seamPhrase(axis: string, start: number, end: number, full: number): { long: string; short: string } {
  const atMiddle =
    (Math.abs(start) <= EPS && Math.abs(end - full / 2) <= EPS) ||
    (Math.abs(end - full) <= EPS && Math.abs(start - full / 2) <= EPS)
  if (atMiddle) {
    return {
      short: `meio, eixo ${axis}, a ${formatMm(full / 2)}`,
      long: `emenda no meio, no eixo ${axis}, a ${formatMm(full / 2)} do começo (o eixo inteiro tem ${formatMm(full)})`,
    }
  }
  const spots: string[] = []
  if (start > EPS) spots.push(`emenda a ${formatMm(start)} do começo`)
  if (full - end > EPS) spots.push(`emenda a ${formatMm(end)} do começo`)
  const where = spots.length > 0 ? spots.join(" e ") : "sem emenda neste eixo"
  return {
    short: `eixo ${axis}, ${formatMm(start)} a ${formatMm(end)}`,
    long: `trecho do eixo ${axis}, de ${formatMm(start)} a ${formatMm(end)} (o eixo inteiro tem ${formatMm(full)}). ${where}`,
  }
}

function describeJoint(
  part: CutPart,
  index: number,
  count: number,
  axisA: string,
  axisB: string,
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
  aSplit: boolean,
  bSplit: boolean,
): PartJoint {
  const phrases = [
    aSplit ? seamPhrase(axisA, aStart, aEnd, part.aMm) : null,
    bSplit ? seamPhrase(axisB, bStart, bEnd, part.bMm) : null,
  ].filter((phrase) => phrase != null)
  const place = `Trecho ${index} de ${count} de ${part.id}. ${phrases.map((phrase) => phrase.long).join(". ")}`
  const short = `emenda: ${phrases.map((phrase) => phrase.short).join("; ")}`
  return {
    sourceId: part.id,
    sourceName: part.name,
    index,
    count,
    place,
    short,
    ownedSeamMm: [],
  }
}

function tile(part: CutPart, minSide: number, maxSide: number): CutPart[] {
  if (fits(part.aMm, part.bMm, minSide, maxSide)) return [part]

  let aCuts = divideLength(part.aMm, maxSide)
  let bCuts = divideLength(part.bMm, maxSide)
  if (!cellsFit(aCuts, bCuts, minSide, maxSide)) {
    if (part.aMm >= part.bMm) aCuts = divideLength(part.aMm, minSide)
    else bCuts = divideLength(part.bMm, minSide)
  }
  if (!cellsFit(aCuts, bCuts, minSide, maxSide)) {
    aCuts = divideLength(part.aMm, minSide)
    bCuts = divideLength(part.bMm, minSide)
  }
  if (aCuts.length === 1 && bCuts.length === 1) return [part]

  const [axisA, axisB] = axisLabels(part.axisNote)
  const count = aCuts.length * bCuts.length
  const grid = aCuts.length > 1 && bCuts.length > 1
  const pieces: CutPart[] = []
  let index = 0
  let aStart = 0
  for (let row = 0; row < aCuts.length; row += 1) {
    const aLen = aCuts[row]!
    let bStart = 0
    for (let column = 0; column < bCuts.length; column += 1) {
      const bLen = bCuts[column]!
      index += 1
      const bands: EdgeBands = {
        a0: part.bands.a0 && row === 0,
        a1: part.bands.a1 && row === aCuts.length - 1,
        b0: part.bands.b0 && column === 0,
        b1: part.bands.b1 && column === bCuts.length - 1,
      }
      const id = grid ? `${part.id}-${row + 1}-${column + 1}` : `${part.id}-${index}`
      const joint = describeJoint(
        part,
        index,
        count,
        axisA,
        axisB,
        aStart,
        aStart + aLen,
        bStart,
        bStart + bLen,
        aCuts.length > 1,
        bCuts.length > 1,
      )
      if (aCuts.length > 1 && row < aCuts.length - 1) joint.ownedSeamMm.push(bLen)
      if (bCuts.length > 1 && column < bCuts.length - 1) joint.ownedSeamMm.push(aLen)
      pieces.push({
        ...part,
        id,
        aMm: aLen,
        bMm: bLen,
        bands,
        edgeBandMm: edgeBandLength(aLen, bLen, bands),
        joint,
        note: `${part.note} ${joint.place}. Junta reta de topo, com cola e parafusos, sem entalhe.`,
      })
      bStart += bLen
    }
    aStart += aLen
  }
  return pieces
}

/**
 * Pedaço maior que a chapa vira dois ou mais trechos com emenda reta.
 * Peça que já cabe, nas duas orientações, permanece inteira.
 */
export function splitOversizedParts(
  parts: CutPart[],
  options: SplitOptions,
): { parts: CutPart[]; errors: FieldError[] } {
  const usableLength = options.sheetLengthMm - 2 * options.marginMm
  const usableWidth = options.sheetWidthMm - 2 * options.marginMm
  if (usableLength < options.minPartMm || usableWidth < options.minPartMm) {
    return {
      parts,
      errors: [
        {
          field: "sheetLengthMm",
          message: `A área útil da chapa fica menor que ${formatMm(options.minPartMm)}. Aumente a chapa ou reduza a margem.`,
        },
      ],
    }
  }

  const maxSide = Math.max(usableLength, usableWidth)
  const minSide = Math.min(usableLength, usableWidth)
  const errors: FieldError[] = []
  const out: CutPart[] = []

  for (const part of parts) {
    if (!part.cutFromSheet) {
      out.push(part)
      continue
    }
    const pieces = tile(part, minSide, maxSide)
    const bad = pieces.some(
      (piece) =>
        piece.aMm < options.minPartMm - EPS ||
        piece.bMm < options.minPartMm - EPS ||
        !fits(piece.aMm, piece.bMm, minSide, maxSide),
    )
    if (bad) {
      errors.push({
        field: "sheetLengthMm",
        message: `${part.name} (${part.id}) mede ${formatMm(part.aMm)} × ${formatMm(part.bMm)} e não dá para emendar em peças de pelo menos ${formatMm(options.minPartMm)} que caibam na chapa de ${formatMm(options.sheetLengthMm)} × ${formatMm(options.sheetWidthMm)}.`,
      })
      continue
    }
    out.push(...pieces)
  }

  if (errors.length > 0) return { parts, errors }
  return { parts: out, errors }
}
