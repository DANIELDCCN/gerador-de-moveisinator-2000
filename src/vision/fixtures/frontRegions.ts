import type { FrontRegionInput } from "../regions"

/**
 * Organização da fachada nas fotos de Daniel.
 * As faixas não são milímetros medidos. A lateral de uma foto 3/4 não vira coluna.
 * Curva, entalhe e puxador ficam de fora.
 */
export interface PhotoFrontFixture {
  id: string
  title: string
  note: string
  regions: FrontRegionInput[]
}

const region = (
  range: string,
  type: string,
  extra: { fina?: boolean; passaDaBorda?: boolean } = {},
): FrontRegionInput => ({
  range,
  type,
  fina: extra.fina ?? false,
  passaDaBorda: extra.passaDaBorda ?? false,
})

/** Grade de apoio destes exemplos: 10 colunas (A–J) e 12 linhas. O corpo é B2:I11. */
export const FIXTURE_GRID = { widthMm: "400", heightMm: "500", cellCm: 5 as const }

export const PHOTO_FRONT_FIXTURES: readonly PhotoFrontFixture[] = [
  {
    id: "comoda-4-gavetas-rodape",
    title: "Cômoda de 4 gavetas com roda-pé",
    note: "Uma coluna, quatro gavetas, tampo que passa um pouco da lateral e base embaixo. A foto 3/4 não cria coluna para a lateral de madeira. A base liga o roda-pé no formulário, porque a grade não mostra pé.",
    regions: [
      region("B2:I2", "tampo", { passaDaBorda: true }),
      region("B3:I4", "gaveta"),
      region("B5:I6", "gaveta"),
      region("B7:I8", "gaveta"),
      region("B9:I10", "gaveta"),
      region("B11:I11", "base"),
    ],
  },
  {
    id: "comoda-madeira-2x3",
    title: "Cômoda de madeira, 2 colunas de 3",
    note: "Travessa sob o tampo, três montantes, seis gavetas e travessa fina embaixo. As duas travessas têm alturas separadas no formulário. A fina usa a célula como teto, não como medida. Os montantes das pontas e o do centro entram na frente. Não viram moldura.",
    regions: [
      region("B2:I2", "travessa"),
      region("B3:B10", "montante"),
      region("E3:E10", "montante"),
      region("I3:I10", "montante"),
      region("C3:D4", "gaveta"),
      region("F3:H4", "gaveta"),
      region("C5:D6", "gaveta"),
      region("F5:H6", "gaveta"),
      region("C7:D8", "gaveta"),
      region("F7:H8", "gaveta"),
      region("B11:I11", "travessa", { fina: true }),
      region("C12:D12", "pé"),
      region("F12:H12", "pé"),
    ],
  },
  {
    id: "comoda-3-largas-2-meias",
    title: "Três gavetas largas e duas meias",
    note: "Três faixas na largura toda e, embaixo, duas metades iguais. A base recuada fica como base. O formulário recebe essas faixas.",
    regions: [
      region("B2:I3", "gaveta"),
      region("B4:I5", "gaveta"),
      region("B6:I7", "gaveta"),
      region("B8:E10", "gaveta"),
      region("F8:I10", "gaveta"),
      region("B11:I11", "base"),
    ],
  },
  {
    id: "buffet-portas-nicho-rodizio",
    title: "Buffet com portas, nicho e rodízio",
    note: "Duas gavetas pequenas em cima, nicho no centro, duas portas, quatro gavetas no meio e rodízios embaixo. Não é um gaveteiro puro. A grade só desenha; o formulário de gaveteiro não ganha porta nem rodízio.",
    regions: [
      region("B2:C2", "gaveta"),
      region("D2:F2", "nicho"),
      region("G2:I2", "gaveta"),
      region("B3:C10", "porta"),
      region("G3:I10", "porta"),
      region("D3:F4", "gaveta"),
      region("D5:F6", "gaveta"),
      region("D7:F8", "gaveta"),
      region("D9:F10", "gaveta"),
      region("B11:C11", "rodízio"),
      region("D11:F11", "rodízio"),
      region("G11:I11", "rodízio"),
    ],
  },
  {
    id: "comoda-2-pequenas-3-largas",
    title: "Duas gavetas pequenas e três largas",
    note: "Duas gavetas em cima, lado a lado, e três na largura toda. O corpo desce até o chão: não há pé nem base.",
    regions: [
      region("B2:E3", "gaveta"),
      region("F2:I3", "gaveta"),
      region("B4:I6", "gaveta"),
      region("B7:I8", "gaveta"),
      region("B9:I11", "gaveta"),
    ],
  },
  {
    id: "comoda-2x3-pe-afunilado",
    title: "Cômoda 2×3 com pé afunilado",
    note: "Duas colunas de três gavetas e pés. O canto arredondado e o pé que afunila não viram célula nem peça do corte.",
    regions: [
      region("C2:E4", "gaveta"),
      region("F2:H4", "gaveta"),
      region("C5:E7", "gaveta"),
      region("F5:H7", "gaveta"),
      region("C8:E10", "gaveta"),
      region("F8:H10", "gaveta"),
      region("C11:D11", "pé"),
      region("F11:H11", "pé"),
    ],
  },
]
