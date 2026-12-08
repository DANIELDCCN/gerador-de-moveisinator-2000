import { jsPDF } from "jspdf"
import { formatCut, formatMetersFromMm, formatMm, formatNumber, formatPercent } from "../domain/format"
import { frontLeftMm } from "../domain/rows"
import type { CutGroup, CutSheet, FurnitureProject, Placement } from "../domain/types"

const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 16
const CONTENT = PAGE_W - MARGIN * 2
const BOTTOM = 18

const SIZE = {
  kicker: 12,
  title: 20,
  section: 16,
  body: 13,
  table: 12,
  label: 11,
} as const

export function pdfFileName(project: FurnitureProject): string {
  const slug = project.projectName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `${slug || "gaveteiro"}.pdf`
}

interface Pen {
  doc: jsPDF
  y: number
}

function pdfSafe(text: string): string {
  return text.replace(/\u2212/g, "-").replace(/\u2013/g, "-").replace(/\u2014/g, "-")
}

function linesOf(doc: jsPDF, text: string, width: number): string[] {
  return doc.splitTextToSize(pdfSafe(text), width) as string[]
}

function leading(size: number): number {
  return size * 0.48
}

function newPage(pen: Pen): void {
  pen.doc.addPage()
  pen.y = MARGIN
}

function ensure(pen: Pen, height: number): void {
  if (pen.y + height > PAGE_H - BOTTOM) newPage(pen)
}

function textBlock(pen: Pen, text: string, size: number, style: "normal" | "bold", gapAfter = 2.2): void {
  pen.doc.setFont("helvetica", style)
  pen.doc.setFontSize(size)
  const lines = linesOf(pen.doc, pdfSafe(text), CONTENT)
  const height = lines.length * leading(size) + gapAfter
  ensure(pen, height)
  pen.doc.setTextColor(0)
  pen.doc.text(lines, MARGIN, pen.y + size * 0.35)
  pen.y += height
}

function heading(pen: Pen, text: string): void {
  if (pen.y > MARGIN + 4 && pen.y + 28 > PAGE_H - BOTTOM) newPage(pen)
  else if (pen.y > MARGIN + 4) pen.y += 4
  textBlock(pen, text, SIZE.section, "bold", 1.2)
  pen.doc.setDrawColor(0)
  pen.doc.setLineWidth(0.6)
  pen.doc.line(MARGIN, pen.y, MARGIN + CONTENT, pen.y)
  pen.y += 4
}

function rule(pen: Pen): void {
  pen.doc.setDrawColor(0)
  pen.doc.setLineWidth(0.2)
  pen.doc.line(MARGIN, pen.y, MARGIN + CONTENT, pen.y)
  pen.y += 3
}

function drawTable(pen: Pen, headers: string[], widths: number[], rows: string[][]): void {
  const size = SIZE.table
  const paintHeader = () => {
    const height = rowHeight(pen.doc, headers, widths, size, true)
    ensure(pen, height + 2)
    let x = MARGIN
    pen.doc.setFont("helvetica", "bold")
    pen.doc.setFontSize(size)
    pen.doc.setTextColor(0)
    headers.forEach((header, index) => {
      const cell = linesOf(pen.doc, header, widths[index]! - 3)
      pen.doc.text(cell, x + 1.2, pen.y + size * 0.35)
      x += widths[index]!
    })
    pen.y += height
    pen.doc.setDrawColor(0)
    pen.doc.setLineWidth(0.45)
    pen.doc.line(MARGIN, pen.y, MARGIN + CONTENT, pen.y)
    pen.y += 3.2
  }

  paintHeader()
  rows.forEach((row, rowIndex) => {
    const height = rowHeight(pen.doc, row, widths, size, false)
    if (pen.y + height > PAGE_H - BOTTOM) {
      newPage(pen)
      textBlock(pen, "Tabela, continuação", SIZE.label, "bold", 1)
      paintHeader()
    }
    let x = MARGIN
    pen.doc.setFont("helvetica", rowIndex % 5 === 0 ? "bold" : "normal")
    pen.doc.setFont("helvetica", "normal")
    pen.doc.setFontSize(size)
    row.forEach((cell, index) => {
      const wrapped = linesOf(pen.doc, cell, widths[index]! - 3)
      pen.doc.text(wrapped, x + 1.2, pen.y + size * 0.35)
      x += widths[index]!
    })
    pen.y += height
    pen.doc.setLineWidth(0.15)
    pen.doc.line(MARGIN, pen.y, MARGIN + CONTENT, pen.y)
    pen.y += 2.4
  })
  pen.y += 2
}

