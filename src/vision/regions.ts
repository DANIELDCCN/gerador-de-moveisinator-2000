import { columnIndex, columnLetter, type FrontGrid } from "./grid"

/** Tipos da fachada. A curva, o entalhe e o puxador não entram. */
export const FRONT_REGION_TYPES = [
  "gaveta",
  "porta",
  "nicho",
  "tampo",
  "base",
  "pé",
  "rodízio",
  "montante",
  "travessa",
  "vazio",
] as const

export type FrontRegionType = (typeof FRONT_REGION_TYPES)[number]

export interface FrontRegionInput {
  range: string
  type: string
  fina: boolean
  passaDaBorda: boolean
}

export interface PlacedRegion {
  /** Faixa pedida, com o canto superior esquerdo primeiro. */
  label: string
  type: FrontRegionType
  fina: boolean
  passaDaBorda: boolean
  startColumn: number
  startRow: number
  endColumn: number
  endRow: number
}

export interface RegionWarning {
  range: string
  text: string
}

export interface PlacedFront {
  placements: PlacedRegion[]
  warnings: RegionWarning[]
}

export interface GridSlot {
  key: string
  colspan: number
  rowspan: number
  address: string
  border: boolean
  typeLabel: string | null
  fina: boolean
  passaDaBorda: boolean
}

interface ParsedRegion {
  label: string
  raw: string
  type: FrontRegionType
  fina: boolean
  passaDaBorda: boolean
  startColumn: number
  startRow: number
  endColumn: number
  endRow: number
}

/**
 * A faixa da foto vira um retângulo fechado na grade que já existe.
 * Região inválida ou sobreposta vira aviso e não é desenhada.
 * O que passa da borda é marcado, sem criar coluna ou linha nova.
 */
export function placeFrontRegions(grid: FrontGrid, regions: readonly FrontRegionInput[]): PlacedFront {
  const warnings: RegionWarning[] = []
  const parsed: ParsedRegion[] = []
  for (const region of regions) {
    const result = parseRegion(grid, region)
    if (result.warning) warnings.push(result.warning)
    if (result.region) parsed.push(result.region)
  }

  const overlapping = new Set<number>()
  for (let left = 0; left < parsed.length; left += 1) {
    for (let right = left + 1; right < parsed.length; right += 1) {
      if (!rectsOverlap(parsed[left], parsed[right])) continue
      overlapping.add(left)
      overlapping.add(right)
    }
  }
  if (overlapping.size > 0) {
    const names = [...overlapping].map((index) => parsed[index]?.label ?? "").join(", ")
    warnings.push({
      range: names,
      text: `${names} se sobrepõem. A grade não escolheu uma delas e não desenhou essas regiões.`,
    })
  }

  return {
    placements: parsed.filter((_, index) => !overlapping.has(index)),
    warnings,
  }
}

/** Células da grade, com as regiões válidas unidas num retângulo só. */
export function gridSlots(grid: FrontGrid, placed: PlacedFront): GridSlot[][] {
  const skip = new Set<string>()
  const origin = new Map<string, PlacedRegion>()
  for (const placement of placed.placements) {
    origin.set(keyOf(placement.startColumn, placement.startRow), placement)
    for (let row = placement.startRow; row <= placement.endRow; row += 1) {
      for (let column = placement.startColumn; column <= placement.endColumn; column += 1) {
        if (row === placement.startRow && column === placement.startColumn) continue
        skip.add(keyOf(column, row))
      }
    }
  }

  return grid.cells.map((row) => {
    const slots: GridSlot[] = []
    for (const cell of row) {
      const id = keyOf(cell.column, cell.row)
      if (skip.has(id)) continue
      const placement = origin.get(id)
      if (!placement) {
        slots.push({
          key: cell.address,
          colspan: 1,
          rowspan: 1,
          address: cell.address,
          border: cell.kind === "borda",
          typeLabel: null,
          fina: false,
          passaDaBorda: false,
        })
        continue
      }
      slots.push({
        key: placement.label,
        colspan: placement.endColumn - placement.startColumn + 1,
        rowspan: placement.endRow - placement.startRow + 1,
        address: placement.label,
        border: false,
        typeLabel: placement.type,
        fina: placement.fina,
        passaDaBorda: placement.passaDaBorda,
      })
    }
    return slots
  })
}

