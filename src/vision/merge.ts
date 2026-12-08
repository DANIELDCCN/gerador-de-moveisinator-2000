import { CARPENTRY } from "../config/carpentry"
import { knownObjectSize, typicalSizeForType, type TypicalFurnitureSize } from "../config/photoEstimates"
import type { FormState } from "../form/parse"
import { formatNumber } from "../domain/format"
import type { FrameKind } from "../domain/types"
import type { GeminiFurnitureReading } from "./types"

export const PHOTO_FIELDS = [
  "heightMm",
  "widthMm",
  "depthMm",
  "drawerCount",
  "columnCount",
  "drawerRows",
  "feetEnabled",
  "feetHeightMm",
  "topOverhangMm",
  "frame",
  "frameHeightMm",
  "topRailHeightMm",
  "bottomRailHeightMm",
  "edgeStileMm",
  "centerStileMm",
  "plinthEnabled",
] as const
export type PhotoField = (typeof PHOTO_FIELDS)[number]

export type PhotoScaleSource =
  | "ancora-do-formulario"
  | "estimativa-do-gemini"
  | "objeto-conhecido"
  | "tamanho-tipico"
  | "mista"

export interface KnownMeasurements {
  heightMm: number | null
  widthMm: number | null
  depthMm: number | null
  drawerCount: number | null
  columnCount: number | null
  feetEnabled: boolean
  feetHeightMm: number | null
  topOverhangMm: number | null
  frame: string
  frameHeightMm: number | null
  plinthEnabled: boolean
  /** Texto atual do campo, para listar a troca e para desfazer. */
  raw: {
    height: string
    width: string
    depth: string
    drawers: string
    columns: string
    feetHeight: string
    overhang: string
    frame: string
    frameHeight: string
  }
  /** Campo com texto digitado, mesmo que o número não sirva de âncora. */
  occupied: {
    height: boolean
    width: boolean
    depth: boolean
    drawers: boolean
    columns: boolean
  }
}

export interface EstimateLine {
  id: string
  label: string
  text: string
  /** true quando a análise escreve este campo no formulário. */
  applied: boolean
}

export interface PhotoChange {
  field: PhotoField
  label: string
  previous: string
  next: string
  /** false quando o número da foto é o mesmo que já estava no campo. */
  changed: boolean
}

export interface MergeResult {
  patch: Partial<Pick<FormState, PhotoField>>
  lines: EstimateLine[]
  changes: PhotoChange[]
  /** true só quando nenhuma medida entrou no formulário. */
  needsAnchor: boolean
  scaleSource: PhotoScaleSource | null
  /** Avisos da grade que não entram no formulário. Vazio quando a leitura não tem faixa. */
  structureWarnings: string[]
}

export interface PhotoUndoSnapshot {
  previous: Partial<Pick<FormState, PhotoField>>
  tags: readonly PhotoField[]
}

const DRAWER_MIN = 1
const DRAWER_MAX = 10

const FIELD_LABEL: Record<PhotoField, string> = {
  heightMm: "Altura externa",
  widthMm: "Largura externa",
  depthMm: "Profundidade externa",
  drawerCount: "Gavetas por coluna",
  columnCount: "Colunas",
  drawerRows: "Faixas da frente",
  feetEnabled: "Pés levantados",
  feetHeightMm: "Altura dos pés",
  topOverhangMm: "Sobra do tampo",
  frame: "Moldura",
  frameHeightMm: "Altura da moldura",
  topRailHeightMm: "Travessa de cima",
  bottomRailHeightMm: "Travessa de baixo",
  edgeStileMm: "Montante da ponta",
  centerStileMm: "Montante do centro",
  plinthEnabled: "Roda-pé",
}

type DimensionAxis = "height" | "width" | "depth"

type DimensionOrigin =
  | { source: "ancora-do-formulario" }
  | { source: "estimativa-do-gemini" }
  | { source: "objeto-conhecido"; detail: string }
  | { source: "tamanho-tipico"; detail: string }

interface AxisPlan {
  origin: DimensionOrigin
  mm: number | null
}

