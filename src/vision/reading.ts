import { knownObjectSize } from "../config/photoEstimates"
import { VISION_MESSAGES, VisionError } from "./messages"
import type { FrontRegionInput } from "./regions"
import type { GeminiFurnitureReading } from "./types"

/** Modelo gratuito atual com leitura de imagem. O 2.5 Flash deixa de ser opção nova em 1º/12/2026. */
export const GEMINI_MODEL = "gemini-3.5-flash-lite"

export const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`

const PHOTO_SCHEMA = {
  type: "OBJECT",
  properties: {
    isFurniture: { type: "BOOLEAN" },
    furnitureType: { type: "STRING" },
    drawerCount: { type: "INTEGER" },
    columnCount: { type: "INTEGER" },
    doorCount: { type: "INTEGER" },
    proportionHeight: { type: "NUMBER" },
    proportionWidth: { type: "NUMBER" },
    proportionDepth: { type: "NUMBER" },
    estimatedHeightCm: { type: "NUMBER" },
    estimatedWidthCm: { type: "NUMBER" },
    estimatedDepthCm: { type: "NUMBER" },
    knownObjectId: { type: "STRING" },
    knownObjectName: { type: "STRING" },
    knownObjectSizeCm: { type: "NUMBER" },
    knownObjectProportion: { type: "NUMBER" },
    confidence: { type: "NUMBER" },
    notes: { type: "STRING" },
    raisedFeet: { type: "INTEGER" },
    topOverhang: { type: "INTEGER" },
    frame: { type: "INTEGER" },
    regions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          range: { type: "STRING" },
          type: { type: "STRING" },
          fina: { type: "BOOLEAN" },
          passaDaBorda: { type: "BOOLEAN" },
        },
        required: ["range", "type", "fina", "passaDaBorda"],
      },
    },
  },
  required: [
    "isFurniture",
    "furnitureType",
    "drawerCount",
    "columnCount",
    "doorCount",
    "proportionHeight",
    "proportionWidth",
    "proportionDepth",
    "estimatedHeightCm",
    "estimatedWidthCm",
    "estimatedDepthCm",
    "knownObjectId",
    "knownObjectName",
    "knownObjectSizeCm",
    "knownObjectProportion",
    "confidence",
    "notes",
    "raisedFeet",
    "topOverhang",
    "frame",
    "regions",
  ],
} as const

const PROMPT = [
  "Olhe a foto e descreva só o que dá para ver.",
  "A foto pode estimar centímetros de altura, largura e profundidade. É estimativa, não medida de trena. Não calcule um projeto de marcenaria.",
  "Se não der para ver um item, use 0. Não chute.",
  "Se não for um móvel, isFurniture=false.",
  "furnitureType em português curto: gaveteiro, cômoda, armário, estante, buffet ou outro.",
  "drawerCount é a quantidade de gavetas em cada coluna, não a soma das duas. Use 0 se não houver gaveta.",
  "columnCount é 1 ou 2. Use 2 só quando der para ver duas colunas lado a lado. Use 1 quando as gavetas formam uma pilha só. Se não der para ver, use 0 e não chute.",
  "Uma cômoda com duas colunas de três gavetas tem drawerCount=3 e columnCount=2.",
  "doorCount é um inteiro visível. Use 0 se não houver porta.",
  "proportionHeight, proportionWidth e proportionDepth são a proporção relativa entre altura, largura e profundidade. Não são centímetros. Use números positivos.",
  "estimatedHeightCm, estimatedWidthCm e estimatedDepthCm são a sua estimativa em centímetros. Use 0 se não der para estimar esse eixo.",
  "Se houver um objeto conhecido que sirva de escala, preencha knownObjectId com um destes: a4-longo (folha A4, lado maior, 29,7 cm), a4-curto (folha A4, lado menor, 21 cm), tomada (maior medida cerca de 12 cm), porta (altura cerca de 210 cm) ou tijolo (comprimento cerca de 19 cm).",
  "knownObjectProportion é o tamanho desse objeto na mesma unidade das proporções do móvel. Exemplo: se a altura do móvel vale 8 e o lado maior da folha A4 aparece com tamanho 2 nessa mesma unidade, knownObjectId=a4-longo e knownObjectProportion=2.",
  "Se não houver objeto conhecido, knownObjectId vazio, knownObjectName vazio, knownObjectSizeCm 0 e knownObjectProportion 0.",
  "Se o objeto não estiver na lista, deixe knownObjectId vazio, escreva o nome em knownObjectName e o tamanho real em centímetros em knownObjectSizeCm.",
  "raisedFeet: 2 se o corpo fica acima de pés, mesmo que o pé seja curvo. 1 se o móvel desce até o piso ou só tem roda-pé. 0 se não der para ver.",
  "topOverhang: 2 se o tampo é mais largo e mais fundo que o corpo, com sobra na frente e nas laterais. 1 se o tampo alinha com o corpo. 0 se não der para ver.",
  "frame: 1 sem moldura, 2 moldura reta só na base, 3 só em volta do tampo, 4 nas duas. 0 se não der para ver. Ignore entalhe, tupia e curva.",
  "regions é a fachada vista de frente, na grade de células. A1 é a borda superior esquerda e o corpo começa em B2. A lateral de uma foto 3/4 não vira coluna extra.",
  "Cada região é um retângulo fechado no formato B2:F3, com type igual a gaveta, porta, nicho, tampo, base, pé, rodízio, montante, travessa ou vazio.",
  "fina=true quando a faixa não preenche a célula, como uma travessa fina. passaDaBorda=true quando o detalhe continua além da borda da grade. Não invente células fora da grade.",
  "confidence vai de 0 a 1.",
  "notes em uma frase, em português.",
].join(" ")

interface GeminiErrorBody {
  error?: { code?: number; message?: string; status?: string }
}

interface GeminiSuccessBody {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> }
  }>
}

export function messageForGeminiFailure(status: number, body: unknown): string {
  const error = isErrorBody(body) ? body.error : undefined
  const blob = `${error?.status ?? ""} ${error?.message ?? ""}`.toLowerCase()
  if (status === 429 || blob.includes("resource_exhausted") || blob.includes("quota")) return VISION_MESSAGES.quota
  if (
    status === 401 ||
    status === 403 ||
    blob.includes("api key") ||
    blob.includes("api_key") ||
    blob.includes("permission")
  ) {
    return VISION_MESSAGES.invalidKey
  }
  if (status === 400 && (blob.includes("image") || blob.includes("mime") || blob.includes("inline"))) {
    return VISION_MESSAGES.badImage
  }
  if (status === 400 && blob.includes("key")) return VISION_MESSAGES.invalidKey
  const reason = apiMessage(body)
  if (reason) return `${VISION_MESSAGES.badResponse} Motivo informado pelo Gemini: ${reason}`
  return `${VISION_MESSAGES.badResponse} O Gemini respondeu com o código ${status} e sem uma mensagem clara.`
}

export function parseGeminiReading(body: unknown): GeminiFurnitureReading {
  const text = textFromBody(body)
  if (!text) {
    throw new VisionError(
      "bad-response",
      `${VISION_MESSAGES.badResponse} O Gemini não trouxe o texto da leitura. A resposta bruta está abaixo.`,
      summarizeBody(body),
    )
  }
  let parsed: unknown
  try {
    parsed = parseJsonText(text)
  } catch {
    throw new VisionError(
      "bad-response",
      `${VISION_MESSAGES.badResponse} O texto não é um JSON utilizável. A resposta bruta está abaixo.`,
      clip(text),
    )
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new VisionError(
      "bad-response",
      `${VISION_MESSAGES.badResponse} O JSON não é um objeto. A resposta bruta está abaixo.`,
      clip(text),
    )
  }
  const record = parsed as Record<string, unknown>
  const proportions = readProportions(record)
  return {
    isFurniture: record.isFurniture === true,
    furnitureType: typeof record.furnitureType === "string" ? record.furnitureType.trim() : "",
    drawerCount: readCount(record.drawerCount),
    columnCount: readColumnCount(record.columnCount),
    doorCount: readCount(record.doorCount),
    proportions,
    estimatedCm: readEstimatedCm(record),
    knownObject: readKnownObject(record),
    confidence: readConfidence(record.confidence),
    notes: typeof record.notes === "string" ? record.notes.trim() : "",
    raisedFeet: readYesNo(record.raisedFeet),
    topOverhang: readYesNo(record.topOverhang),
    frame: readFrame(record.frame),
    regions: readRegions(record.regions),
  }
}

export async function readFurniturePhoto(
  request: { apiKey: string; imageBase64: string; mediaType: string },
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiFurnitureReading> {
  const apiKey = request.apiKey.trim()
  if (!apiKey) throw new VisionError("no-key", VISION_MESSAGES.noKey)
  if (!request.imageBase64 || !request.mediaType.startsWith("image/")) {
    throw new VisionError("bad-image", VISION_MESSAGES.badImage)
  }

  let response: Response
  try {
    response = await fetchImpl(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: PROMPT },
              { inlineData: { mimeType: request.mediaType, data: request.imageBase64 } },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: PHOTO_SCHEMA,
        },
      }),
    })
  } catch {
    throw new VisionError("network", VISION_MESSAGES.network)
  }

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const message = messageForGeminiFailure(response.status, body)
    const code = message === VISION_MESSAGES.quota ? "quota" : message === VISION_MESSAGES.invalidKey ? "invalid-key" : message === VISION_MESSAGES.badImage ? "bad-image" : "bad-response"
    throw new VisionError(code, message, summarizeBody(body))
  }

  const reading = parseGeminiReading(body)
  if (!reading.isFurniture) throw new VisionError("not-furniture", VISION_MESSAGES.notFurniture)
  return reading
}

function isErrorBody(body: unknown): body is GeminiErrorBody {
  return Boolean(body && typeof body === "object" && "error" in body)
}

function textFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("candidates" in body)) return null
  const parts = (body as GeminiSuccessBody).candidates?.[0]?.content?.parts ?? []
  const visible = parts.filter((part) => part.thought !== true && part.text?.trim())
  if (visible.length) return visible[visible.length - 1]?.text ?? null
  const thought = parts.filter((part) => part.thought === true && part.text?.trim())
  return thought.length ? thought[thought.length - 1]?.text ?? null : null
}

function parseJsonText(text: string): unknown {
  const trimmed = text.trim()
  const unfenced = trimmed.replace(/```(?:json)?/gi, "").trim()
  const start = unfenced.indexOf("{")
  const end = unfenced.lastIndexOf("}")
  const sliced = start >= 0 && end > start ? unfenced.slice(start, end + 1) : ""
  const attempts = [trimmed, unfenced, sliced].filter((item, index, list) => item && list.indexOf(item) === index)
  let last: unknown
  for (const attempt of attempts) {
    try {
      return JSON.parse(attempt)
    } catch (error) {
      last = error
    }
  }
  throw last instanceof Error ? last : new Error("sem json")
}

