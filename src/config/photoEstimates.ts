/**
 * Defaults da estimativa pela foto.
 *
 * O motor de corte não lê este arquivo. Nada aqui altera os valores de
 * marcenaria em carpentry.ts. Cada número precisa de [CONFIRMAR].
 * São estimativas para preencher o formulário quando não há medida válida
 * nem objeto conhecido na imagem. Não são medida de trena.
 */

export interface TypicalFurnitureSize {
  id: string
  label: string
  /** Palavras da leitura, sem acento, em minúsculas. */
  matches: readonly string[]
  heightCm: number
  widthCm: number
  depthCm: number
}

export interface KnownObjectSize {
  id: string
  label: string
  /** Medida real em milímetros. 297 = 29,7 cm. */
  sizeMm: number
  note: string
}

export interface PhotoEstimateEntry {
  id: string
  label: string
  value: string
  why: string
}

/**
 * Tamanho de fora, em centímetros, por tipo de móvel.
 * Gaveteiro: cômoda estreita, perto do exemplo da oficina, um pouco mais alta.
 * Cômoda: baixa e larga. Armário e estante: altos; a estante é mais rasa.
 * Buffet: aparador baixo. O fallback cobre tipo vazio ou desconhecido.
 * [CONFIRMAR]
 */
export const TYPICAL_FURNITURE_SIZES: readonly TypicalFurnitureSize[] = [
  { id: "gaveteiro", label: "gaveteiro", matches: ["gaveteiro"], heightCm: 100, widthCm: 60, depthCm: 45 },
  { id: "comoda", label: "cômoda", matches: ["comoda"], heightCm: 85, widthCm: 120, depthCm: 45 },
  { id: "armario", label: "armário", matches: ["armario", "guarda-roupa", "guardaroupa"], heightCm: 180, widthCm: 80, depthCm: 50 },
  { id: "estante", label: "estante", matches: ["estante"], heightCm: 180, widthCm: 80, depthCm: 30 },
  { id: "buffet", label: "buffet", matches: ["buffet", "aparador", "balcao"], heightCm: 80, widthCm: 160, depthCm: 45 },
]

/** Quando o tipo não casa com a lista. [CONFIRMAR] */
export const TYPICAL_FURNITURE_FALLBACK: TypicalFurnitureSize = {
  id: "outro",
  label: "móvel sem tipo reconhecido",
  matches: [],
  heightCm: 90,
  widthCm: 80,
  depthCm: 45,
}

/**
 * Objetos que podem aparecer na foto e servir de escala.
 * A4 é a folha ISO. Tomada é a maior medida de um espelho comum.
 * Porta é a altura residencial. Tijolo é o comprimento comum.
 * [CONFIRMAR]
 */
export const KNOWN_SCALE_OBJECTS: readonly KnownObjectSize[] = [
  { id: "a4-longo", label: "folha A4", sizeMm: 297, note: "lado maior da folha A4" },
  { id: "a4-curto", label: "folha A4", sizeMm: 210, note: "lado menor da folha A4" },
  { id: "tomada", label: "tomada", sizeMm: 120, note: "maior medida de um espelho de tomada" },
  { id: "porta", label: "porta", sizeMm: 2100, note: "altura típica de porta residencial" },
  { id: "tijolo", label: "tijolo", sizeMm: 190, note: "comprimento de um tijolo comum" },
]

export function typicalSizeForType(furnitureType: string): TypicalFurnitureSize {
  const key = stripAccents(furnitureType).toLowerCase()
  for (const size of TYPICAL_FURNITURE_SIZES) {
    if (size.matches.some((word) => key.includes(word))) return size
  }
  return TYPICAL_FURNITURE_FALLBACK
}

export function knownObjectSize(id: string): KnownObjectSize | null {
  const key = id.trim().toLowerCase()
  return KNOWN_SCALE_OBJECTS.find((item) => item.id === key) ?? null
}

export function photoEstimateEntries(): PhotoEstimateEntry[] {
  const sizes = [...TYPICAL_FURNITURE_SIZES, TYPICAL_FURNITURE_FALLBACK].map((size) => ({
    id: `typical-${size.id}`,
    label: `Tamanho típico de ${size.label}`,
    value: `${cm(size.heightCm)} × ${cm(size.widthCm)} × ${cm(size.depthCm)}`,
    why: "Estimativa da foto quando não há medida válida nem objeto conhecido. Não entra no corte. [CONFIRMAR]",
  }))
  const objects = KNOWN_SCALE_OBJECTS.map((object) => ({
    id: `object-${object.id}`,
    label: object.label,
    value: cm(object.sizeMm / 10),
    why: `${object.note}. Usado como escala da foto. Não entra no corte. [CONFIRMAR]`,
  }))
  return [...sizes, ...objects]
}

function cm(value: number): string {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} cm`
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}