export function knownFromForm(form: Pick<FormState, PhotoField>): KnownMeasurements {
  return {
    heightMm: parseMeasure(form.heightMm),
    widthMm: parseMeasure(form.widthMm),
    depthMm: parseMeasure(form.depthMm),
    drawerCount: parseCount(form.drawerCount),
    columnCount: parseColumn(form.columnCount),
    feetEnabled: form.feetEnabled,
    feetHeightMm: parseMeasure(form.feetHeightMm),
    topOverhangMm: parseOverhang(form.topOverhangMm),
    frame: form.frame,
    frameHeightMm: parseMeasure(form.frameHeightMm),
    plinthEnabled: form.plinthEnabled,
    raw: {
      height: form.heightMm,
      width: form.widthMm,
      depth: form.depthMm,
      drawers: form.drawerCount,
      columns: form.columnCount,
      feetHeight: form.feetHeightMm,
      overhang: form.topOverhangMm,
      frame: form.frame,
      frameHeight: form.frameHeightMm,
    },
    occupied: {
      height: form.heightMm.trim() !== "",
      width: form.widthMm.trim() !== "",
      depth: form.depthMm.trim() !== "",
      drawers: form.drawerCount.trim() !== "",
      columns: form.columnCount.trim() !== "",
    },
  }
}

/**
 * A leitura bem-sucedida vira a estimativa principal.
 * Ela reescreve os campos que consegue inferir, inclusive exemplo e texto já digitado.
 * Com medida válida no formulário, essa medida é a âncora e o resto segue a proporção.
 * Sem âncora, a medida vem da estimativa em centímetros do Gemini, senão de um objeto conhecido, senão de um tamanho típico.
 * O número gravado é sempre estimativa, em milímetros.
 */
export function mergePhotoReading(known: KnownMeasurements, reading: GeminiFurnitureReading): MergeResult {
  const lines: EstimateLine[] = []
  const changes: PhotoChange[] = []
  const patch: MergeResult["patch"] = {}
  const proportions = reading.proportions
  const plans = axisPlans(known, reading)
  const scaleSource = combinedSource(plans)

  lines.push({
    id: "type",
    label: "Tipo de móvel",
    text: `${reading.furnitureType || "não identificado"}. estimativa`,
    applied: false,
  })

  if (reading.regions.length > 0) {
    lines.push({
      id: "grid-structure",
      label: "Fachada",
      text: "Gavetas, colunas, pés, roda-pé e sobra do tampo saem da grade preenchida, não do chute solto. estimativa",
      applied: false,
    })
  } else {
    applyDrawers(lines, patch, changes, known, reading.drawerCount)
    applyColumns(lines, patch, changes, known, reading.columnCount)
    applyFeet(lines, patch, changes, known, reading.raisedFeet)
    applyOverhang(lines, patch, changes, known, reading.topOverhang)
    applyFrame(lines, patch, changes, known, reading.frame)
  }

  lines.push({
    id: "doors",
    label: "Portas",
    text: `${reading.doorCount ?? "não deu para ver"}. estimativa. Este gaveteiro não usa portas, então o número só fica registrado aqui.`,
    applied: false,
  })

  lines.push({
    id: "proportions",
    label: "Proporção altura × largura × profundidade",
    text: proportions
      ? `${formatNumber(proportions.height)} × ${formatNumber(proportions.width)} × ${formatNumber(proportions.depth)}. estimativa`
      : "não deu para ver. estimativa",
    applied: false,
  })

  const usedObject = Object.values(plans).some((plan) => plan.origin.source === "objeto-conhecido")
  const usedGemini = Object.values(plans).some((plan) => plan.origin.source === "estimativa-do-gemini")
  if (reading.knownObject && !usedObject) {
    lines.push({
      id: "known-object",
      label: "Objeto conhecido",
      text: `${objectDetail(reading.knownObject)}. estimativa. A escala das medidas não usou esse objeto.`,
      applied: false,
    })
  }

  if (reading.estimatedCm && !usedGemini) {
    lines.push({
      id: "estimated-cm",
      label: "Centímetros do Gemini",
      text: `${formatGuess(reading.estimatedCm)}. Estimativa do Gemini, não é medida. O formulário não usou esse chute porque já havia uma medida válida de âncora.`,
      applied: false,
    })
  }

  applyDimension(lines, patch, changes, {
    id: "height",
    field: "heightMm",
    lineLabel: "Altura",
    current: known.heightMm,
    raw: known.raw.height,
    suggestion: plans.height.mm,
    origin: plans.height.origin,
  })
  applyDimension(lines, patch, changes, {
    id: "width",
    field: "widthMm",
    lineLabel: "Largura",
    current: known.widthMm,
    raw: known.raw.width,
    suggestion: plans.width.mm,
    origin: plans.width.origin,
  })
  applyDimension(lines, patch, changes, {
    id: "depth",
    field: "depthMm",
    lineLabel: "Profundidade",
    current: known.depthMm,
    raw: known.raw.depth,
    suggestion: plans.depth.mm,
    origin: plans.depth.origin,
  })

  const confidence = reading.confidence == null ? "não informada" : `${formatNumber(reading.confidence * 100)}%`
  lines.push({
    id: "confidence",
    label: "Confiança",
    text: `${confidence}. estimativa`,
    applied: false,
  })
  if (reading.notes) {
    lines.push({
      id: "notes",
      label: "Observação da foto",
      text: `${reading.notes} estimativa`,
      applied: false,
    })
  }

  const needsAnchor = patch.heightMm === undefined && patch.widthMm === undefined && patch.depthMm === undefined
  return { patch, lines, changes, needsAnchor, scaleSource, structureWarnings: [] }
}

