import { describe, expect, it } from "vitest"
import { CARPENTRY } from "../config/carpentry"
import { sampleForm } from "../form/parse"
import { FIXTURE_GRID, PHOTO_FRONT_FIXTURES } from "./fixtures/frontRegions"
import { buildFrontGrid } from "./grid"
import { photoFieldsAfterEdit } from "./merge"
import { placeFrontRegions } from "./regions"
import { applyPhotoReading, FEET_AND_BASE_RULE, translateFrontGrid } from "./translate"
import type { GeminiFurnitureReading } from "./types"

function gridOfFixture() {
  const built = buildFrontGrid(FIXTURE_GRID.widthMm, FIXTURE_GRID.heightMm, FIXTURE_GRID.cellCm)
  if (!built.ok) throw new Error(built.message)
  return built.grid
}

function placed(id: string) {
  const fixture = PHOTO_FRONT_FIXTURES.find((item) => item.id === id)
  if (!fixture) throw new Error(id)
  const placedRegions = placeFrontRegions(gridOfFixture(), fixture.regions)
  expect(placedRegions.warnings).toEqual([])
  return placedRegions.placements
}

const reading = (extra: Partial<GeminiFurnitureReading> = {}): GeminiFurnitureReading => ({
  isFurniture: true,
  furnitureType: "gaveteiro",
  drawerCount: 9,
  columnCount: 2,
  doorCount: 2,
  proportions: { height: 2, width: 1, depth: 0.5 },
  estimatedCm: null,
  knownObject: null,
  confidence: 0.5,
  notes: "",
  raisedFeet: "sim",
  topOverhang: "nao",
  frame: "ambas",
  regions: [],
  ...extra,
})

