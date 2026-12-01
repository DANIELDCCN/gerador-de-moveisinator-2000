import { describe, expect, it } from "vitest"
import { FIXTURE_GRID, PHOTO_FRONT_FIXTURES } from "./fixtures/frontRegions"
import { buildFrontGrid, columnIndex, columnLetter } from "./grid"
import { parseGeminiReading } from "./reading"
import { gridSlots, placeFrontRegions, type FrontRegionInput } from "./regions"

const region = (
  range: string,
  type: string,
  extra: { fina?: boolean; passaDaBorda?: boolean } = {},
): FrontRegionInput => ({
  range,
  type,
  fina: extra.fina ?? false,
  passaDaBorda: extra.passaDaBorda ?? false,
})

function sampleGrid() {
  const built = buildFrontGrid(FIXTURE_GRID.widthMm, FIXTURE_GRID.heightMm, FIXTURE_GRID.cellCm)
  if (!built.ok) throw new Error(built.message)
  return built.grid
}

describe("faixas da fachada", () => {
  it("lê as regiões da resposta simulada, sem chamar a API", () => {
    const reading = parseGeminiReading({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  isFurniture: true,
                  furnitureType: "gaveteiro",
                  drawerCount: 4,
                  columnCount: 1,
                  doorCount: 0,
                  proportionHeight: 2,
                  proportionWidth: 1,
                  proportionDepth: 1,
                  regions: [
                    { range: "b2:f3", type: "Gaveta", fina: false, passaDaBorda: false },
                    { range: "B11:I11", type: "pe", fina: true, passaDaBorda: true },
                  ],
                }),
              },
            ],
          },
        },
      ],
    })
    expect(reading.regions).toEqual([
      { range: "b2:f3", type: "Gaveta", fina: false, passaDaBorda: false },
      { range: "B11:I11", type: "pe", fina: true, passaDaBorda: true },
    ])
    const grid = sampleGrid()
    const placed = placeFrontRegions(grid, reading.regions)
    expect(placed.warnings).toEqual([])
    expect(placed.placements.map((item) => item.type)).toEqual(["gaveta", "pé"])
    expect(placed.placements[1]).toMatchObject({ fina: true, passaDaBorda: true })
  })

  it("une um retângulo fechado e escreve o tipo", () => {
    const grid = sampleGrid()
    const placed = placeFrontRegions(grid, [region("B2:F3", "gaveta")])
    expect(placed.warnings).toEqual([])
    expect(placed.placements).toHaveLength(1)
    expect(placed.placements[0]).toMatchObject({
      label: "B2:F3",
      type: "gaveta",
      startColumn: 1,
      startRow: 1,
      endColumn: 5,
      endRow: 2,
    })
    const slots = gridSlots(grid, placed).flat()
    const joined = slots.find((slot) => slot.address === "B2:F3")
    expect(joined).toMatchObject({ colspan: 5, rowspan: 2, typeLabel: "gaveta" })
    expect(slots.some((slot) => slot.address === "C2" || slot.address === "B3")).toBe(false)
    expect(slots.find((slot) => slot.address === "A1")).toMatchObject({ border: true, typeLabel: null })
  })

  it("aceita AA e marca fina", () => {
    expect(columnIndex("AA")).toBe(26)
    expect(columnLetter(26)).toBe("AA")
    const wide = buildFrontGrid("1400", "500", 5)
    expect(wide.ok).toBe(true)
    if (!wide.ok) return
    const placed = placeFrontRegions(wide.grid, [region("AA2:AB3", "travessa", { fina: true })])
    expect(placed.warnings).toEqual([])
    expect(placed.placements[0]).toMatchObject({ type: "travessa", fina: true, startColumn: 26 })
    const slot = gridSlots(wide.grid, placed).flat().find((item) => item.typeLabel === "travessa")
    expect(slot).toMatchObject({ fina: true, address: "AA2:AB3" })
  })

  it("marca passa da borda e não inventa coluna", () => {
    const grid = sampleGrid()
    const columnsBefore = grid.columns
    const placed = placeFrontRegions(grid, [region("B2:ZZ2", "tampo")])
    expect(grid.columns).toBe(columnsBefore)
    expect(placed.warnings).toEqual([])
    expect(placed.placements[0]).toMatchObject({
      passaDaBorda: true,
      type: "tampo",
      endColumn: grid.columns - 1,
      label: "B2:ZZ2",
    })
    const outside = placeFrontRegions(grid, [region("ZA2:ZB3", "pé")])
    expect(outside.placements).toEqual([])
    expect(outside.warnings[0]?.text).toContain("não inventou células")
  })

  it("avisa retângulo inválido e sobreposição, sem desenhar", () => {
    const grid = sampleGrid()
    const placed = placeFrontRegions(grid, [
      region("B2:F", "gaveta"),
      region("B2:C3", "gaveta"),
      region("C3:D4", "porta"),
      region("F6:G7", "janela"),
    ])
    expect(placed.placements).toEqual([])
    expect(placed.warnings.map((warning) => warning.text).join(" ")).toContain("não é um retângulo fechado")
    expect(placed.warnings.map((warning) => warning.text).join(" ")).toContain("se sobrepõem")
    expect(placed.warnings.map((warning) => warning.text).join(" ")).toContain("não é um tipo da fachada")
    expect(gridSlots(grid, placed).flat().every((slot) => slot.typeLabel == null)).toBe(true)
  })

  it("não mexe no formulário: a grade só descreve a fachada", () => {
    const grid = sampleGrid()
    const placed = placeFrontRegions(grid, [region("B2:I4", "gaveta", { fina: true, passaDaBorda: true })])
    expect(placed.placements[0]).toMatchObject({ fina: true, passaDaBorda: true, type: "gaveta" })
    expect(Object.keys(placed)).toEqual(["placements", "warnings"])
  })
})

