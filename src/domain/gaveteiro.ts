import type { CarpentryConfig } from "../config/carpentry"
import { CARPENTRY } from "../config/carpentry"
import { NO_BANDS, edgeBandLength } from "./edges"
import { formatMm, formatNumber, materialName } from "./format"
import { isMaterialId, materialIsSheet, materialOption, type MaterialId } from "./materials"
import { describeRows, dividerSpansOf, drawerRowsOf, facadeOf, isDrawerRow, isUniformFull, isUniformHalf, rowWord } from "./rows"
import type { CutGroup, CutPart, DerivedDimensions, EdgeBands, FieldError, FrameKind, GaveteiroInput } from "./types"

function between(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max
}

function chooseSlide(
  requested: number | null,
  maxSlide: number,
  config: CarpentryConfig,
): number | null {
  if (requested != null) return requested
  const fits = config.standardSlideLengthsMm.filter((length) => length <= maxSlide + 0.001)
  if (fits.length === 0) return null
  return Math.max(...fits)
}

const FRAME_KINDS: readonly FrameKind[] = ["nenhuma", "base", "tampo", "ambas"]

export function computeDerived(input: GaveteiroInput, config: CarpentryConfig = CARPENTRY): DerivedDimensions {
  const feetHeightMm = input.feetEnabled ? input.feetHeightMm : 0
  const casterCount = Math.max(0, Math.round(input.casterCount))
  const casterHeightMm = casterCount > 0 ? Math.max(0, input.casterHeightMm) : 0
  const plinthActive = !input.feetEnabled && casterCount === 0 && input.plinthEnabled
  const plinthHeightMm = plinthActive ? input.plinthHeightMm : 0
  const topOverhangMm = input.topOverhangMm > 0 ? input.topOverhangMm : 0
  const topSitsOnCarcass = topOverhangMm > 0
  const baseLiftMm = feetHeightMm > 0 ? feetHeightMm : casterHeightMm
  const sideHeightMm = input.heightMm - baseLiftMm - (topSitsOnCarcass ? input.thicknessMm : 0)
  const sideDepthMm = input.depthMm - input.backThicknessMm
  const innerWidthMm = input.widthMm - 2 * input.thicknessMm
  const drawerRows = drawerRowsOf(input)
  const rowCount = drawerRows.length
  const uniformHalf = isUniformHalf(drawerRows)
  const uniformFull = isUniformFull(drawerRows)
  const mixedRows = !uniformHalf && !uniformFull
  const columnCount = uniformHalf ? 2 : 1
  const dividerCount = columnCount - 1
  const columnInnerWidthMm =
    dividerCount > 0 ? (innerWidthMm - dividerCount * input.thicknessMm) / columnCount : innerWidthMm
  const halfColumnInnerWidthMm = (innerWidthMm - input.thicknessMm) / 2
  const totalDrawerCount = drawerRows.reduce((sum, row) => sum + (row === "meia" ? 2 : row === "cheia" ? 1 : 0), 0)
  const openingHeightMm = topSitsOnCarcass
    ? sideHeightMm - plinthHeightMm - input.thicknessMm
    : sideHeightMm - plinthHeightMm - 2 * input.thicknessMm
  const openingDepthMm = sideDepthMm
  const topRailHeightMm = Math.max(0, input.topRailHeightMm)
  const bottomRailHeightMm = Math.max(0, input.bottomRailHeightMm)
  const edgeStileMm = Math.max(0, input.edgeStileMm)
  const centerStileMm = Math.max(0, input.centerStileMm)
  const drawerZoneHeightMm = openingHeightMm - topRailHeightMm - bottomRailHeightMm
  const gapCount = rowCount + 1
  const frontHeightMm = rowCount > 0 ? (drawerZoneHeightMm - gapCount * input.drawerGapMm) / rowCount : 0
  const leftOpeningInsetMm = Math.max(0, edgeStileMm - input.thicknessMm)
  const rightOpeningInsetMm = leftOpeningInsetMm
  const centerOpeningExtraMm = centerStileMm > 0 && columnCount === 2 ? Math.max(0, centerStileMm - input.thicknessMm) : 0
  const centerBlockMm = centerStileMm > 0 && columnCount === 1 ? centerStileMm : 0
  const fullFrontWidthMm = innerWidthMm - leftOpeningInsetMm - rightOpeningInsetMm - centerBlockMm - 2 * input.drawerGapMm
  const halfFrontWidthMm = halfColumnInnerWidthMm - 2 * input.drawerGapMm
  const leftFrontWidthMm = halfColumnInnerWidthMm - leftOpeningInsetMm - centerOpeningExtraMm / 2 - 2 * input.drawerGapMm
  const rightFrontWidthMm = halfColumnInnerWidthMm - rightOpeningInsetMm - centerOpeningExtraMm / 2 - 2 * input.drawerGapMm
  const frontWidthMm = columnCount > 1 ? leftFrontWidthMm : fullFrontWidthMm
  const maxSlideLengthMm = config.insetFrontConsumesDepth
    ? openingDepthMm - input.thicknessMm - config.drawerRearGapMm
    : openingDepthMm - config.drawerRearGapMm
  const chosen = chooseSlide(input.slideLengthMm, maxSlideLengthMm, config)
  const slideLengthMm = chosen ?? 0
  const halfBoxOuterWidthMm = halfColumnInnerWidthMm - 2 * input.slideClearancePerSideMm
  const halfBoxInnerWidthMm = halfBoxOuterWidthMm - 2 * input.thicknessMm
  const leftBoxOuterWidthMm = halfColumnInnerWidthMm - leftOpeningInsetMm - centerOpeningExtraMm / 2 - 2 * input.slideClearancePerSideMm
  const rightBoxOuterWidthMm = halfColumnInnerWidthMm - rightOpeningInsetMm - centerOpeningExtraMm / 2 - 2 * input.slideClearancePerSideMm
  const fullBoxOuterWidthMm = innerWidthMm - leftOpeningInsetMm - rightOpeningInsetMm - centerBlockMm - 2 * input.slideClearancePerSideMm
  const fullBoxInnerWidthMm = fullBoxOuterWidthMm - 2 * input.thicknessMm
  const leftBoxInnerWidthMm = leftBoxOuterWidthMm - 2 * input.thicknessMm
  const rightBoxInnerWidthMm = rightBoxOuterWidthMm - 2 * input.thicknessMm
  const boxOuterWidthMm = columnCount > 1 ? leftBoxOuterWidthMm : fullBoxOuterWidthMm
  const boxInnerWidthMm = boxOuterWidthMm - 2 * input.thicknessMm
  const boxHeightMm = frontHeightMm - config.drawerBoxHeightReductionMm
  const boxDepthMm = slideLengthMm
  const boxInnerDepthMm = boxDepthMm - 2 * input.thicknessMm
  const rearClearanceMm = openingDepthMm - input.thicknessMm - boxDepthMm
  const nextSlideLengthMm =
    config.standardSlideLengthsMm
      .filter((length) => length > slideLengthMm + 0.001)
      .sort((a, b) => a - b)[0] ?? null
  const backWidthMm = input.widthMm
  const backHeightMm = sideHeightMm - plinthHeightMm
  const plinthRailLengthMm = sideDepthMm - config.plinthSetbackMm - 2 * input.thicknessMm
  const topWidthMm = topSitsOnCarcass ? input.widthMm + 2 * topOverhangMm : innerWidthMm
  const topDepthMm = topSitsOnCarcass ? input.depthMm + topOverhangMm : sideDepthMm
  const hasBaseFrame = input.frame === "base" || input.frame === "ambas"
  const hasTopFrame = input.frame === "tampo" || input.frame === "ambas"
  const frameHeightMm = hasBaseFrame || hasTopFrame ? input.frameHeightMm : 0

  const openingBottom = baseLiftMm + plinthHeightMm + input.thicknessMm
  const drawerZoneBottom = openingBottom + bottomRailHeightMm
  const centersFromBottom: number[] = []
  for (let index = 0; index < rowCount; index += 1) {
    const frontBottom = drawerZoneBottom + input.drawerGapMm + index * (frontHeightMm + input.drawerGapMm)
    const boxBottom = frontBottom + (frontHeightMm - boxHeightMm) / 2
    centersFromBottom.push(boxBottom + boxHeightMm / 2)
  }

  const slideLabel = slideLengthMm > 0 ? formatMm(slideLengthMm) : "nenhuma"
  const calculations = [
    `Profundidade da lateral = profundidade externa − traseiro = ${formatMm(input.depthMm)} − ${formatMm(input.backThicknessMm)} = ${formatMm(sideDepthMm)}.`,
    `Largura interna = largura externa − 2 × espessura = ${formatMm(input.widthMm)} − 2 × ${formatMm(input.thicknessMm)} = ${formatMm(innerWidthMm)}.`,
    topSitsOnCarcass
      ? `Altura do vão = altura da lateral − roda-pé − base = ${formatMm(sideHeightMm)} − ${formatMm(plinthHeightMm)} − ${formatMm(input.thicknessMm)} = ${formatMm(openingHeightMm)}. O tampo fica por cima das laterais.`
      : `Altura do vão = altura externa − roda-pé − 2 × espessura = ${formatMm(input.heightMm)} − ${formatMm(plinthHeightMm)} − 2 × ${formatMm(input.thicknessMm)} = ${formatMm(openingHeightMm)}.`,
    `Altura da frente = (vão − ${gapCount} folgas de ${formatMm(input.drawerGapMm)}) ÷ ${rowCount} ${rowCount === 1 ? "faixa" : "faixas"} = ${formatMm(frontHeightMm)}.`,
    mixedRows
      ? `Faixas mistas. Cada metade mede (largura interna − espessura) ÷ 2 = (${formatMm(innerWidthMm)} − ${formatMm(input.thicknessMm)}) ÷ 2 = ${formatMm(halfColumnInnerWidthMm)}. A divisória só cobre as faixas de duas metades.`
      : columnCount > 1
        ? `Colunas = ${columnCount}. Largura de cada coluna = (largura interna − ${dividerCount} × espessura) ÷ ${columnCount} = (${formatMm(innerWidthMm)} − ${formatMm(dividerCount * input.thicknessMm)}) ÷ ${columnCount} = ${formatMm(columnInnerWidthMm)}.`
        : `Colunas = 1. Sem divisória. A frente usa a largura interna inteira.`,
    mixedRows
      ? `Frente na largura toda = largura interna − 2 × folga = ${formatMm(fullFrontWidthMm)}. Frente de metade = metade da coluna − 2 × folga = ${formatMm(halfFrontWidthMm)}.`
      : columnCount > 1
        ? `Largura da frente = largura da coluna − 2 × folga = ${formatMm(columnInnerWidthMm)} − 2 × ${formatMm(input.drawerGapMm)} = ${formatMm(frontWidthMm)}.`
        : `Largura da frente = largura interna − 2 × folga = ${formatMm(frontWidthMm)}.`,
    mixedRows
      ? `Caixa na largura toda = ${formatMm(fullBoxOuterWidthMm)}. Caixa de metade = ${formatMm(halfBoxOuterWidthMm)}.`
      : columnCount > 1
        ? `Largura externa da caixa da gaveta = largura da coluna − 2 × folga da corrediça = ${formatMm(columnInnerWidthMm)} − 2 × ${formatMm(input.slideClearancePerSideMm)} = ${formatMm(boxOuterWidthMm)}.`
        : `Largura externa da caixa da gaveta = largura interna − 2 × folga da corrediça = ${formatMm(innerWidthMm)} − 2 × ${formatMm(input.slideClearancePerSideMm)} = ${formatMm(boxOuterWidthMm)}.`,
    `Altura da caixa = frente − ${formatMm(config.drawerBoxHeightReductionMm)} = ${formatMm(boxHeightMm)}.`,
    `Corrediça máxima = vão em profundidade − frente − folga traseira = ${formatMm(openingDepthMm)} − ${formatMm(input.thicknessMm)} − ${formatMm(config.drawerRearGapMm)} = ${formatMm(maxSlideLengthMm)}. Escolhida: ${slideLabel}.`,
    feetHeightMm === 0 && !topSitsOnCarcass
      ? `Painel traseiro = largura externa × (altura − roda-pé) = ${formatMm(backWidthMm)} × ${formatMm(backHeightMm)}.`
      : `Painel traseiro = largura do corpo × altura do corpo = ${formatMm(backWidthMm)} × ${formatMm(backHeightMm)}.`,
  ]
  if (feetHeightMm > 0) {
    calculations.push(
      `Pés = ${formatMm(feetHeightMm)} de altura, seção ${formatMm(config.defaultFeetSectionMm)}. Lateral = altura externa − pés${topSitsOnCarcass ? " − tampo" : ""} = ${formatMm(sideHeightMm)}. Sem roda-pé.`,
    )
  }
  if (topSitsOnCarcass) {
    calculations.push(
      `Tampo = corpo + sobra. Largura ${formatMm(input.widthMm)} + 2 × ${formatMm(topOverhangMm)} = ${formatMm(topWidthMm)}. Profundidade ${formatMm(input.depthMm)} + ${formatMm(topOverhangMm)} na frente = ${formatMm(topDepthMm)}.`,
    )
  }
  if (frameHeightMm > 0) {
    const where = hasBaseFrame && hasTopFrame ? "na base e no tampo" : hasBaseFrame ? "na base" : "no tampo"
    calculations.push(`Moldura reta ${where}, face de ${formatMm(frameHeightMm)}. Sem entalhe.`)
  }
  if (mixedRows) {
    calculations.push(
      `Faixas de cima para baixo: ${drawerRows.map(rowWord).join(", ")}. ${describeRows(drawerRows)} A divisória só cobre as faixas de duas metades.`,
    )
  }
  if (topRailHeightMm > 0 || bottomRailHeightMm > 0 || edgeStileMm > 0 || centerStileMm > 0) {
    calculations.push(
      `Travessa de cima ${formatMm(topRailHeightMm)}. Travessa de baixo ${formatMm(bottomRailHeightMm)}. As duas alturas são independentes e não são moldura. Montante da ponta ${formatMm(edgeStileMm)} cada. Montante do centro ${formatMm(centerStileMm)}. A largura do montante é estimativa da fatia da grade, não medida de trena.`,
    )
  }
  const facade = facadeOf(drawerRows, {
    openingBottomMm: drawerZoneBottom,
    frontHeightMm,
    gapMm: input.drawerGapMm,
    fullFrontWidthMm,
    halfFrontWidthMm,
    leftFrontWidthMm,
    rightFrontWidthMm,
    fullBoxOuterWidthMm,
    halfBoxOuterWidthMm,
    leftBoxOuterWidthMm,
    rightBoxOuterWidthMm,
    fullBoxInnerWidthMm,
    halfBoxInnerWidthMm,
    leftBoxInnerWidthMm,
    rightBoxInnerWidthMm,
  })
  const dividerSpans = dividerSpansOf(drawerRows, {
    openingBottomMm: openingBottom,
    openingHeightMm,
    frontHeightMm,
    gapMm: input.drawerGapMm,
  })

  return {
    plinthHeightMm,
    sideDepthMm,
    innerWidthMm,
    columnCount,
    columnInnerWidthMm,
    totalDrawerCount,
    openingHeightMm,
    openingDepthMm,
    frontWidthMm,
    frontHeightMm,
    boxOuterWidthMm,
    boxInnerWidthMm,
    boxHeightMm,
    boxDepthMm,
    boxInnerDepthMm,
    slideLengthMm,
    maxSlideLengthMm,
    rearClearanceMm,
    nextSlideLengthMm,
    backWidthMm,
    backHeightMm,
    plinthRailLengthMm,
    sideHeightMm,
    feetHeightMm,
    feetSectionMm: config.defaultFeetSectionMm,
    casterCount,
    casterHeightMm,
    baseLiftMm,
    plinthActive,
    topOverhangMm,
    topWidthMm,
    topDepthMm,
    topSitsOnCarcass,
    hasBaseFrame,
    hasTopFrame,
    frameHeightMm,
    topRailHeightMm,
    bottomRailHeightMm,
    edgeStileMm,
    centerStileMm,
    leftOpeningInsetMm,
    rightOpeningInsetMm,
    centerOpeningExtraMm,
    drawerZoneHeightMm,
    slideCenterFromFloorMm: centersFromBottom.reverse(),
    drawerRows,
    mixedRows,
    fullFrontWidthMm,
    halfFrontWidthMm,
    halfColumnInnerWidthMm,
    halfBoxOuterWidthMm,
    halfBoxInnerWidthMm,
    facade,
    dividerSpans,
    calculations,
  }
}