export function scaleSourceSummary(source: PhotoScaleSource | null): string {
  if (source === "ancora-do-formulario") {
    return "Escala: âncora do formulário. Estimativa, não é medida."
  }
  if (source === "estimativa-do-gemini") {
    return "Escala: estimativa do Gemini. Centímetros convertidos para milímetros. Não é medida."
  }
  if (source === "objeto-conhecido") {
    return "Escala: objeto conhecido. Centímetros convertidos para milímetros. Estimativa, não é medida."
  }
  if (source === "tamanho-tipico") {
    return "Escala: tamanho típico. Centímetros convertidos para milímetros. Estimativa, não é medida."
  }
  if (source === "mista") {
    return "As medidas não vieram todas do mesmo lugar. A lista abaixo diz a origem de cada uma. Estimativa, não é medida."
  }
  return "Não deu para estimar as medidas."
}

const DIMENSION_FIELDS = { height: "heightMm", width: "widthMm", depth: "depthMm" } as const

/** Texto curto ao lado do campo, para a origem ficar visível no formulário. */
export function dimensionPhotoNotes(
  lines: readonly EstimateLine[],
): Partial<Record<(typeof DIMENSION_FIELDS)[DimensionAxis], string>> {
  const notes: Partial<Record<(typeof DIMENSION_FIELDS)[DimensionAxis], string>> = {}
  for (const line of lines) {
    const field = DIMENSION_FIELDS[line.id as DimensionAxis]
    if (!field || !line.applied) continue
    if (line.text.includes("Estimativa do Gemini")) notes[field] = "Estimativa do Gemini, não é medida."
    else if (line.text.includes("âncora do formulário")) notes[field] = "Estimativa da foto, pela âncora do formulário. Não é medida."
    else if (line.text.includes("objeto conhecido")) notes[field] = "Estimativa da foto, por objeto conhecido. Não é medida."
    else if (line.text.includes("tamanho típico")) notes[field] = "Estimativa da foto, por tamanho típico. Não é medida."
  }
  return notes
}

/** Valores de antes da análise, para o botão desfazer devolver o formulário. */
export function photoUndoSnapshot(
  form: Pick<FormState, PhotoField>,
  patch: Partial<Pick<FormState, PhotoField>>,
  tags: readonly PhotoField[],
): PhotoUndoSnapshot {
  const previous: PhotoUndoSnapshot["previous"] = {}
  for (const field of PHOTO_FIELDS) {
    if (patch[field] !== undefined) Object.assign(previous, { [field]: form[field] })
  }
  return { previous, tags: [...tags] }
}

