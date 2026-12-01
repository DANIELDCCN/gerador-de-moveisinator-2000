import { describe, expect, it } from "vitest"
import { CARPENTRY } from "../config/carpentry"
import { generateProject } from "../domain/project"
import { SAMPLE_INPUT } from "../domain/sample"
import { buildProjectPdf, pdfFileName } from "./pdf"

function pdfText(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data)
  let raw = ""
  for (const byte of bytes) raw += String.fromCharCode(byte)
  return raw.replace(/\\([()\\])/g, "$1").replace(/\\(\d{3})/g, (_, octal: string) => String.fromCharCode(Number.parseInt(octal, 8)))
}

describe("PDF", () => {
  it("gera um arquivo do exemplo", () => {
    const result = generateProject(SAMPLE_INPUT)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const doc = buildProjectPdf(result.project, new Date("2026-01-15T12:00:00Z"), false)
    const buffer = doc.output("arraybuffer")
    expect(buffer.byteLength).toBeGreaterThan(4_000)
    expect(pdfFileName(result.project)).toBe("comoda-de-4-gavetas.pdf")
    const text = pdfText(buffer)
    const pieces = text.indexOf("Peças")
    const cotas = text.indexOf("Cotas")
    const cut = text.indexOf("Plano de corte")
    const shopping = text.indexOf("Lista de compras")
    const assembly = text.indexOf("Montagem")
    expect(pieces).toBeGreaterThan(0)
    expect(cotas).toBeGreaterThan(pieces)
    expect(cut).toBeGreaterThan(cotas)
    expect(shopping).toBeGreaterThan(cut)
    expect(assembly).toBeGreaterThan(shopping)
    expect(text).toContain("L1")
    expect(text).toContain("Atenção")
    expect(text).not.toMatch(/(^|\s)[1-9] Tf/)
    expect(text).toMatch(/1[1-9] Tf|2\d Tf/)
  })

  it("mostra emenda, materiais e a cômoda com pés em texto grande", () => {
    const dresser = generateProject({
      ...SAMPLE_INPUT,
      projectName: "Cômoda da foto",
      heightMm: 800,
      widthMm: 1400,
      depthMm: 480,
      drawerCount: 3,
      columnCount: 2,
      plinthEnabled: false,
      feetEnabled: true,
      feetHeightMm: CARPENTRY.defaultFeetHeightMm,
      topOverhangMm: CARPENTRY.defaultTopOverhangMm,
      frame: "base",
      materials: {
        carcass: "madeira-macica",
        back: "compensado",
        fronts: "mdf",
        drawerBox: "mdf",
        feet: "metal",
      },
    })
    expect(dresser.ok).toBe(true)
    if (!dresser.ok) return
    const text = pdfText(buildProjectPdf(dresser.project, new Date("2026-01-15T12:00:00Z"), false).output("arraybuffer"))
    expect(text).toContain("Pés")
    expect(text).toContain("Moldura")
    expect(text).toContain("sobra")
    expect(text).toContain("Madeira maciça")
    expect(text).toContain("Compensado")
    expect(text).toContain("Metal")
    expect(text).toContain("Lista de compras")
    expect(text).not.toMatch(/(^|\s)[1-9] Tf/)

    const joined = generateProject({
      ...SAMPLE_INPUT,
      projectName: "Lateral emendada",
      heightMm: 2000,
      plinthEnabled: false,
      sheetLengthMm: 1200,
      sheetWidthMm: 800,
    })
    expect(joined.ok).toBe(true)
    if (!joined.ok) return
    const joinedText = pdfText(buildProjectPdf(joined.project, new Date("2026-01-15T12:00:00Z"), false).output("arraybuffer")).toLowerCase()
    expect(joinedText).toContain("emenda")
    expect(joinedText).toContain("l1-1")
  })
})