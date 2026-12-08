import type { CarpentryConfig } from "../config/carpentry"
import { formatCut, formatMetersFromMm, formatNumber } from "./format"
import { screwsAlong } from "./gaveteiro"
import type { BomLine, CutPart, CutSheet, DerivedDimensions, EdgeBandSummary, GaveteiroInput } from "./types"

export function edgeBandWidthMm(panelThicknessMm: number, config: CarpentryConfig): number {
  return panelThicknessMm <= 15 ? config.edgeBandWidthUpTo15Mm : config.edgeBandWidthAbove15Mm
}

export function summarizeEdgeBand(
  parts: CutPart[],
  panelThicknessMm: number,
  config: CarpentryConfig,
): EdgeBandSummary {
  const rawMm = parts.reduce((sum, part) => sum + part.edgeBandMm, 0)
  const withWasteMm = rawMm * config.edgeBandingWasteFactor
  const purchaseMeters = Math.ceil((withWasteMm / 1000) * 2) / 2
  return {
    rawMm,
    withWasteMm,
    purchaseMeters,
    widthMm: edgeBandWidthMm(panelThicknessMm, config),
  }
}

export function handlesForProject(frontWidthMm: number, drawerCount: number, config: CarpentryConfig): number {
  const perDrawer = frontWidthMm >= config.doubleHandleWidthMm ? 2 : 1
  return drawerCount * perDrawer
}

function carcassScrewDetail(input: GaveteiroInput, config: CarpentryConfig): string {
  const divider = input.columnCount === 2 ? " Inclui a divisória no tampo e na base." : ""
  if (config.cornerFastener === "parafuso") {
    return `Cantos da caixa (tampo e base nas laterais) e quadro do roda-pé, com cola.${divider}`
  }
  return `Quadro do roda-pé. Os cantos da caixa usam minifix.${divider}`
}

function glueMeters(input: GaveteiroInput, derived: DerivedDimensions): number {
  let mm = 4 * derived.sideDepthMm
  mm += derived.dividerSpans.length * 2 * derived.sideDepthMm
  if (derived.plinthActive) {
    mm += 4 * derived.plinthHeightMm
    mm += 2 * derived.innerWidthMm
  }
  if (derived.feetHeightMm > 0) mm += 4 * derived.feetSectionMm
  if (derived.hasBaseFrame) mm += input.widthMm + 2 * input.depthMm
  if (derived.hasTopFrame) mm += input.widthMm + 2 * input.depthMm
  if (derived.topRailHeightMm > 0) mm += derived.innerWidthMm
  if (derived.bottomRailHeightMm > 0) mm += derived.innerWidthMm
  if (derived.edgeStileMm > 0) mm += 2 * derived.drawerZoneHeightMm
  if (derived.centerStileMm > 0) mm += derived.drawerZoneHeightMm
  mm += derived.totalDrawerCount * 4 * derived.boxHeightMm
  for (const face of derived.facade) {
    mm += 2 * (face.boxInnerWidthMm + derived.boxInnerDepthMm)
  }
  return mm / 1000
}

