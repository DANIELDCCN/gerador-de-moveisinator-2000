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
  /** Chute direto do modelo, em centímetros. A junção não copia isso para o formulário. */
  estimatedCm: { height: number; width: number; depth: number } | null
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
}

export interface VisionRequest {
  imageBase64: string
  mediaType: string
  /** Chave digitada pela pessoa. Não gravar no repositório. */
  apiKey: string
}
