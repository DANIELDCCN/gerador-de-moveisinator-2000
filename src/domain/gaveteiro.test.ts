import { describe, expect, it } from "vitest"
import carpentrySource from "../config/carpentry.ts?raw"
import { CARPENTRY } from "../config/carpentry"
import { referenceCatalog } from "../config/carpentry"
import { parseForm, sampleForm } from "../form/parse"
import { buildProjectPdf } from "../export/pdf"
import { generateProject } from "./project"
import { findPackingProblems, packParts } from "./packing"
import { SAMPLE_INPUT } from "./sample"
import { NO_BANDS } from "./edges"
import { splitOversizedParts } from "./joints"
import type { CutPart } from "./types"

function projectOf(input = SAMPLE_INPUT, config = CARPENTRY) {
  const result = generateProject(input, config)
  if (!result.ok) {
    throw new Error(result.errors.map((error) => error.message).join(" "))
  }
  return result.project
}

describe("gaveteiro 900 × 600 × 450, 4 gavetas, MDF 15", () => {
  const project = projectOf()

  it("desconta espessura, folga e corrediça", () => {
    expect(project.derived.sideDepthMm).toBe(447)
    expect(project.derived.innerWidthMm).toBe(570)
    expect(project.derived.openingHeightMm).toBe(790)
    expect(project.derived.frontWidthMm).toBe(564)
    expect(project.derived.frontHeightMm).toBeCloseTo(193.75, 5)
    expect(project.derived.boxOuterWidthMm).toBe(545)
    expect(project.derived.boxInnerWidthMm).toBe(515)
    expect(project.derived.boxHeightMm).toBeCloseTo(173.75, 5)
    expect(project.derived.slideLengthMm).toBe(400)
    expect(project.derived.maxSlideLengthMm).toBe(427)
    expect(project.derived.boxInnerDepthMm).toBe(370)
    expect(project.derived.backWidthMm).toBe(600)
    expect(project.derived.backHeightMm).toBe(820)
    expect(project.derived.plinthRailLengthMm).toBe(397)
    expect(project.derived.slideCenterFromFloorMm[0]).toBeCloseTo(785.125, 3)
  })

  it("gera peças positivas que cabem no móvel", () => {
    expect(project.parts.length).toBe(33)
    const envelope = Math.max(SAMPLE_INPUT.heightMm, SAMPLE_INPUT.widthMm, SAMPLE_INPUT.depthMm)
    for (const part of project.parts) {
      expect(part.aMm).toBeGreaterThan(0)
      expect(part.bMm).toBeGreaterThan(0)
      expect(part.thicknessMm).toBeGreaterThan(0)
      expect(part.aMm).toBeLessThanOrEqual(envelope + 0.01)
      expect(part.bMm).toBeLessThanOrEqual(envelope + 0.01)
    }
    const side = project.parts.find((part) => part.id === "L1")
    expect(side).toMatchObject({ aMm: 900, bMm: 447, thicknessMm: 15 })
    const fronts = project.parts.filter((part) => part.role === "drawer-front")
    expect(fronts).toHaveLength(4)
    expect(fronts.every((part) => part.aMm < SAMPLE_INPUT.widthMm && part.bMm < SAMPLE_INPUT.heightMm)).toBe(true)
  })

  it("fecha a conta da fita e da lista de materiais", () => {
    const raw = project.parts.reduce((sum, part) => sum + part.edgeBandMm, 0)
    expect(raw).toBeCloseTo(13096, 2)
    expect(project.edgeBand.rawMm).toBeCloseTo(raw, 5)
    expect(project.edgeBand.purchaseMeters).toBeGreaterThan(raw / 1000)
    const slides = project.bom.find((line) => line.id === "slides")
    expect(slides).toMatchObject({ quantity: 4, unit: "pares" })
    const handles = project.bom.find((line) => line.id === "handles")
    expect(handles?.quantity).toBe(4)
    const washers = project.bom.find((line) => line.id === "washers")
    expect(washers?.quantity).toBe(8)
    const glue = project.bom.find((line) => line.id === "glue")
    expect(glue?.quantity).toBeGreaterThanOrEqual(1)
    expect(project.steps.length).toBeGreaterThanOrEqual(8)
    expect(project.calculations.some((line) => line.includes("447"))).toBe(true)
  })

  it("encaixa as peças sem sobreposição e com poucas chapas", () => {
    expect(findPackingProblems(project.sheets)).toEqual([])
    const placed = project.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)
    expect(placed).toBe(project.parts.length)
    const thick = project.sheets.filter((sheet) => sheet.thicknessMm === 15)
    const thin = project.sheets.filter((sheet) => sheet.thicknessMm === 3)
    expect(thick.length).toBeGreaterThanOrEqual(1)
    expect(thick.length).toBeLessThanOrEqual(3)
    expect(thin.length).toBe(1)
    for (const sheet of project.sheets) {
      const thicknesses = new Set(sheet.placements.map((part) => part.thicknessMm))
      expect(thicknesses.size).toBe(1)
    }
  })
})