function apiMessage(body: unknown): string | null {
  if (!isErrorBody(body) || typeof body.error?.message !== "string") return null
  const message = body.error.message.replace(/\s+/g, " ").trim()
  if (!message) return null
  return clip(message, 280)
}

function summarizeBody(body: unknown): string {
  try {
    return clip(JSON.stringify(body, null, 2))
  } catch {
    return "A resposta não pôde ser copiada."
  }
}

function clip(text: string, max = 4000): string {
  const clean = text.replace(/AIza[\w-]{10,}/g, "[chave omitida]")
  if (clean.length <= max) return clean
  return `${clean.slice(0, max)}\n… texto cortado …`
}

function readRegions(value: unknown): FrontRegionInput[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const record = item as Record<string, unknown>
    const range = typeof record.range === "string" ? record.range.trim() : ""
    const type = typeof record.type === "string" ? record.type.trim() : ""
    if (!range && !type) return []
    return [{ range, type, fina: record.fina === true, passaDaBorda: record.passaDaBorda === true }]
  })
}

function readYesNo(value: unknown): "sim" | "nao" | null {
  const count = readCount(value)
  if (count === 1) return "nao"
  if (count === 2) return "sim"
  return null
}

function readFrame(value: unknown): GeminiFurnitureReading["frame"] {
  const count = readCount(value)
  if (count === 1) return "nenhuma"
  if (count === 2) return "base"
  if (count === 3) return "tampo"
  if (count === 4) return "ambas"
  return null
}

