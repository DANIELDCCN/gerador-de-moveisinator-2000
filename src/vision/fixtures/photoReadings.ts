/**
 * Respostas simuladas do gemini-3.5-flash-lite. Não foram capturadas de uma chamada real.
 * O fio imita o que esse modelo faz com pensamento ligado: o JSON vai no rascunho
 * e a parte visível chega vazia, só com uma assinatura.
 */

const region = (range: string, type: string, extra: { fina?: boolean; passaDaBorda?: boolean } = {}) => ({
  range,
  type,
  fina: extra.fina ?? false,
  passaDaBorda: extra.passaDaBorda ?? false,
})

function thoughtBody(reading: unknown) {
  return {
    candidates: [
      {
        content: {
          parts: [
            {
              thought: true,
              text: `Vou descrever só o que a foto mostra.\n\`\`\`json\n${JSON.stringify(reading)}\n\`\`\``,
            },
            { text: "", thoughtSignature: "assinatura-simulada" },
          ],
        },
      },
    ],
  }
}

/** Cômoda branca, tampo de madeira mais largo, duas gavetas em cima e três largas, rodapé, sem pés. */
export const SIMULATED_COMODA4_READING = {
  isFurniture: true,
  furnitureType: "cômoda",
  drawerCount: 3,
  columnCount: 1,
  doorCount: 0,
  proportionHeight: 9,
  proportionWidth: 10,
  proportionDepth: 4,
  estimatedHeightCm: 85,
  estimatedWidthCm: 100,
  estimatedDepthCm: 45,
  knownObjectId: "",
  knownObjectName: "",
  knownObjectSizeCm: 0,
  knownObjectProportion: 0,
  confidence: 0.62,
  notes: "Cômoda branca com tampo de madeira mais largo, duas gavetas em cima, três largas embaixo e rodapé.",
  raisedFeet: 1,
  topOverhang: 2,
  frame: 1,
  regions: [
    region("B2:I2", "tampo", { passaDaBorda: true }),
    region("B3:E4", "gaveta"),
    region("F3:I4", "gaveta"),
    region("B5:I6", "gaveta"),
    region("B7:I8", "gaveta"),
    region("B9:I10", "gaveta"),
    region("B11:I11", "base"),
  ],
}

/** Gaveteiro branco, duas colunas de cinco gavetas iguais, rodapé baixo, sem pés. */
export const SIMULATED_GAVETEIRO_2X5_READING = {
  isFurniture: true,
  furnitureType: "gaveteiro",
  drawerCount: 5,
  columnCount: 2,
  doorCount: 0,
  proportionHeight: 12,
  proportionWidth: 8,
  proportionDepth: 4,
  estimatedHeightCm: 120,
  estimatedWidthCm: 80,
  estimatedDepthCm: 40,
  knownObjectId: "",
  knownObjectName: "",
  knownObjectSizeCm: 0,
  knownObjectProportion: 0,
  confidence: 0.7,
  notes: "Gaveteiro branco com duas colunas de cinco gavetas iguais e rodapé baixo.",
  raisedFeet: 1,
  topOverhang: 1,
  frame: 1,
  regions: [
    region("C2:E3", "gaveta"),
    region("F2:H3", "gaveta"),
    region("C4:E5", "gaveta"),
    region("F4:H5", "gaveta"),
    region("C6:E7", "gaveta"),
    region("F6:H7", "gaveta"),
    region("C8:E9", "gaveta"),
    region("F8:H9", "gaveta"),
    region("C10:E11", "gaveta"),
    region("F10:H11", "gaveta"),
    region("B12:I12", "base"),
  ],
}

export const SIMULATED_COMODA4_BODY = thoughtBody(SIMULATED_COMODA4_READING)
export const SIMULATED_GAVETEIRO_2X5_BODY = thoughtBody(SIMULATED_GAVETEIRO_2X5_READING)
