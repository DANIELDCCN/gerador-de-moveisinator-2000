import { CARPENTRY } from "../config/carpentry"
import { isMaterialId, type MaterialId, type PartMaterials } from "../domain/materials"
import { SAMPLE_INPUT } from "../domain/sample"
import type { DrawerRowKind, FieldError, FrameKind, GaveteiroInput } from "../domain/types"

export interface FormState {
  projectName: string
  heightMm: string
  widthMm: string
  depthMm: string
  thicknessMm: string
  backThicknessMm: string
  drawerCount: string
  columnCount: string
  /** Vazio usa colunas e gavetas por coluna. Senão, faixas de cima para baixo: cheia ou meia. */
  drawerRows: string
  plinthEnabled: boolean
  plinthHeightMm: string
  slideLengthMm: string
  slideTypeId: string
  sheetLengthMm: string
  sheetWidthMm: string
  kerfMm: string
  slideClearancePerSideMm: string
  drawerGapMm: string
  sheetMarginMm: string
  feetEnabled: boolean
  feetHeightMm: string
  topOverhangMm: string
  frame: string
  frameHeightMm: string
  topRailHeightMm: string
  bottomRailHeightMm: string
  edgeStileMm: string
  centerStileMm: string
  materialCarcass: string
  materialBack: string
  materialFronts: string
  materialDrawerBox: string
  materialFeet: string
}

export function sampleForm(): FormState {
  return {
    projectName: SAMPLE_INPUT.projectName,
    heightMm: String(SAMPLE_INPUT.heightMm),
    widthMm: String(SAMPLE_INPUT.widthMm),
    depthMm: String(SAMPLE_INPUT.depthMm),
    thicknessMm: String(SAMPLE_INPUT.thicknessMm),
    backThicknessMm: String(SAMPLE_INPUT.backThicknessMm),
    drawerCount: String(SAMPLE_INPUT.drawerCount),
    columnCount: String(SAMPLE_INPUT.columnCount),
    drawerRows: "",
    plinthEnabled: SAMPLE_INPUT.plinthEnabled,
    plinthHeightMm: String(SAMPLE_INPUT.plinthHeightMm),
    slideLengthMm: "auto",
    slideTypeId: SAMPLE_INPUT.slideTypeId,
    sheetLengthMm: String(SAMPLE_INPUT.sheetLengthMm),
    sheetWidthMm: String(SAMPLE_INPUT.sheetWidthMm),
    kerfMm: String(SAMPLE_INPUT.kerfMm),
    slideClearancePerSideMm: String(SAMPLE_INPUT.slideClearancePerSideMm),
    drawerGapMm: String(SAMPLE_INPUT.drawerGapMm),
    sheetMarginMm: String(SAMPLE_INPUT.sheetMarginMm),
    feetEnabled: SAMPLE_INPUT.feetEnabled,
    feetHeightMm: String(SAMPLE_INPUT.feetHeightMm),
    topOverhangMm: String(SAMPLE_INPUT.topOverhangMm),
    frame: SAMPLE_INPUT.frame,
    frameHeightMm: String(SAMPLE_INPUT.frameHeightMm),
    topRailHeightMm: "0",
    bottomRailHeightMm: "0",
    edgeStileMm: "0",
    centerStileMm: "0",
    materialCarcass: SAMPLE_INPUT.materials.carcass,
    materialBack: SAMPLE_INPUT.materials.back,
    materialFronts: SAMPLE_INPUT.materials.fronts,
    materialDrawerBox: SAMPLE_INPUT.materials.drawerBox,
    materialFeet: SAMPLE_INPUT.materials.feet,
  }
}

function parseColumnCount(raw: string, errors: FieldError[]): number | null {
  const trimmed = raw.trim()
  if (trimmed === "1" || trimmed === "2") return Number(trimmed)
  errors.push({ field: "columnCount", message: "Escolha 1 ou 2 colunas." })
  return null
}