function rowHeight(doc: jsPDF, cells: string[], widths: number[], fontSize: number, header: boolean): number {
  doc.setFont("helvetica", header ? "bold" : "normal")
  doc.setFontSize(fontSize)
  let maxLines = 1
  cells.forEach((cell, index) => {
    maxLines = Math.max(maxLines, linesOf(doc, cell, widths[index]! - 3).length)
  })
  return maxLines * leading(fontSize) + 2.4
}

function drawPiece(pen: Pen, group: CutGroup): void {
  const title = `${group.name}. ${group.ids.join(", ")}. ${group.ids.length} ${group.ids.length === 1 ? "peça" : "peças"}.`
  const note = `${formatCut(group.aMm, group.bMm, group.thicknessMm)}. ${group.axisNote}. ${group.material}. ${group.edgeBandPerPieceMm > 0 ? `Fita ${formatMetersFromMm(group.edgeBandPerPieceMm)} por peça.` : "Sem fita."} ${group.note}`
  pen.doc.setFont("helvetica", "normal")
  pen.doc.setFontSize(SIZE.body)
  const noteLines = linesOf(pen.doc, note, CONTENT).length
  const block = 8 + 62 + noteLines * leading(SIZE.body) + 8
  ensure(pen, Math.min(block, 120))
  textBlock(pen, title, SIZE.body, "bold", 2)

  const boxW = 120
  const boxH = 42
  const scale = Math.min(boxW / group.aMm, boxH / group.bMm)
  const w = Math.max(group.aMm * scale, 8)
  const h = Math.max(group.bMm * scale, 8)
  const x = MARGIN + 36
  const y = pen.y + 2
  pen.doc.setDrawColor(0)
  pen.doc.setLineWidth(0.5)
  pen.doc.rect(x, y, w, h)
  pen.doc.setFont("helvetica", "bold")
  pen.doc.setFontSize(SIZE.label)
  if (w > 18 && h > 8) pen.doc.text(group.ids[0] ?? "", x + 1.5, y + 4.5)

  pen.doc.setLineWidth(0.25)
  pen.doc.line(x, y + h + 3, x + w, y + h + 3)
  pen.doc.line(x, y + h + 1.5, x, y + h + 4.5)
  pen.doc.line(x + w, y + h + 1.5, x + w, y + h + 4.5)
  pen.doc.setFont("helvetica", "normal")
  pen.doc.setFontSize(SIZE.table)
  pen.doc.text(formatMm(group.aMm), x + w / 2, y + h + 8, { align: "center" })

  pen.doc.line(x - 4, y, x - 4, y + h)
  pen.doc.line(x - 5.5, y, x - 2.5, y)
  pen.doc.line(x - 5.5, y + h, x - 2.5, y + h)
  pen.doc.text(formatMm(group.bMm), x - 6, y + h / 2, { angle: 90, align: "center" })

  pen.y = y + h + 12
  textBlock(pen, note, SIZE.body, "normal", 3)
  rule(pen)
}

function markPiece(doc: jsPDF, part: Placement, x: number, y: number, w: number, h: number, index: number): void {
  doc.setDrawColor(0)
  doc.setLineWidth(0.35)
  doc.rect(x, y, w, h)
  doc.setLineWidth(0.15)
  const kind = index % 4
  if (kind === 0) doc.line(x, y + h, x + w, y)
  if (kind === 1) doc.line(x + 1, y + h / 2, x + w - 1, y + h / 2)
  if (kind === 2) doc.line(x + w / 2, y + 1, x + w / 2, y + h - 1)
  if (kind === 3) {
    doc.line(x, y, x + w, y + h)
    doc.line(x + w, y, x, y + h)
  }
  if (w >= 16 && h >= 7) {
    doc.setFont("helvetica", "bold")
    doc.setFontSize(SIZE.label)
    doc.text(part.id, x + 1.2, y + 4.2)
  }
}