describe("cômoda 2 colunas × 3 gavetas", () => {
  const project = projectOf({
    ...SAMPLE_INPUT,
    projectName: "Cômoda de 2 colunas",
    heightMm: 800,
    widthMm: 1400,
    depthMm: 480,
    drawerCount: 3,
    columnCount: 2,
  })

  it("divide o vão, corta uma divisória e seis gavetas", () => {
    expect(project.derived.columnInnerWidthMm).toBe(677.5)
    expect(project.derived.totalDrawerCount).toBe(6)
    expect(project.derived.frontWidthMm).toBe(671.5)
    expect(project.derived.frontHeightMm).toBe(226)
    expect(project.derived.openingHeightMm).toBe(690)
    expect(project.derived.slideLengthMm).toBe(450)
    const divider = project.parts.filter((part) => part.role === "divider")
    expect(divider).toEqual([
      expect.objectContaining({ id: "DV", name: "Divisória", aMm: 690, bMm: 477, thicknessMm: 15 }),
    ])
    expect(project.parts.filter((part) => part.role === "drawer-front")).toHaveLength(6)
    expect(project.parts.filter((part) => part.id.startsWith("G"))).toHaveLength(30)
    expect(project.bom.find((line) => line.id === "slides")?.quantity).toBe(6)
    const top = project.parts.find((part) => part.id === "TP")
    expect(top?.aMm).toBe(project.derived.innerWidthMm)
    expect(findPackingProblems(project.sheets)).toEqual([])
    expect(project.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)).toBe(project.parts.length)
    expect(project.steps.some((step) => step.id === "divider")).toBe(true)
  })

  it("mantém o kerf quando a largura é 1200 mm", () => {
    const narrow = projectOf({
      ...SAMPLE_INPUT,
      heightMm: 800,
      widthMm: 1200,
      depthMm: 480,
      drawerCount: 3,
      columnCount: 2,
    })
    expect(findPackingProblems(narrow.sheets)).toEqual([])
    expect(narrow.parts.filter((part) => part.role === "divider")).toHaveLength(1)
    expect(narrow.derived.totalDrawerCount).toBe(6)
  })
})

describe("faixas mistas: largura toda e duas metades", () => {
  const project = projectOf({
    ...SAMPLE_INPUT,
    projectName: "Três largas e duas metades",
    drawerCount: 4,
    columnCount: 1,
    drawerRows: ["cheia", "cheia", "cheia", "meia"],
  })

  it("corta três frentes largas, duas metades e uma divisória curta", () => {
    expect(project.derived.mixedRows).toBe(true)
    expect(project.derived.totalDrawerCount).toBe(5)
    expect(project.derived.frontHeightMm).toBeCloseTo(193.75, 5)
    const fronts = project.parts.filter((part) => part.role === "drawer-front")
    expect(fronts.map((part) => part.aMm)).toEqual([564, 564, 564, 271.5, 271.5])
    const divider = project.parts.filter((part) => part.role === "divider")
    expect(divider).toHaveLength(1)
    expect(divider[0]?.id).toBe("DV")
    expect(divider[0]?.aMm).toBeCloseTo(193.75 + 2 * 3, 5)
    expect(project.calculations.join(" ")).toContain("A divisória só cobre as faixas de duas metades")
    expect(project.calculations.join(" ")).not.toContain("Sem divisória")
    expect(project.bom.find((line) => line.id === "slides")?.quantity).toBe(5)
    const pdf = buildProjectPdf(project, new Date("2026-01-15T12:00:00Z"), false).output("arraybuffer")
    const pdfRaw = new TextDecoder("latin1").decode(pdf)
    expect(pdfRaw).toContain("duas metades")
    expect(findPackingProblems(project.sheets)).toEqual([])
    expect(project.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)).toBe(
      project.parts.filter((part) => part.cutFromSheet).length,
    )
  })

  it("a pilha de 4 gavetas iguais continua sem divisória", () => {
    const even = projectOf()
    expect(even.derived.mixedRows).toBe(false)
    expect(even.derived.drawerRows).toEqual(["cheia", "cheia", "cheia", "cheia"])
    expect(even.parts.filter((part) => part.role === "divider")).toHaveLength(0)
    expect(even.parts.filter((part) => part.role === "drawer-front").every((part) => part.aMm === 564)).toBe(true)
  })
})