function parseRegion(grid: FrontGrid, region: FrontRegionInput): { region?: ParsedRegion; warning?: RegionWarning } {
  const raw = region.range.trim().toUpperCase()
  const type = canonicalType(region.type)
  if (!raw || !isClosedRange(raw)) {
    return { warning: { range: region.range || "(vazia)", text: `${region.range || "faixa vazia"} não é um retângulo fechado. A grade não desenhou essa região.` } }
  }
  if (!type) {
    return { warning: { range: raw, text: `${raw} tem o tipo "${region.type || "vazio"}", que não é um tipo da fachada. A grade não desenhou essa região.` } }
  }

  const match = raw.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/)
  if (!match) {
    return { warning: { range: raw, text: `${raw} não é um retângulo fechado. A grade não desenhou essa região.` } }
  }
  const startColumn = columnIndex(match[1] ?? "")
  const startRowNumber = Number(match[2])
  const endColumn = columnIndex(match[3] ?? match[1] ?? "")
  const endRowNumber = Number(match[4] ?? match[2])
  if (startColumn == null || endColumn == null || startRowNumber < 1 || endRowNumber < 1) {
    return { warning: { range: raw, text: `${raw} não é um retângulo fechado. A grade não desenhou essa região.` } }
  }

  let columnA = startColumn
  let columnB = endColumn
  let rowA = startRowNumber - 1
  let rowB = endRowNumber - 1
  if (columnA > columnB) [columnA, columnB] = [columnB, columnA]
  if (rowA > rowB) [rowA, rowB] = [rowB, rowA]

  const clippedColumnA = Math.max(0, columnA)
  const clippedColumnB = Math.min(grid.columns - 1, columnB)
  const clippedRowA = Math.max(0, rowA)
  const clippedRowB = Math.min(grid.rows - 1, rowB)
  if (clippedColumnA > clippedColumnB || clippedRowA > clippedRowB) {
    return {
      warning: {
        range: raw,
        text: `${raw} fica fora da grade. A grade não inventou células para o que passa da borda.`,
      },
    }
  }

  const sticksOut = columnA < 0 || rowA < 0 || columnB >= grid.columns || rowB >= grid.rows || region.passaDaBorda
  const label = formatRange(clippedColumnA, clippedRowA, clippedColumnB, clippedRowB)
  return {
    region: {
      label: sticksOut ? raw : label,
      raw,
      type,
      fina: region.fina,
      passaDaBorda: sticksOut,
      startColumn: clippedColumnA,
      startRow: clippedRowA,
      endColumn: clippedColumnB,
      endRow: clippedRowB,
    },
  }
}

function isClosedRange(range: string): boolean {
  return /^[A-Z]+\d+(?::[A-Z]+\d+)?$/.test(range)
}

function canonicalType(raw: string): FrontRegionType | null {
  const key = stripAccents(raw.trim().toLowerCase())
  return FRONT_REGION_TYPES.find((type) => stripAccents(type) === key) ?? null
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

function formatRange(columnA: number, rowA: number, columnB: number, rowB: number): string {
  const start = `${columnLetter(columnA)}${rowA + 1}`
  const end = `${columnLetter(columnB)}${rowB + 1}`
  return start === end ? start : `${start}:${end}`
}

function rectsOverlap(left: ParsedRegion, right: ParsedRegion): boolean {
  return !(
    left.endColumn < right.startColumn ||
    right.endColumn < left.startColumn ||
    left.endRow < right.startRow ||
    right.endRow < left.startRow
  )
}

function keyOf(column: number, row: number): string {
  return `${column},${row}`
}