function drawSheet(pen: Pen, sheet: CutSheet, total: number): void {
  const maxW = CONTENT
  const maxH = 118
  let scale = maxW / sheet.lengthMm
  if (sheet.widthMm * scale > maxH) scale = maxH / sheet.widthMm
  const drawW = sheet.lengthMm * scale
  const drawH = sheet.widthMm * scale
  pen.doc.setFont("helvetica", "normal")
  pen.doc.setFontSize(SIZE.body)
  const intro =
    `${sheet.material}. ${formatNumber(sheet.lengthMm)} × ${formatNumber(sheet.widthMm)} mm. Aproveitamento ${formatPercent(100 - sheet.wastePercent)}%. Kerf ${formatMm(sheet.kerfMm)}. Margem ${formatMm(sheet.marginMm)}, em tracejado. Origem no canto superior esquerdo: X para a direita, Y para baixo. O traço dentro da peça só separa uma da outra. O código é o que vale.`
  const introHeight = linesOf(pen.doc, intro, CONTENT).length * leading(SIZE.body) + 28
  if (pen.y > MARGIN + 4 && pen.y + introHeight + drawH > PAGE_H - BOTTOM) newPage(pen)
  heading(pen, `Chapa ${sheet.number} de ${total}`)
  textBlock(pen, intro, SIZE.body, "normal")
  ensure(pen, drawH + 8)
  const x0 = MARGIN
  const y0 = pen.y
  pen.doc.setDrawColor(0)
  pen.doc.setLineWidth(0.6)
  pen.doc.rect(x0, y0, drawW, drawH)
  if (sheet.marginMm > 0) {
    pen.doc.setLineDashPattern([1.1, 0.9], 0)
    pen.doc.setLineWidth(0.25)
    pen.doc.rect(
      x0 + sheet.marginMm * scale,
      y0 + sheet.marginMm * scale,
      (sheet.lengthMm - 2 * sheet.marginMm) * scale,
      (sheet.widthMm - 2 * sheet.marginMm) * scale,
    )
    pen.doc.setLineDashPattern([], 0)
  }
  const legend: string[] = []
  sheet.placements.forEach((part, index) => {
    const x = x0 + part.x * scale
    const y = y0 + part.y * scale
    const w = part.aMm * scale
    const h = part.bMm * scale
    markPiece(pen.doc, part, x, y, w, h, index)
    if (w < 16 || h < 7) legend.push(`${index + 1} = ${part.id}`)
  })
  pen.y = y0 + drawH + 4
  if (legend.length > 0) {
    textBlock(pen, `Peças pequenas neste desenho: ${legend.join(". ")}.`, SIZE.body, "normal")
  }
  drawTable(
    pen,
    ["Código", "Peça", "X", "Y", "Corte", "Emenda"],
    [24, 42, 28, 28, 34, CONTENT - 156],
    sheet.placements.map((part) => [
      part.id,
      `${part.name}${part.rotated ? ", girada" : ""}`,
      formatNumber(part.x),
      formatNumber(part.y),
      `${formatNumber(part.aMm)} × ${formatNumber(part.bMm)}`,
      part.jointLabel ? "sim" : "não",
    ]),
  )
  const joined = sheet.placements.filter((part) => part.jointLabel)
  for (const part of joined) {
    textBlock(pen, `${part.id}. ${part.jointLabel}.`, SIZE.body, "normal", 1.2)
  }
}

