import { describe, expect, it } from "vitest"
import readingSource from "./reading.ts?raw"
import geminiSource from "./gemini.ts?raw"
import estimatesSource from "../config/photoEstimates.ts?raw"
import appSource from "../App.tsx?raw"
import formSource from "../components/ProjectForm.tsx?raw"
import dresserPhoto from "./fixtures/comoda-2x3.jpg"
import { CARPENTRY } from "../config/carpentry"
import { knownObjectSize, typicalSizeForType, TYPICAL_FURNITURE_FALLBACK, TYPICAL_FURNITURE_SIZES } from "../config/photoEstimates"
import { findPackingProblems } from "../domain/packing"
import { generateProject } from "../domain/project"
import { parseForm, sampleForm } from "../form/parse"
import { VISION_MESSAGES, VisionError } from "./messages"
import {
  knownFromForm,
  dimensionPhotoNotes,
  mergePhotoReading,
  photoFieldsAfterAnalysis,
  photoFieldsAfterEdit,
  photoUndoSnapshot,
  scaleSourceSummary,
  type KnownMeasurements,
  type PhotoField,
} from "./merge"
import { SIMULATED_COMODA4_BODY, SIMULATED_GAVETEIRO_2X5_BODY } from "./fixtures/photoReadings"
import { GEMINI_ENDPOINT, messageForGeminiFailure, parseGeminiReading, readFurniturePhoto } from "./reading"
import type { GeminiFurnitureReading } from "./types"

const chest: GeminiFurnitureReading = {
  isFurniture: true,
  furnitureType: "gaveteiro",
  drawerCount: 4,
  columnCount: null,
  doorCount: 0,
  proportions: { height: 2, width: 1, depth: 0.5 },
  estimatedCm: null,
  knownObject: null,
  confidence: 0.8,
  notes: "Quatro gavetas empilhadas.",
  raisedFeet: null,
  topOverhang: null,
  frame: null,
  regions: [],
}

/** Resposta simulada da cômoda da foto em src/vision/fixtures/comoda-2x3.jpg: 2 colunas de 3 gavetas. */
const DRESSER_RESPONSE = {
  isFurniture: true,
  furnitureType: "cômoda",
  drawerCount: 3,
  columnCount: 2,
  doorCount: 0,
  proportionHeight: 8,
  proportionWidth: 14,
  proportionDepth: 4.8,
  confidence: 0.86,
  notes: "Cômoda com duas colunas de três gavetas.",
}

function known(partial: {
  heightMm?: number | null
  widthMm?: number | null
  depthMm?: number | null
  drawerCount?: number | null
  columnCount?: number | null
  occupied?: Partial<KnownMeasurements["occupied"]>
  raw?: Partial<KnownMeasurements["raw"]>
} = {}): KnownMeasurements {
  const heightMm = partial.heightMm ?? null
  const widthMm = partial.widthMm ?? null
  const depthMm = partial.depthMm ?? null
  const drawerCount = partial.drawerCount ?? null
  const columnCount = partial.columnCount === undefined ? null : partial.columnCount
  return {
    heightMm,
    widthMm,
    depthMm,
    drawerCount,
    columnCount,
    feetEnabled: false,
    feetHeightMm: 120,
    topOverhangMm: 0,
    frame: "nenhuma",
    frameHeightMm: 40,
    plinthEnabled: true,
    raw: {
      height: partial.raw?.height ?? (heightMm == null ? "" : String(heightMm)),
      width: partial.raw?.width ?? (widthMm == null ? "" : String(widthMm)),
      depth: partial.raw?.depth ?? (depthMm == null ? "" : String(depthMm)),
      drawers: partial.raw?.drawers ?? (drawerCount == null ? "" : String(drawerCount)),
      columns: partial.raw?.columns ?? (columnCount == null ? "" : String(columnCount)),
      feetHeight: "120",
      overhang: "0",
      frame: "nenhuma",
      frameHeight: "40",
    },
    occupied: { height: false, width: false, depth: false, drawers: false, columns: false, ...partial.occupied },
  }
}

