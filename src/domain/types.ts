import type { PartMaterials } from "./materials"

export type PartRole =
  | "side"
  | "top"
  | "bottom"
  | "back"
  | "divider"
  | "plinth-front"
  | "plinth-back"
  | "plinth-side"
  | "foot"
  | "frame"
  | "rail"
  | "stile"
  | "door"
  | "shelf"
  | "drawer-front"
  | "drawer-side"
  | "drawer-box-front"
  | "drawer-box-back"
  | "drawer-bottom"

/** nenhuma, só a base, só o tampo, ou as duas. */
export type FrameKind = "nenhuma" | "base" | "tampo" | "ambas"

/**
 * Uma faixa da frente, de cima para baixo.
 * cheia = uma gaveta na largura toda. meia = duas gavetas iguais.
 * nicho = vão aberto na largura toda. porta = uma porta. portas = duas portas iguais.
 */
export type DrawerRowKind = "cheia" | "meia" | "nicho" | "porta" | "portas"

/** Bordas que levam fita. a0/a1 ficam nas pontas da medida A; b0/b1, nas pontas da medida B. */
export interface EdgeBands {
  a0: boolean
  a1: boolean
  b0: boolean
  b1: boolean
}

export interface PartJoint {
  sourceId: string
  sourceName: string
  /** 1-based, na ordem dos trechos. */
  index: number
  count: number
  /** Onde está a emenda, em uma frase, sem ponto final. */
  place: string
  /** Rótulo curto para tabela e plano de corte. */
  short: string
  /** Comprimento de cada emenda atribuída a este trecho, sem contar duas vezes. */
  ownedSeamMm: number[]
}

export interface GaveteiroInput {
  projectName: string
  heightMm: number
  widthMm: number
  depthMm: number
  thicknessMm: number
  backThicknessMm: number
  /** Gavetas empilhadas em cada coluna. Com 1 coluna, é o total. */
  drawerCount: number
  /** 1 = uma pilha. 2 = duas colunas com uma divisória no centro. */
  columnCount: number
  /**
   * Faixas de cima para baixo. Vazio usa columnCount e drawerCount:
   * 1 coluna vira só cheia, 2 colunas vira só meia.
   */
  drawerRows: DrawerRowKind[]
  plinthEnabled: boolean
  plinthHeightMm: number
  /** null escolhe a maior corrediça comercial que cabe. */
  slideLengthMm: number | null
  slideTypeId: string
  sheetLengthMm: number
  sheetWidthMm: number
  kerfMm: number
  slideClearancePerSideMm: number
  drawerGapMm: number
  sheetMarginMm: number
  /** Pés levantados. O corpo fica acima e o roda-pé sai da conta. */
  feetEnabled: boolean
  feetHeightMm: number
  /** Sobra igual na frente e em cada lateral. 0 mantém o tampo entre as laterais. */
  topOverhangMm: number
  frame: FrameKind
  frameHeightMm: number
  /** 0 não coloca a peça. A de cima e a de baixo são independentes. Não é moldura. */
  topRailHeightMm: number
  bottomRailHeightMm: number
  /** Largura da face de cada montante da ponta. 0 não coloca. */
  edgeStileMm: number
  /** Largura da face do montante do centro. 0 não coloca. Não substitui a divisória. */
  centerStileMm: number
  /** 0 não coloca rodízio. A quantidade é a que a pessoa informa, ou a que a grade mostra. */
  casterCount: number
  /** Altura de cada rodízio. Sem modelo, sem carga e sem preço. */
  casterHeightMm: number
  materials: PartMaterials
}

export interface FieldError {
  field: string
  message: string
}

