import { describe, expect, it } from "vitest"
import panelSource from "../components/PhotoPanel.tsx?raw"
import gridViewSource from "../components/FrontGrid.tsx?raw"
import {
  CELL_OPTIONS,
  DEFAULT_CELL_CM,
  GRID_NEEDS_MEASURE,
  buildFrontGrid,
  columnLetter,
} from "./grid"

describe("letras de coluna", () => {
  it("segue a planilha: A, Z, AA, AB", () => {
    expect(columnLetter(0)).toBe("A")
    expect(columnLetter(1)).toBe("B")
    expect(columnLetter(25)).toBe("Z")
    expect(columnLetter(26)).toBe("AA")
    expect(columnLetter(27)).toBe("AB")
    expect(columnLetter(51)).toBe("AZ")
    expect(columnLetter(52)).toBe("BA")
  })
})

describe("grade da fachada", () => {
  it("oferece 5 cm e 3 cm, com 5 cm como padrão", () => {
    expect(DEFAULT_CELL_CM).toBe(5)
    expect(CELL_OPTIONS.map((option) => [option.label, option.mm])).toEqual([
      ["5 cm", 50],
      ["3 cm", 30],
    ])
  })

  it("monta o exemplo 900 mm de altura por 600 mm de largura em célula de 50 mm", () => {
    const result = buildFrontGrid("600", "900", 5)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const grid = result.grid
    expect(grid.cellMm).toBe(50)
    expect(grid.cellCm).toBe(5)
    expect(grid.bodyColumns).toBe(12)
    expect(grid.bodyRows).toBe(18)
    expect(grid.columns).toBe(14)
    expect(grid.rows).toBe(20)
    expect(grid.cells).toHaveLength(20)
    expect(grid.cells[0]).toHaveLength(14)
    expect(grid.cells[0][0]).toMatchObject({ address: "A1", kind: "borda", columnLetter: "A", rowNumber: 1 })
    expect(grid.cells[1][1]).toMatchObject({ address: "B2", kind: "corpo" })
    expect(grid.cells[0][1]).toMatchObject({ address: "B1", kind: "borda" })
    expect(grid.cells[1][0]).toMatchObject({ address: "A2", kind: "borda" })
    expect(grid.cells[19][13]).toMatchObject({ address: "N20", kind: "borda" })
    expect(grid.cells[18][12]).toMatchObject({ address: "M19", kind: "corpo" })
    expect(grid.summary).toContain("A1 é a borda superior esquerda")
    expect(grid.summary).toContain("O corpo começa em B2")
    expect(grid.summary).toContain("Célula de 5 cm (50 mm)")
    expect(grid.summary).toContain("A profundidade não entra nesta grade")
    expectAddresses(grid.cells)
  })

  it("recalcula em célula de 30 mm e quando a medida muda", () => {
    const five = buildFrontGrid("600", "900", 5)
    const three = buildFrontGrid("600", "900", 3)
    const wider = buildFrontGrid("800", "900", 5)
    const taller = buildFrontGrid("600", "1000", 5)
    expect(five.ok && three.ok && wider.ok && taller.ok).toBe(true)
    if (!five.ok || !three.ok || !wider.ok || !taller.ok) return
    expect(three.grid.cellMm).toBe(30)
    expect(three.grid.bodyColumns).toBe(20)
    expect(three.grid.bodyRows).toBe(30)
    expect(three.grid.columns).toBe(22)
    expect(three.grid.rows).toBe(32)
    expect(three.grid.cells[1][1]).toMatchObject({ address: "B2", kind: "corpo" })
    expect(three.grid.columns).not.toBe(five.grid.columns)
    expect(three.grid.rows).not.toBe(five.grid.rows)
    expect(wider.grid.bodyColumns).toBe(Math.ceil(800 / 50))
    expect(wider.grid.columns).toBe(wider.grid.bodyColumns + 2)
    expect(wider.grid.columns).not.toBe(five.grid.columns)
    expect(taller.grid.bodyRows).toBe(Math.ceil(1000 / 50))
    expect(taller.grid.rows).toBe(taller.grid.bodyRows + 2)
    expect(taller.grid.rows).not.toBe(five.grid.rows)
    expect(three.grid.summary).toContain("Célula de 3 cm (30 mm)")
  })

  it("arredonda para cima e nomeia AA no corpo", () => {
    const remainder = buildFrontGrid("610", "500", 5)
    expect(remainder.ok).toBe(true)
    if (!remainder.ok) return
    expect(remainder.grid.bodyColumns).toBe(13)
    expect(remainder.grid.columns).toBe(15)

    const wide = buildFrontGrid("1300", "500", 5)
    expect(wide.ok).toBe(true)
    if (!wide.ok) return
    expect(wide.grid.bodyColumns).toBe(26)
    expect(wide.grid.columns).toBe(28)
    expect(wide.grid.bodyRows).toBe(10)
    expect(wide.grid.rows).toBe(12)
    expect(wide.grid.cells[1][26]).toMatchObject({ address: "AA2", kind: "corpo" })
    expect(wide.grid.cells[0][27]).toMatchObject({ address: "AB1", kind: "borda" })
    expect(wide.grid.cells[0][25]).toMatchObject({ address: "Z1", kind: "borda" })
  })

  it("não inventa grade sem largura ou altura válida", () => {
    expect(buildFrontGrid("", "900", 5)).toEqual({ ok: false, message: GRID_NEEDS_MEASURE })
    expect(buildFrontGrid("600", " ", 5).ok).toBe(false)
    expect(buildFrontGrid("0", "900", 5).ok).toBe(false)
    expect(buildFrontGrid("abc", "900", 5).ok).toBe(false)
    expect(buildFrontGrid("600", "0", 3).ok).toBe(false)
    const comma = buildFrontGrid("600,5", "900", 5)
    expect(comma.ok).toBe(true)
    if (!comma.ok) return
    expect(comma.grid.widthMm).toBe(600.5)
    expect(comma.grid.bodyColumns).toBe(Math.ceil(600.5 / 50))
  })

  it("a tela refaz a grade com a largura, a altura e a célula escolhida", () => {
    expect(panelSource).toMatch(/buildFrontGrid\(form\.widthMm, form\.heightMm, cellCm\)/)
    expect(panelSource).toContain("DEFAULT_CELL_CM")
    expect(panelSource).toContain("CELL_OPTIONS")
    expect(gridViewSource).toContain("slot.address")
    expect(gridViewSource).toContain("borda")
    expect(gridViewSource).toContain("passa da borda")
    expect(gridViewSource).toContain("fina")
    expect(gridViewSource).not.toContain("generativelanguage")
  })
})

function expectAddresses(cells: { address: string; kind: "borda" | "corpo"; column: number; row: number }[][]): void {
  const rows = cells.length
  const columns = cells[0]?.length ?? 0
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const edge = row === 0 || column === 0 || row === rows - 1 || column === columns - 1
      expect(cells[row][column]?.address).toBe(`${columnLetter(column)}${row + 1}`)
      expect(cells[row][column]?.kind).toBe(edge ? "borda" : "corpo")
    }
  }
}