function drawFacade(pen: Pen, project: FurnitureProject): void {
  const { input, derived } = project
  textBlock(pen, "Fachada. Os números das gavetas começam em cima. Texto, não cor, marca cada parte.", SIZE.body, "normal")
  const maxW = 150
  const maxH = 88
  const outerW = Math.max(input.widthMm, derived.topWidthMm)
  let scale = maxW / outerW
  if (input.heightMm * scale > maxH) scale = maxH / input.heightMm
  const drawW = outerW * scale
  const drawH = input.heightMm * scale
  ensure(pen, drawH + 16)
  const x0 = MARGIN + (CONTENT - drawW) / 2
  const y0 = pen.y
  const shift = (outerW - input.widthMm) / 2
  const bodyX = x0 + shift * scale
  const bodyW = input.widthMm * scale
  pen.doc.setDrawColor(0)
  pen.doc.setLineWidth(0.5)
  pen.doc.rect(bodyX, y0, bodyW, drawH)
  if (derived.topSitsOnCarcass) {
    const topW = derived.topWidthMm * scale
    const topH = Math.max(input.thicknessMm * scale, 3)
    pen.doc.rect(x0 + (drawW - topW) / 2, y0, topW, topH)
    pen.doc.setFontSize(SIZE.label)
    pen.doc.text("tampo", x0 + drawW / 2, y0 + topH + 4, { align: "center" })
  }
  if (derived.feetHeightMm > 0) {
    const footH = derived.feetHeightMm * scale
    const footW = Math.max(derived.feetSectionMm * scale, 4)
    pen.doc.rect(bodyX, y0 + drawH - footH, footW, footH)
    pen.doc.rect(bodyX + bodyW - footW, y0 + drawH - footH, footW, footH)
    pen.doc.setFontSize(SIZE.label)
    pen.doc.text("pé", bodyX + footW / 2, y0 + drawH - footH / 2, { align: "center" })
  }
  if (derived.hasBaseFrame) {
    const frameH = Math.max(derived.frameHeightMm * scale, 2.5)
    const frameY = y0 + drawH - (derived.feetHeightMm + derived.frameHeightMm) * scale
    pen.doc.setLineDashPattern([1, 0.7], 0)
    pen.doc.rect(bodyX - input.thicknessMm * scale, frameY, bodyW + 2 * input.thicknessMm * scale, frameH)
    pen.doc.setLineDashPattern([], 0)
    pen.doc.setFontSize(SIZE.label)
    pen.doc.text("moldura", bodyX + bodyW / 2, frameY + frameH / 2 + 1, { align: "center" })
  }
  const frontH = derived.frontHeightMm * scale
  const thickness = input.thicknessMm * scale
  const openingBottom = derived.feetHeightMm + derived.plinthHeightMm + input.thicknessMm
  if (derived.bottomRailHeightMm > 0) {
    const height = derived.bottomRailHeightMm * scale
    const top = y0 + drawH - openingBottom * scale - height
    pen.doc.rect(bodyX + thickness, top, derived.innerWidthMm * scale, height)
    pen.doc.setFont("helvetica", "bold")
    pen.doc.setFontSize(SIZE.label)
    pen.doc.text("travessa de baixo", bodyX + bodyW + 2, top + height / 2, { align: "left", baseline: "middle" })
  }
  if (derived.topRailHeightMm > 0) {
    const height = derived.topRailHeightMm * scale
    const railBottom = openingBottom + derived.openingHeightMm - derived.topRailHeightMm
    const top = y0 + drawH - railBottom * scale - height
    pen.doc.rect(bodyX + thickness, top, derived.innerWidthMm * scale, height)
    pen.doc.setFont("helvetica", "bold")
    pen.doc.setFontSize(SIZE.label)
    pen.doc.text("travessa de cima", bodyX + bodyW + 2, top + height / 2, { align: "left", baseline: "middle" })
  }
  if (derived.edgeStileMm > 0) {
    const height = derived.drawerZoneHeightMm * scale
    const zoneBottom = openingBottom + derived.bottomRailHeightMm
    const top = y0 + drawH - zoneBottom * scale - height
    const width = derived.edgeStileMm * scale
    pen.doc.rect(bodyX, top, width, height)
    pen.doc.rect(bodyX + bodyW - width, top, width, height)
    pen.doc.setFont("helvetica", "bold")
    pen.doc.setFontSize(SIZE.label)
    pen.doc.text("montante", bodyX - 1, top + height / 2, { align: "right", angle: 90 })
  }
  if (derived.centerStileMm > 0) {
    const height = derived.drawerZoneHeightMm * scale
    const zoneBottom = openingBottom + derived.bottomRailHeightMm
    const top = y0 + drawH - zoneBottom * scale - height
    const width = derived.centerStileMm * scale
    const center = bodyX + thickness + derived.halfColumnInnerWidthMm * scale + thickness / 2
    pen.doc.rect(center - width / 2, top, width, height)
    pen.doc.setFont("helvetica", "bold")
    pen.doc.setFontSize(SIZE.label)
    pen.doc.text("montante do centro", center, top + height / 2, { align: "center", angle: 90 })
  }
  for (const span of derived.dividerSpans) {
    const left = bodyX + thickness + derived.halfColumnInnerWidthMm * scale
    const height = span.heightMm * scale
    const bottom = span.bottomMm * scale
    const top = y0 + drawH - bottom - height
    pen.doc.setLineDashPattern([1.2, 0.8], 0)
    pen.doc.rect(left, top, thickness, height)
    pen.doc.setLineDashPattern([], 0)
    pen.doc.setFont("helvetica", "bold")
    pen.doc.setFontSize(SIZE.label)
    if (height > 8) pen.doc.text("divisória", left + thickness / 2, top + height / 2, { align: "center", angle: 90 })
  }
  for (const face of derived.facade) {
    const fromBottom = derived.drawerRows.length - face.rowFromTop
    const bottom =
      (derived.feetHeightMm + derived.plinthHeightMm + input.thicknessMm + derived.bottomRailHeightMm + input.drawerGapMm) * scale +
      fromBottom * (derived.frontHeightMm + input.drawerGapMm) * scale
    const frontW = face.frontWidthMm * scale
    const left = bodyX + frontLeftMm(input, derived, face) * scale
    const top = y0 + drawH - bottom - frontH
    pen.doc.rect(left, top, frontW, frontH)
    pen.doc.setFont("helvetica", "bold")
    pen.doc.setFontSize(SIZE.body)
    const label = derived.mixedRows
      ? face.kind === "meia"
        ? `${face.rowFromTop}${face.column === 0 ? "E" : "D"}`
        : String(face.rowFromTop)
      : input.columnCount === 2
        ? `${face.column + 1}.${face.rowFromTop}`
        : String(face.rowFromTop)
    if (frontW > 8 && frontH > 6) pen.doc.text(label, left + frontW / 2, top + frontH / 2, { align: "center" })
  }
  pen.y = y0 + drawH + 6
  textBlock(
    pen,
    derived.topRailHeightMm > 0 || derived.bottomRailHeightMm > 0 || derived.edgeStileMm > 0 || derived.centerStileMm > 0
      ? "Travessa de cima e travessa de baixo têm alturas separadas e não são moldura. Montante é a faixa vertical da ponta ou do centro."
      : derived.mixedRows
      ? "Número sozinho é gaveta na largura toda, de cima para baixo. E é a metade esquerda. D é a metade direita. A divisória é o traço no centro, só na altura das metades."
      : input.columnCount === 2
        ? "O primeiro número é a coluna, da esquerda para a direita. O segundo é a gaveta, de cima para baixo."
        : "O número é a gaveta, de cima para baixo.",
    SIZE.body,
    "normal",
  )
}