export function buildBom(
  input: GaveteiroInput,
  derived: DerivedDimensions,
  parts: CutPart[],
  sheets: CutSheet[],
  config: CarpentryConfig,
): { lines: BomLine[]; edgeBand: EdgeBandSummary } {
  const edgeBand = summarizeEdgeBand(parts, input.thicknessMm, config)
  const lines: BomLine[] = []

  const materials = [...new Set(sheets.map((sheet) => sheet.material))]
  for (const material of materials) {
    const ofMaterial = sheets.filter((sheet) => sheet.material === material)
    lines.push({
      id: `sheet-${material}`,
      item: `Chapa de ${material}`,
      quantity: ofMaterial.length,
      unit: ofMaterial.length === 1 ? "chapa" : "chapas",
      quantityLabel: String(ofMaterial.length),
      detail: `${formatNumber(input.sheetLengthMm)} × ${formatNumber(input.sheetWidthMm)} mm. Plano de corte só deste material. Sem chapa reserva.`,
      includedWith: null,
    })
  }

  const purchased = new Map<string, CutPart[]>()
  for (const part of parts) {
    if (part.cutFromSheet) continue
    const key = `${part.name}|${part.material}|${part.aMm}|${part.bMm}|${part.thicknessMm}`
    const list = purchased.get(key)
    if (list) list.push(part)
    else purchased.set(key, [part])
  }
  for (const group of purchased.values()) {
    const part = group[0]!
    lines.push({
      id: `pronto-${part.id}`,
      item: `${part.name} de ${part.material}`,
      quantity: group.length,
      unit: "un",
      quantityLabel: String(group.length),
      detail: `${formatCut(part.aMm, part.bMm, part.thicknessMm)}. ${part.note} Não entra no plano de corte: compra pronta.`,
      includedWith: null,
    })
  }

  const bandByWidth = new Map<number, number>()
  for (const part of parts) {
    if (part.edgeBandMm <= 0) continue
    const width = edgeBandWidthMm(part.thicknessMm, config)
    bandByWidth.set(width, (bandByWidth.get(width) ?? 0) + part.edgeBandMm)
  }
  for (const [width, rawMm] of bandByWidth) {
    const withWasteMm = rawMm * config.edgeBandingWasteFactor
    const purchaseMeters = Math.ceil((withWasteMm / 1000) * 2) / 2
    lines.push({
      id: `edge-band-${width}`,
      item: `Fita de borda ${formatNumber(width)} mm`,
      quantity: purchaseMeters,
      unit: "m",
      quantityLabel: purchaseMeters.toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }),
      detail: `Medido ${formatMetersFromMm(rawMm)}, com perda de ${formatNumber((config.edgeBandingWasteFactor - 1) * 100)}% fica ${formatMetersFromMm(withWasteMm)}. Compra arredondada para ${purchaseMeters.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m.`,
      includedWith: null,
    })
  }

  const cornerJoints = 4
  const carcassScrews =
    config.cornerFastener === "parafuso"
      ? cornerJoints * screwsAlong(derived.sideDepthMm, config.screwSpacingMm, config.minScrewsPerJoint)
      : 0
  const plinthScrews = derived.plinthActive
    ? 4 * config.plinthScrewsPerCorner +
      2 * screwsAlong(derived.innerWidthMm, config.screwSpacingMm, config.minScrewsPerJoint)
    : 0
  const feetScrews = derived.feetHeightMm > 0 ? 4 * config.minScrewsPerJoint : 0
  const frameRuns =
    (derived.hasBaseFrame ? 1 : 0) + (derived.hasTopFrame ? 1 : 0)
  const frameScrews =
    frameRuns *
    (screwsAlong(input.widthMm, config.screwSpacingMm, config.minScrewsPerJoint) +
      2 * screwsAlong(input.depthMm, config.screwSpacingMm, config.minScrewsPerJoint))
  const faceScrews =
    (derived.topRailHeightMm > 0 ? screwsAlong(derived.innerWidthMm, config.screwSpacingMm, config.minScrewsPerJoint) : 0) +
    (derived.bottomRailHeightMm > 0 ? screwsAlong(derived.innerWidthMm, config.screwSpacingMm, config.minScrewsPerJoint) : 0) +
    (derived.edgeStileMm > 0 ? 2 * screwsAlong(derived.drawerZoneHeightMm, config.screwSpacingMm, config.minScrewsPerJoint) : 0) +
    (derived.centerStileMm > 0 ? screwsAlong(derived.drawerZoneHeightMm, config.screwSpacingMm, config.minScrewsPerJoint) : 0)
  let jointScrews = 0
  for (const part of parts) {
    for (const seam of part.joint?.ownedSeamMm ?? []) {
      jointScrews += screwsAlong(seam, config.screwSpacingMm, config.minScrewsPerJoint)
    }
  }
  const dividerScrews =
    derived.dividerSpans.length *
    2 *
    screwsAlong(derived.sideDepthMm, config.screwSpacingMm, config.minScrewsPerJoint)
  const structuralScrews = carcassScrews + plinthScrews + dividerScrews + feetScrews + frameScrews + faceScrews + jointScrews
  if (structuralScrews > 0) {
    lines.push({
      id: "carcass-screws",
      item: `Parafuso ${config.carcassScrewLabel}`,
      quantity: structuralScrews,
      unit: "un",
      quantityLabel: String(structuralScrews),
      detail: carcassScrewDetail(input, config),
      includedWith: null,
    })
  }

  if (config.cornerFastener === "minifix") {
    const sets = cornerJoints * config.minifixPerCorner
    lines.push({
      id: "minifix",
      item: "Minifix",
      quantity: sets,
      unit: "conjuntos",
      quantityLabel: String(sets),
      detail: `${config.minifixPerCorner} por canto, em 4 cantos da caixa.`,
      includedWith: null,
    })
    const dowels = cornerJoints * config.dowelsPerCorner
    lines.push({
      id: "dowels",
      item: "Cavilha",
      quantity: dowels,
      unit: "un",
      quantityLabel: String(dowels),
      detail: `${config.dowelsPerCorner} por canto da caixa, junto com o minifix.`,
      includedWith: null,
    })
  }

  const backPerimeter = 2 * (derived.backWidthMm + derived.backHeightMm)
  const backScrews = Math.max(config.minBackScrews, Math.ceil(backPerimeter / config.backScrewSpacingMm))
  lines.push({
    id: "back-screws",
    item: `Parafuso ${config.backScrewLabel}`,
    quantity: backScrews,
    unit: "un",
    quantityLabel: String(backScrews),
    detail: "Painel traseiro pregado por trás, no perímetro.",
    includedWith: null,
  })

  const drawerScrews =
    derived.totalDrawerCount *
    (4 * config.screwsPerDrawerCorner + config.screwsPerDrawerBottom + config.screwsPerDrawerFront)
  lines.push({
    id: "drawer-screws",
    item: `Parafuso ${config.drawerScrewLabel}`,
    quantity: drawerScrews,
    unit: "un",
    quantityLabel: String(drawerScrews),
    detail: "Cantos da gaveta, fundo e fixação da frente por dentro.",
    includedWith: null,
  })

  const slideType = config.slideTypes.find((type) => type.id === input.slideTypeId)
  lines.push({
    id: "slides",
    item: `Corrediça ${slideType?.label ?? "telescópica"}, ${formatNumber(derived.slideLengthMm)} mm`,
    quantity: derived.totalDrawerCount,
    unit: derived.totalDrawerCount === 1 ? "par" : "pares",
    quantityLabel: String(derived.totalDrawerCount),
    detail: derived.mixedRows
      ? "Um par por gaveta. Há faixa na largura toda e faixa com duas metades."
      : input.columnCount === 2
        ? `Um par por gaveta. ${input.drawerCount} gavetas em cada uma das 2 colunas.`
        : "Um par por gaveta.",
    includedWith: null,
  })

  const slideScrews = derived.totalDrawerCount * 2 * config.screwsPerSlide
  lines.push({
    id: "slide-screws",
    item: "Parafuso de corrediça",
    quantity: slideScrews,
    unit: "un",
    quantityLabel: String(slideScrews),
    detail: "Use os que vierem no par. Esta linha é só conferência.",
    includedWith: "par de corrediças",
  })

  const handles = derived.facade.reduce(
    (sum, face) => sum + (face.frontWidthMm >= config.doubleHandleWidthMm ? 2 : 1),
    0,
  )
  const perDrawer = derived.totalDrawerCount > 0 ? handles / derived.totalDrawerCount : 0
  lines.push({
    id: "handles",
    item: "Puxador",
    quantity: handles,
    unit: handles === 1 ? "un" : "un",
    quantityLabel: String(handles),
    detail:
      perDrawer > 1
        ? "Dois por gaveta, porque a frente passou do limite de largura."
        : "Um por gaveta, no centro da frente.",
    includedWith: null,
  })

  lines.push({
    id: "handle-screws",
    item: `Parafuso de puxador ${config.handleScrewLabel}`,
    quantity: handles * config.screwsPerHandle,
    unit: "un",
    quantityLabel: String(handles * config.screwsPerHandle),
    detail: "Conferir com o puxador. Muitos já trazem o parafuso.",
    includedWith: "puxador",
  })

  lines.push({
    id: "washers",
    item: "Arruela de puxador",
    quantity: handles * config.washersPerHandle,
    unit: "un",
    quantityLabel: String(handles * config.washersPerHandle),
    detail: "Uma arruela por parafuso de puxador, do lado de dentro da frente.",
    includedWith: null,
  })

  const meters = glueMeters(input, derived)
  const grams = meters * config.glueGramsPerMeter
  const bottles = Math.max(1, Math.ceil(grams / config.glueBottleGrams))
  lines.push({
    id: "glue",
    item: `Cola PVA branca, frasco de ${formatNumber(config.glueBottleGrams)} g`,
    quantity: bottles,
    unit: bottles === 1 ? "frasco" : "frascos",
    quantityLabel: String(bottles),
    detail: `Estimativa de ${formatNumber(grams)} g em ${formatNumber(meters)} m de junta. Não é dosagem de bancada.`,
    includedWith: null,
  })

  return { lines, edgeBand }
}