describe("travessas e montantes", () => {
  it("corta a de cima e a de baixo com alturas diferentes e não mexe no vão da caixa", () => {
    const project = projectOf({
      ...SAMPLE_INPUT,
      topRailHeightMm: 80,
      bottomRailHeightMm: 40,
      edgeStileMm: 60,
      centerStileMm: 0,
    })
    expect(project.derived.openingHeightMm).toBe(790)
    expect(project.derived.drawerZoneHeightMm).toBe(670)
    expect(project.derived.frontHeightMm).toBeCloseTo((670 - 5 * 3) / 4, 5)
    const rails = project.parts.filter((part) => part.role === "rail")
    expect(rails.map((part) => [part.id, part.bMm])).toEqual([
      ["TC", 80],
      ["TB", 40],
    ])
    const stiles = project.parts.filter((part) => part.role === "stile")
    expect(stiles.map((part) => part.id)).toEqual(["ME", "MD"])
    expect(stiles[0]?.bMm).toBe(60)
    expect(project.parts.some((part) => part.role === "frame")).toBe(false)
    expect(project.parts.filter((part) => part.role === "divider")).toHaveLength(0)
    expect(findPackingProblems(project.sheets)).toEqual([])
  })
})

describe("validação", () => {
  it("recusa corrediça maior que o vão", () => {
    const result = generateProject({ ...SAMPLE_INPUT, slideLengthMm: 550 })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.some((error) => error.field === "slideLengthMm")).toBe(true)
  })

  it("recusa 3 colunas", () => {
    const result = generateProject({ ...SAMPLE_INPUT, columnCount: 3 })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.some((error) => error.field === "columnCount")).toBe(true)
  })

  it("recusa gavetas demais para a altura", () => {
    const result = generateProject({
      ...SAMPLE_INPUT,
      heightMm: 350,
      drawerCount: 4,
    })
    expect(result.ok).toBe(false)
  })

  it("aceita 18 mm sem roda-pé", () => {
    const result = generateProject({
      ...SAMPLE_INPUT,
      heightMm: 800,
      widthMm: 500,
      depthMm: 400,
      thicknessMm: 18,
      backThicknessMm: 6,
      drawerCount: 3,
      plinthEnabled: false,
    })
    expect(result.ok).toBe(true)
  })

  it("troca a lista para minifix quando o arquivo pede", () => {
    const project = projectOf(SAMPLE_INPUT, { ...CARPENTRY, cornerFastener: "minifix" })
    expect(project.bom.some((line) => line.id === "minifix")).toBe(true)
    expect(project.bom.some((line) => line.id === "dowels")).toBe(true)
  })
})

describe("formulário e referências", () => {
  it("o exemplo da tela é o mesmo da conta", () => {
    const parsed = parseForm(sampleForm())
    expect(parsed.errors).toEqual([])
    expect(parsed.input).toEqual(SAMPLE_INPUT)
  })

  it("marca os valores de referência para confirmação", () => {
    const markers = carpentrySource.match(/\[CONFIRMAR\]/g) ?? []
    expect(markers.length).toBeGreaterThanOrEqual(40)
    for (const entry of referenceCatalog()) {
      expect(entry.why).toContain("[CONFIRMAR]")
    }
  })

})