describe("tradução da grade para o gaveteiro", () => {
  it("a cômoda de 4 gavetas com base liga o roda-pé e marca da foto", () => {
    const form = { ...sampleForm(), plinthEnabled: false, feetEnabled: true, topOverhangMm: "0" }
    const result = translateFrontGrid(gridOfFixture(), placed("comoda-4-gavetas-rodape"), form)
    expect(result.warnings).toEqual([])
    expect(result.patch).toMatchObject({
      drawerCount: "4",
      columnCount: "1",
      feetEnabled: false,
      plinthEnabled: true,
      topOverhangMm: String(CARPENTRY.defaultTopOverhangMm),
    })
    expect(result.patch.frame).toBeUndefined()
    expect(result.lines.find((line) => line.id === "feet")?.text).toContain("O roda-pé liga")
    expect(result.lines.find((line) => line.id === "overhang")?.text).toContain("estimativa")
    const tags = ["plinthEnabled", "feetEnabled", "drawerCount", "columnCount", "topOverhangMm"] as const
    for (const field of tags) expect(result.patch[field]).toBeDefined()
    expect(photoFieldsAfterEdit(tags, { plinthEnabled: false })).toEqual([
      "feetEnabled",
      "drawerCount",
      "columnCount",
      "topOverhangMm",
    ])
  })

  it("pés na grade desligam o roda-pé", () => {
    const form = sampleForm()
    expect(form.plinthEnabled).toBe(true)
    const wood = translateFrontGrid(gridOfFixture(), placed("comoda-madeira-2x3"), form)
    expect(wood.patch).toMatchObject({ drawerCount: "3", columnCount: "2", feetEnabled: true, plinthEnabled: false })
    expect(wood.patch.frame).toBeUndefined()
    expect(wood.patch.topOverhangMm).toBeUndefined()
    expect(wood.warnings).toEqual([])
    expect(wood.patch.topRailHeightMm).toBe("50")
    expect(wood.patch.bottomRailHeightMm).toBe("50")
    expect(wood.patch.edgeStileMm).toBe("50")
    expect(wood.patch.centerStileMm).toBe("50")
    expect(wood.lines.find((line) => line.id === "bottom-rail")?.text).toContain("fina")
    expect(wood.lines.find((line) => line.id === "top-rail")?.text).toContain("Não é moldura")

    const tapered = translateFrontGrid(gridOfFixture(), placed("comoda-2x3-pe-afunilado"), form)
    expect(tapered.patch).toMatchObject({ drawerCount: "3", columnCount: "2", feetEnabled: true, plinthEnabled: false })
    expect(tapered.warnings).toEqual([])
  })

  it("pé e base juntos não deixam o formulário pela metade", () => {
    const grid = gridOfFixture()
    const regions = placeFrontRegions(grid, [
      ...PHOTO_FRONT_FIXTURES[0]!.regions,
      { range: "C12:D12", type: "pé", fina: false, passaDaBorda: false },
    ])
    const result = translateFrontGrid(grid, regions.placements, sampleForm())
    expect(result.patch.feetEnabled).toBe(true)
    expect(result.patch.plinthEnabled).toBe(false)
    expect(result.warnings).toContain(FEET_AND_BASE_RULE)
    expect(result.lines.find((line) => line.id === "feet")?.text).toContain(FEET_AND_BASE_RULE)
  })

  it("gaveta de meia largura ou porta não mudam gavetas nem colunas", () => {
    const form = sampleForm()
    const mixed = translateFrontGrid(gridOfFixture(), placed("comoda-3-largas-2-meias"), form)
    expect(mixed.patch.drawerRows).toBe("cheia,cheia,cheia,meia")
    expect(mixed.patch.drawerCount).toBe("4")
    expect(mixed.patch.columnCount).toBe("1")
    expect(mixed.patch.plinthEnabled).toBe(true)
    expect(mixed.patch.feetEnabled).toBe(false)
    expect(mixed.warnings.join(" ")).not.toContain("não muda")

    const smallTop = translateFrontGrid(gridOfFixture(), placed("comoda-2-pequenas-3-largas"), form)
    expect(smallTop.patch.drawerRows).toBe("meia,cheia,cheia,cheia")
    expect(smallTop.patch.drawerCount).toBe("4")
    expect(smallTop.warnings).toEqual([])

    const buffet = translateFrontGrid(gridOfFixture(), placed("buffet-portas-nicho-rodizio"), form)
    expect(buffet.patch.drawerCount).toBeUndefined()
    expect(buffet.patch.columnCount).toBeUndefined()
    expect(buffet.patch.feetEnabled).toBeUndefined()
    expect(buffet.patch.plinthEnabled).toBeUndefined()
    expect(buffet.patch.frame).toBeUndefined()
    const text = buffet.warnings.join(" ")
    expect(text).toContain("porta")
    expect(text).toContain("nicho")
    expect(text).toContain("rodízio")
    expect(text).toContain("não são largura toda nem duas metades iguais")
  })

  it("com faixas na leitura, o chute solto de pés e gavetas não entra", () => {
    const fixture = PHOTO_FRONT_FIXTURES[0]!
    const form = { ...sampleForm(), plinthEnabled: false }
    const result = applyPhotoReading(
      {
        heightMm: 500,
        widthMm: 400,
        depthMm: 450,
        drawerCount: 4,
        columnCount: 1,
        feetEnabled: false,
        feetHeightMm: 120,
        topOverhangMm: 0,
        frame: "nenhuma",
        frameHeightMm: 40,
        plinthEnabled: false,
        raw: {
          height: "500",
          width: "400",
          depth: "450",
          drawers: "4",
          columns: "1",
          feetHeight: "120",
          overhang: "0",
          frame: "nenhuma",
          frameHeight: "40",
        },
        occupied: { height: true, width: true, depth: true, drawers: true, columns: true },
      },
      reading({ regions: fixture.regions, raisedFeet: "sim", drawerCount: 9, columnCount: 2, frame: "ambas" }),
      gridOfFixture(),
      form,
    )
    expect(result.patch.drawerCount).toBe("4")
    expect(result.patch.columnCount).toBe("1")
    expect(result.patch.feetEnabled).toBe(false)
    expect(result.patch.plinthEnabled).toBe(true)
    expect(result.patch.frame).toBeUndefined()
    expect(result.lines.every((line) => line.text.toLowerCase().includes("estimativa"))).toBe(true)
  })
})
