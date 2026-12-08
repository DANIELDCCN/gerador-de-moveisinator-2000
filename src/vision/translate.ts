import { CARPENTRY } from "../config/carpentry"
import type { FormState } from "../form/parse"
import { formatNumber } from "../domain/format"
import type { FrontGrid } from "./grid"
import {
  knownFromForm,
  mergePhotoReading,
  type EstimateLine,
  type KnownMeasurements,
  type MergeResult,
  type PhotoChange,
  type PhotoField,
} from "./merge"
import { planRails, planStiles } from "./faceFrame"
import { placeFrontRegions, type FrontRegionType, type PlacedRegion } from "./regions"
import type { GeminiFurnitureReading } from "./types"

const DRAWER_MIN = 1
const DRAWER_MAX = 10

/** Quando a grade mostra os dois, os pés ganham e o roda-pé fica desligado. */
export const FEET_AND_BASE_RULE =
  "A grade mostra pés e base. Os pés ficam ligados e o roda-pé fica desligado, para o formulário não ficar pela metade."

const UNSUPPORTED: Partial<Record<FrontRegionType, string>> = {
  porta: "A grade mostra porta. Este gaveteiro ainda não corta porta, então isso fica só no aviso.",
  nicho: "A grade mostra nicho. Este gaveteiro ainda não corta nicho, então isso fica só no aviso.",
  rodízio: "A grade mostra rodízio. Este gaveteiro ainda não corta rodízio, então isso fica só no aviso.",
}

export interface GridTranslation {
  patch: Partial<Pick<FormState, PhotoField>>
  lines: EstimateLine[]
  changes: PhotoChange[]
  warnings: string[]
}

/**
 * A grade preenchida vira o formulário deste gaveteiro, sem modelo.
 * Cada faixa é largura toda ou duas metades iguais. Travessa de cima e de
 * baixo têm alturas separadas. Montante entra na ponta ou no centro.
 * Porta, nicho, rodízio e o que não cabe nisso ficam no aviso e não
 * escrevem um campo pela metade. Não viram moldura.
 */
export function translateFrontGrid(
  grid: FrontGrid,
  placements: readonly PlacedRegion[],
  form: Pick<FormState, PhotoField>,
): GridTranslation {
  const known = knownFromForm(form)
  const patch: GridTranslation["patch"] = {}
  const lines: EstimateLine[] = []
  const changes: PhotoChange[] = []
  const warnings: string[] = []

  for (const type of Object.keys(UNSUPPORTED) as FrontRegionType[]) {
    if (placements.some((item) => item.type === type)) warnings.push(UNSUPPORTED[type] ?? "")
  }

  applyDrawerLayout(
    grid,
    placements.filter((item) => item.type === "gaveta"),
    known,
    form.drawerRows,
    patch,
    lines,
    changes,
    warnings,
  )
  applyFaceFrame(grid, placements, form, patch, lines, changes, warnings)
  applyFeetAndPlinth(placements, known, patch, lines, changes, warnings)
  applyOverhang(grid, placements.filter((item) => item.type === "tampo"), known, patch, lines, changes)
  lines.push({
    id: "frame",
    label: "Moldura",
    text: "A grade não mostra uma moldura que este gaveteiro já constrói. Travessa e montante não viram moldura. estimativa. O formulário mantém a moldura atual.",
    applied: false,
  })

  return { patch, lines, changes, warnings }
}

/** Leitura da foto mais a tradução da grade, num passo só. */
export function applyPhotoReading(
  known: KnownMeasurements,
  reading: GeminiFurnitureReading,
  grid: FrontGrid | null,
  form: Pick<FormState, PhotoField>,
): MergeResult & { structureWarnings: string[] } {
  const merged = mergePhotoReading(known, reading)
  if (!grid || reading.regions.length === 0) return { ...merged, structureWarnings: [] }
  const placed = placeFrontRegions(grid, reading.regions)
  const translated = translateFrontGrid(grid, placed.placements, form)
  return {
    patch: { ...merged.patch, ...translated.patch },
    lines: [...merged.lines, ...translated.lines],
    changes: [...merged.changes, ...translated.changes],
    needsAnchor: merged.needsAnchor,
    scaleSource: merged.scaleSource,
    structureWarnings: [...placed.warnings.map((warning) => warning.text), ...translated.warnings],
  }
}