describe("junção da foto com o formulário", () => {
  it("substitui o exemplo ou o que foi digitado e lista só o que mudou de valor", () => {
    const result = mergePhotoReading(
      known({
        heightMm: 900,
        widthMm: 600,
        depthMm: 450,
        drawerCount: 4,
        occupied: { height: true, width: true, depth: true, drawers: true },
      }),
      chest,
    )
    // escalas 450, 600 e 900; média 650 → 1300 × 650 × 325
    expect(result.patch).toEqual({ heightMm: "1300", widthMm: "650", depthMm: "325", drawerCount: "4" })
    expect(result.needsAnchor).toBe(false)
    expect(result.changes.filter((change) => change.changed).map((change) => change.field)).toEqual([
      "heightMm",
      "widthMm",
      "depthMm",
    ])
    expect(result.changes.find((change) => change.field === "heightMm")).toMatchObject({
      previous: "900",
      next: "1300",
      changed: true,
    })
    expect(result.changes.find((change) => change.field === "drawerCount")?.changed).toBe(false)
    expect(result.lines.find((line) => line.id === "height")?.applied).toBe(true)
    expect(result.lines.find((line) => line.id === "height")?.text).toContain("âncora do formulário")
    expect(result.lines.find((line) => line.id === "height")?.text).toContain("não é medida")
    expect(result.lines.find((line) => line.id === "width")?.text).not.toContain("tamanho típico")
    expect(result.scaleSource).toBe("ancora-do-formulario")
    expect(result.lines.every((line) => line.text.toLowerCase().includes("estimativa"))).toBe(true)
  })

  it("completa largura e profundidade a partir da altura e regrava a âncora", () => {
    const result = mergePhotoReading(known({ heightMm: 1000, occupied: { height: true } }), chest)
    expect(result.patch).toEqual({ heightMm: "1000", widthMm: "500", depthMm: "250", drawerCount: "4" })
    expect(result.needsAnchor).toBe(false)
    expect(result.changes.find((change) => change.field === "heightMm")?.changed).toBe(false)
    expect(result.changes.find((change) => change.field === "widthMm")).toMatchObject({
      previous: "",
      next: "500",
      changed: true,
    })
    expect(result.lines.find((line) => line.id === "width")?.text).toBe(
      "500 mm (50 cm). estimativa, não é medida. Veio da âncora do formulário. Substitui o valor anterior.",
    )
    expect(result.lines.find((line) => line.id === "height")?.text).toBe(
      "1.000 mm (100 cm). estimativa, não é medida. Veio da âncora do formulário. Igual ao valor que já estava no formulário.",
    )
    expect(result.lines.find((line) => line.id === "height")?.applied).toBe(true)
  })

  it("reescreve as medidas usadas na média quando duas proporções discordam", () => {
    const result = mergePhotoReading(
      known({
        heightMm: 1000,
        widthMm: 600,
        occupied: { height: true, width: true },
      }),
      chest,
    )
    // escala da altura = 500, escala da largura = 600, média = 550
    expect(result.patch).toEqual({ heightMm: "1100", widthMm: "550", depthMm: "275", drawerCount: "4" })
    expect(result.changes.find((change) => change.field === "depthMm")).toMatchObject({ previous: "", next: "275" })
  })

  it("sem medida válida usa o tamanho típico do tipo e diz que é estimativa", () => {
    const gaveteiro = typicalSizeForType("gaveteiro")
    expect(gaveteiro).toMatchObject({ heightCm: 100, widthCm: 60, depthCm: 45 })
    const result = mergePhotoReading(known(), chest)
    const scale = (1000 / 2 + 600 / 1 + 450 / 0.5) / 3
    expect(result.needsAnchor).toBe(false)
    expect(result.scaleSource).toBe("tamanho-tipico")
    expect(result.patch.heightMm).toBe(String(Math.round(scale * 2)))
    expect(result.patch.widthMm).toBe(String(Math.round(scale * 1)))
    expect(result.patch.depthMm).toBe(String(Math.round(scale * 0.5)))
    expect(result.patch.drawerCount).toBe("4")
    const height = result.lines.find((line) => line.id === "height")
    expect(height?.applied).toBe(true)
    expect(height?.text).toContain("tamanho típico")
    expect(height?.text).toContain("gaveteiro")
    expect(height?.text).toContain("100 × 60 × 45 cm")
    expect(height?.text).toContain("Centímetros convertidos para milímetros")
    expect(height?.text).toContain("estimativa, não é medida")
    expect(height?.text).toContain("A proporção da foto foi aplicada sobre esse tamanho")
    expect(height?.text).not.toContain("objeto conhecido")
  })

  it("sem proporção grava o tamanho típico inteiro, em milímetros", () => {
    const result = mergePhotoReading(known(), { ...chest, proportions: null, furnitureType: "cômoda" })
    expect(result.scaleSource).toBe("tamanho-tipico")
    expect(result.patch).toMatchObject({ heightMm: "850", widthMm: "1200", depthMm: "450", drawerCount: "4" })
    expect(result.lines.find((line) => line.id === "height")?.text).toBe(
      "850 mm (85 cm). estimativa, não é medida. Centímetros convertidos para milímetros porque o formulário guarda milímetros. Veio de tamanho típico de cômoda: 85 × 120 × 45 cm. Sem proporção na leitura, entrou esse tamanho inteiro. Substitui o valor anterior.",
    )
    expect(result.lines.find((line) => line.id === "depth")?.text).toContain("tamanho típico")
  })

  it("sem âncora a estimativa do Gemini entra no formulário e vence objeto conhecido e tamanho típico", () => {
    const a4 = knownObjectSize("a4-longo")
    expect(a4?.sizeMm).toBe(297)
    const result = mergePhotoReading(known(), {
      ...chest,
      knownObject: { id: "a4-longo", name: "folha A4", sizeMm: 297, proportion: 1 },
      estimatedCm: { height: 10, width: 10, depth: 10 },
    })
    expect(result.scaleSource).toBe("estimativa-do-gemini")
    expect(result.needsAnchor).toBe(false)
    expect(result.patch).toMatchObject({ heightMm: "100", widthMm: "100", depthMm: "100" })
    const height = result.lines.find((line) => line.id === "height")
    expect(height?.applied).toBe(true)
    expect(height?.text).toBe(
      "100 mm (10 cm). Estimativa do Gemini, não é medida. Centímetros convertidos para milímetros porque o formulário guarda milímetros. Substitui o valor anterior.",
    )
    expect(height?.text).not.toContain("tamanho típico")
    expect(result.lines.find((line) => line.id === "known-object")?.text).toContain("não usou esse objeto")
    expect(dimensionPhotoNotes(result.lines).heightMm).toBe("Estimativa do Gemini, não é medida.")
  })

  it("eixo sem chute do Gemini cai no objeto conhecido, e a lista diz as duas origens", () => {
    const result = mergePhotoReading(known(), {
      ...chest,
      knownObject: { id: "a4-longo", name: "folha A4", sizeMm: 297, proportion: 1 },
      estimatedCm: { height: 80, width: null, depth: null },
    })
    expect(result.scaleSource).toBe("mista")
    expect(result.patch).toMatchObject({ heightMm: "800", widthMm: "297", depthMm: "149" })
    expect(result.lines.find((line) => line.id === "height")?.text).toContain("Estimativa do Gemini")
    expect(result.lines.find((line) => line.id === "width")?.text).toContain("objeto conhecido")
    expect(result.lines.find((line) => line.id === "depth")?.text).toContain("objeto conhecido")
    expect(scaleSourceSummary(result.scaleSource)).toContain("não vieram todas do mesmo lugar")
  })

  it("a âncora do formulário vence objeto conhecido e tamanho típico", () => {
    const result = mergePhotoReading(known({ heightMm: 1000, occupied: { height: true } }), {
      ...chest,
      knownObject: { id: "a4-longo", name: "folha A4", sizeMm: 297, proportion: 1 },
      estimatedCm: { height: 10, width: 10, depth: 10 },
    })
    expect(result.scaleSource).toBe("ancora-do-formulario")
    expect(result.patch).toEqual({ heightMm: "1000", widthMm: "500", depthMm: "250", drawerCount: "4" })
    expect(result.lines.find((line) => line.id === "height")?.text).toContain("âncora do formulário")
    expect(result.lines.find((line) => line.id === "height")?.text).not.toContain("Estimativa do Gemini")
    expect(result.patch.heightMm).not.toBe("100")
    expect(result.lines.find((line) => line.id === "known-object")?.applied).toBe(false)
    expect(result.lines.find((line) => line.id === "known-object")?.text).toContain("não usou esse objeto")
    expect(result.lines.find((line) => line.id === "estimated-cm")?.text).toContain("Estimativa do Gemini")
    expect(result.lines.find((line) => line.id === "estimated-cm")?.text).toContain("não usou esse chute")
    expect(result.lines.find((line) => line.id === "estimated-cm")?.applied).toBe(false)
  })

  it("objeto fora do catálogo usa o tamanho em centímetros que a leitura trouxe", () => {
    const reading = parseGeminiReading({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  isFurniture: true,
                  furnitureType: "gaveteiro",
                  drawerCount: 4,
                  columnCount: 1,
                  doorCount: 0,
                  proportionHeight: 2,
                  proportionWidth: 1,
                  proportionDepth: 0.5,
                  knownObjectId: "",
                  knownObjectName: "caderno",
                  knownObjectSizeCm: 20,
                  knownObjectProportion: 1,
                  confidence: 0.5,
                  notes: "Um caderno ao lado.",
                }),
              },
            ],
          },
        },
      ],
    })
    expect(reading.knownObject).toEqual({ id: "", name: "caderno", sizeMm: 200, proportion: 1 })
    const result = mergePhotoReading(known(), reading)
    expect(result.scaleSource).toBe("objeto-conhecido")
    expect(result.patch).toMatchObject({ heightMm: "400", widthMm: "200", depthMm: "100" })
    expect(result.lines.find((line) => line.id === "width")?.text).toContain("objeto conhecido: caderno, 20 cm")
  })

  it("o catálogo manda na medida do objeto, mesmo se o modelo errar os centímetros", () => {
    const reading = parseGeminiReading({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  isFurniture: true,
                  furnitureType: "gaveteiro",
                  drawerCount: 4,
                  columnCount: 0,
                  doorCount: 0,
                  proportionHeight: 2,
                  proportionWidth: 1,
                  proportionDepth: 0.5,
                  knownObjectId: "A4-LONGO",
                  knownObjectName: "errado",
                  knownObjectSizeCm: 10,
                  knownObjectProportion: 1,
                  confidence: 0.4,
                  notes: "Folha ao lado.",
                }),
              },
            ],
          },
        },
      ],
    })
    expect(reading.knownObject).toMatchObject({ id: "a4-longo", name: "folha A4", sizeMm: 297, proportion: 1 })
    expect(reading.columnCount).toBeNull()
  })

  it("tipo desconhecido cai no tamanho típico de reserva", () => {
    expect(TYPICAL_FURNITURE_FALLBACK).toMatchObject({ heightCm: 90, widthCm: 80, depthCm: 45 })
    expect(typicalSizeForType("mesa de canto")).toBe(TYPICAL_FURNITURE_FALLBACK)
    expect(typicalSizeForType("Cômoda de madeira").id).toBe("comoda")
    const result = mergePhotoReading(known(), { ...chest, proportions: null, furnitureType: "outro" })
    expect(result.patch).toMatchObject({ heightMm: "900", widthMm: "800", depthMm: "450" })
    expect(result.lines.find((line) => line.id === "height")?.text).toContain("tamanho típico")
  })

  it("marca da foto os campos escritos e o desfazer devolve o formulário", () => {
    const form = {
      ...sampleForm(),
      heightMm: "alto",
      widthMm: "",
      depthMm: "",
      drawerCount: "2",
      columnCount: "1",
    }
    const merged = mergePhotoReading(knownFromForm(form), { ...chest, columnCount: 2 })
    const previousTags: PhotoField[] = ["widthMm"]
    const snapshot = photoUndoSnapshot(form, merged.patch, previousTags)
    const applied = { ...form, ...merged.patch }
    expect(photoFieldsAfterAnalysis([], merged.patch)).toEqual([
      "heightMm",
      "widthMm",
      "depthMm",
      "drawerCount",
      "columnCount",
    ])
    expect(applied.heightMm).not.toBe("alto")
    expect(applied.heightMm).toBe(merged.patch.heightMm)
    expect({ ...applied, ...snapshot.previous }).toEqual(form)
    expect(snapshot.tags).toEqual(["widthMm"])
    expect(merged.changes.find((change) => change.field === "heightMm")).toMatchObject({
      previous: "alto",
      changed: true,
    })
    expect(merged.lines.find((line) => line.id === "height")?.text).toContain("estimativa")
    expect(formSource).toContain("da foto")
    expect(formSource).toContain("estimativa")
    expect(appSource).toContain("pode estimar altura, largura e profundidade")
    expect(appSource).not.toContain("inventa milímetro")
  })

  it("substitui altura inválida pela estimativa e gaveta que não é número", () => {
    const result = mergePhotoReading(
      known({
        occupied: { height: true, drawers: true },
        raw: { height: "alto", drawers: "muitas" },
      }),
      chest,
    )
    expect(result.patch.heightMm).toBeDefined()
    expect(result.scaleSource).toBe("tamanho-tipico")
    expect(result.patch.drawerCount).toBe("4")
    expect(result.changes.find((change) => change.field === "drawerCount")).toMatchObject({
      previous: "muitas",
      next: "4",
      changed: true,
    })
    expect(result.changes.find((change) => change.field === "heightMm")?.previous).toBe("alto")
  })

  it("substitui o número de gavetas digitado", () => {
    const result = mergePhotoReading(
      known({
        heightMm: 1000,
        drawerCount: 2,
        occupied: { height: true, drawers: true },
      }),
      chest,
    )
    expect(result.patch.drawerCount).toBe("4")
    expect(result.changes.find((change) => change.field === "drawerCount")).toMatchObject({
      previous: "2",
      next: "4",
      changed: true,
    })
  })

  it("não preenche gaveta fora do limite do formulário", () => {
    const result = mergePhotoReading(
      known({ drawerCount: 4, occupied: { drawers: true } }),
      { ...chest, drawerCount: 12 },
    )
    expect(result.patch.drawerCount).toBeUndefined()
    expect(result.lines.find((line) => line.id === "drawers")?.applied).toBe(false)
    expect(result.lines.find((line) => line.id === "drawers")?.text).toContain("estimativa")
  })

  it("tira a marca da foto só do campo editado e não reaplica sozinho", () => {
    expect(photoFieldsAfterEdit(["heightMm", "widthMm", "drawerCount"], { heightMm: "800" })).toEqual([
      "widthMm",
      "drawerCount",
    ])
    expect(photoFieldsAfterEdit(["heightMm"], { projectName: "Cômoda" })).toEqual(["heightMm"])
  })

  it("nova análise marca o que ela escreveu e conserva a marca no resto", () => {
    expect(photoFieldsAfterAnalysis(["heightMm", "widthMm"], { drawerCount: "4" })).toEqual([
      "heightMm",
      "widthMm",
      "drawerCount",
    ])
    expect(photoFieldsAfterAnalysis(["heightMm", "drawerCount"], { heightMm: "1300", widthMm: "650" })).toEqual([
      "drawerCount",
      "heightMm",
      "widthMm",
    ])
  })
})

