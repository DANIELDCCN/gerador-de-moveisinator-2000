import { knownObjectSize, typicalSizeForType, type TypicalFurnitureSize } from "../config/photoEstimates"
import type { FormState } from "../form/parse"
import { formatNumber } from "../domain/format"
import type { GeminiFurnitureReading } from "./types"

export const PHOTO_FIELDS = ["heightMm", "widthMm", "depthMm", "drawerCount", "columnCount"] as const
export type PhotoField = (typeof PHOTO_FIELDS)[number]

export type PhotoScaleSource = "ancora-do-formulario" | "objeto-conhecido" | "tamanho-tipico"

export interface KnownMeasurements {
  heightMm: number | null
  widthMm: number | null
  depthMm: number | null
  drawerCount: number | null
  columnCount: number | null
  /** Texto atual do campo, para listar a troca e para desfazer. */
  raw: {
    height: string
    width: string
    depth: string
    drawers: string
    columns: string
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
}

type DimensionOrigin =
  | { source: "ancora-do-formulario" }
  | { source: "objeto-conhecido"; detail: string }
  | { source: "tamanho-tipico"; detail: string }

export function knownFromForm(form: Pick<FormState, PhotoField>): KnownMeasurements {
  return {
    heightMm: parseMeasure(form.heightMm),
    widthMm: parseMeasure(form.widthMm),
    depthMm: parseMeasure(form.depthMm),
    drawerCount: parseCount(form.drawerCount),
    columnCount: parseColumn(form.columnCount),
    raw: {
      height: form.heightMm,
      width: form.widthMm,
      depth: form.depthMm,
      drawers: form.drawerCount,
      columns: form.columnCount,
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
 * Sem âncora, a escala vem de um objeto conhecido ou de um tamanho típico.
 * O número gravado é sempre estimativa, em milímetros.
 */
export function mergePhotoReading(known: KnownMeasurements, reading: GeminiFurnitureReading): MergeResult {
  const lines: EstimateLine[] = []
  const changes: PhotoChange[] = []
  const patch: MergeResult["patch"] = {}
  const proportions = reading.proportions
  const plan = dimensionPlan(known, reading)

  lines.push({
    id: "type",
    label: "Tipo de móvel",
    text: `${reading.furnitureType || "não identificado"}. estimativa`,
    applied: false,
  })

  applyDrawers(lines, patch, changes, known, reading.drawerCount)
  applyColumns(lines, patch, changes, known, reading.columnCount)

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

  if (reading.knownObject && plan.origin.source !== "objeto-conhecido") {
    lines.push({
      id: "known-object",
      label: "Objeto conhecido",
      text: `${objectDetail(reading.knownObject)}. estimativa. A escala das medidas não usou esse objeto.`,
      applied: false,
    })
  }

  if (reading.estimatedCm) {
    const guessed = reading.estimatedCm
    lines.push({
      id: "estimated-cm",
      label: "Centímetros chutados na leitura",
      text: `${formatNumber(guessed.height)} × ${formatNumber(guessed.width)} × ${formatNumber(guessed.depth)} cm. estimativa, não é medida. O formulário não copia esse chute.`,
      applied: false,
    })
  }

  applyDimension(lines, patch, changes, {
    id: "height",
    field: "heightMm",
    lineLabel: "Altura",
    current: known.heightMm,
    raw: known.raw.height,
    suggestion: suggestionFor(plan, "height"),
    origin: plan.origin,
  })
  applyDimension(lines, patch, changes, {
    id: "width",
    field: "widthMm",
    lineLabel: "Largura",
    current: known.widthMm,
    raw: known.raw.width,
    suggestion: suggestionFor(plan, "width"),
    origin: plan.origin,
  })
  applyDimension(lines, patch, changes, {
    id: "depth",
    field: "depthMm",
    lineLabel: "Profundidade",
    current: known.depthMm,
    raw: known.raw.depth,
    suggestion: suggestionFor(plan, "depth"),
    origin: plan.origin,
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
  return { patch, lines, changes, needsAnchor, scaleSource: plan.origin.source }
}

export function scaleSourceSummary(source: PhotoScaleSource | null): string {
  if (source === "ancora-do-formulario") {
    return "Escala: âncora do formulário. Estimativa, não é medida."
  }
  if (source === "objeto-conhecido") {
    return "Escala: objeto conhecido. Centímetros convertidos para milímetros. Estimativa, não é medida."
  }
  if (source === "tamanho-tipico") {
    return "Escala: tamanho típico. Centímetros convertidos para milímetros. Estimativa, não é medida."
  }
  return "Não deu para estimar as medidas."
}

/** Valores de antes da análise, para o botão desfazer devolver o formulário. */
export function photoUndoSnapshot(
  form: Pick<FormState, PhotoField>,
  patch: Partial<Record<PhotoField, string>>,
  tags: readonly PhotoField[],
): PhotoUndoSnapshot {
  const previous: PhotoUndoSnapshot["previous"] = {}
  for (const field of PHOTO_FIELDS) {
    if (patch[field] !== undefined) previous[field] = form[field]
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
  patch: Partial<Record<PhotoField, string>>,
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

function dimensionPlan(known: KnownMeasurements, reading: GeminiFurnitureReading): {
  origin: DimensionOrigin
  scale: number | null
  absolute: { height: number; width: number; depth: number } | null
  proportions: { height: number; width: number; depth: number } | null
} {
  const proportions = reading.proportions
  const anchorScale = proportions ? scaleFromKnown(known, proportions) : null
  if (proportions && anchorScale != null && anchorScale > 0) {
    return { origin: { source: "ancora-do-formulario" }, scale: anchorScale, absolute: null, proportions }
  }

  const object = reading.knownObject
  if (proportions && object && object.proportion != null && object.sizeMm > 0) {
    const scale = object.sizeMm / object.proportion
    if (Number.isFinite(scale) && scale > 0) {
      return {
        origin: { source: "objeto-conhecido", detail: objectDetail(object) },
        scale,
        absolute: null,
        proportions,
      }
    }
  }

  const typical = typicalSizeForType(reading.furnitureType)
  const detail = typicalDetail(typical, proportions != null)
  if (proportions) {
    const scale = scaleFromTypical(typical, proportions)
    return { origin: { source: "tamanho-tipico", detail }, scale, absolute: null, proportions }
  }
  return {
    origin: { source: "tamanho-tipico", detail },
    scale: null,
    absolute: {
      height: typical.heightCm * 10,
      width: typical.widthCm * 10,
      depth: typical.depthCm * 10,
    },
    proportions: null,
  }
}

function suggestionFor(
  plan: {
    scale: number | null
    absolute: { height: number; width: number; depth: number } | null
    proportions: { height: number; width: number; depth: number } | null
  },
  axis: "height" | "width" | "depth",
): number | null {
  if (plan.absolute) return plan.absolute[axis]
  return suggest(plan.scale, plan.proportions?.[axis])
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
    field: PhotoField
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

function parseCount(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= 0 ? value : null
}
