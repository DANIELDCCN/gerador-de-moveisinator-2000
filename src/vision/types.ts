import type { FrontRegionInput } from "./regions"

/**
 * A visão propõe a estimativa principal. A pessoa pode editar cada campo e desfazer.
 * O motor em src/domain nunca importa este módulo.
 * Nenhuma chave de API fica neste arquivo.
 */

export interface GeminiFurnitureReading {
  isFurniture: boolean
  furnitureType: string
  /** Gavetas empilhadas em cada coluna. Não é a soma das colunas. */
  drawerCount: number | null
  /** 1 ou 2 quando a foto mostra. null se não deu para ver. */
  columnCount: number | null
  doorCount: number | null
  /** Números relativos, não centímetros. */
  proportions: { height: number; width: number; depth: number } | null
  /**
   * Chute do modelo, em centímetros. Sem âncora no formulário, cada eixo positivo
   * entra no formulário como estimativa do Gemini. Eixo ausente fica null.
   */
  estimatedCm: { height: number | null; width: number | null; depth: number | null } | null
  /** Objeto de escala visto na foto, se a leitura apontar um. */
  knownObject: {
    id: string
    name: string
    /** Medida real do objeto, em milímetros. */
    sizeMm: number
    /** Tamanho do objeto na mesma unidade das proporções do móvel. */
    proportion: number | null
  } | null
  /** 0 a 1. */
  confidence: number | null
  notes: string
  /** null quando a foto não mostra. */
  raisedFeet: "sim" | "nao" | null
  /** null quando a foto não mostra se o tampo sobra. */
  topOverhang: "sim" | "nao" | null
  /** null quando a foto não mostra moldura. */
  frame: "nenhuma" | "base" | "tampo" | "ambas" | null
  /** Faixas da fachada. A grade desenha; o formulário do gaveteiro ainda não lê isto. */
  regions: FrontRegionInput[]
}

export interface VisionRequest {
  imageBase64: string
  mediaType: string
  /** Chave digitada pela pessoa. Não gravar no repositório. */
  apiKey: string
}