function pushRange(
  errors: FieldError[],
  field: string,
  label: string,
  value: number,
  min: number,
  max: number,
): void {
  if (!Number.isFinite(value)) {
    errors.push({ field, message: `${label} precisa ser um número.` })
    return
  }
  if (!between(value, min, max)) {
    errors.push({
      field,
      message: `${label} precisa ficar entre ${formatNumber(min)} e ${formatNumber(max)} mm. O limite está em src/config/carpentry.ts.`,
    })
  }
}

export function validateInput(input: GaveteiroInput, config: CarpentryConfig = CARPENTRY): FieldError[] {
  const errors: FieldError[] = []
  pushRange(errors, "heightMm", "A altura", input.heightMm, config.minHeightMm, config.maxHeightMm)
  pushRange(errors, "widthMm", "A largura", input.widthMm, config.minWidthMm, config.maxWidthMm)
  pushRange(errors, "depthMm", "A profundidade", input.depthMm, config.minDepthMm, config.maxDepthMm)

  if (!config.allowedPanelThicknessMm.includes(input.thicknessMm)) {
    errors.push({
      field: "thicknessMm",
      message: `A espessura do MDF neste projeto é ${config.allowedPanelThicknessMm.join(" ou ")} mm.`,
    })
  }
  if (!config.allowedBackThicknessMm.includes(input.backThicknessMm)) {
    errors.push({
      field: "backThicknessMm",
      message: `A espessura do painel traseiro neste projeto é ${config.allowedBackThicknessMm.join(" ou ")} mm.`,
    })
  }
  if (!Number.isInteger(input.drawerCount) || input.drawerCount < config.minDrawers || input.drawerCount > config.maxDrawers) {
    errors.push({
      field: "drawerCount",
      message: `As gavetas por coluna precisam ser um inteiro, de ${config.minDrawers} a ${config.maxDrawers}.`,
    })
  }
  if (input.columnCount !== 1 && input.columnCount !== 2) {
    errors.push({
      field: "columnCount",
      message: "O número de colunas precisa ser 1 ou 2.",
    })
  }
  if (input.drawerRows.length > 0) {
    if (input.drawerRows.some((row) => !["cheia", "meia", "nicho", "porta", "portas"].includes(row))) {
      errors.push({ field: "drawerRows", message: "Cada faixa precisa ser largura toda, duas metades, nicho, porta ou duas portas." })
    } else if (input.drawerRows.length < config.minDrawers || input.drawerRows.length > config.maxDrawers) {
      errors.push({
        field: "drawerRows",
        message: `As faixas precisam ser de ${config.minDrawers} a ${config.maxDrawers}.`,
      })
    }
  }
  if (input.plinthEnabled && !input.feetEnabled) {
    pushRange(errors, "plinthHeightMm", "A altura do roda-pé", input.plinthHeightMm, config.minPlinthMm, config.maxPlinthMm)
  }
  if (input.feetEnabled) {
    pushRange(errors, "feetHeightMm", "A altura dos pés", input.feetHeightMm, config.minPartMm, config.maxFeetMm)
  }
  pushRange(errors, "topOverhangMm", "A sobra do tampo", input.topOverhangMm, 0, config.maxTopOverhangMm)
  if (!FRAME_KINDS.includes(input.frame)) {
    errors.push({ field: "frame", message: "A moldura precisa ser nenhuma, base, tampo ou ambas." })
  } else if (input.frame !== "nenhuma") {
    pushRange(errors, "frameHeightMm", "A altura da moldura", input.frameHeightMm, config.minPartMm, config.maxFrameMm)
  }
  for (const [field, label, value] of [
    ["topRailHeightMm", "A travessa de cima", input.topRailHeightMm],
    ["bottomRailHeightMm", "A travessa de baixo", input.bottomRailHeightMm],
    ["edgeStileMm", "O montante da ponta", input.edgeStileMm],
    ["centerStileMm", "O montante do centro", input.centerStileMm],
  ] as const) {
    if (value < 0 || value > config.maxHeightMm) {
      errors.push({ field, message: `${label} precisa ser 0 ou um número até ${formatMm(config.maxHeightMm)}.` })
    } else if (value > 0 && value < config.minPartMm) {
      errors.push({
        field,
        message: `${label} fica com ${formatMm(value)}. O mínimo de uma peça é ${formatMm(config.minPartMm)}. Use 0 para não colocar.`,
      })
    }
  }
  const materialFields: Array<[string, string, string | undefined]> = [
    ["materialCarcass", "O material do corpo", input.materials?.carcass],
    ["materialBack", "O material do fundo", input.materials?.back],
    ["materialFronts", "O material das frentes", input.materials?.fronts],
    ["materialDrawerBox", "O material das caixas", input.materials?.drawerBox],
    ["materialFeet", "O material dos pés", input.materials?.feet],
  ]
  for (const [field, label, value] of materialFields) {
    if (!value || !isMaterialId(value)) {
      errors.push({ field, message: `${label} precisa ser MDF, madeira maciça, compensado ou metal.` })
    }
  }
  if (input.slideLengthMm != null) {
    if (!Number.isFinite(input.slideLengthMm) || input.slideLengthMm < config.minPartMm) {
      errors.push({
        field: "slideLengthMm",
        message: `O comprimento da corrediça precisa ser de pelo menos ${formatMm(config.minPartMm)}.`,
      })
    }
  }
  if (!config.slideTypes.some((type) => type.id === input.slideTypeId)) {
    errors.push({ field: "slideTypeId", message: "Escolha um tipo de corrediça da lista." })
  }
  pushRange(errors, "kerfMm", "O kerf", input.kerfMm, 0, config.maxKerfMm)
  pushRange(errors, "drawerGapMm", "A folga entre frentes", input.drawerGapMm, 0, config.maxDrawerGapMm)
  pushRange(
    errors,
    "slideClearancePerSideMm",
    "A folga da corrediça",
    input.slideClearancePerSideMm,
    0,
    config.maxSlideClearancePerSideMm,
  )
  pushRange(errors, "sheetMarginMm", "A margem da chapa", input.sheetMarginMm, 0, config.maxSheetMarginMm)
  if (
    !Number.isFinite(input.sheetLengthMm) ||
    !Number.isFinite(input.sheetWidthMm) ||
    input.sheetLengthMm < 400 ||
    input.sheetWidthMm < 400
  ) {
    errors.push({
      field: "sheetLengthMm",
      message: "A chapa precisa ter pelo menos 400 mm em cada lado.",
    })
  }

  if (errors.length > 0) return errors

  const derived = computeDerived(input, config)
  if (derived.sideDepthMm < config.minPartMm) {
    errors.push({
      field: "depthMm",
      message: `Depois de descontar o traseiro de ${formatMm(input.backThicknessMm)}, a lateral ficaria com ${formatMm(derived.sideDepthMm)}. Aumente a profundidade.`,
    })
  }
  if (derived.innerWidthMm < config.minPartMm) {
    errors.push({
      field: "widthMm",
      message: `Depois de descontar as duas laterais, a largura interna fica ${formatMm(derived.innerWidthMm)}. Aumente a largura ou use MDF mais fino.`,
    })
  }
  if (derived.openingHeightMm < config.minPartMm) {
    errors.push({
      field: "heightMm",
      message: `O vão interno fica com ${formatMm(derived.openingHeightMm)} de altura. Reduza o roda-pé ou aumente a altura da caixa.`,
    })
  }
  if (derived.frontHeightMm < config.minDrawerFrontHeightMm) {
    errors.push({
      field: "drawerCount",
      message: `Com ${input.drawerCount} gavetas por coluna, a frente ficaria com ${formatMm(derived.frontHeightMm)}. O mínimo é ${formatMm(config.minDrawerFrontHeightMm)}. Aumente a altura, reduza as gavetas ou reduza o roda-pé.`,
    })
  }
  const narrowFront = derived.facade.find((face) => face.frontWidthMm < config.minPartMm)
  if (narrowFront) {
    const fromStile = input.edgeStileMm > 0 || input.centerStileMm > 0
    errors.push({
      field: fromStile ? "edgeStileMm" : "widthMm",
      message: `A frente ficaria com ${formatMm(narrowFront.frontWidthMm)} de largura. ${fromStile ? "Diminua o montante ou aumente a largura da caixa." : "Aumente a largura da caixa."}`,
    })
  }
  if (derived.drawerZoneHeightMm < config.minPartMm) {
    errors.push({
      field: "topRailHeightMm",
      message: `Entre as travessas sobram ${formatMm(derived.drawerZoneHeightMm)}. Diminua a travessa ou aumente a altura da caixa.`,
    })
  }
  if (derived.boxHeightMm < config.minDrawerBoxHeightMm) {
    errors.push({
      field: "drawerCount",
      message: `A caixa da gaveta ficaria com ${formatMm(derived.boxHeightMm)} de altura, abaixo do mínimo de ${formatMm(config.minDrawerBoxHeightMm)}.`,
    })
  }
  if (input.slideLengthMm == null && derived.slideLengthMm <= 0) {
    errors.push({
      field: "depthMm",
      message: `Nenhuma corrediça comercial cabe. O vão útil é ${formatMm(derived.maxSlideLengthMm)} e a menor da lista tem ${formatMm(Math.min(...config.standardSlideLengthsMm))}. Aumente a profundidade.`,
    })
  }
  if (input.slideLengthMm != null && input.slideLengthMm > derived.maxSlideLengthMm + 0.001) {
    errors.push({
      field: "slideLengthMm",
      message: `A corrediça de ${formatMm(input.slideLengthMm)} não cabe. O máximo aqui é ${formatMm(derived.maxSlideLengthMm)} (profundidade interna, menos a frente e a folga traseira).`,
    })
  }
  if (derived.boxInnerWidthMm < config.minPartMm) {
    errors.push({
      field: "slideClearancePerSideMm",
      message: `Com a folga de corrediça, a gaveta fica com largura interna de ${formatMm(derived.boxInnerWidthMm)}. Reduza a folga ou aumente a largura da caixa.`,
    })
  }
  if (derived.slideLengthMm > 0 && derived.boxInnerDepthMm < config.minPartMm) {
    errors.push({
      field: "slideLengthMm",
      message: `O fundo da gaveta ficaria com ${formatMm(derived.boxInnerDepthMm)} de profundidade. Escolha uma corrediça mais comprida ou uma espessura menor.`,
    })
  }
  if (input.feetEnabled && derived.sideHeightMm < config.minPartMm) {
    errors.push({
      field: "feetHeightMm",
      message: `Depois dos pés, a lateral ficaria com ${formatMm(derived.sideHeightMm)}. Reduza a altura dos pés ou aumente a altura do móvel.`,
    })
  }
  if (derived.plinthActive && derived.plinthRailLengthMm < config.minPartMm) {
    errors.push({
      field: "depthMm",
      message: `O travessão lateral do roda-pé ficaria com ${formatMm(derived.plinthRailLengthMm)}. Aumente a profundidade ou reduza o recuo do roda-pé em carpentry.ts.`,
    })
  }

  return errors
}