function applyFaceFrame(
  grid: FrontGrid,
  placements: readonly PlacedRegion[],
  form: Pick<FormState, PhotoField>,
  patch: GridTranslation["patch"],
  lines: EstimateLine[],
  changes: PhotoChange[],
  warnings: string[],
): void {
  const drawers = placements.filter((item) => item.type === "gaveta")
  const rails = planRails(grid, placements.filter((item) => item.type === "travessa"), drawers)
  const stiles = planStiles(grid, placements.filter((item) => item.type === "montante"), drawers)
  if (!rails.ok) {
    warnings.push(rails.warning)
    lines.push({ id: "rails", label: "Travessas", text: `${rails.warning} estimativa`, applied: false })
  } else {
    writeFaceMm(patch, lines, changes, "topRailHeightMm", "Travessa de cima", "top-rail", form.topRailHeightMm, rails.topMm, rails.topFina)
    writeFaceMm(
      patch,
      lines,
      changes,
      "bottomRailHeightMm",
      "Travessa de baixo",
      "bottom-rail",
      form.bottomRailHeightMm,
      rails.bottomMm,
      rails.bottomFina,
    )
  }
  if (!stiles.ok) {
    warnings.push(stiles.warning)
    lines.push({ id: "stiles", label: "Montantes", text: `${stiles.warning} estimativa`, applied: false })
  } else {
    writeFaceMm(patch, lines, changes, "edgeStileMm", "Montante da ponta", "edge-stile", form.edgeStileMm, stiles.edgeMm, false)
    writeFaceMm(patch, lines, changes, "centerStileMm", "Montante do centro", "center-stile", form.centerStileMm, stiles.centerMm, false)
  }
}

function writeFaceMm(
  patch: GridTranslation["patch"],
  lines: EstimateLine[],
  changes: PhotoChange[],
  field: "topRailHeightMm" | "bottomRailHeightMm" | "edgeStileMm" | "centerStileMm",
  label: string,
  id: string,
  previous: string,
  nextMm: number,
  fina: boolean,
): void {
  const next = String(nextMm)
  const thin = fina ? " A faixa é fina e não preenche a célula. O número é a fatia da célula na medida do formulário, o teto, não a espessura medida." : ""
  const piece = nextMm === 0 ? "Não há essa peça na grade." : `${formatNumber(nextMm)} mm.${thin} Não é moldura.`
  if (previous.trim() !== next) {
    patch[field] = next
    changes.push({ field, label, previous: previous.trim(), next, changed: true })
  }
  lines.push({
    id,
    label,
    text: `${piece} estimativa. A célula da foto não é medida de trena.`,
    applied: nextMm > 0,
  })
}

function applyDrawerLayout(
  grid: FrontGrid,
  drawers: PlacedRegion[],
  known: KnownMeasurements,
  currentRows: string,
  patch: GridTranslation["patch"],
  lines: EstimateLine[],
  changes: PhotoChange[],
  warnings: string[],
): void {
  if (drawers.length === 0) {
    lines.push({
      id: "drawers",
      label: "Gavetas por coluna",
      text: "A grade não mostra gaveta. estimativa. O formulário mantém o número atual.",
      applied: false,
    })
    return
  }
  const layout = drawerLayout(grid, drawers)
  if (!layout.ok) {
    warnings.push(layout.warning)
    lines.push({
      id: "drawers",
      label: "Gavetas por coluna",
      text: `${layout.warning} estimativa`,
      applied: false,
    })
    lines.push({
      id: "columns",
      label: "Colunas",
      text: "As colunas não mudam, porque as gavetas da grade não cabem em 1 ou 2 metades iguais. estimativa",
      applied: false,
    })
    return
  }
  writeCount(patch, lines, changes, known, "drawerCount", "Gavetas por coluna", "drawers", layout.drawerCount)
  writeCount(patch, lines, changes, known, "columnCount", "Colunas", "columns", layout.columnCount)
  if (layout.rows) {
    patch.drawerRows = layout.rows
    changes.push({
      field: "drawerRows",
      label: "Faixas da frente",
      previous: currentRows.trim(),
      next: layout.rows,
      changed: currentRows.trim() !== layout.rows,
    })
    lines.push({
      id: "drawer-rows",
      label: "Faixas da frente",
      text: `${layout.rows.split(",").map((row) => (row === "meia" ? "duas metades" : "largura toda")).join(", ")}. estimativa. De cima para baixo.`,
      applied: true,
    })
  } else if (currentRows.trim() !== "") {
    patch.drawerRows = ""
    changes.push({
      field: "drawerRows",
      label: "Faixas da frente",
      previous: currentRows.trim(),
      next: "",
      changed: true,
    })
  }
}