/** Campos marcados pela última análise, menos o que a pessoa editou depois. */
export function photoFieldsAfterEdit(fields: readonly PhotoField[], edited: object): PhotoField[] {
  return fields.filter((field) => !Object.prototype.hasOwnProperty.call(edited, field))
}

/** Nova análise marca o que ela escreveu e conserva a marca nos campos que não tocou. */
export function photoFieldsAfterAnalysis(
  fields: readonly PhotoField[],
  patch: Partial<Record<PhotoField, string | boolean>>,
): PhotoField[] {
  const written = PHOTO_FIELDS.filter((field) => patch[field] !== undefined)
  const kept = fields.filter((field) => patch[field] === undefined)
  return [...kept, ...written.filter((field) => !kept.includes(field))]
}

export function scaleFromKnown(
  known: KnownMeasurements,
  proportions: { height: number; width: number; depth: number },
): number | null {
  const scales: number[] = []
  if (known.heightMm != null) scales.push(known.heightMm / proportions.height)
  if (known.widthMm != null) scales.push(known.widthMm / proportions.width)
  if (known.depthMm != null) scales.push(known.depthMm / proportions.depth)
  if (!scales.length) return null
  return scales.reduce((sum, value) => sum + value, 0) / scales.length
}

function axisPlans(known: KnownMeasurements, reading: GeminiFurnitureReading): Record<DimensionAxis, AxisPlan> {
  const proportions = reading.proportions
  const anchorScale = proportions ? scaleFromKnown(known, proportions) : null
  if (proportions && anchorScale != null && anchorScale > 0) {
    const origin: DimensionOrigin = { source: "ancora-do-formulario" }
    return {
      height: { origin, mm: suggest(anchorScale, proportions.height) },
      width: { origin, mm: suggest(anchorScale, proportions.width) },
      depth: { origin, mm: suggest(anchorScale, proportions.depth) },
    }
  }

  const objectScale = knownObjectScale(reading, proportions)
  const typical = typicalSizeForType(reading.furnitureType)
  const typicalScale = proportions ? scaleFromTypical(typical, proportions) : null
  const typicalOrigin: DimensionOrigin = {
    source: "tamanho-tipico",
    detail: typicalDetail(typical, proportions != null && typicalScale != null),
  }
  const absolute = {
    height: typical.heightCm * 10,
    width: typical.widthCm * 10,
    depth: typical.depthCm * 10,
  }
  const objectOrigin: DimensionOrigin | null =
    objectScale != null && reading.knownObject
      ? { source: "objeto-conhecido", detail: objectDetail(reading.knownObject) }
      : null

  const plans = {} as Record<DimensionAxis, AxisPlan>
  for (const axis of ["height", "width", "depth"] as const) {
    const guessed = reading.estimatedCm?.[axis]
    if (guessed != null && guessed > 0) {
      const mm = Math.round(guessed * 10)
      plans[axis] = { origin: { source: "estimativa-do-gemini" }, mm: mm > 0 ? mm : null }
      continue
    }
    if (objectOrigin && objectScale != null && proportions) {
      plans[axis] = { origin: objectOrigin, mm: suggest(objectScale, proportions[axis]) }
      continue
    }
    if (typicalScale != null && proportions) {
      plans[axis] = { origin: typicalOrigin, mm: suggest(typicalScale, proportions[axis]) }
      continue
    }
    plans[axis] = { origin: typicalOrigin, mm: absolute[axis] }
  }
  return plans
}

function combinedSource(plans: Record<DimensionAxis, AxisPlan>): PhotoScaleSource {
  const sources = new Set(Object.values(plans).map((plan) => plan.origin.source))
  if (sources.size === 1) return [...sources][0]
  return "mista"
}