describe("resposta simulada do Gemini", () => {
  it("lê o JSON que o modelo 3.5 deixou só no rascunho, nas duas fotos que falharam igual", () => {
    const dresser = parseGeminiReading(SIMULATED_COMODA4_BODY)
    expect(dresser.isFurniture).toBe(true)
    expect(dresser.furnitureType).toBe("cômoda")
    expect(dresser.regions.filter((item) => item.type === "gaveta")).toHaveLength(5)
    expect(dresser.regions.find((item) => item.type === "tampo")?.passaDaBorda).toBe(true)
    expect(dresser.regions.some((item) => item.type === "base")).toBe(true)
    expect(dresser.raisedFeet).toBe("nao")
    expect(dresser.topOverhang).toBe("sim")
    expect(dresser.notes).toContain("duas gavetas em cima")

    const chest = parseGeminiReading(SIMULATED_GAVETEIRO_2X5_BODY)
    expect(chest.drawerCount).toBe(5)
    expect(chest.columnCount).toBe(2)
    expect(chest.regions.filter((item) => item.type === "gaveta")).toHaveLength(10)
    expect(chest.raisedFeet).toBe("nao")
    expect(chest.topOverhang).toBe("nao")
    expect(chest.notes).toContain("cinco gavetas")
  })

  it("diz o motivo e guarda a resposta bruta quando o texto não é JSON", () => {
    expect(() =>
      parseGeminiReading({
        candidates: [{ content: { parts: [{ text: "não consegui ver a cômoda" }] } }],
      }),
    ).toThrow(VisionError)
    try {
      parseGeminiReading({
        candidates: [{ content: { parts: [{ text: "não consegui ver a cômoda" }] } }],
      })
    } catch (error) {
      expect(error).toBeInstanceOf(VisionError)
      if (error instanceof VisionError) {
        expect(error.message).toContain("não é um JSON")
        expect(error.detail).toContain("não consegui ver a cômoda")
      }
    }
  })

  it("mostra o motivo do Gemini quando a resposta HTTP não é uma leitura", async () => {
    await expect(
      readFurniturePhoto(
        { apiKey: "chave-de-teste", imageBase64: "abc", mediaType: "image/jpeg" },
        async () =>
          jsonResponse(
            { error: { status: "INVALID_ARGUMENT", message: "responseSchema is not supported" } },
            400,
          ),
      ),
    ).rejects.toThrow(/responseSchema is not supported/)
  })

  it("lê o JSON do modelo e marca a palavra estimativa na junção", () => {
    const reading = parseGeminiReading({
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: "rascunho interno" },
              { text: JSON.stringify({
                isFurniture: true,
                furnitureType: "cômoda",
                drawerCount: 3,
                doorCount: 1,
                proportionHeight: 3,
                proportionWidth: 2,
                proportionDepth: 1,
                confidence: 70,
                notes: "Parece uma cômoda.",
              }) },
            ],
          },
        },
      ],
    })
    expect(reading.confidence).toBeCloseTo(0.7)
    expect(reading.columnCount).toBeNull()
    expect(reading.doorCount).toBe(1)
    expect(reading.estimatedCm).toBeNull()
    expect(reading.knownObject).toBeNull()
    const merged = mergePhotoReading(known({ heightMm: 900, occupied: { height: true } }), reading)
    expect(merged.patch.widthMm).toBe("600")
    expect(merged.patch.depthMm).toBe("300")
    expect(merged.lines.every((line) => line.text.toLowerCase().includes("estimativa"))).toBe(true)
  })

  it("recusa foto que não é móvel, chave inválida e cota esgotada", async () => {
    await expect(
      readFurniturePhoto(
        { apiKey: "chave-de-teste", imageBase64: "abc", mediaType: "image/jpeg" },
        async () =>
          jsonResponse({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        isFurniture: false,
                        furnitureType: "outro",
                        drawerCount: 0,
                        doorCount: 0,
                        proportionHeight: 1,
                        proportionWidth: 1,
                        proportionDepth: 1,
                        confidence: 0.2,
                        notes: "É uma xícara.",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
      ),
    ).rejects.toThrow(VISION_MESSAGES.notFurniture)

    expect(messageForGeminiFailure(400, { error: { status: "INVALID_ARGUMENT", message: "API key not valid" } })).toBe(
      VISION_MESSAGES.invalidKey,
    )
    expect(messageForGeminiFailure(429, { error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded" } })).toBe(
      VISION_MESSAGES.quota,
    )
    await expect(readFurniturePhoto({ apiKey: "  ", imageBase64: "abc", mediaType: "image/jpeg" }, fetch)).rejects.toThrow(
      VISION_MESSAGES.noKey,
    )
  })

  it("envia a chave só no cabeçalho e não no corpo", async () => {
    let header = ""
    let body = ""
    let url = ""
    await readFurniturePhoto(
      { apiKey: "chave-de-teste", imageBase64: "abc", mediaType: "image/png" },
      async (input, init) => {
        url = String(input)
        header = new Headers(init?.headers).get("x-goog-api-key") ?? ""
        body = String(init?.body ?? "")
        return jsonResponse({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      isFurniture: true,
                      furnitureType: "gaveteiro",
                      drawerCount: 2,
                      doorCount: 0,
                      proportionHeight: 1,
                      proportionWidth: 1,
                      proportionDepth: 1,
                      confidence: 0.5,
                      notes: "ok",
                    }),
                  },
                ],
              },
            },
          ],
        })
      },
    )
    expect(url).toBe(GEMINI_ENDPOINT)
    expect(header).toBe("chave-de-teste")
    expect(body).not.toContain("chave-de-teste")
    expect(body).toContain("columnCount")
    expect(body).toContain("raisedFeet")
    expect(body).toContain("regions")
    expect(body).toContain("B2:F3")
    expect(body).toContain("passaDaBorda")
    expect(body).toContain("fina=true")
    expect(body).toContain("topOverhang")
    expect(body).toContain("quantidade de gavetas em cada coluna")
    expect(body).toContain("knownObjectId")
    expect(body).toContain("estimatedHeightCm")
    expect(body).toContain("pode estimar centímetros")
    expect(body).not.toContain("Não invente milímetros")
    expect(readingSource).not.toContain("Não invente milímetros")
    expect(readingSource).not.toMatch(/AIza[0-9A-Za-z_-]{10,}/)
    expect(geminiSource).not.toMatch(/AIza[0-9A-Za-z_-]{10,}/)
    expect(estimatesSource).toContain("[CONFIRMAR]")
    expect(estimatesSource).not.toContain("CARPENTRY")
  })
})