function partOf(
  spec: Omit<CutPart, "edgeBandMm" | "material" | "cutFromSheet" | "joint"> & {
    materialId: MaterialId
  },
): CutPart {
  const option = materialOption(spec.materialId)
  const bands = option.edgeBand ? spec.bands : NO_BANDS
  const material = option.supply === "pronto" ? option.label : materialName(spec.thicknessMm, option.label)
  return {
    ...spec,
    bands,
    material,
    edgeBandMm: edgeBandLength(spec.aMm, spec.bMm, bands),
    cutFromSheet: materialIsSheet(spec.materialId),
    joint: null,
  }
}

export function buildParts(
  input: GaveteiroInput,
  derived: DerivedDimensions,
  config: CarpentryConfig = CARPENTRY,
): CutPart[] {
  const carcass = input.materials.carcass
  const back = input.materials.back
  const fronts = input.materials.fronts
  const drawerBox = input.materials.drawerBox
  const feet = input.materials.feet
  const parts: CutPart[] = []

  const sideBands: EdgeBands = {
    a0: false,
    a1: !derived.topSitsOnCarcass && config.bandSideTopEdge,
    b0: config.bandSideFrontEdge,
    b1: false,
  }
  const sideNote = derived.feetHeightMm > 0
    ? `Corpo acima dos pés de ${formatMm(derived.feetHeightMm)}. A profundidade não inclui o painel traseiro.`
    : "Peça inteira, do piso ao topo. A profundidade não inclui o painel traseiro."

  for (let index = 1; index <= 2; index += 1) {
    parts.push(
      partOf({
        id: `L${index}`,
        name: "Lateral",
        role: "side",
        aMm: derived.sideHeightMm,
        bMm: derived.sideDepthMm,
        axisNote: "altura × profundidade",
        thicknessMm: input.thicknessMm,
        materialId: carcass,
        bands: sideBands,
        note: sideNote,
      }),
    )
  }

  const topBands: EdgeBands = derived.topSitsOnCarcass
    ? { a0: config.bandTopFrontEdge, a1: config.bandTopFrontEdge, b0: config.bandTopFrontEdge, b1: false }
    : { a0: false, a1: false, b0: config.bandTopFrontEdge, b1: false }
  parts.push(
    partOf({
      id: "TP",
      name: "Tampo",
      role: "top",
      aMm: derived.topWidthMm,
      bMm: derived.topDepthMm,
      axisNote: "largura × profundidade",
      thicknessMm: input.thicknessMm,
      materialId: carcass,
      bands: topBands,
      note: derived.topSitsOnCarcass
        ? `Por cima das laterais. Sobra ${formatMm(derived.topOverhangMm)} na frente e em cada lateral. O fundo alinha com o corpo.`
        : "Entra entre as laterais, face de cima alinhada ao topo delas.",
    }),
  )

  parts.push(
    partOf({
      id: "BS",
      name: "Base",
      role: "bottom",
      aMm: derived.innerWidthMm,
      bMm: derived.sideDepthMm,
      axisNote: "largura × profundidade",
      thicknessMm: input.thicknessMm,
      materialId: carcass,
      bands: { a0: false, a1: false, b0: config.bandBottomFrontEdge, b1: false },
      note: derived.plinthActive
        ? "Entra entre as laterais, apoiada no roda-pé."
        : derived.feetHeightMm > 0
          ? "Entra entre as laterais. Os pés vão parafusados por baixo, nos cantos."
          : "Entra entre as laterais, no piso da caixa.",
    }),
  )

  parts.push(
    partOf({
      id: "TR",
      name: "Painel traseiro",
      role: "back",
      aMm: derived.backWidthMm,
      bMm: derived.backHeightMm,
      axisNote: "largura × altura",
      thicknessMm: input.backThicknessMm,
      materialId: back,
      bands: NO_BANDS,
      note: derived.topSitsOnCarcass
        ? "Pregado por trás do corpo. O tampo, por cima, alinha o fundo com este painel."
        : "Pregado por trás, cobrindo as bordas traseiras das laterais, do tampo e da base.",
    }),
  )

  for (const span of derived.dividerSpans) {
    const fullHeight = !derived.mixedRows
    parts.push(
      partOf({
        id: span.id,
        name: "Divisória",
        role: "divider",
        aMm: span.heightMm,
        bMm: derived.sideDepthMm,
        axisNote: "altura × profundidade",
        thicknessMm: input.thicknessMm,
        materialId: carcass,
        bands: { a0: false, a1: false, b0: config.bandSideFrontEdge, b1: false },
        note: fullHeight
          ? "Reta, no centro, entre o tampo e a base. Separa as duas colunas. Sem entalhe."
          : `Reta, no centro, só na altura das faixas de duas metades (${formatMm(span.heightMm)}). Não atravessa a gaveta de largura toda. Sem entalhe.`,
      }),
    )
  }

  const faceNote = "Peça reta na frente do corpo. Não é moldura. Sem entalhe e sem curva."
  if (derived.topRailHeightMm > 0) {
    parts.push(
      partOf({
        id: "TC",
        name: "Travessa de cima",
        role: "rail",
        aMm: derived.innerWidthMm,
        bMm: derived.topRailHeightMm,
        axisNote: "largura × altura",
        thicknessMm: input.thicknessMm,
        materialId: carcass,
        bands: NO_BANDS,
        note: `${faceNote} Fica no alto do vão. A altura é só desta travessa.`,
      }),
    )
  }
  if (derived.bottomRailHeightMm > 0) {
    parts.push(
      partOf({
        id: "TB",
        name: "Travessa de baixo",
        role: "rail",
        aMm: derived.innerWidthMm,
        bMm: derived.bottomRailHeightMm,
        axisNote: "largura × altura",
        thicknessMm: input.thicknessMm,
        materialId: carcass,
        bands: NO_BANDS,
        note: `${faceNote} Fica embaixo do vão. A altura não precisa ser igual à de cima.`,
      }),
    )
  }
  if (derived.edgeStileMm > 0 && derived.drawerZoneHeightMm >= config.minPartMm) {
    for (const [id, name] of [
      ["ME", "Montante da esquerda"],
      ["MD", "Montante da direita"],
    ] as const) {
      parts.push(
        partOf({
          id,
          name,
          role: "stile",
          aMm: derived.drawerZoneHeightMm,
          bMm: derived.edgeStileMm,
          axisNote: "altura × largura da face",
          thicknessMm: input.thicknessMm,
          materialId: carcass,
          bands: NO_BANDS,
          note: `${faceNote} A largura da face é a fatia estimada da grade, não a célula em milímetros.`,
        }),
      )
    }
  }
  if (derived.centerStileMm > 0 && derived.drawerZoneHeightMm >= config.minPartMm) {
    parts.push(
      partOf({
        id: "MC",
        name: "Montante do centro",
        role: "stile",
        aMm: derived.drawerZoneHeightMm,
        bMm: derived.centerStileMm,
        axisNote: "altura × largura da face",
        thicknessMm: input.thicknessMm,
        materialId: carcass,
        bands: NO_BANDS,
        note: `${faceNote} Fica na frente da divisória quando ela existe. Não substitui a divisória e não é moldura.`,
      }),
    )
  }

  if (derived.plinthActive) {
    const plinth = (id: string, name: string, role: CutPart["role"], aMm: number, note: string): CutPart =>
      partOf({
        id,
        name,
        role,
        aMm,
        bMm: derived.plinthHeightMm,
        axisNote: role === "plinth-side" ? "profundidade × altura" : "largura × altura",
        thicknessMm: input.thicknessMm,
        materialId: carcass,
        bands: NO_BANDS,
        note,
      })
    parts.push(
      plinth("PF", "Roda-pé frontal", "plinth-front", derived.innerWidthMm, `Recuado ${formatMm(config.plinthSetbackMm)} em relação à frente. Sem fita.`),
      plinth("PT", "Roda-pé traseiro", "plinth-back", derived.innerWidthMm, "Fecha o quadro do roda-pé no fundo da caixa."),
    )
    for (let index = 1; index <= 2; index += 1) {
      parts.push(
        plinth(`PL${index}`, "Roda-pé lateral", "plinth-side", derived.plinthRailLengthMm, "Travessão entre o roda-pé frontal e o traseiro."),
      )
    }
  }

  if (derived.feetHeightMm > 0) {
    for (let index = 1; index <= 4; index += 1) {
      parts.push(
        partOf({
          id: `PE${index}`,
          name: "Pé",
          role: "foot",
          aMm: derived.feetHeightMm,
          bMm: derived.feetSectionMm,
          axisNote: "altura × seção",
          thicknessMm: derived.feetSectionMm,
          materialId: feet,
          bands: NO_BANDS,
          note: `Pé reto, equivalente a um pé curvo. Seção ${formatMm(derived.feetSectionMm)} × ${formatMm(derived.feetSectionMm)}. Sem entalhe, sem tupia e sem curva. Um em cada canto, e o corpo fica acima.`,
        }),
      )
    }
  }

  const frameNote = "Peça reta, de topo, sem entalhe e sem curva. A espessura é o quanto ela sai do corpo."
  if (derived.hasBaseFrame) {
    pushFrame(parts, "MB", "Moldura da base", derived, input, carcass, frameNote)
  }
  if (derived.hasTopFrame) {
    pushFrame(parts, "MT", "Moldura do tampo", derived, input, carcass, `${frameNote} Vai na face do corpo, sob o tampo.`)
  }

  const frontNote = derived.mixedRows
    ? "Embutida na faixa. Largura toda ou metade, como a lista diz. F1 é a de cima; numa faixa de metades, a esquerda vem antes da direita."
    : input.columnCount === 2
      ? "Embutida no vão da coluna. F1 é a de cima da coluna da esquerda; a coluna da direita continua a numeração."
      : "Embutida no vão. F1 é a de cima."
  const frontBands: EdgeBands = config.bandDrawerFrontPerimeter
    ? { a0: true, a1: true, b0: true, b1: true }
    : NO_BANDS
  for (const face of derived.facade) {
    parts.push(
      partOf({
        id: `F${face.number}`,
        name: "Frente de gaveta",
        role: "drawer-front",
        aMm: face.frontWidthMm,
        bMm: derived.frontHeightMm,
        axisNote: "largura × altura",
        thicknessMm: input.thicknessMm,
        materialId: fronts,
        bands: frontBands,
        note: derived.mixedRows ? `${frontNote} ${face.columnLabel}, ${face.label}.` : frontNote,
      }),
    )
  }

  const drawerSideBands: EdgeBands = config.bandDrawerSideTopEdges
    ? { a0: false, a1: false, b0: true, b1: false }
    : NO_BANDS
  for (const face of derived.facade) {
    const number = face.number
    parts.push(
      partOf({
        id: `G${number}E`,
        name: "Lateral de gaveta",
        role: "drawer-side",
        aMm: derived.boxDepthMm,
        bMm: derived.boxHeightMm,
        axisNote: "profundidade × altura",
        thicknessMm: input.thicknessMm,
        materialId: drawerBox,
        bands: drawerSideBands,
        note: "Comprimento igual ao da corrediça. Duas por gaveta.",
      }),
      partOf({
        id: `G${number}D`,
        name: "Lateral de gaveta",
        role: "drawer-side",
        aMm: derived.boxDepthMm,
        bMm: derived.boxHeightMm,
        axisNote: "profundidade × altura",
        thicknessMm: input.thicknessMm,
        materialId: drawerBox,
        bands: drawerSideBands,
        note: "Comprimento igual ao da corrediça. Duas por gaveta.",
      }),
      partOf({
        id: `G${number}CF`,
        name: "Frente da caixa",
        role: "drawer-box-front",
        aMm: face.boxInnerWidthMm,
        bMm: derived.boxHeightMm,
        axisNote: "largura × altura",
        thicknessMm: input.thicknessMm,
        materialId: drawerBox,
        bands: NO_BANDS,
        note: "Entra entre as laterais da gaveta. A frente decorativa vai por fora.",
      }),
      partOf({
        id: `G${number}CT`,
        name: "Contrafrente",
        role: "drawer-box-back",
        aMm: face.boxInnerWidthMm,
        bMm: derived.boxHeightMm,
        axisNote: "largura × altura",
        thicknessMm: input.thicknessMm,
        materialId: drawerBox,
        bands: NO_BANDS,
        note: "Fecha a gaveta atrás, entre as laterais.",
      }),
      partOf({
        id: `G${number}FU`,
        name: "Fundo de gaveta",
        role: "drawer-bottom",
        aMm: face.boxInnerWidthMm,
        bMm: derived.boxInnerDepthMm,
        axisNote: "largura × profundidade",
        thicknessMm: input.backThicknessMm,
        materialId: back,
        bands: NO_BANDS,
        note: "Solto por dentro da caixa da gaveta. Sem fita.",
      }),
    )
  }

  return parts
}