function knownObjectScale(
  reading: GeminiFurnitureReading,
  proportions: GeminiFurnitureReading["proportions"],
): number | null {
  const object = reading.knownObject
  if (!proportions || !object || object.proportion == null || object.sizeMm <= 0) return null
  const scale = object.sizeMm / object.proportion
  return Number.isFinite(scale) && scale > 0 ? scale : null
}

function scaleFromTypical(
  typical: TypicalFurnitureSize,
  proportions: { height: number; width: number; depth: number },
): number {
  const scales = [
    (typical.heightCm * 10) / proportions.height,
    (typical.widthCm * 10) / proportions.width,
    (typical.depthCm * 10) / proportions.depth,
  ]
  return scales.reduce((sum, value) => sum + value, 0) / scales.length
}

function typicalDetail(typical: TypicalFurnitureSize, usedProportions: boolean): string {
  const size = `${formatNumber(typical.heightCm)} × ${formatNumber(typical.widthCm)} × ${formatNumber(typical.depthCm)} cm`
  const how = usedProportions
    ? "A proporção da foto foi aplicada sobre esse tamanho"
    : "Sem proporção na leitura, entrou esse tamanho inteiro"
  return `${typical.label}: ${size}. ${how}`
}

function objectDetail(object: NonNullable<GeminiFurnitureReading["knownObject"]>): string {
  const catalog = object.id ? knownObjectSize(object.id) : null
  const note = catalog ? ` (${catalog.note})` : ""
  return `${object.name}, ${formatNumber(object.sizeMm / 10)} cm${note}`
}

function dimensionLine(mm: number, changed: boolean, origin: DimensionOrigin): string {
  const mmText = formatNumber(mm)
  const cmText = formatNumber(mm / 10)
  const change = changed ? "Substitui o valor anterior." : "Igual ao valor que já estava no formulário."
  if (origin.source === "estimativa-do-gemini") {
    return `${mmText} mm (${cmText} cm). Estimativa do Gemini, não é medida. Centímetros convertidos para milímetros porque o formulário guarda milímetros. ${change}`
  }
  const head = `${mmText} mm (${cmText} cm). estimativa, não é medida.`
  if (origin.source === "ancora-do-formulario") {
    return `${head} Veio da âncora do formulário. ${change}`
  }
  if (origin.source === "objeto-conhecido") {
    return `${head} Centímetros convertidos para milímetros porque o formulário guarda milímetros. Veio de objeto conhecido: ${origin.detail}. ${change}`
  }
  return `${head} Centímetros convertidos para milímetros porque o formulário guarda milímetros. Veio de tamanho típico de ${origin.detail}. ${change}`
}

function applyDimension(
  lines: EstimateLine[],
  patch: MergeResult["patch"],
  changes: PhotoChange[],
  spec: {
    id: "height" | "width" | "depth"
    field: "heightMm" | "widthMm" | "depthMm"
    lineLabel: string
    current: number | null
    raw: string
    suggestion: number | null
    origin: DimensionOrigin
  },
): void {
  if (spec.suggestion == null) {
    lines.push({
      id: spec.id,
      label: spec.lineLabel,
      text: "sem milímetro. estimativa. Esta medida não entrou no formulário.",
      applied: false,
    })
    return
  }
  const next = String(spec.suggestion)
  patch[spec.field] = next
  const changed = spec.current == null ? spec.raw.trim() !== next : spec.current !== spec.suggestion
  changes.push({
    field: spec.field,
    label: FIELD_LABEL[spec.field],
    previous: spec.raw.trim(),
    next,
    changed,
  })
  lines.push({
    id: spec.id,
    label: spec.lineLabel,
    text: dimensionLine(spec.suggestion, changed, spec.origin),
    applied: true,
  })
}