function readColumnCount(value: unknown): number | null {
  const count = readCount(value)
  if (count == null || count === 0) return null
  return count
}

function readCount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const count = Math.round(value)
  if (count < 0 || count > 30) return null
  return count
}

function readConfidence(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  if (value > 1 && value <= 100) return value / 100
  if (value < 0 || value > 1) return null
  return value
}

function readProportions(record: Record<string, unknown>): GeminiFurnitureReading["proportions"] {
  const height = positive(record.proportionHeight)
  const width = positive(record.proportionWidth)
  const depth = positive(record.proportionDepth)
  if (height == null || width == null || depth == null) return null
  return { height, width, depth }
}

function readEstimatedCm(record: Record<string, unknown>): GeminiFurnitureReading["estimatedCm"] {
  const height = positive(record.estimatedHeightCm)
  const width = positive(record.estimatedWidthCm)
  const depth = positive(record.estimatedDepthCm)
  if (height == null && width == null && depth == null) return null
  return { height, width, depth }
}

function readKnownObject(record: Record<string, unknown>): GeminiFurnitureReading["knownObject"] {
  const id = typeof record.knownObjectId === "string" ? record.knownObjectId.trim().toLowerCase() : ""
  const rawName = typeof record.knownObjectName === "string" ? record.knownObjectName.trim() : ""
  const rawSizeCm = positive(record.knownObjectSizeCm)
  const proportion = positive(record.knownObjectProportion)
  const catalog = id ? knownObjectSize(id) : null
  if (catalog) return { id: catalog.id, name: catalog.label, sizeMm: catalog.sizeMm, proportion }
  if (rawName && rawSizeCm != null) {
    return { id: "", name: rawName, sizeMm: Math.round(rawSizeCm * 10), proportion }
  }
  return null
}

function positive(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null
  return value
}
