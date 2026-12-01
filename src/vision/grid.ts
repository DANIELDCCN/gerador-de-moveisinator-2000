import { formatNumber } from "../domain/format"

/** Célula da grade da fachada. 5 cm é o padrão. */
export type CellCm = 3 | 5

export const DEFAULT_CELL_CM: CellCm = 5

export const CELL_OPTIONS: readonly { cm: CellCm; label: "5 cm" | "3 cm"; mm: 50 | 30 }[] = [
  { cm: 5, label: "5 cm", mm: 50 },
  { cm: 3, label: "3 cm", mm: 30 },
]

export const GRID_NEEDS_MEASURE =
  "A grade da fachada precisa de largura e altura válidas no formulário. Sem essas medidas, ela não inventa tamanho."

export interface FrontGridCell {
  address: string
  column: number
  row: number
  columnLetter: string
  rowNumber: number
  kind: "borda" | "corpo"
}

export interface FrontGrid {
  cellCm: CellCm
  cellMm: number
  widthMm: number
  heightMm: number
  bodyColumns: number
  bodyRows: number
  columns: number
  rows: number
  cells: FrontGridCell[][]
  summary: string
  caption: string
}

export type FrontGridResult = { ok: true; grid: FrontGrid } | { ok: false; message: string }

/** A → 0, Z → 25, AA → 26. null se não for letra. */
export function columnIndex(letters: string): number | null {
  if (!/^[A-Z]+$/.test(letters)) return null
  let n = 0
  for (const char of letters) n = n * 26 + (char.charCodeAt(0) - 64)
  return n - 1
}

/** 0 → A, 25 → Z, 26 → AA, 27 → AB. */
export function columnLetter(index: number): string {
  let n = index + 1
  let letters = ""
  while (n > 0) {
    const rem = (n - 1) % 26
    letters = String.fromCharCode(65 + rem) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

export function cellMmFor(cellCm: CellCm): 30 | 50 {
  return cellCm === 3 ? 30 : 50
}

/**
 * Grade da fachada, sem profundidade.
 * Colunas do corpo = ceil(largura / célula). Linhas do corpo = ceil(altura / célula).
 * Mais uma célula de borda nos quatro lados. A1 é a borda superior esquerda.
 * O corpo começa em B2.
 */
export function buildFrontGrid(widthRaw: string, heightRaw: string, cellCm: CellCm): FrontGridResult {
  const widthMm = parseFormMeasureMm(widthRaw)
  const heightMm = parseFormMeasureMm(heightRaw)
  if (widthMm == null || heightMm == null) return { ok: false, message: GRID_NEEDS_MEASURE }

  const cellMm = cellMmFor(cellCm)
  const bodyColumns = Math.ceil(widthMm / cellMm)
  const bodyRows = Math.ceil(heightMm / cellMm)
  const columns = bodyColumns + 2
  const rows = bodyRows + 2
  const cells: FrontGridCell[][] = []

  for (let row = 0; row < rows; row += 1) {
    const line: FrontGridCell[] = []
    for (let column = 0; column < columns; column += 1) {
      const columnLetterText = columnLetter(column)
      const rowNumber = row + 1
      const edge = row === 0 || column === 0 || row === rows - 1 || column === columns - 1
      line.push({
        address: `${columnLetterText}${rowNumber}`,
        column,
        row,
        columnLetter: columnLetterText,
        rowNumber,
        kind: edge ? "borda" : "corpo",
      })
    }
    cells.push(line)
  }

  const grid: FrontGrid = {
    cellCm,
    cellMm,
    widthMm,
    heightMm,
    bodyColumns,
    bodyRows,
    columns,
    rows,
    cells,
    summary: "",
    caption: "Grade da fachada, com o endereço em cada célula.",
  }
  grid.summary = summarizeFrontGrid(grid)
  return { ok: true, grid }
}

export function summarizeFrontGrid(grid: FrontGrid): string {
  const lastLetter = columnLetter(grid.columns - 1)
  return [
    `Fachada de ${formatNumber(grid.widthMm)} mm de largura por ${formatNumber(grid.heightMm)} mm de altura.`,
    `Célula de ${grid.cellCm} cm (${grid.cellMm} mm).`,
    `${formatNumber(grid.bodyColumns)} colunas do corpo e ${formatNumber(grid.bodyRows)} linhas do corpo, mais uma célula de borda em cada lado: ${formatNumber(grid.columns)} colunas, da A até ${lastLetter}, e ${formatNumber(grid.rows)} linhas.`,
    "A conta arredonda para cima, então a última célula do corpo pode passar da medida.",
    "A1 é a borda superior esquerda. O corpo começa em B2.",
    "A profundidade não entra nesta grade.",
  ].join(" ")
}

/** Mesma leitura de número positivo que o formulário aceita. */
export function parseFormMeasureMm(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s/g, "").replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value > 0 ? value : null
}