function applyDrawers(
  lines: EstimateLine[],
  patch: MergeResult["patch"],
  changes: PhotoChange[],
  known: KnownMeasurements,
  suggestion: number | null,
): void {
  const inRange = suggestion != null && suggestion >= DRAWER_MIN && suggestion <= DRAWER_MAX
  if (inRange && suggestion != null) {
    const next = String(suggestion)
    patch.drawerCount = next
    const changed = known.drawerCount == null ? known.raw.drawers.trim() !== next : known.drawerCount !== suggestion
    changes.push({
      field: "drawerCount",
      label: FIELD_LABEL.drawerCount,
      previous: known.raw.drawers.trim(),
      next,
      changed,
    })
    lines.push({
      id: "drawers",
      label: "Gavetas por coluna",
      text: changed
        ? `${suggestion}. estimativa. Substitui o valor anterior.`
        : `${suggestion}. estimativa. Igual ao valor que já estava no formulário.`,
      applied: true,
    })
    return
  }
  if (suggestion != null && !inRange) {
    lines.push({
      id: "drawers",
      label: "Gavetas por coluna",
      text: `${suggestion}. estimativa. Fora do limite de ${DRAWER_MIN} a ${DRAWER_MAX} gavetas por coluna, então não entra no formulário.`,
      applied: false,
    })
    return
  }
  lines.push({
    id: "drawers",
    label: "Gavetas por coluna",
    text: "não deu para ver. estimativa",
    applied: false,
  })
}

function applyColumns(
  lines: EstimateLine[],
  patch: MergeResult["patch"],
  changes: PhotoChange[],
  known: KnownMeasurements,
  suggestion: number | null,
): void {
  const inRange = suggestion === 1 || suggestion === 2
  if (inRange && suggestion != null) {
    const next = String(suggestion)
    patch.columnCount = next
    const changed = known.columnCount == null ? known.raw.columns.trim() !== next : known.columnCount !== suggestion
    changes.push({
      field: "columnCount",
      label: FIELD_LABEL.columnCount,
      previous: known.raw.columns.trim(),
      next,
      changed,
    })
    lines.push({
      id: "columns",
      label: "Colunas",
      text: changed
        ? `${suggestion}. estimativa. Substitui o valor anterior.`
        : `${suggestion}. estimativa. Igual ao valor que já estava no formulário.`,
      applied: true,
    })
    return
  }
  if (suggestion != null && !inRange) {
    lines.push({
      id: "columns",
      label: "Colunas",
      text: `${suggestion}. estimativa. Este gaveteiro aceita 1 ou 2 colunas, então o número não entra no formulário.`,
      applied: false,
    })
    return
  }
  lines.push({
    id: "columns",
    label: "Colunas",
    text: "não deu para ver. estimativa. O formulário mantém o valor atual.",
    applied: false,
  })
}

function formatGuess(guess: NonNullable<GeminiFurnitureReading["estimatedCm"]>): string {
  const part = (value: number | null) => (value == null ? "sem chute" : `${formatNumber(value)} cm`)
  return `${part(guess.height)} × ${part(guess.width)} × ${part(guess.depth)}`
}

function suggest(scale: number | null, proportion: number | undefined): number | null {
  if (scale == null || proportion == null) return null
  const value = Math.round(scale * proportion)
  return value > 0 ? value : null
}

function parseMeasure(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value > 0 ? value : null
}

function parseColumn(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed !== "1" && trimmed !== "2") return null
  return Number(trimmed)
}

