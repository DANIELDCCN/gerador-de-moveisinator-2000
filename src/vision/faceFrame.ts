import { CARPENTRY } from "../config/carpentry"
import type { FrontGrid } from "./grid"
import type { PlacedRegion } from "./regions"

export interface RailPlan {
  ok: true
  topMm: number
  bottomMm: number
  topFina: boolean
  bottomFina: boolean
}

export interface StilePlan {
  ok: true
  edgeMm: number
  centerMm: number
}

export interface FaceFrameFailure {
  ok: false
  warning: string
}

const RAIL_WARNING =
  "A grade tem travessa que não é uma faixa inteira em cima das gavetas ou embaixo delas. A altura não entra no corte, e a travessa não vira moldura."

const STILE_WARNING =
  "A grade tem montante que não é a ponta esquerda, a ponta direita ou um só no centro, entre duas colunas de gavetas. Esse montante não entra no corte e não vira moldura."

/** Fatia da altura do formulário. A célula da foto não é milímetro medido. */
export function shareMm(span: number, total: number, wholeMm: number): number {
  if (span <= 0 || total <= 0 || wholeMm <= 0) return 0
  return Math.round((span / total) * wholeMm)
}

export function planRails(grid: FrontGrid, rails: readonly PlacedRegion[], drawers: readonly PlacedRegion[]): RailPlan | FaceFrameFailure {
  if (rails.length === 0) return { ok: true, topMm: 0, bottomMm: 0, topFina: false, bottomFina: false }
  const drawerTop = drawers.reduce((min, item) => Math.min(min, item.startRow), Number.POSITIVE_INFINITY)
  const drawerBottom = drawers.reduce((max, item) => Math.max(max, item.endRow), Number.NEGATIVE_INFINITY)
  let top: PlacedRegion | null = null
  let bottom: PlacedRegion | null = null
  for (const rail of rails) {
    if (!isFullWidth(grid, rail)) return { ok: false, warning: RAIL_WARNING }
    const above = drawers.length === 0 ? rail.endRow < grid.bodyRows / 2 : rail.endRow < drawerTop
    const below = drawers.length === 0 ? rail.startRow > grid.bodyRows / 2 : rail.startRow > drawerBottom
    if (above) {
      if (top) return { ok: false, warning: RAIL_WARNING }
      top = rail
    } else if (below) {
      if (bottom) return { ok: false, warning: RAIL_WARNING }
      bottom = rail
    } else {
      return { ok: false, warning: RAIL_WARNING }
    }
  }
  const topMm = top ? shareMm(top.endRow - top.startRow + 1, grid.bodyRows, grid.heightMm) : 0
  const bottomMm = bottom ? shareMm(bottom.endRow - bottom.startRow + 1, grid.bodyRows, grid.heightMm) : 0
  if ((topMm > 0 && topMm < CARPENTRY.minPartMm) || (bottomMm > 0 && bottomMm < CARPENTRY.minPartMm)) {
    return {
      ok: false,
      warning: `A travessa ficaria menor que ${CARPENTRY.minPartMm} mm na altura do formulário. Ela não entra no corte, e não vira moldura.`,
    }
  }
  return { ok: true, topMm, bottomMm, topFina: top?.fina ?? false, bottomFina: bottom?.fina ?? false }
}

export function planStiles(
  grid: FrontGrid,
  stiles: readonly PlacedRegion[],
  drawers: readonly PlacedRegion[],
): StilePlan | FaceFrameFailure {
  if (stiles.length === 0) return { ok: true, edgeMm: 0, centerMm: 0 }
  const bodyLeft = 1
  const bodyRight = grid.columns - 2
  let left: PlacedRegion | null = null
  let right: PlacedRegion | null = null
  let center: PlacedRegion | null = null
  for (const stile of stiles) {
    const span = stile.endColumn - stile.startColumn + 1
    if (span > 2) return { ok: false, warning: STILE_WARNING }
    const touchesLeft = stile.startColumn <= bodyLeft && stile.endColumn <= bodyLeft + 1
    const touchesRight = stile.endColumn >= bodyRight && stile.startColumn >= bodyRight - 1
    if (touchesLeft && !touchesRight) {
      if (left) return { ok: false, warning: STILE_WARNING }
      left = stile
    } else if (touchesRight && !touchesLeft) {
      if (right) return { ok: false, warning: STILE_WARNING }
      right = stile
    } else if (!touchesLeft && !touchesRight) {
      if (center) return { ok: false, warning: STILE_WARNING }
      center = stile
    } else {
      return { ok: false, warning: STILE_WARNING }
    }
  }
  if ((left == null) !== (right == null)) return { ok: false, warning: STILE_WARNING }
  if (left && right) {
    const leftSpan = left.endColumn - left.startColumn + 1
    const rightSpan = right.endColumn - right.startColumn + 1
    if (leftSpan !== rightSpan) return { ok: false, warning: STILE_WARNING }
  }
  if (center) {
    const bands = rowBands(drawers)
    const paired = bands.length > 0 && bands.every((band) => band.length === 2)
    if (!paired) return { ok: false, warning: STILE_WARNING }
  }
  const edgeMm = left ? shareMm(left.endColumn - left.startColumn + 1, grid.bodyColumns, grid.widthMm) : 0
  const centerMm = center ? shareMm(center.endColumn - center.startColumn + 1, grid.bodyColumns, grid.widthMm) : 0
  if ((edgeMm > 0 && edgeMm < CARPENTRY.minPartMm) || (centerMm > 0 && centerMm < CARPENTRY.minPartMm)) {
    return {
      ok: false,
      warning: `O montante ficaria menor que ${CARPENTRY.minPartMm} mm na largura do formulário. Ele não entra no corte, e não vira moldura.`,
    }
  }
  return { ok: true, edgeMm, centerMm }
}

function isFullWidth(grid: FrontGrid, item: PlacedRegion): boolean {
  const bodyLeft = 1
  const bodyRight = grid.columns - 2
  const bodyWidth = bodyRight - bodyLeft + 1
  const width = item.endColumn - item.startColumn + 1
  return width >= bodyWidth - 2 && item.startColumn - bodyLeft <= 1 && bodyRight - item.endColumn <= 1
}

function rowBands(drawers: readonly PlacedRegion[]): PlacedRegion[][] {
  const bands: PlacedRegion[][] = []
  for (const drawer of drawers) {
    const band = bands.find((group) => group.some((item) => item.startRow <= drawer.endRow && drawer.startRow <= item.endRow))
    if (band) band.push(drawer)
    else bands.push([drawer])
  }
  return bands
}