describe("cômoda com pés, moldura e tampo com sobra", () => {
  const project = projectOf({
    ...SAMPLE_INPUT,
    projectName: "Cômoda da foto",
    heightMm: 800,
    widthMm: 1400,
    depthMm: 480,
    drawerCount: 3,
    columnCount: 2,
    plinthEnabled: false,
    feetEnabled: true,
    feetHeightMm: 120,
    topOverhangMm: 20,
    frame: "base",
    frameHeightMm: 40,
  })

  it("levanta o corpo, corta quatro pés retos e não faz roda-pé", () => {
    expect(project.derived.feetHeightMm).toBe(120)
    expect(project.derived.plinthActive).toBe(false)
    expect(project.derived.sideHeightMm).toBe(800 - 120 - 15)
    expect(project.parts.filter((part) => part.role === "foot")).toHaveLength(4)
    expect(project.parts.some((part) => part.role.startsWith("plinth"))).toBe(false)
    const foot = project.parts.find((part) => part.id === "PE1")
    expect(foot).toMatchObject({
      aMm: 120,
      bMm: CARPENTRY.defaultFeetSectionMm,
      thicknessMm: CARPENTRY.defaultFeetSectionMm,
    })
    expect(foot?.note.toLowerCase()).toContain("reto")
    expect(foot?.note.toLowerCase()).not.toContain("curva no corte")
    expect(project.parts.find((part) => part.id === "L1")?.aMm).toBe(project.derived.sideHeightMm)
  })

  it("aumenta o tampo na largura e na profundidade e desenha a moldura da base", () => {
    const top = project.parts.find((part) => part.id === "TP")
    expect(top).toMatchObject({ aMm: 1400 + 40, bMm: 480 + 20 })
    expect(top!.aMm).toBeGreaterThan(project.input.widthMm)
    expect(top!.bMm).toBeGreaterThan(project.input.depthMm)
    expect(project.derived.topSitsOnCarcass).toBe(true)
    const frames = project.parts.filter((part) => part.role === "frame")
    expect(frames.map((part) => part.id)).toEqual(["MBF", "MBL1", "MBL2"])
    expect(frames.every((part) => part.bMm === 40)).toBe(true)
    expect(frames[0]?.note.toLowerCase()).toContain("reta")
  })

  it("mantém seis gavetas, corrediças, fita e um corte sem sobreposição", () => {
    expect(project.derived.totalDrawerCount).toBe(6)
    expect(project.derived.columnInnerWidthMm).toBe(677.5)
    expect(project.parts.filter((part) => part.role === "drawer-front")).toHaveLength(6)
    expect(project.bom.find((line) => line.id === "slides")?.quantity).toBe(6)
    const raw = project.parts.reduce((sum, part) => sum + part.edgeBandMm, 0)
    expect(project.edgeBand.rawMm).toBeCloseTo(raw, 5)
    expect(findPackingProblems(project.sheets)).toEqual([])
    const cut = project.parts.filter((part) => part.cutFromSheet)
    expect(project.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)).toBe(cut.length)
    expect(project.steps.some((step) => step.id === "feet")).toBe(true)
    expect(project.steps.some((step) => step.id === "frame")).toBe(true)
  })
})