function applyFeet(
  lines: EstimateLine[],
  patch: MergeResult["patch"],
  changes: PhotoChange[],
  known: KnownMeasurements,
  suggestion: GeminiFurnitureReading["raisedFeet"],
): void {
  if (suggestion == null) {
    lines.push({
      id: "feet",
      label: "Pés levantados",
      text: "não deu para ver. estimativa. O formulário mantém o valor atual.",
      applied: false,
    })
    return
  }
  const enabled = suggestion === "sim"
  patch.feetEnabled = enabled
  changes.push({
    field: "feetEnabled",
    label: FIELD_LABEL.feetEnabled,
    previous: known.feetEnabled ? "sim" : "não",
    next: enabled ? "sim" : "não",
    changed: known.feetEnabled !== enabled,
  })
  if (enabled && known.plinthEnabled) {
    patch.plinthEnabled = false
    changes.push({
      field: "plinthEnabled",
      label: FIELD_LABEL.plinthEnabled,
      previous: "sim",
      next: "não",
      changed: true,
    })
  }
  const height = known.feetHeightMm ?? CARPENTRY.defaultFeetHeightMm
  if (enabled && (known.feetHeightMm == null || known.raw.feetHeight.trim() === "")) {
    patch.feetHeightMm = String(CARPENTRY.defaultFeetHeightMm)
  } else if (enabled) {
    patch.feetHeightMm = known.raw.feetHeight.trim() || String(height)
  }
  lines.push({
    id: "feet",
    label: "Pés levantados",
    text: enabled
      ? `sim. estimativa. A altura continua ${formatNumber(height)} mm, o valor do formulário, porque a foto não traz milímetro. O corpo fica acima e o roda-pé sai.`
      : "não. estimativa. O formulário fica sem pés levantados.",
    applied: true,
  })
}

function applyOverhang(
  lines: EstimateLine[],
  patch: MergeResult["patch"],
  changes: PhotoChange[],
  known: KnownMeasurements,
  suggestion: GeminiFurnitureReading["topOverhang"],
): void {
  if (suggestion == null) {
    lines.push({
      id: "overhang",
      label: "Sobra do tampo",
      text: "não deu para ver. estimativa. O formulário mantém o valor atual.",
      applied: false,
    })
    return
  }
  const current = known.topOverhangMm
  const next = suggestion === "nao" ? 0 : current != null && current > 0 ? current : CARPENTRY.defaultTopOverhangMm
  patch.topOverhangMm = String(next)
  changes.push({
    field: "topOverhangMm",
    label: FIELD_LABEL.topOverhangMm,
    previous: known.raw.overhang.trim(),
    next: String(next),
    changed: current == null ? known.raw.overhang.trim() !== String(next) : current !== next,
  })
  lines.push({
    id: "overhang",
    label: "Sobra do tampo",
    text:
      suggestion === "nao"
        ? "não. estimativa. O tampo fica alinhado ao corpo."
        : current != null && current > 0
          ? `${formatNumber(next)} mm na frente e em cada lateral. estimativa. A foto mostra sobra e o milímetro que já estava no formulário permanece.`
          : `${formatNumber(next)} mm na frente e em cada lateral. estimativa. A foto mostra sobra e não traz milímetro, então entra o padrão editável.`,
    applied: true,
  })
}

function applyFrame(
  lines: EstimateLine[],
  patch: MergeResult["patch"],
  changes: PhotoChange[],
  known: KnownMeasurements,
  suggestion: GeminiFurnitureReading["frame"],
): void {
  if (suggestion == null) {
    lines.push({
      id: "frame",
      label: "Moldura",
      text: "não deu para ver. estimativa. O formulário mantém o valor atual.",
      applied: false,
    })
    return
  }
  patch.frame = suggestion
  changes.push({
    field: "frame",
    label: FIELD_LABEL.frame,
    previous: known.raw.frame.trim() || known.frame,
    next: suggestion,
    changed: known.frame !== suggestion,
  })
  if (suggestion !== "nenhuma") {
    const height = known.frameHeightMm ?? CARPENTRY.defaultFrameHeightMm
    patch.frameHeightMm = known.raw.frameHeight.trim() || String(height)
    lines.push({
      id: "frame",
      label: "Moldura",
      text: `${frameLabel(suggestion)}. estimativa. A altura da face continua ${formatNumber(height)} mm, porque a foto não traz milímetro.`,
      applied: true,
    })
    return
  }
  lines.push({
    id: "frame",
    label: "Moldura",
    text: "nenhuma. estimativa.",
    applied: true,
  })
}

function frameLabel(frame: FrameKind): string {
  if (frame === "base") return "na base"
  if (frame === "tampo") return "no tampo"
  if (frame === "ambas") return "na base e no tampo"
  return "nenhuma"
}

function parseOverhang(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= 0 ? value : null
}

function parseCount(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= 0 ? value : null
}