function pushFrame(
  parts: CutPart[],
  prefix: string,
  name: string,
  derived: DerivedDimensions,
  input: GaveteiroInput,
  materialId: MaterialId,
  note: string,
): void {
  parts.push(
    partOf({
      id: `${prefix}F`,
      name: `${name}, frontal`,
      role: "frame",
      aMm: input.widthMm + 2 * input.thicknessMm,
      bMm: derived.frameHeightMm,
      axisNote: "largura × altura da face",
      thicknessMm: input.thicknessMm,
      materialId,
      bands: NO_BANDS,
      note,
    }),
  )
  for (let index = 1; index <= 2; index += 1) {
    parts.push(
      partOf({
        id: `${prefix}L${index}`,
        name: `${name}, lateral`,
        role: "frame",
        aMm: input.depthMm,
        bMm: derived.frameHeightMm,
        axisNote: "profundidade × altura da face",
        thicknessMm: input.thicknessMm,
        materialId,
        bands: NO_BANDS,
        note,
      }),
    )
  }
}

export function groupParts(parts: CutPart[]): CutGroup[] {
  const groups: CutGroup[] = []
  for (const part of parts) {
    const existing = groups.find(
      (group) =>
        group.role === part.role &&
        group.name === part.name &&
        group.aMm === part.aMm &&
        group.bMm === part.bMm &&
        group.thicknessMm === part.thicknessMm &&
        group.material === part.material &&
        group.note === part.note,
    )
    if (existing) {
      existing.ids.push(part.id)
      continue
    }
    groups.push({
      name: part.name,
      role: part.role,
      ids: [part.id],
      aMm: part.aMm,
      bMm: part.bMm,
      axisNote: part.axisNote,
      thicknessMm: part.thicknessMm,
      material: part.material,
      edgeBandPerPieceMm: part.edgeBandMm,
      note: part.note,
    })
  }
  return groups
}

export function screwsAlong(lengthMm: number, spacingMm: number, minimum: number): number {
  if (lengthMm <= 0) return 0
  return Math.max(minimum, Math.ceil(lengthMm / spacingMm))
}