function applyFeetAndPlinth(
  placements: readonly PlacedRegion[],
  known: KnownMeasurements,
  patch: GridTranslation["patch"],
  lines: EstimateLine[],
  changes: PhotoChange[],
  warnings: string[],
): void {
  const hasFeet = placements.some((item) => item.type === "pé")
  const hasBase = placements.some((item) => item.type === "base")
  if (!hasFeet && !hasBase) {
    lines.push({
      id: "feet",
      label: "Pés e roda-pé",
      text: "A grade não mostra pé nem base. estimativa. O formulário mantém os pés e o roda-pé.",
      applied: false,
    })
    return
  }
  if (hasFeet && hasBase) warnings.push(FEET_AND_BASE_RULE)

  const feetOn = hasFeet
  const plinthOn = hasBase && !hasFeet
  patch.feetEnabled = feetOn
  patch.plinthEnabled = plinthOn
  changes.push(boolChange("feetEnabled", "Pés levantados", known.feetEnabled, feetOn))
  changes.push(boolChange("plinthEnabled", "Roda-pé", known.plinthEnabled, plinthOn))

  if (feetOn) {
    const height = known.feetHeightMm ?? CARPENTRY.defaultFeetHeightMm
    patch.feetHeightMm = known.raw.feetHeight.trim() || String(height)
  }

  const text = hasFeet && hasBase
    ? `${FEET_AND_BASE_RULE} estimativa`
    : feetOn
      ? "A grade mostra pé e não mostra base. Os pés ficam ligados e o roda-pé sai. estimativa"
      : "A grade mostra base e não mostra pé. O roda-pé liga e os pés ficam desligados. estimativa"
  lines.push({ id: "feet", label: "Pés e roda-pé", text, applied: true })
}

function applyOverhang(
  grid: FrontGrid,
  tampos: PlacedRegion[],
  known: KnownMeasurements,
  patch: GridTranslation["patch"],
  lines: EstimateLine[],
  changes: PhotoChange[],
): void {
  if (tampos.length === 0) {
    lines.push({
      id: "overhang",
      label: "Sobra do tampo",
      text: "A grade não mostra tampo. Travessa não vira sobra. estimativa. O formulário mantém a sobra atual.",
      applied: false,
    })
    return
  }
  const bodyLeft = 1
  const bodyRight = grid.columns - 2
  const sticksOut = tampos.some(
    (item) => item.passaDaBorda || item.startColumn < bodyLeft || item.endColumn > bodyRight,
  )
  const current = known.topOverhangMm
  const next = sticksOut ? (current != null && current > 0 ? current : CARPENTRY.defaultTopOverhangMm) : 0
  patch.topOverhangMm = String(next)
  changes.push({
    field: "topOverhangMm",
    label: "Sobra do tampo",
    previous: known.raw.overhang.trim(),
    next: String(next),
    changed: current == null ? known.raw.overhang.trim() !== String(next) : current !== next,
  })
  lines.push({
    id: "overhang",
    label: "Sobra do tampo",
    text: sticksOut
      ? `${formatNumber(next)} mm na frente e em cada lateral. estimativa. O tampo passa da borda ou é mais largo que o corpo. Não é medida de trena.`
      : "0 mm. estimativa. O tampo da grade fica alinhado ao corpo.",
    applied: true,
  })
}