function parseDrawerRows(raw: string, errors: FieldError[]): DrawerRowKind[] | null {
  const trimmed = raw.trim()
  if (!trimmed) return []
  const parts = trimmed.split(",").map((part) => part.trim())
  if (parts.some((part) => part !== "cheia" && part !== "meia")) {
    errors.push({ field: "drawerRows", message: "Cada faixa precisa ser largura toda ou duas metades." })
    return null
  }
  if (parts.length < CARPENTRY.minDrawers || parts.length > CARPENTRY.maxDrawers) {
    errors.push({
      field: "drawerRows",
      message: `As faixas precisam ser de ${CARPENTRY.minDrawers} a ${CARPENTRY.maxDrawers}.`,
    })
    return null
  }
  return parts as DrawerRowKind[]
}

function parseNumber(raw: string, field: string, label: string, errors: FieldError[]): number | null {
  const trimmed = raw.trim().replace(/\s/g, "").replace(",", ".")
  if (!trimmed) {
    errors.push({ field, message: `Informe ${label}.` })
    return null
  }
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    errors.push({
      field,
      message: `${label} precisa ser um número positivo, em milímetros. Exemplo: 900 ou 12,5.`,
    })
    return null
  }
  return Number(trimmed)
}

export function parseForm(form: FormState): { input: GaveteiroInput | null; errors: FieldError[] } {
  const errors: FieldError[] = []
  const heightMm = parseNumber(form.heightMm, "heightMm", "a altura", errors)
  const widthMm = parseNumber(form.widthMm, "widthMm", "a largura", errors)
  const depthMm = parseNumber(form.depthMm, "depthMm", "a profundidade", errors)
  const thicknessMm = parseNumber(form.thicknessMm, "thicknessMm", "a espessura do MDF", errors)
  const backThicknessMm = parseNumber(form.backThicknessMm, "backThicknessMm", "a espessura do traseiro", errors)
  const drawerCount = parseNumber(form.drawerCount, "drawerCount", "as gavetas por coluna", errors)
  const columnCount = parseColumnCount(form.columnCount, errors)
  const drawerRows = parseDrawerRows(form.drawerRows, errors)
  const plinthHeightMm = form.plinthEnabled
    ? parseNumber(form.plinthHeightMm, "plinthHeightMm", "a altura do roda-pé", errors)
    : CARPENTRY.defaultPlinthHeightMm
  const sheetLengthMm = parseNumber(form.sheetLengthMm, "sheetLengthMm", "o comprimento da chapa", errors)
  const sheetWidthMm = parseNumber(form.sheetWidthMm, "sheetWidthMm", "a largura da chapa", errors)
  const kerfMm = parseNumber(form.kerfMm, "kerfMm", "o kerf", errors)
  const slideClearancePerSideMm = parseNumber(
    form.slideClearancePerSideMm,
    "slideClearancePerSideMm",
    "a folga da corrediça",
    errors,
  )
  const drawerGapMm = parseNumber(form.drawerGapMm, "drawerGapMm", "a folga entre frentes", errors)
  const sheetMarginMm = parseNumber(form.sheetMarginMm, "sheetMarginMm", "a margem da chapa", errors)
  const feetHeightMm = form.feetEnabled
    ? parseNumber(form.feetHeightMm, "feetHeightMm", "a altura dos pés", errors)
    : CARPENTRY.defaultFeetHeightMm
  const topOverhangMm = parseNumber(form.topOverhangMm, "topOverhangMm", "a sobra do tampo", errors)
  const frame = parseFrame(form.frame, errors)
  const frameHeightMm =
    frame && frame !== "nenhuma"
      ? parseNumber(form.frameHeightMm, "frameHeightMm", "a altura da moldura", errors)
      : Number(form.frameHeightMm.replace(",", ".")) || CARPENTRY.defaultFrameHeightMm
  const topRailHeightMm = parseNumber(form.topRailHeightMm, "topRailHeightMm", "a travessa de cima", errors)
  const bottomRailHeightMm = parseNumber(form.bottomRailHeightMm, "bottomRailHeightMm", "a travessa de baixo", errors)
  const edgeStileMm = parseNumber(form.edgeStileMm, "edgeStileMm", "o montante da ponta", errors)
  const centerStileMm = parseNumber(form.centerStileMm, "centerStileMm", "o montante do centro", errors)
  const materialCarcass = parseMaterial(form.materialCarcass, "materialCarcass", "o material do corpo", errors)
  const materialBack = parseMaterial(form.materialBack, "materialBack", "o material do fundo", errors)
  const materialFronts = parseMaterial(form.materialFronts, "materialFronts", "o material das frentes", errors)
  const materialDrawerBox = parseMaterial(form.materialDrawerBox, "materialDrawerBox", "o material das caixas", errors)
  const materialFeet = parseMaterial(form.materialFeet, "materialFeet", "o material dos pés", errors)

  let slideLengthMm: number | null = null
  if (form.slideLengthMm !== "auto") {
    slideLengthMm = parseNumber(form.slideLengthMm, "slideLengthMm", "o comprimento da corrediça", errors)
  }

  if (
    heightMm == null ||
    widthMm == null ||
    depthMm == null ||
    thicknessMm == null ||
    backThicknessMm == null ||
    drawerCount == null ||
    columnCount == null ||
    drawerRows == null ||
    plinthHeightMm == null ||
    sheetLengthMm == null ||
    sheetWidthMm == null ||
    kerfMm == null ||
    slideClearancePerSideMm == null ||
    drawerGapMm == null ||
    sheetMarginMm == null ||
    feetHeightMm == null ||
    topOverhangMm == null ||
    frame == null ||
    frameHeightMm == null ||
    topRailHeightMm == null ||
    bottomRailHeightMm == null ||
    edgeStileMm == null ||
    centerStileMm == null ||
    materialCarcass == null ||
    materialBack == null ||
    materialFronts == null ||
    materialDrawerBox == null ||
    materialFeet == null ||
    (form.slideLengthMm !== "auto" && slideLengthMm == null)
  ) {
    return { input: null, errors }
  }

  const materials: PartMaterials = {
    carcass: materialCarcass,
    back: materialBack,
    fronts: materialFronts,
    drawerBox: materialDrawerBox,
    feet: materialFeet,
  }

  return {
    input: {
      projectName: form.projectName,
      heightMm,
      widthMm,
      depthMm,
      thicknessMm,
      backThicknessMm,
      drawerCount: drawerRows.length > 0 ? drawerRows.length : drawerCount,
      columnCount,
      drawerRows,
      plinthEnabled: form.plinthEnabled,
      plinthHeightMm,
      slideLengthMm,
      slideTypeId: form.slideTypeId,
      sheetLengthMm,
      sheetWidthMm,
      kerfMm,
      slideClearancePerSideMm,
      drawerGapMm,
      sheetMarginMm,
      feetEnabled: form.feetEnabled,
      feetHeightMm,
      topOverhangMm,
      frame,
      frameHeightMm,
      topRailHeightMm,
      bottomRailHeightMm,
      edgeStileMm,
      centerStileMm,
      materials,
    },
    errors,
  }
}

const FRAMES: readonly FrameKind[] = ["nenhuma", "base", "tampo", "ambas"]

function parseFrame(raw: string, errors: FieldError[]): FrameKind | null {
  if (FRAMES.includes(raw as FrameKind)) return raw as FrameKind
  errors.push({ field: "frame", message: "Escolha a moldura: nenhuma, base, tampo ou ambas." })
  return null
}

function parseMaterial(raw: string, field: string, label: string, errors: FieldError[]): MaterialId | null {
  if (isMaterialId(raw)) return raw
  errors.push({ field, message: `Escolha ${label} na lista.` })
  return null
}