describe("emenda quando a peça passa da chapa", () => {
  it("divide 3200 × 1800 na chapa 2750 × 1850 e ocupa duas chapas", () => {
    const panel = oversized("PX", 3200, 1800)
    const split = splitOversizedParts([panel], {
      sheetLengthMm: CARPENTRY.defaultSheetLengthMm,
      sheetWidthMm: CARPENTRY.defaultSheetWidthMm,
      marginMm: CARPENTRY.defaultSheetMarginMm,
      minPartMm: CARPENTRY.minPartMm,
    })
    expect(split.errors).toEqual([])
    expect(split.parts).toHaveLength(2)
    expect(split.parts[0]?.aMm + split.parts[1]!.aMm).toBeCloseTo(3200, 3)
    expect(split.parts.every((part) => part.note.toLowerCase().includes("emenda"))).toBe(true)
    expect(split.parts[0]?.joint?.short).toMatch(/1\.600/)
    expect(split.parts[0]?.joint?.place).toMatch(/3\.200/)
    expect(split.parts[0]?.joint?.place.toLowerCase()).toMatch(/meio/)
    const packed = packParts(
      split.parts.map((part) => ({
        id: part.id,
        name: part.name,
        aMm: part.aMm,
        bMm: part.bMm,
        thicknessMm: part.thicknessMm,
        material: part.material,
        jointLabel: part.joint?.short ?? null,
      })),
      {
        sheetLengthMm: CARPENTRY.defaultSheetLengthMm,
        sheetWidthMm: CARPENTRY.defaultSheetWidthMm,
        kerfMm: CARPENTRY.defaultKerfMm,
        marginMm: CARPENTRY.defaultSheetMarginMm,
      },
    )
    expect(packed.unplaced).toEqual([])
    expect(packed.sheets).toHaveLength(2)
    expect(packed.sheets.every((sheet) => sheet.placements.length === 1)).toBe(true)
    expect(findPackingProblems(packed.sheets)).toEqual([])
  })

  it("no projeto, a lateral maior que a chapa vira dois trechos em chapas diferentes", () => {
    const project = projectOf({
      ...SAMPLE_INPUT,
      projectName: "Lateral emendada",
      heightMm: 2000,
      plinthEnabled: false,
      sheetLengthMm: 1200,
      sheetWidthMm: 800,
    })
    const halves = project.parts.filter((part) => part.id.startsWith("L1-"))
    expect(halves).toHaveLength(2)
    expect(halves[0]?.joint?.sourceId).toBe("L1")
    expect(halves[0]?.note).toMatch(/1\.000/)
    expect(halves.map((part) => part.note).join(" ").toLowerCase()).toContain("emenda")
    expect(halves[0]!.aMm + halves[1]!.aMm).toBeCloseTo(2000, 3)
    const sheetsOf = (id: string) => project.sheets.find((sheet) => sheet.placements.some((part) => part.id === id))?.number
    expect(sheetsOf(halves[0]!.id)).not.toBe(sheetsOf(halves[1]!.id))
    expect(project.sheets.length).toBeGreaterThanOrEqual(2)
    expect(findPackingProblems(project.sheets)).toEqual([])
    expect(project.steps.some((step) => step.id === "joints")).toBe(true)
    const label = project.sheets.flatMap((sheet) => sheet.placements).find((part) => part.id === halves[0]!.id)
    expect(label?.jointLabel?.toLowerCase()).toContain("emenda")
  })
})

describe("material por parte", () => {
  const project = projectOf({
    ...SAMPLE_INPUT,
    projectName: "Materiais mistos",
    plinthEnabled: false,
    feetEnabled: true,
    feetHeightMm: 120,
    materials: {
      carcass: "madeira-macica",
      back: "compensado",
      fronts: "mdf",
      drawerBox: "mdf",
      feet: "metal",
    },
  })

  it("separa o plano por material e tira o metal da chapa", () => {
    expect(project.parts.find((part) => part.id === "L1")?.material).toBe("Madeira maciça 15 mm")
    expect(project.parts.find((part) => part.id === "L1")?.edgeBandMm).toBe(0)
    expect(project.parts.find((part) => part.id === "TR")?.material).toBe("Compensado 3 mm")
    expect(project.parts.find((part) => part.id === "F1")?.material).toBe("MDF 15 mm")
    expect(project.parts.find((part) => part.id === "G1FU")?.material).toBe("Compensado 3 mm")
    const feet = project.parts.filter((part) => part.role === "foot")
    expect(feet).toHaveLength(4)
    expect(feet.every((part) => part.cutFromSheet === false && part.material === "Metal")).toBe(true)
    const materials = new Set(project.sheets.map((sheet) => sheet.material))
    expect(materials.has("Madeira maciça 15 mm")).toBe(true)
    expect(materials.has("Compensado 3 mm")).toBe(true)
    expect(materials.has("MDF 15 mm")).toBe(true)
    expect([...materials].some((material) => material.toLowerCase().includes("metal"))).toBe(false)
    expect(project.sheets.some((sheet) => sheet.placements.some((part) => part.id.startsWith("PE")))).toBe(false)
    expect(project.bom.some((line) => line.item.includes("Metal") && line.detail.includes("compra pronta"))).toBe(true)
    expect(project.bom.some((line) => line.item.includes("Madeira maciça"))).toBe(true)
    expect(project.bom.some((line) => line.item.includes("Compensado"))).toBe(true)
    expect(findPackingProblems(project.sheets)).toEqual([])
    const cut = project.parts.filter((part) => part.cutFromSheet)
    expect(project.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)).toBe(cut.length)
  })
})

function oversized(id: string, aMm: number, bMm: number): CutPart {
  return {
    id,
    name: "Painel",
    role: "back",
    aMm,
    bMm,
    axisNote: "comprimento × largura",
    thicknessMm: 15,
    material: "MDF 15 mm",
    edgeBandMm: 0,
    note: "Peça de teste.",
    bands: NO_BANDS,
    cutFromSheet: true,
    joint: null,
  }
}