function drawerLayout(
  grid: FrontGrid,
  drawers: PlacedRegion[],
): { ok: true; drawerCount: number; columnCount: 1 | 2; rows: string } | { ok: false; warning: string } {
  const bands = rowBands(drawers)
  const uneven =
    "A grade tem gavetas que não são largura toda nem duas metades iguais. Este gaveteiro ainda não corta isso, então gavetas e colunas do formulário não mudam."
  const kinds = bands.map((band) => bandKind(grid, band))
  if (kinds.some((kind) => kind == null)) return { ok: false, warning: uneven }
  const rows = kinds as Array<"cheia" | "meia">
  if (rows.length < DRAWER_MIN || rows.length > DRAWER_MAX) {
    return {
      ok: false,
      warning: `${rows.length} faixas passam do limite de ${DRAWER_MIN} a ${DRAWER_MAX}. O número não entra no formulário.`,
    }
  }
  const allFull = rows.every((row) => row === "cheia")
  const allHalf = rows.every((row) => row === "meia")
  if (allHalf && !columnsAlign(bands)) return { ok: false, warning: uneven }
  if (allFull) return { ok: true, drawerCount: rows.length, columnCount: 1, rows: "" }
  if (allHalf) return { ok: true, drawerCount: rows.length, columnCount: 2, rows: "" }
  return { ok: true, drawerCount: rows.length, columnCount: 1, rows: rows.join(",") }
}

function bandKind(grid: FrontGrid, band: PlacedRegion[]): "cheia" | "meia" | null {
  if (band.length === 1 && isFullWidth(grid, band[0]!)) return "cheia"
  if (band.length === 2 && isEqualPair(band)) return "meia"
  return null
}

function rowBands(drawers: PlacedRegion[]): PlacedRegion[][] {
  const sorted = [...drawers].sort((a, b) => a.startRow - b.startRow || a.startColumn - b.startColumn)
  const bands: PlacedRegion[][] = []
  for (const drawer of sorted) {
    const band = bands.find((group) => group.some((item) => rowsOverlap(item, drawer)))
    if (band) band.push(drawer)
    else bands.push([drawer])
  }
  return bands
}

function rowsOverlap(left: PlacedRegion, right: PlacedRegion): boolean {
  return left.startRow <= right.endRow && right.startRow <= left.endRow
}

function isFullWidth(grid: FrontGrid, drawer: PlacedRegion): boolean {
  const bodyLeft = 1
  const bodyRight = grid.columns - 2
  const bodyWidth = bodyRight - bodyLeft + 1
  const width = drawer.endColumn - drawer.startColumn + 1
  const insetLeft = drawer.startColumn - bodyLeft
  const insetRight = bodyRight - drawer.endColumn
  return width >= bodyWidth - 2 && insetLeft <= 1 && insetRight <= 1
}

function isEqualPair(band: PlacedRegion[]): boolean {
  const [left, right] = [...band].sort((a, b) => a.startColumn - b.startColumn)
  if (!left || !right || left.endColumn >= right.startColumn) return false
  const leftWidth = left.endColumn - left.startColumn + 1
  const rightWidth = right.endColumn - right.startColumn + 1
  return Math.abs(leftWidth - rightWidth) <= 1
}

function columnsAlign(bands: PlacedRegion[][]): boolean {
  const pairs = bands.map((band) => [...band].sort((a, b) => a.startColumn - b.startColumn))
  const first = pairs[0]
  if (!first) return false
  return pairs.every((pair) => {
    const left = pair[0]
    const right = pair[1]
    const firstLeft = first[0]
    const firstRight = first[1]
    if (!left || !right || !firstLeft || !firstRight) return false
    return (
      Math.abs(left.startColumn - firstLeft.startColumn) <= 1 &&
      Math.abs(left.endColumn - firstLeft.endColumn) <= 1 &&
      Math.abs(right.startColumn - firstRight.startColumn) <= 1 &&
      Math.abs(right.endColumn - firstRight.endColumn) <= 1
    )
  })
}

function writeCount(
  patch: GridTranslation["patch"],
  lines: EstimateLine[],
  changes: PhotoChange[],
  known: KnownMeasurements,
  field: "drawerCount" | "columnCount",
  label: string,
  rawKey: "drawers" | "columns",
  value: number,
): void {
  const next = String(value)
  patch[field] = next
  const current = field === "drawerCount" ? known.drawerCount : known.columnCount
  const previous = known.raw[rawKey].trim()
  changes.push({
    field,
    label,
    previous,
    next,
    changed: current == null ? previous !== next : current !== value,
  })
  lines.push({
    id: field === "drawerCount" ? "drawers" : "columns",
    label,
    text: `${value}. estimativa. A grade da fachada entrou no formulário.`,
    applied: true,
  })
}

function boolChange(field: PhotoField, label: string, current: boolean, next: boolean): PhotoChange {
  return {
    field,
    label,
    previous: current ? "sim" : "não",
    next: next ? "sim" : "não",
    changed: current !== next,
  }
}
