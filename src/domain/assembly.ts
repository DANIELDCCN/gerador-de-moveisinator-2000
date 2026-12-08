import type { CarpentryConfig } from "../config/carpentry"
import { formatMm } from "./format"
import type { AssemblyStep, DerivedDimensions, GaveteiroInput } from "./types"

function drawerNames(count: number): string {
  if (count === 1) return "a gaveta"
  return `as ${count} gavetas`
}

export function buildSteps(
  input: GaveteiroInput,
  derived: DerivedDimensions,
  config: CarpentryConfig,
): AssemblyStep[] {
  const steps: AssemblyStep[] = []
  const slideName = config.slideTypes.find((type) => type.id === input.slideTypeId)?.label ?? "corrediça"

  steps.push({
    id: "check",
    title: "Conferir a lista antes de cortar",
    body: "Separe as peças pelo código da lista. Confira espessura, quantidade e o sentido de cada medida (altura × profundidade, por exemplo). Não corte se algum valor marcado para confirmação ainda não foi visto com um marceneiro.",
    pieces: ["Todas"],
    hardware: [],
  })

  steps.push({
    id: "edge",
    title: "Aplicar a fita de borda",
    body:
      input.columnCount === 2
        ? "Fite a borda da frente e o topo das laterais, a borda da frente da divisória, a borda da frente do tampo e da base, o contorno das frentes e o topo das laterais da gaveta. Traseiro, fundos e roda-pé ficam sem fita. Apare a sobra com cuidado para não cavar o MDF."
        : "Fite a borda da frente e o topo das laterais, a borda da frente do tampo e da base, o contorno das frentes e o topo das laterais da gaveta. Traseiro, fundos e roda-pé ficam sem fita. Apare a sobra com cuidado para não cavar o MDF.",
    pieces: input.columnCount === 2 ? ["L1", "L2", "DV", "TP", "BS", "Frentes", "Laterais de gaveta"] : ["L1", "L2", "TP", "BS", "Frentes", "Laterais de gaveta"],
    hardware: ["Fita de borda", "Ferro ou coladeira"],
  })

  if (derived.feetHeightMm > 0) {
    steps.push({
      id: "feet",
      title: "Fixar os quatro pés retos",
      body: `Cada pé mede ${formatMm(derived.feetHeightMm)} de altura e ${formatMm(derived.feetSectionMm)} × ${formatMm(derived.feetSectionMm)} de seção. É o equivalente reto de um pé curvo: sem entalhe, sem tupia e sem curva. Parafuse um em cada canto, por baixo da base. O corpo fica todo acima deles. Não há roda-pé.`,
      pieces: ["PE1", "PE2", "PE3", "PE4", "BS"],
      hardware: [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
    })
  }

  if (derived.plinthActive) {
    steps.push({
      id: "plinth",
      title: "Montar o roda-pé",
      body: `Monte um quadro com a frente, o fundo e os dois travessões. A face do roda-pé frontal fica recuada ${formatMm(config.plinthSetbackMm)} em relação à frente das laterais. A altura do quadro é ${formatMm(derived.plinthHeightMm)}. Cole e parafuse os quatro cantos. Esse quadro entra entre as laterais e sustenta a base.`,
      pieces: ["PF", "PT", "PL1", "PL2"],
      hardware: [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
    })
  }

  steps.push({
    id: "bottom",
    title: "Fixar a base nas laterais",
    body: derived.plinthActive
      ? `Apoie a base sobre o roda-pé, entre as laterais. A face de baixo da base fica a ${formatMm(derived.plinthHeightMm)} do piso. Parafuse pela face externa da lateral, no canto da base. Esquadreje antes de apertar tudo.`
      : derived.feetHeightMm > 0
        ? `Encaixe a base entre as laterais. A face de baixo dela fica a ${formatMm(derived.feetHeightMm)} do piso, que é o topo dos pés. Parafuse pela face externa da lateral. Esquadreje antes de apertar tudo.`
        : "Encaixe a base entre as laterais, rente ao piso da caixa. Parafuse pela face externa da lateral. Esquadreje antes de apertar tudo.",
    pieces: ["L1", "L2", "BS"],
    hardware:
      config.cornerFastener === "minifix"
        ? ["Minifix", "Cavilha", "Cola PVA"]
        : [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
  })

  if (derived.dividerSpans.length > 0) {
    const pieces = derived.dividerSpans.map((span) => span.id)
    steps.push({
      id: "divider",
      title: derived.mixedRows ? "Colocar a divisória das metades" : "Colocar a divisória",
      body: derived.mixedRows
        ? `A divisória fica só nas faixas de duas metades, no centro. ${derived.dividerSpans.map((span) => `${span.id} mede ${formatMm(span.heightMm)} de altura`).join(". ")}. Ela não atravessa a gaveta de largura toda. A peça é reta: sem entalhe e sem curva.`
        : `Apoie a divisória no centro da base, entre as laterais, antes de fechar o tampo. Ela mede ${formatMm(derived.openingHeightMm)} de altura por ${formatMm(derived.sideDepthMm)} de profundidade e separa as duas colunas, com ${input.drawerCount} gavetas de cada lado. A peça é reta: sem entalhe e sem curva. O tampo desce sobre a borda de cima; aí se esquadreja e se parafusa.`,
      pieces: [...pieces, "TP", "BS"],
      hardware: [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
    })
  }

  steps.push({
    id: "top",
    title: "Fixar o tampo",
    body: derived.topSitsOnCarcass
      ? `O tampo apoia em cima das laterais, não entre elas. Ele mede ${formatMm(derived.topWidthMm)} × ${formatMm(derived.topDepthMm)} e sobra ${formatMm(derived.topOverhangMm)} na frente e em cada lateral. O fundo do tampo alinha com o fundo do corpo. A face de cima é o topo do móvel.`
      : "O tampo entra entre as laterais, com a face de cima alinhada ao topo delas. A borda da frente fica alinhada à frente das laterais. Use o mesmo tipo de fixação da base.",
    pieces: ["L1", "L2", "TP"],
    hardware:
      config.cornerFastener === "minifix"
        ? ["Minifix", "Cavilha", "Cola PVA"]
        : [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
  })

  if (derived.hasBaseFrame || derived.hasTopFrame) {
    const where = derived.hasBaseFrame && derived.hasTopFrame ? "na base e no tampo" : derived.hasBaseFrame ? "na base" : "no tampo"
    const pieces = [
      ...(derived.hasBaseFrame ? ["MBF", "MBL1", "MBL2"] : []),
      ...(derived.hasTopFrame ? ["MTF", "MTL1", "MTL2"] : []),
    ]
    steps.push({
      id: "frame",
      title: `Pregar a moldura ${where}`,
      body: `A moldura é reta, de topo, sem entalhe. A face tem ${formatMm(derived.frameHeightMm)} e a espessura sai do corpo. A frontal cobre as pontas das laterais. ${derived.hasBaseFrame ? "A da base fica na parte de baixo do corpo, acima dos pés se houver." : ""} ${derived.hasTopFrame ? "A do tampo fica na face do corpo, logo abaixo do tampo." : ""}`,
      pieces,
      hardware: [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
    })
  }

  if (derived.topRailHeightMm > 0 || derived.bottomRailHeightMm > 0 || derived.edgeStileMm > 0 || derived.centerStileMm > 0) {
    const pieces = [
      ...(derived.topRailHeightMm > 0 ? ["TC"] : []),
      ...(derived.bottomRailHeightMm > 0 ? ["TB"] : []),
      ...(derived.edgeStileMm > 0 ? ["ME", "MD"] : []),
      ...(derived.centerStileMm > 0 ? ["MC"] : []),
    ]
    steps.push({
      id: "face-frame",
      title: "Pregar travessas e montantes na frente",
      body: `Estas peças ficam na face da frente. Não são moldura. A travessa de cima mede ${formatMm(derived.topRailHeightMm)} de altura e a de baixo mede ${formatMm(derived.bottomRailHeightMm)}. As duas não precisam ser iguais. Cada montante da ponta tem ${formatMm(derived.edgeStileMm)} de largura na face. O do centro tem ${formatMm(derived.centerStileMm)}. Se a divisória existe, o montante do centro vai na frente dela e não a substitui.`,
      pieces,
      hardware: [`Parafuso ${config.carcassScrewLabel}`, "Cola PVA"],
    })
  }

  steps.push({
    id: "back",
    title: "Fechar com o painel traseiro",
    body: `Com a caixa esquadrejada, pregue o painel traseiro por trás. Ele cobre as bordas traseiras e completa a profundidade externa de ${formatMm(input.depthMm)}. Use o parafuso curto para não atravessar a borda da lateral. Distribua os parafusos no perímetro.`,
    pieces: ["TR"],
    hardware: [`Parafuso ${config.backScrewLabel}`],
  })

  const heightLines = derived.slideCenterFromFloorMm
    .map((height, index) => `G${index + 1} (de cima): centro da corrediça a ${formatMm(height)} do piso`)
    .join(". ")
  const slideWhere =
    input.columnCount === 2
      ? `Marque o centro de cada ${slideName.toLowerCase()} na lateral e nas duas faces da divisória, na mesma altura em cada coluna`
      : `Marque o centro de cada ${slideName.toLowerCase()} nas duas laterais, na mesma altura`
  const slideMount =
    input.columnCount === 2
      ? "Na coluna da esquerda, um lado vai na lateral e o outro na divisória. Na coluna da direita, o mesmo, do outro lado da divisória."
      : "A corrediça é parafusada na face interna da lateral."

  steps.push({
    id: "slide-marks",
    title: input.columnCount === 2 ? "Marcar e fixar as corrediças nas laterais e na divisória" : "Marcar e fixar as corrediças nas laterais",
    body: `O vão interno tem ${formatMm(derived.openingHeightMm)} de altura para ${input.drawerCount} frentes por coluna, de ${formatMm(derived.frontHeightMm)}, com folga de ${formatMm(input.drawerGapMm)}. ${input.columnCount === 2 ? `São ${derived.totalDrawerCount} gavetas no total, ${input.drawerCount} em cada coluna. ` : ""}A caixa tem ${formatMm(derived.boxHeightMm)} de altura e fica centrada atrás da frente. ${slideWhere}: ${heightLines}. ${slideMount} A folga de ${formatMm(input.slideClearancePerSideMm)} por lado já foi descontada na largura da gaveta.`,
    pieces: input.columnCount === 2 ? ["L1", "L2", "DV"] : ["L1", "L2"],
    hardware: [`${derived.totalDrawerCount} pares de corrediça de ${formatMm(derived.slideLengthMm)}`],
  })

  steps.push({
    id: "boxes",
    title: `Montar ${drawerNames(derived.totalDrawerCount)}`,
    body: `Cada caixa tem duas laterais de ${formatMm(derived.boxDepthMm)}, uma frente e uma contrafrente de ${formatMm(derived.boxInnerWidthMm)} de largura, todas com ${formatMm(derived.boxHeightMm)} de altura. A frente e a contrafrente entram entre as laterais. Cole e parafuse pelos cantos, pelo lado de fora da lateral.`,
    pieces: ["Laterais de gaveta", "Frentes da caixa", "Contrafrentes"],
    hardware: [`Parafuso ${config.drawerScrewLabel}`, "Cola PVA"],
  })

  steps.push({
    id: "bottoms",
    title: "Fixar os fundos",
    body: `O fundo mede ${formatMm(derived.boxInnerWidthMm)} × ${formatMm(derived.boxInnerDepthMm)} e fica solto por dentro, no fundo da caixa. Parafuse pelo interior, sem fita de borda.`,
    pieces: ["Fundos de gaveta"],
    hardware: [`Parafuso ${config.drawerScrewLabel}`],
  })

  steps.push({
    id: "slide-drawers",
    title: "Parafusar a outra metade da corrediça",
    body: "Com a caixa ainda sem a frente decorativa, fixe a corrediça na lateral da gaveta, alinhada ao centro da altura. Use os parafusos que vieram no par.",
    pieces: ["Laterais de gaveta"],
    hardware: ["Parafusos inclusos na corrediça"],
  })

  steps.push({
    id: "fronts",
    title: "Regular as frentes",
    body: `Encaixe as gavetas. A frente decorativa é embutida: ${formatMm(derived.frontWidthMm)} × ${formatMm(derived.frontHeightMm)}, com ${formatMm(input.drawerGapMm)} de folga nas bordas e entre gavetas. Prenda por dentro, com a gaveta na caixa, e só aperte depois de igualar as folgas. F1 é a gaveta de cima.`,
    pieces: ["F1 a F" + String(derived.totalDrawerCount)],
    hardware: [`Parafuso ${config.drawerScrewLabel}`],
  })

  const handlesPerDrawer = derived.frontWidthMm >= config.doubleHandleWidthMm ? 2 : 1
  steps.push({
    id: "handles",
    title: "Colocar os puxadores",
    body:
      handlesPerDrawer === 1
        ? "Um puxador no centro de cada frente. A arruela fica por dentro. Meça as duas laterais a partir das bordas para o furo não sair torto."
        : "Dois puxadores por frente, simétricos. A arruela fica por dentro.",
    pieces: ["Frentes"],
    hardware: ["Puxadores", "Arruelas", `Parafuso ${config.handleScrewLabel}`],
  })

  steps.push({
    id: "finish",
    title: "Provar o movimento",
    body: `Abra e feche cada gaveta. Atrás da caixa devem sobrar cerca de ${formatMm(derived.rearClearanceMm)} até o painel traseiro. Se uma frente raspar, solte os parafusos de dentro e desloque só a frente. Confira o esquadro da caixa antes de encostar o móvel na parede.`,
    pieces: [],
    hardware: [],
  })

  return steps
}