function stampPages(doc: jsPDF, projectName: string): void {
  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(SIZE.label)
    doc.setTextColor(0)
    doc.setDrawColor(0)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, PAGE_H - 14, MARGIN + CONTENT, PAGE_H - 14)
    doc.text(`Oficina Clara. ${projectName}. Confirme [CONFIRMAR] antes de cortar.`, MARGIN, PAGE_H - 9)
    doc.text(`${page} de ${total}`, MARGIN + CONTENT, PAGE_H - 9, { align: "right" })
  }
}

export function buildProjectPdf(project: FurnitureProject, now = new Date(), compress = true): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress })
  doc.setProperties({
    title: `${project.projectName} — Oficina Clara`,
    subject: "Projeto de gaveteiro",
    author: "Oficina Clara",
    creator: "Oficina Clara",
  })
  const pen: Pen = { doc, y: MARGIN }
  const { input, derived } = project
  const when = now.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })

  textBlock(pen, "Oficina Clara", SIZE.kicker, "bold", 1)
  textBlock(pen, project.projectName, SIZE.title, "bold", 2)
  textBlock(pen, `Gaveteiro. Gerado em ${when}. A mesma entrada produz sempre estas peças.`, SIZE.body, "normal")
  textBlock(
    pen,
    "Antes de cortar, confirme com um marceneiro os valores marcados com [CONFIRMAR]. Este PDF não substitui um projeto executivo. Nada aqui depende de cor: código, texto e traço identificam a peça.",
    SIZE.body,
    "bold",
  )

  heading(pen, "Medidas")
  const facts = [
    `Altura externa: ${formatMm(input.heightMm)}. Largura externa: ${formatMm(input.widthMm)}. Profundidade externa: ${formatMm(input.depthMm)}.`,
    `Corpo: ${formatMm(input.thicknessMm)}. Fundo: ${formatMm(input.backThicknessMm)}.`,
    derived.mixedRows
      ? `Gavetas: ${derived.totalDrawerCount}, em ${derived.drawerRows.length} faixas. ${derived.drawerRows.filter((row) => row === "cheia").length} na largura toda e ${derived.drawerRows.filter((row) => row === "meia").length} com duas metades. A divisória só cobre as metades.`
      : input.columnCount === 2
        ? `Gavetas: ${derived.totalDrawerCount}, em 2 colunas, ${input.drawerCount} por coluna, com divisória.`
        : `Gavetas: ${input.drawerCount}, em 1 coluna.`,
    derived.feetHeightMm > 0
      ? `Pés: 4 retos, ${formatMm(derived.feetHeightMm)} de altura, seção ${formatMm(derived.feetSectionMm)}. Sem roda-pé.`
      : input.plinthEnabled
        ? `Roda-pé: ${formatMm(derived.plinthHeightMm)}. Sem pés levantados.`
        : "Sem pés e sem roda-pé.",
    derived.topSitsOnCarcass
      ? `Tampo: ${formatMm(derived.topWidthMm)} × ${formatMm(derived.topDepthMm)}. Sobra ${formatMm(derived.topOverhangMm)} na frente e em cada lateral.`
      : "Tampo entre as laterais, sem sobra.",
    derived.frameHeightMm > 0
      ? `Moldura reta ${derived.hasBaseFrame && derived.hasTopFrame ? "na base e no tampo" : derived.hasBaseFrame ? "na base" : "no tampo"}, face ${formatMm(derived.frameHeightMm)}.`
      : "Sem moldura.",
    `${project.slideLabel} de ${formatMm(derived.slideLengthMm)}. Folga atrás: ${formatMm(derived.rearClearanceMm)}.`,
    `Materiais. Corpo: ${labelOf(input.materials.carcass)}. Fundo: ${labelOf(input.materials.back)}. Frentes: ${labelOf(input.materials.fronts)}. Caixas: ${labelOf(input.materials.drawerBox)}. Pés: ${labelOf(input.materials.feet)}.`,
  ]
  for (const fact of facts) textBlock(pen, fact, SIZE.body, "normal", 1.4)
  textBlock(pen, project.construction, SIZE.body, "normal")
  for (const warning of project.warnings) textBlock(pen, `Atenção. ${warning}`, SIZE.body, "bold", 1.6)

  heading(pen, "Conta")
  project.calculations.forEach((line, index) => textBlock(pen, `${index + 1}. ${line}`, SIZE.body, "normal", 1.4))
  textBlock(
    pen,
    `Centros das corrediças, do piso, começando pela gaveta de cima: ${derived.slideCenterFromFloorMm.map((value) => formatMm(value)).join(", ")}.`,
    SIZE.body,
    "normal",
  )

  newPage(pen)
  heading(pen, "Peças")
  textBlock(
    pen,
    "A cota de cada peça está na página seguinte. Aqui fica a lista curta. Peça com emenda aparece de novo no plano, com o lugar do corte.",
    SIZE.body,
    "normal",
  )
  drawTable(
    pen,
    ["Código", "Peça", "Qtd", "Corte", "Emenda"],
    [32, 42, 16, 52, CONTENT - 142],
    project.groups.map((group) => [
      group.ids.join(", "),
      group.name,
      String(group.ids.length),
      formatCut(group.aMm, group.bMm, group.thicknessMm),
      group.note.toLowerCase().includes("emenda") ? "sim" : "não",
    ]),
  )

  newPage(pen)
  heading(pen, "Cotas")
  textBlock(pen, "Cada desenho repete a medida por extenso. A cota de baixo é a primeira medida. A cota da esquerda é a segunda.", SIZE.body, "normal")
  for (const group of project.groups) drawPiece(pen, group)

  newPage(pen)
  heading(pen, "Plano de corte")
  textBlock(
    pen,
    `Chapa ${formatMm(input.sheetLengthMm)} × ${formatMm(input.sheetWidthMm)}. Materiais diferentes não compartilham chapa. Peça maior que a chapa foi dividida com emenda reta e cada trecho está desenhado.`,
    SIZE.body,
    "normal",
  )
  project.sheets.forEach((sheet) => drawSheet(pen, sheet, project.sheets.length))

  newPage(pen)
  heading(pen, "Lista de compras")
  textBlock(pen, "Quantidade em negrito. O detalhe diz o que já vem incluso em outra compra.", SIZE.body, "normal")
  for (const line of project.bom) {
    const detail = line.includedWith ? `${line.detail} Incluso com: ${line.includedWith}.` : line.detail
    pen.doc.setFont("helvetica", "normal")
    pen.doc.setFontSize(SIZE.body)
    const detailLines = linesOf(pen.doc, detail, CONTENT).length
    ensure(pen, 8 + leading(SIZE.body) * (detailLines + 1) + 6)
    textBlock(pen, `${line.quantityLabel} ${line.unit}`, SIZE.section, "bold", 0.6)
    textBlock(pen, line.item, SIZE.body, "bold", 0.8)
    textBlock(pen, detail, SIZE.body, "normal", 1)
    rule(pen)
  }

  newPage(pen)
  heading(pen, "Montagem")
  drawFacade(pen, project)
  project.steps.forEach((step, index) => {
    pen.doc.setFont("helvetica", "normal")
    pen.doc.setFontSize(SIZE.body)
    const bodyLines = linesOf(pen.doc, step.body, CONTENT).length
    const extra = (step.pieces.length > 0 ? 1 : 0) + (step.hardware.length > 0 ? 1 : 0)
    const height = 10 + bodyLines * leading(SIZE.body) + extra * leading(SIZE.body) + 8
    if (height < 90) ensure(pen, height)
    textBlock(pen, `${index + 1}. ${step.title}`, SIZE.section, "bold", 1.5)
    textBlock(pen, step.body, SIZE.body, "normal", 1.2)
    if (step.pieces.length > 0) textBlock(pen, `Peças: ${step.pieces.join(", ")}.`, SIZE.body, "bold", 0.8)
    if (step.hardware.length > 0) textBlock(pen, `Nesta etapa: ${step.hardware.join(", ")}.`, SIZE.body, "normal", 1)
    rule(pen)
  })

  stampPages(doc, project.projectName)
  return doc
}

function labelOf(id: string): string {
  if (id === "madeira-macica") return "madeira maciça"
  if (id === "compensado") return "compensado"
  if (id === "metal") return "metal"
  return "MDF"
}

export function downloadProjectPdf(project: FurnitureProject): void {
  buildProjectPdf(project).save(pdfFileName(project))
}