describe("fotos de referência, sem medida", () => {
  it("cada foto cabe na grade de exemplo e nomeia os tipos da fachada", () => {
    const grid = sampleGrid()
    expect(PHOTO_FRONT_FIXTURES.map((fixture) => fixture.id)).toEqual([
      "comoda-4-gavetas-rodape",
      "comoda-madeira-2x3",
      "comoda-3-largas-2-meias",
      "buffet-portas-nicho-rodizio",
      "comoda-2-pequenas-3-largas",
      "comoda-2x3-pe-afunilado",
    ])
    for (const fixture of PHOTO_FRONT_FIXTURES) {
      const placed = placeFrontRegions(grid, fixture.regions)
      expect(placed.warnings, fixture.id).toEqual([])
      expect(placed.placements, fixture.id).toHaveLength(fixture.regions.length)
    }

    const counts = (id: string, type: string) =>
      PHOTO_FRONT_FIXTURES.find((fixture) => fixture.id === id)?.regions.filter((item) => item.type === type).length

    expect(counts("comoda-4-gavetas-rodape", "gaveta")).toBe(4)
    expect(counts("comoda-4-gavetas-rodape", "base")).toBe(1)
    expect(PHOTO_FRONT_FIXTURES[0]?.regions[0]).toMatchObject({ type: "tampo", passaDaBorda: true })
    expect(counts("comoda-madeira-2x3", "gaveta")).toBe(6)
    expect(counts("comoda-madeira-2x3", "montante")).toBe(3)
    expect(PHOTO_FRONT_FIXTURES[1]?.regions.some((item) => item.type === "travessa" && item.fina)).toBe(true)
    expect(counts("comoda-3-largas-2-meias", "gaveta")).toBe(5)
    expect(counts("buffet-portas-nicho-rodizio", "porta")).toBe(2)
    expect(counts("buffet-portas-nicho-rodizio", "nicho")).toBe(1)
    expect(counts("buffet-portas-nicho-rodizio", "rodízio")).toBe(3)
    expect(counts("comoda-2-pequenas-3-largas", "gaveta")).toBe(5)
    expect(counts("comoda-2-pequenas-3-largas", "pé")).toBe(0)
    expect(counts("comoda-2x3-pe-afunilado", "gaveta")).toBe(6)
    expect(counts("comoda-2x3-pe-afunilado", "pé")).toBe(2)
  })
})
