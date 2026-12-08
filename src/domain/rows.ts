import type { DividerSpan, DrawerFace, DrawerRowKind, GaveteiroInput } from "./types"

/** Faixas de cima para baixo. Sem lista explícita, 2 colunas viram só metades e 1 coluna vira só largura toda. */
export function drawerRowsOf(input: Pick<GaveteiroInput, "drawerRows" | "drawerCount" | "columnCount">): DrawerRowKind[] {
  if (input.drawerRows.length > 0) return input.drawerRows
  const kind: DrawerRowKind = input.columnCount === 2 ? "meia" : "cheia"
  return Array.from({ length: Math.max(0, input.drawerCount) }, () => kind)
}

export function isUniformHalf(rows: readonly DrawerRowKind[]): boolean {
  return rows.length > 0 && rows.every((row) => row === "meia")
}

export function isUniformFull(rows: readonly DrawerRowKind[]): boolean {
  return rows.length > 0 && rows.every((row) => row === "cheia")
}

export function isDrawerRow(row: DrawerRowKind): boolean {
  return row === "cheia" || row === "meia"
}

export function rowWord(row: DrawerRowKind): string {
  if (row === "cheia") return "largura toda"
  if (row === "meia") return "duas metades"
  if (row === "nicho") return "nicho"
  if (row === "porta") return "porta"
  return "duas portas"
}

export function facadeOf(
  rows: readonly DrawerRowKind[],
  metrics: {
    openingBottomMm: number
    frontHeightMm: number
    gapMm: number
    fullFrontWidthMm: number
    halfFrontWidthMm: number
    leftFrontWidthMm: number
    rightFrontWidthMm: number
    fullBoxOuterWidthMm: number
    halfBoxOuterWidthMm: number
    leftBoxOuterWidthMm: number
    rightBoxOuterWidthMm: number
    fullBoxInnerWidthMm: number
    halfBoxInnerWidthMm: number
    leftBoxInnerWidthMm: number
    rightBoxInnerWidthMm: number
  },
): DrawerFace[] {
  const faces: DrawerFace[] = []
  let number = 1
  rows.forEach((kind, index) => {
    const rowFromTop = index + 1
    const fromBottom = rows.length - 1 - index
    const bottomMm = metrics.openingBottomMm + metrics.gapMm + fromBottom * (metrics.frontHeightMm + metrics.gapMm)
    const columns: Array<0 | 1> = kind === "meia" || kind === "portas" ? [0, 1] : [0]
    for (const column of columns) {
      const half = kind === "meia" || kind === "portas"
      const columnLabel =
        kind === "nicho"
          ? "nicho"
          : kind === "porta"
            ? "porta"
            : kind === "portas"
              ? column === 0
                ? "porta esquerda"
                : "porta direita"
              : half
                ? column === 0
                  ? "metade esquerda"
                  : "metade direita"
                : "largura toda"
      faces.push({
        number,
        rowFromTop,
        column,
        kind,
        bottomMm,
        frontWidthMm: half
          ? column === 0
            ? metrics.leftFrontWidthMm
            : metrics.rightFrontWidthMm
          : metrics.fullFrontWidthMm,
        boxOuterWidthMm: half
          ? column === 0
            ? metrics.leftBoxOuterWidthMm
            : metrics.rightBoxOuterWidthMm
          : metrics.fullBoxOuterWidthMm,
        boxInnerWidthMm: half
          ? column === 0
            ? metrics.leftBoxInnerWidthMm
            : metrics.rightBoxInnerWidthMm
          : metrics.fullBoxInnerWidthMm,
        label: `${rowFromTop} de cima`,
        columnLabel,
      })
      number += 1
    }
  })
  return faces
}

/** Altura da divisória de uma sequência de faixas de metades. Na pilha só de metades, fecha o vão inteiro. */
export function dividerHeightMm(runLength: number, frontHeightMm: number, gapMm: number): number {
  return runLength * frontHeightMm + (runLength + 1) * gapMm
}

export function dividerSpansOf(
  rows: readonly DrawerRowKind[],
  metrics: { openingBottomMm: number; openingHeightMm: number; frontHeightMm: number; gapMm: number },
): DividerSpan[] {
  if (isUniformHalf(rows)) {
    return [{ id: "DV", heightMm: metrics.openingHeightMm, bottomMm: metrics.openingBottomMm }]
  }
  const runs: Array<{ start: number; length: number }> = []
  let index = 0
  while (index < rows.length) {
    if (rows[index] !== "meia") {
      index += 1
      continue
    }
    const start = index
    while (index < rows.length && rows[index] === "meia") index += 1
    runs.push({ start, length: index - start })
  }
  return runs.map((run, runIndex) => {
    const fromBottom = rows.length - run.start - run.length
    return {
      id: runs.length === 1 ? "DV" : `DV${runIndex + 1}`,
      heightMm: dividerHeightMm(run.length, metrics.frontHeightMm, metrics.gapMm),
      bottomMm: metrics.openingBottomMm + fromBottom * (metrics.frontHeightMm + metrics.gapMm),
    }
  })
}

/** Borda esquerda da frente, a partir da face externa da lateral. */
export function frontLeftMm(
  input: { thicknessMm: number; drawerGapMm: number },
  derived: { halfColumnInnerWidthMm: number; leftOpeningInsetMm: number; centerOpeningExtraMm: number },
  face: { kind: DrawerRowKind; column: 0 | 1 },
): number {
  const gap = input.drawerGapMm
  const thickness = input.thicknessMm
  if (face.kind === "cheia" || face.column === 0) return thickness + derived.leftOpeningInsetMm + gap
  return thickness + derived.halfColumnInnerWidthMm + thickness + derived.centerOpeningExtraMm / 2 + gap
}

export function describeRows(rows: readonly DrawerRowKind[]): string {
  const full = rows.filter((row) => row === "cheia").length
  const half = rows.filter((row) => row === "meia").length
  const drawers = rows.reduce((sum, row) => sum + (row === "meia" ? 2 : row === "cheia" ? 1 : 0), 0)
  const extras = rows.filter((row) => !isDrawerRow(row))
  if (extras.length > 0) {
    return `${drawers} ${drawers === 1 ? "gaveta" : "gavetas"} e ${extras.map(rowWord).join(", ")}.`
  }
  if (half === 0) return `${drawers} ${drawers === 1 ? "gaveta" : "gavetas"} na largura toda.`
  if (full === 0) return `${drawers} gavetas em 2 colunas, ${rows.length} por coluna.`
  return `${drawers} gavetas em ${rows.length} faixas: ${full} na largura toda e ${half} com duas metades.`
}