describe("cômoda de 2 colunas por 3 gavetas", () => {
  it("usa a resposta simulada da foto e gera divisória, seis gavetas e corte coerente", () => {
    expect(dresserPhoto).toEqual(expect.any(String))
    expect(dresserPhoto.length).toBeGreaterThan(0)

    const reading = parseGeminiReading({
      candidates: [{ content: { parts: [{ text: JSON.stringify(DRESSER_RESPONSE) }] } }],
    })
    expect(reading).toMatchObject({
      isFurniture: true,
      furnitureType: "cômoda",
      drawerCount: 3,
      columnCount: 2,
      doorCount: 0,
    })

    const merged = mergePhotoReading(
      known({
        heightMm: 800,
        widthMm: 1400,
        depthMm: 480,
        drawerCount: 4,
        columnCount: 1,
        occupied: { height: true, width: true, depth: true, drawers: true, columns: true },
      }),
      reading,
    )
    expect(merged.patch).toMatchObject({
      heightMm: "800",
      widthMm: "1400",
      depthMm: "480",
      drawerCount: "3",
      columnCount: "2",
    })
    expect(merged.changes.find((change) => change.field === "columnCount")).toMatchObject({
      previous: "1",
      next: "2",
      changed: true,
    })
    expect(merged.changes.find((change) => change.field === "drawerCount")).toMatchObject({
      previous: "4",
      next: "3",
      changed: true,
    })
    expect(merged.lines.every((line) => line.text.toLowerCase().includes("estimativa"))).toBe(true)

    const form = { ...sampleForm(), ...merged.patch }
    const parsed = parseForm(form)
    expect(parsed.errors).toEqual([])
    const result = generateProject(parsed.input!)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const project = result.project
    expect(project.input.columnCount).toBe(2)
    expect(project.input.drawerCount).toBe(3)
    expect(project.derived.totalDrawerCount).toBe(6)
    expect(project.derived.columnInnerWidthMm).toBe(677.5)
    expect(project.derived.frontWidthMm).toBe(671.5)
    expect(project.derived.frontHeightMm).toBe(226)
    const divider = project.parts.find((part) => part.role === "divider")
    expect(divider).toMatchObject({ id: "DV", aMm: 690, bMm: 477, thicknessMm: 15 })
    const fronts = project.parts.filter((part) => part.role === "drawer-front")
    expect(fronts).toHaveLength(6)
    expect(fronts.every((part) => part.aMm === 671.5 && part.bMm === 226)).toBe(true)
    const top = project.parts.find((part) => part.role === "top")
    expect(top?.aMm).toBe(project.derived.innerWidthMm)
    expect(project.bom.find((line) => line.id === "slides")).toMatchObject({ quantity: 6, unit: "pares" })
    const rawBand = project.parts.reduce((sum, part) => sum + part.edgeBandMm, 0)
    expect(project.edgeBand.rawMm).toBeCloseTo(rawBand, 5)
    expect(findPackingProblems(project.sheets)).toEqual([])
    expect(project.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)).toBe(project.parts.length)
    expect(project.parts.some((part) => part.role === "divider")).toBe(true)
    expect(project.groups.find((group) => group.role === "drawer-front")?.ids).toHaveLength(6)
  })

  it("não inventa coluna quando a foto não indica", () => {
    const silent = mergePhotoReading(known({ columnCount: 1, raw: { columns: "1" } }), chest)
    expect(silent.patch.columnCount).toBeUndefined()
    expect(silent.lines.find((line) => line.id === "columns")?.applied).toBe(false)

    const reading = parseGeminiReading({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify({ ...DRESSER_RESPONSE, columnCount: 0, drawerCount: 4 }) }],
          },
        },
      ],
    })
    expect(reading.columnCount).toBeNull()
    const zero = mergePhotoReading(known({ columnCount: 1, drawerCount: 4, raw: { columns: "1", drawers: "4" } }), reading)
    expect(zero.patch.columnCount).toBeUndefined()
    expect(zero.patch.drawerCount).toBe("4")

    const wide = mergePhotoReading(
      known({ columnCount: 1, raw: { columns: "1" } }),
      { ...chest, columnCount: 3 },
    )
    expect(wide.patch.columnCount).toBeUndefined()
    expect(wide.lines.find((line) => line.id === "columns")?.text).toContain("não entra no formulário")
  })

  it("lê pés, moldura e sobra da resposta simulada e não inventa quando a foto não indica", () => {
    const reading = parseGeminiReading({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  ...DRESSER_RESPONSE,
                  raisedFeet: 2,
                  topOverhang: 2,
                  frame: 2,
                  notes: "Cômoda com pés, sobra no tampo e moldura na base.",
                }),
              },
            ],
          },
        },
      ],
    })
    expect(reading).toMatchObject({ raisedFeet: "sim", topOverhang: "sim", frame: "base", drawerCount: 3, columnCount: 2 })

    const merged = mergePhotoReading(
      known({
        heightMm: 800,
        widthMm: 1400,
        depthMm: 480,
        drawerCount: 4,
        columnCount: 1,
        occupied: { height: true, width: true, depth: true, drawers: true, columns: true },
      }),
      reading,
    )
    expect(merged.patch).toMatchObject({
      drawerCount: "3",
      columnCount: "2",
      feetEnabled: true,
      plinthEnabled: false,
      topOverhangMm: "20",
      frame: "base",
    })
    expect(merged.lines.every((line) => line.text.toLowerCase().includes("estimativa"))).toBe(true)
    expect(merged.changes.find((change) => change.field === "feetEnabled")?.changed).toBe(true)

    const form = { ...sampleForm(), ...merged.patch }
    const parsed = parseForm(form)
    expect(parsed.errors).toEqual([])
    const result = generateProject(parsed.input!)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const project = result.project
    expect(project.input.columnCount).toBe(2)
    expect(project.input.drawerCount).toBe(3)
    expect(project.derived.totalDrawerCount).toBe(6)
    expect(project.derived.feetHeightMm).toBe(120)
    expect(project.derived.plinthActive).toBe(false)
    expect(project.parts.filter((part) => part.role === "foot")).toHaveLength(4)
    expect(project.parts.filter((part) => part.role === "frame").map((part) => part.id)).toEqual(["MBF", "MBL1", "MBL2"])
    const top = project.parts.find((part) => part.id === "TP")
    expect(top).toMatchObject({ aMm: 1440, bMm: 500 })
    expect(top!.aMm).toBeGreaterThan(project.input.widthMm)
    expect(top!.bMm).toBeGreaterThan(project.input.depthMm)
    expect(project.bom.find((line) => line.id === "slides")?.quantity).toBe(6)
    expect(findPackingProblems(project.sheets)).toEqual([])

    const silent = parseGeminiReading({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify({ ...DRESSER_RESPONSE, raisedFeet: 0, topOverhang: 0, frame: 0 }) }],
          },
        },
      ],
    })
    expect(silent.raisedFeet).toBeNull()
    expect(silent.topOverhang).toBeNull()
    expect(silent.frame).toBeNull()
    const kept = mergePhotoReading(known(), silent)
    expect(kept.patch.feetEnabled).toBeUndefined()
    expect(kept.patch.topOverhangMm).toBeUndefined()
    expect(kept.patch.frame).toBeUndefined()
    expect(kept.lines.find((line) => line.id === "feet")?.applied).toBe(false)
  })

  it("foto sem pés não liga o roda-pé, e desfazer devolve pés, sobra, moldura e roda-pé", () => {
    const form = sampleForm()
    expect(form.feetEnabled).toBe(false)
    expect(form.plinthEnabled).toBe(true)
    const merged = mergePhotoReading(knownFromForm(form), {
      ...chest,
      raisedFeet: "sim",
      topOverhang: "sim",
      frame: "base",
    })
    expect(merged.patch).toMatchObject({
      feetEnabled: true,
      plinthEnabled: false,
      topOverhangMm: String(CARPENTRY.defaultTopOverhangMm),
      frame: "base",
    })
    const tags = photoFieldsAfterAnalysis([], merged.patch)
    expect(tags).toEqual(expect.arrayContaining(["feetEnabled", "plinthEnabled", "topOverhangMm", "frame"]))
    const snapshot = photoUndoSnapshot(form, merged.patch, [])
    expect({ ...form, ...merged.patch, ...snapshot.previous }).toMatchObject({
      feetEnabled: false,
      plinthEnabled: true,
      topOverhangMm: form.topOverhangMm,
      frame: "nenhuma",
    })

    const noFeet = mergePhotoReading(knownFromForm({ ...form, plinthEnabled: false }), { ...chest, raisedFeet: "nao" })
    expect(noFeet.patch.feetEnabled).toBe(false)
    expect(noFeet.patch.plinthEnabled).toBeUndefined()
    expect(noFeet.lines.find((line) => line.id === "feet")?.text).toContain("sem pés levantados")
  })
})

describe("tamanhos típicos marcados para confirmar", () => {
  it("lista os centímetros novos sem mexer na ideia de cada tipo", () => {
    expect(TYPICAL_FURNITURE_SIZES.map((size) => [size.id, size.heightCm, size.widthCm, size.depthCm])).toEqual([
      ["gaveteiro", 100, 60, 45],
      ["comoda", 85, 120, 45],
      ["armario", 180, 80, 50],
      ["estante", 180, 80, 30],
      ["buffet", 80, 160, 45],
    ])
    expect([
      TYPICAL_FURNITURE_FALLBACK.heightCm,
      TYPICAL_FURNITURE_FALLBACK.widthCm,
      TYPICAL_FURNITURE_FALLBACK.depthCm,
    ]).toEqual([90, 80, 45])
    expect(knownObjectSize("a4-curto")?.sizeMm).toBe(210)
    expect(knownObjectSize("tomada")?.sizeMm).toBe(120)
    expect(knownObjectSize("porta")?.sizeMm).toBe(2100)
    expect(knownObjectSize("tijolo")?.sizeMm).toBe(190)
  })
})

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
}