export interface DerivedDimensions {
  plinthHeightMm: number
  sideDepthMm: number
  innerWidthMm: number
  columnCount: number
  /** Largura livre de uma coluna, já sem a divisória. */
  columnInnerWidthMm: number
  /** Gavetas no móvel inteiro: colunas × gavetas por coluna. */
  totalDrawerCount: number
  openingHeightMm: number
  openingDepthMm: number
  frontWidthMm: number
  frontHeightMm: number
  boxOuterWidthMm: number
  boxInnerWidthMm: number
  boxHeightMm: number
  boxDepthMm: number
  boxInnerDepthMm: number
  slideLengthMm: number
  maxSlideLengthMm: number
  rearClearanceMm: number
  nextSlideLengthMm: number | null
  backWidthMm: number
  backHeightMm: number
  plinthRailLengthMm: number
  /** Altura de cada lateral, já sem os pés e sem o tampo quando ele fica por cima. */
  sideHeightMm: number
  feetHeightMm: number
  feetSectionMm: number
  casterCount: number
  casterHeightMm: number
  /** Altura do piso até o corpo: pés ou rodízio, nunca os dois. */
  baseLiftMm: number
  /** O roda-pé só entra quando não há pés. */
  plinthActive: boolean
  topOverhangMm: number
  topWidthMm: number
  topDepthMm: number
  /** Tampo apoiado nas laterais, maior que o corpo. */
  topSitsOnCarcass: boolean
  hasBaseFrame: boolean
  hasTopFrame: boolean
  frameHeightMm: number
  topRailHeightMm: number
  bottomRailHeightMm: number
  edgeStileMm: number
  centerStileMm: number
  /** Quanto o montante da ponta entra no vão, além da lateral. */
  leftOpeningInsetMm: number
  rightOpeningInsetMm: number
  /** Quanto o montante do centro passa da espessura da divisória. */
  centerOpeningExtraMm: number
  /** Altura livre entre as travessas, de onde saem as frentes. */
  drawerZoneHeightMm: number
  /** Índice 0 é a gaveta de cima. Altura do centro da caixa, a partir do piso. */
  slideCenterFromFloorMm: number[]
  /** De cima para baixo. Vazio não ocorre depois do cálculo. */
  drawerRows: DrawerRowKind[]
  /** Há faixa larga e faixa de duas metades no mesmo móvel. */
  mixedRows: boolean
  fullFrontWidthMm: number
  halfFrontWidthMm: number
  halfColumnInnerWidthMm: number
  halfBoxOuterWidthMm: number
  halfBoxInnerWidthMm: number
  /** Cada gaveta, de cima para baixo, esquerda antes da direita. */
  facade: DrawerFace[]
  /** Divisória só onde há metades. Na cômoda de duas colunas iguais, uma peça na altura do vão. */
  dividerSpans: DividerSpan[]
  calculations: string[]
}

export interface DrawerFace {
  /** 1-based na lista de corte. */
  number: number
  /** 1 é a faixa de cima. */
  rowFromTop: number
  /** 0 = esquerda ou largura toda. 1 = direita. */
  column: 0 | 1
  kind: DrawerRowKind
  bottomMm: number
  frontWidthMm: number
  boxOuterWidthMm: number
  boxInnerWidthMm: number
  label: string
  columnLabel: string
}

export interface DividerSpan {
  id: string
  heightMm: number
  /** Base da peça, a partir do piso. */
  bottomMm: number
}

export interface CutPart {
  id: string
  name: string
  role: PartRole
  /** Primeira medida de corte, na ordem de axisNote. */
  aMm: number
  /** Segunda medida de corte. */
  bMm: number
  axisNote: string
  thicknessMm: number
  material: string
  edgeBandMm: number
  note: string
  bands: EdgeBands
  /** false em peça comprada pronta, como pé de metal. */
  cutFromSheet: boolean
  joint: PartJoint | null
}

export interface CutGroup {
  name: string
  role: PartRole
  ids: string[]
  aMm: number
  bMm: number
  axisNote: string
  thicknessMm: number
  material: string
  edgeBandPerPieceMm: number
  note: string
}

export interface Placement {
  id: string
  name: string
  x: number
  y: number
  aMm: number
  bMm: number
  rotated: boolean
  thicknessMm: number
  /** null quando a peça não é trecho de emenda. */
  jointLabel: string | null
}

export interface CutSheet {
  number: number
  material: string
  thicknessMm: number
  lengthMm: number
  widthMm: number
  marginMm: number
  kerfMm: number
  placements: Placement[]
  usedAreaMm2: number
  sheetAreaMm2: number
  wastePercent: number
}

export interface BomLine {
  id: string
  item: string
  quantityLabel: string
  quantity: number
  unit: string
  detail: string
  /** Preenchido quando o item normalmente já vem com outra compra. */
  includedWith: string | null
}

export interface AssemblyStep {
  id: string
  title: string
  body: string
  pieces: string[]
  hardware: string[]
}

export interface EdgeBandSummary {
  rawMm: number
  withWasteMm: number
  purchaseMeters: number
  widthMm: number
}

export interface FurnitureProject {
  input: GaveteiroInput
  projectName: string
  slideLabel: string
  construction: string
  derived: DerivedDimensions
  parts: CutPart[]
  groups: CutGroup[]
  sheets: CutSheet[]
  edgeBand: EdgeBandSummary
  bom: BomLine[]
  steps: AssemblyStep[]
  warnings: string[]
  calculations: string[]
}

export type GenerateResult =
  | { ok: true; project: FurnitureProject }
  | { ok: false; errors: FieldError[] }
