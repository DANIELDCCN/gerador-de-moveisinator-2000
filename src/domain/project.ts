import type { CarpentryConfig } from "../config/carpentry"
import { CARPENTRY } from "../config/carpentry"
import { buildSteps } from "./assembly"
import { buildBom } from "./bom"
import { formatMm, formatNumber } from "./format"
import { buildParts, computeDerived, groupParts, validateInput } from "./gaveteiro"
import { splitOversizedParts } from "./joints"
import { findPackingProblems, packParts } from "./packing"
import type { AssemblyStep, CutPart, FurnitureProject, GaveteiroInput, GenerateResult } from "./types"

function appendJointStep(steps: AssemblyStep[], parts: CutPart[], config: CarpentryConfig): AssemblyStep[] {
  const joined = parts.filter((part) => part.joint)
  if (joined.length === 0) return steps
  const sources = [...new Set(joined.map((part) => part.joint!.sourceId))]
  const step: AssemblyStep = {
    id: "joints",
    title: "Unir as emendas",
    body: `Estas peças não couberam inteiras na chapa e foram divididas: ${sources.join(", ")}. O código do trecho leva um sufixo, como ${sources[0]}-1. A lista diz a medida e a quantos milímetros do início fica a emenda. Una de topo, com cola e parafusos, sem entalhe.`,
    pieces: sources,
    hardware: [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
  }
  const finish = steps.findIndex((item) => item.id === "finish")
  if (finish < 0) return [...steps, step]
  return [...steps.slice(0, finish), step, ...steps.slice(finish)]
}

function unsupported(config: CarpentryConfig): string | null {
  if (config.frontStyle !== "embutida") {
    return "Este MVP só calcula frente embutida. O tipo de frente está em src/config/carpentry.ts."
  }
  if (!config.drawerBottomUsesBackThickness) {
    return "Este MVP corta o fundo da gaveta na mesma chapa do painel traseiro. O ajuste está em src/config/carpentry.ts."
  }
  if (!config.drawerSideLengthEqualsSlide) {
    return "Este MVP corta a lateral da gaveta no comprimento da corrediça. O ajuste está em src/config/carpentry.ts."
  }
  if (!config.insetFrontConsumesDepth) {
    return "Este MVP desconta a espessura da frente da profundidade útil. O ajuste está em src/config/carpentry.ts."
  }
  return null
}

export function generateProject(
  input: GaveteiroInput,
  config: CarpentryConfig = CARPENTRY,
): GenerateResult {
  const blocked = unsupported(config)
  if (blocked) return { ok: false, errors: [{ field: "projectName", message: blocked }] }

  const errors = validateInput(input, config)
  if (errors.length > 0) return { ok: false, errors }

  const derived = computeDerived(input, config)
  const built = buildParts(input, derived, config)
  const split = splitOversizedParts(built, {
    sheetLengthMm: input.sheetLengthMm,
    sheetWidthMm: input.sheetWidthMm,
    marginMm: input.sheetMarginMm,
    minPartMm: config.minPartMm,
  })
  if (split.errors.length > 0) return { ok: false, errors: split.errors }
  const parts = split.parts
  const sheetParts = parts.filter((part) => part.cutFromSheet)
  const packed = packParts(
    sheetParts.map((part) => ({
      id: part.id,
      name: part.name,
      aMm: part.aMm,
      bMm: part.bMm,
      thicknessMm: part.thicknessMm,
      material: part.material,
      jointLabel: part.joint?.short ?? null,
    })),
    {
      sheetLengthMm: input.sheetLengthMm,
      sheetWidthMm: input.sheetWidthMm,
      kerfMm: input.kerfMm,
      marginMm: input.sheetMarginMm,
    },
  )

  if (packed.unplaced.length > 0) {
    return {
      ok: false,
      errors: packed.unplaced.map((part) => ({
        field: "sheetLengthMm",
        message: `${part.name} (${part.id}) não coube na chapa de ${formatNumber(input.sheetLengthMm)} × ${formatNumber(input.sheetWidthMm)} mm.`,
      })),
    }
  }

  const problems = findPackingProblems(packed.sheets)
  if (problems.length > 0) {
    return {
      ok: false,
      errors: [
        {
          field: "sheetLengthMm",
          message: `Falha interna no plano de corte: ${problems[0]}`,
        },
      ],
    }
  }

  const placedIds = new Set(packed.sheets.flatMap((sheet) => sheet.placements.map((item) => item.id)))
  if (placedIds.size !== sheetParts.length) {
    return {
      ok: false,
      errors: [{ field: "sheetLengthMm", message: "O plano de corte não posicionou todas as peças." }],
    }
  }

  const { lines, edgeBand } = buildBom(input, derived, parts, packed.sheets, config)
  const warnings = [
    "Antes de cortar, confirme com um marceneiro os valores marcados com [CONFIRMAR]. Eles estão em src/config/carpentry.ts e também na lista no fim do formulário. A conta usa esses números como estão.",
  ]
  if (derived.rearClearanceMm > config.drawerRearGapMm + 20) {
    const next = derived.nextSlideLengthMm
      ? ` A próxima corrediça da lista tem ${formatMm(derived.nextSlideLengthMm)} e não cabe neste vão.`
      : ""
    warnings.push(
      `Atrás da gaveta sobram ${formatMm(derived.rearClearanceMm)}.${next}`,
    )
  }
  if (
    input.slideLengthMm != null &&
    !config.standardSlideLengthsMm.some((length) => Math.abs(length - input.slideLengthMm!) < 0.01)
  ) {
    warnings.push(
      "Esse comprimento de corrediça não está na lista comercial do arquivo de referência. Confira se a peça existe para comprar.",
    )
  }
  if (input.feetEnabled && input.plinthEnabled) {
    warnings.push("Com pés levantados não há roda-pé. A altura do roda-pé ficou de fora desta conta.")
  }
  if (input.feetEnabled) {
    warnings.push(
      `Os quatro pés são retos, de seção ${formatMm(derived.feetSectionMm)}, no lugar de um pé curvo. Sem entalhe, sem tupia e sem curva.`,
    )
  }
  const joinedSources = [...new Set(parts.filter((part) => part.joint).map((part) => part.joint!.sourceId))]
  if (joinedSources.length > 0) {
    warnings.push(
      `Peça maior que a chapa foi dividida com emenda reta: ${joinedSources.join(", ")}. O plano e a lista marcam o trecho e onde a emenda fica.`,
    )
  }

  const slideLabel = config.slideTypes.find((type) => type.id === input.slideTypeId)?.label ?? "Corrediça"
  const projectName = input.projectName.trim() || "Gaveteiro"
  const constructionBits = [
    derived.mixedRows
      ? `${config.constructionSummary} As faixas misturam gaveta na largura toda e duas metades iguais. A divisória só existe nas faixas de metades.`
      : input.columnCount === 2
        ? `${config.constructionSummary} Duas colunas de gavetas, com a mesma quantidade em cada uma, separadas por uma divisória reta entre o tampo e a base.`
        : config.constructionSummary,
  ]
  if (derived.feetHeightMm > 0) {
    constructionBits.push(
      `O corpo fica acima de quatro pés retos de ${formatMm(derived.feetHeightMm)}, equivalentes a pés curvos. Não há roda-pé.`,
    )
  }
  if (derived.topSitsOnCarcass) {
    constructionBits.push(
      `O tampo fica por cima das laterais e sobra ${formatMm(derived.topOverhangMm)} na frente e em cada lateral.`,
    )
  }
  if (derived.topRailHeightMm > 0 || derived.bottomRailHeightMm > 0) {
    constructionBits.push(
      `Há travessa de cima de ${formatMm(derived.topRailHeightMm)} e travessa de baixo de ${formatMm(derived.bottomRailHeightMm)}. As alturas são independentes. Não é moldura.`,
    )
  }
  if (derived.edgeStileMm > 0 || derived.centerStileMm > 0) {
    constructionBits.push(
      `Há montante de ${formatMm(derived.edgeStileMm)} em cada ponta e de ${formatMm(derived.centerStileMm)} no centro. A largura é estimativa da grade. Não é moldura.`,
    )
  }
  if (derived.hasBaseFrame || derived.hasTopFrame) {
    const where = derived.hasBaseFrame && derived.hasTopFrame ? "na base e no tampo" : derived.hasBaseFrame ? "na base" : "no tampo"
    constructionBits.push(`Há moldura reta ${where}, em peças retas de face ${formatMm(derived.frameHeightMm)}.`)
  }
  const construction = constructionBits.join(" ")

  const project: FurnitureProject = {
    input,
    projectName,
    slideLabel,
    construction,
    derived,
    parts,
    groups: groupParts(parts),
    sheets: packed.sheets,
    edgeBand,
    bom: lines,
    steps: appendJointStep(buildSteps(input, derived, config), parts, config),
    warnings,
    calculations: derived.calculations,
  }

  return { ok: true, project }
}
