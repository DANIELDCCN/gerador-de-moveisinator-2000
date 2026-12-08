import type { CSSProperties } from "react"
import { formatMm, formatNumber } from "../domain/format"
import { frontLeftMm } from "../domain/rows"
import type { FurnitureProject } from "../domain/types"

interface Props {
  project: FurnitureProject
}

export function Schematic({ project }: Props) {
  const { input, derived } = project
  const height = input.heightMm
  const width = input.widthMm
  const depth = input.depthMm
  const gap = input.drawerGapMm
  const outerWidth = Math.max(width, derived.topWidthMm)
  const outerDepth = Math.max(depth, derived.topDepthMm)
  const labelSize = Math.max(48, Math.round(Math.max(outerWidth, outerDepth, height) / 18))
  const padTop = labelSize + 28
  const padBottom = labelSize * (derived.topSitsOnCarcass ? 3.4 : 2.2) + 36
  const padX = labelSize * 4.2
  const bodyShift = (outerWidth - width) / 2
  const frontStick = derived.topSitsOnCarcass ? derived.topOverhangMm : 0
  const drawStyle = { "--draw-size": `${labelSize}px` } as CSSProperties

  const fronts: Array<{
    column: 0 | 1
    bottom: number
    width: number
    label: string
    columnLabel: string
    kind: "cheia" | "meia"
  }> = derived.facade.map((face) => ({
    column: face.column,
    bottom: face.bottomMm,
    width: face.frontWidthMm,
    label: face.label,
    columnLabel: face.columnLabel,
    kind: face.kind,
  }))

  const columnSentence = derived.mixedRows
    ? describeMixed(derived.drawerRows, derived.totalDrawerCount)
    : input.columnCount === 1
      ? `${input.drawerCount} frentes em 1 coluna`
      : `${derived.totalDrawerCount} frentes em 2 colunas, ${input.drawerCount} por coluna, com divisória no centro`
  const styleSentence = [
    derived.feetHeightMm > 0 ? `${formatMm(derived.feetHeightMm)} de pés retos` : "",
    derived.topSitsOnCarcass ? `tampo com sobra de ${formatMm(derived.topOverhangMm)}` : "",
    derived.frameHeightMm > 0 ? "moldura reta" : "",
  ]
    .filter(Boolean)
    .join(", ")
  const frontLabel = `Fachada do gaveteiro, ${formatMm(width)} por ${formatMm(height)}. ${columnSentence}, embutidas com folga de ${formatMm(gap)}.${styleSentence ? ` ${styleSentence}.` : ""}`
  const sideLabel = `Corte lateral. Profundidade externa ${formatMm(depth)}, gaveta com ${formatMm(derived.boxDepthMm)} e folga atrás de ${formatMm(derived.rearClearanceMm)}.${input.columnCount === 2 ? " As duas colunas têm a mesma profundidade." : ""}${derived.topSitsOnCarcass ? ` O tampo sobra ${formatMm(derived.topOverhangMm)} na frente.` : ""}`

  return (
    <div className="schematic">
      <figure>
        <svg
          viewBox={`0 0 ${outerWidth + padX * 2} ${padTop + height + padBottom}`}
          role="img"
          aria-label={frontLabel}
          style={drawStyle}
        >
          <FurnitureFront project={project} padTop={padTop} padX={padX} shift={bodyShift} fronts={fronts} />
          <DrawingFrame width={width} height={height} x={padX + bodyShift} y={padTop} stroke={Math.max(8, labelSize / 8)} />
          <Dimension
            x1={padX + bodyShift}
            y1={padTop + height + labelSize * 1.35}
            x2={padX + bodyShift + width}
            y2={padTop + height + labelSize * 1.35}
            label={formatMm(width)}
            labelSize={labelSize}
          />
          {derived.topSitsOnCarcass ? (
            <Dimension
              x1={padX + (outerWidth - derived.topWidthMm) / 2}
              y1={padTop + height + labelSize * 2.55}
              x2={padX + (outerWidth - derived.topWidthMm) / 2 + derived.topWidthMm}
              y2={padTop + height + labelSize * 2.55}
              label={`tampo ${formatMm(derived.topWidthMm)}`}
              labelSize={labelSize}
            />
          ) : null}
          <Dimension
            x1={padX - labelSize}
            y1={padTop + height}
            x2={padX - labelSize}
            y2={padTop}
            label={formatMm(height)}
            labelSize={labelSize}
            vertical
          />
        </svg>
        <figcaption>
          {derived.mixedRows
            ? "Fachada. Largura toda é uma gaveta. Metade esquerda e metade direita dividem a faixa. A faixa com X é a divisória, só na altura das metades."
            : input.columnCount === 2
              ? "Fachada. Texto coluna 1 e coluna 2 marca cada lado. A faixa com X no centro é a divisória. A cota é a medida de fora."
              : "Fachada. A medida de fora está nas cotas; a tabela lista cada peça."}
        </figcaption>
      </figure>
      <figure>
        <svg
          viewBox={`0 0 ${outerDepth + padX * 2} ${padTop + height + padBottom}`}
          role="img"
          aria-label={sideLabel}
          style={drawStyle}
        >
          <FurnitureSide project={project} padTop={padTop} padX={padX} frontStick={frontStick} labelSize={labelSize} />
          <DrawingFrame width={depth} height={height} x={padX + frontStick} y={padTop} stroke={Math.max(8, labelSize / 8)} />
          <Dimension
            x1={padX + frontStick}
            y1={padTop + height + labelSize * 1.35}
            x2={padX + frontStick + depth}
            y2={padTop + height + labelSize * 1.35}
            label={formatMm(depth)}
            labelSize={labelSize}
          />
          {derived.topSitsOnCarcass ? (
            <Dimension
              x1={padX}
              y1={padTop + height + labelSize * 2.55}
              x2={padX + derived.topDepthMm}
              y2={padTop + height + labelSize * 2.55}
              label={`tampo ${formatMm(derived.topDepthMm)}`}
              labelSize={labelSize}
            />
          ) : null}
        </svg>
        <figcaption>
          Corte lateral. Frente à esquerda, painel traseiro à direita. Todas as gavetas têm a mesma profundidade.
          {input.columnCount === 2 ? " O corte passa por uma coluna; a outra é igual." : ""}
        </figcaption>
      </figure>
      <dl className="measures">
        <Measure term="Vão interno" value={`${formatMm(derived.innerWidthMm)} × ${formatMm(derived.openingHeightMm)} × ${formatMm(derived.openingDepthMm)}`} />
        <Measure
          term="Colunas"
          value={
            derived.mixedRows
              ? `Faixas mistas. Divisória ${derived.dividerSpans.map((span) => formatMm(span.heightMm)).join(" e ")} de altura`
              : input.columnCount === 1
                ? "1 coluna, sem divisória"
                : `2 colunas, divisória ${formatMm(derived.openingHeightMm)} × ${formatMm(derived.sideDepthMm)}`
          }
        />
        <Measure
          term={derived.mixedRows ? "Frentes" : "Frente de cada gaveta"}
          value={
            derived.mixedRows
              ? `Largura toda ${formatMm(derived.fullFrontWidthMm)} × ${formatMm(derived.frontHeightMm)}. Metade ${formatMm(derived.halfFrontWidthMm)} × ${formatMm(derived.frontHeightMm)}`
              : `${formatMm(derived.frontWidthMm)} × ${formatMm(derived.frontHeightMm)}`
          }
        />
        <Measure
          term="Caixa da gaveta"
          value={
            derived.mixedRows
              ? `Largura toda ${formatMm(derived.facade.find((face) => face.kind === "cheia")?.boxOuterWidthMm ?? derived.boxOuterWidthMm)} × ${formatMm(derived.boxHeightMm)} × ${formatMm(derived.boxDepthMm)}. Metade ${formatMm(derived.facade.find((face) => face.kind === "meia")?.boxOuterWidthMm ?? derived.halfBoxOuterWidthMm)} × ${formatMm(derived.boxHeightMm)} × ${formatMm(derived.boxDepthMm)}`
              : `${formatMm(derived.boxOuterWidthMm)} × ${formatMm(derived.boxHeightMm)} × ${formatMm(derived.boxDepthMm)}`
          }
        />
        <Measure
          term="Travessas"
          value={
            derived.topRailHeightMm > 0 || derived.bottomRailHeightMm > 0
              ? `Cima ${formatMm(derived.topRailHeightMm)}. Baixo ${formatMm(derived.bottomRailHeightMm)}. Alturas separadas. Não é moldura.`
              : "Sem travessa."
          }
        />
        <Measure
          term="Montantes"
          value={
            derived.edgeStileMm > 0 || derived.centerStileMm > 0
              ? `Ponta ${formatMm(derived.edgeStileMm)} cada. Centro ${formatMm(derived.centerStileMm)}. Não é moldura.`
              : "Sem montante na frente."
          }
        />
        <Measure term="Folga atrás" value={formatMm(derived.rearClearanceMm)} />
        <Measure
          term="Pés"
          value={
            derived.feetHeightMm > 0
              ? `4 pés retos, ${formatMm(derived.feetHeightMm)} de altura, seção ${formatMm(derived.feetSectionMm)}`
              : "Sem pés. O corpo desce até o piso ou até o roda-pé."
          }
        />
        <Measure
          term="Tampo"
          value={
            derived.topSitsOnCarcass
              ? `${formatMm(derived.topWidthMm)} × ${formatMm(derived.topDepthMm)}, sobra ${formatMm(derived.topOverhangMm)}`
              : "Entre as laterais, sem sobra"
          }
        />
        <Measure
          term="Moldura"
          value={
            derived.frameHeightMm > 0
              ? `${derived.hasBaseFrame && derived.hasTopFrame ? "Base e tampo" : derived.hasBaseFrame ? "Base" : "Tampo"}, face ${formatMm(derived.frameHeightMm)}`
              : "Sem moldura"
          }
        />
      </dl>
      <h3>
        Centro da corrediça, a partir do piso
        {input.columnCount === 2 ? ". A mesma altura vale nas duas colunas" : ""}
      </h3>
      <ol className="heights">
        {derived.slideCenterFromFloorMm.map((center, index) => (
          <li key={center}>
            Gaveta {index + 1} de cima: <strong>{formatNumber(center)} mm</strong>
          </li>
        ))}
      </ol>
    </div>
  )
}

function describeMixed(rows: FurnitureProject["derived"]["drawerRows"], total: number): string {
  const full = rows.filter((row) => row === "cheia").length
  const half = rows.filter((row) => row === "meia").length
  return `${total} frentes em ${rows.length} faixas: ${full} na largura toda e ${half} com duas metades`
}

function Measure({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function DrawingFrame({ width, height, x, y, stroke }: { width: number; height: number; x: number; y: number; stroke: number }) {
  return <rect x={x} y={y} width={width} height={height} className="draw-outer" fill="none" stroke="#161616" strokeWidth={stroke} />
}

function FaceRails({
  project,
  x,
  y,
  thickness,
}: {
  project: FurnitureProject
  x: number
  y: (fromFloor: number, size?: number) => number
  thickness: number
}) {
  const { input, derived } = project
  const openingBottom = derived.feetHeightMm + derived.plinthHeightMm + thickness
  const zoneBottom = openingBottom + derived.bottomRailHeightMm
  const railLabel = (text: string, px: number, py: number, size: number) => (
    <text x={px} y={py} textAnchor="middle" dominantBaseline="middle" className="draw-face" fontSize={size}>
      {text}
    </text>
  )
  return (
    <g>
      {derived.bottomRailHeightMm > 0 ? (
        <g>
          <rect
            x={x + thickness}
            y={y(openingBottom, derived.bottomRailHeightMm)}
            width={derived.innerWidthMm}
            height={derived.bottomRailHeightMm}
            fill="url(#front-horiz)"
          />
          {railLabel(
            "travessa de baixo",
            x + thickness + derived.innerWidthMm / 2,
            y(openingBottom, derived.bottomRailHeightMm / 2),
            Math.min(derived.bottomRailHeightMm * 0.55, 28),
          )}
        </g>
      ) : null}
      {derived.topRailHeightMm > 0 ? (
        <g>
          <rect
            x={x + thickness}
            y={y(openingBottom + derived.openingHeightMm - derived.topRailHeightMm, derived.topRailHeightMm)}
            width={derived.innerWidthMm}
            height={derived.topRailHeightMm}
            fill="url(#front-horiz)"
          />
          {railLabel(
            "travessa de cima",
            x + thickness + derived.innerWidthMm / 2,
            y(openingBottom + derived.openingHeightMm - derived.topRailHeightMm, derived.topRailHeightMm / 2),
            Math.min(derived.topRailHeightMm * 0.45, 28),
          )}
        </g>
      ) : null}
      {derived.edgeStileMm > 0 ? (
        <g>
          <rect x={x} y={y(zoneBottom, derived.drawerZoneHeightMm)} width={derived.edgeStileMm} height={derived.drawerZoneHeightMm} fill="url(#front-vert)" />
          <rect
            x={x + input.widthMm - derived.edgeStileMm}
            y={y(zoneBottom, derived.drawerZoneHeightMm)}
            width={derived.edgeStileMm}
            height={derived.drawerZoneHeightMm}
            fill="url(#front-vert)"
          />
          <text
            x={x + derived.edgeStileMm / 2}
            y={y(zoneBottom, derived.drawerZoneHeightMm / 2)}
            textAnchor="middle"
            dominantBaseline="middle"
            className="draw-face"
            fontSize={Math.min(derived.drawerZoneHeightMm * 0.06, derived.edgeStileMm * 0.28)}
            transform={`rotate(-90 ${x + derived.edgeStileMm / 2} ${y(zoneBottom, derived.drawerZoneHeightMm / 2)})`}
          >
            montante
          </text>
        </g>
      ) : null}
      {derived.centerStileMm > 0 ? (
        <g>
          <rect
            x={x + thickness + derived.halfColumnInnerWidthMm + thickness / 2 - derived.centerStileMm / 2}
            y={y(zoneBottom, derived.drawerZoneHeightMm)}
            width={derived.centerStileMm}
            height={derived.drawerZoneHeightMm}
            fill="url(#front-vert)"
          />
          <text
            x={x + thickness + derived.halfColumnInnerWidthMm + thickness / 2}
            y={y(zoneBottom, derived.drawerZoneHeightMm / 2)}
            textAnchor="middle"
            dominantBaseline="middle"
            className="draw-face"
            fontSize={Math.min(derived.drawerZoneHeightMm * 0.08, derived.centerStileMm * 0.45)}
            transform={`rotate(-90 ${x + thickness + derived.halfColumnInnerWidthMm + thickness / 2} ${y(zoneBottom, derived.drawerZoneHeightMm / 2)})`}
          >
            montante do centro
          </text>
        </g>
      ) : null}
    </g>
  )
}

function FurnitureFront({
  project,
  padTop,
  padX,
  shift,
  fronts,
}: {
  project: FurnitureProject
  padTop: number
  padX: number
  shift: number
  fronts: Array<{ column: 0 | 1; bottom: number; width: number; label: string; columnLabel: string; kind: "cheia" | "meia" }>
}) {
  const { input, derived } = project
  const y = (fromFloor: number, size = 0) => padTop + input.heightMm - fromFloor - size
  const thickness = input.thicknessMm
  const x = padX + shift
  const sideTop = derived.feetHeightMm + derived.sideHeightMm
  return (
    <g>
      <HatchDefs prefix="front" />
      {derived.topSitsOnCarcass ? (
        <g>
          <rect
            x={padX + (Math.max(input.widthMm, derived.topWidthMm) - derived.topWidthMm) / 2}
            y={y(input.heightMm)}
            width={derived.topWidthMm}
            height={thickness}
            fill="url(#front-horiz)"
          />
          <text x={x - 8} y={y(input.heightMm) + thickness / 2} textAnchor="end" dominantBaseline="middle" className="draw-label">
            tampo
          </text>
        </g>
      ) : (
        <rect x={x + thickness} y={y(input.heightMm)} width={derived.innerWidthMm} height={thickness} fill="url(#front-horiz)" />
      )}
      <rect x={x} y={y(sideTop)} width={thickness} height={derived.sideHeightMm} fill="url(#front-vert)" />
      <rect
        x={x + input.widthMm - thickness}
        y={y(sideTop)}
        width={thickness}
        height={derived.sideHeightMm}
        fill="url(#front-vert)"
      />
      <rect
        x={x + thickness}
        y={y(derived.feetHeightMm + derived.plinthHeightMm + thickness)}
        width={derived.innerWidthMm}
        height={thickness}
        fill="url(#front-horiz)"
      />
      {derived.feetHeightMm > 0 ? (
        <g>
          <rect x={x} y={y(derived.feetHeightMm)} width={derived.feetSectionMm} height={derived.feetHeightMm} fill="url(#front-grid)" />
          <rect
            x={x + input.widthMm - derived.feetSectionMm}
            y={y(derived.feetHeightMm)}
            width={derived.feetSectionMm}
            height={derived.feetHeightMm}
            fill="url(#front-grid)"
          />
          <text x={x - 8} y={y(derived.feetHeightMm / 2)} textAnchor="end" dominantBaseline="middle" className="draw-label">
            pé
          </text>
        </g>
      ) : null}
      {derived.hasBaseFrame ? (
        <g>
          <rect
            x={x - thickness}
            y={y(derived.feetHeightMm + derived.frameHeightMm)}
            width={input.widthMm + 2 * thickness}
            height={derived.frameHeightMm}
            fill="none"
            stroke="#161616"
            strokeWidth={4}
          />
          <text
            x={x + input.widthMm + thickness + 12}
            y={y(derived.feetHeightMm + derived.frameHeightMm / 2)}
            textAnchor="start"
            dominantBaseline="middle"
            className="draw-label"
          >
            moldura
          </text>
        </g>
      ) : null}
      {derived.hasTopFrame ? (
        <g>
          <rect
            x={x - thickness}
            y={y(sideTop, derived.frameHeightMm)}
            width={input.widthMm + 2 * thickness}
            height={derived.frameHeightMm}
            fill="none"
            stroke="#161616"
            strokeWidth={4}
            strokeDasharray="10 6"
          />
          <text x={x - thickness - 8} y={y(sideTop, derived.frameHeightMm / 2)} textAnchor="end" dominantBaseline="middle" className="draw-label">
            moldura
          </text>
        </g>
      ) : null}
      <FaceRails project={project} x={x} y={y} thickness={thickness} />
      {derived.plinthHeightMm > 0 ? (
        <rect
          x={x + thickness}
          y={y(derived.feetHeightMm + derived.plinthHeightMm)}
          width={derived.innerWidthMm}
          height={derived.plinthHeightMm}
          fill="url(#front-dots)"
        />
      ) : null}
      {derived.dividerSpans.map((span) => (
        <g key={span.id}>
          <rect
            x={x + thickness + derived.halfColumnInnerWidthMm}
            y={y(span.bottomMm, span.heightMm)}
            width={thickness}
            height={span.heightMm}
            fill="url(#front-cross)"
          />
          <text
            x={x + thickness + derived.halfColumnInnerWidthMm + thickness / 2}
            y={y(span.bottomMm, span.heightMm / 2)}
            textAnchor="middle"
            dominantBaseline="middle"
            className={derived.mixedRows ? "draw-face" : "draw-label"}
            fontSize={derived.mixedRows ? Math.min(span.heightMm * 0.16, 28) : undefined}
            transform={
              derived.mixedRows
                ? `rotate(-90 ${x + thickness + derived.halfColumnInnerWidthMm + thickness / 2} ${y(span.bottomMm, span.heightMm / 2)})`
                : undefined
            }
          >
            divisória
          </text>
        </g>
      ))}
      {fronts.map((front) => {
        const left = x + frontLeftMm(input, derived, front)
        const center = left + front.width / 2
        const top = y(front.bottom, derived.frontHeightMm)
        return (
          <g key={`${front.columnLabel}-${front.label}`}>
            <rect
              x={left}
              y={top}
              width={front.width}
              height={derived.frontHeightMm}
              fill="url(#front-diag)"
            />
            <text
              x={center}
              y={top + derived.frontHeightMm / 2}
              textAnchor="middle"
              className={derived.mixedRows && front.kind === "meia" ? "draw-face" : "draw-label"}
              fontSize={
                derived.mixedRows && front.kind === "meia"
                  ? Math.min(derived.frontHeightMm * 0.2, front.width * 0.09)
                  : undefined
              }
            >
              {front.kind === "cheia" ? (
                <tspan dominantBaseline="middle">{front.label}</tspan>
              ) : (
                <>
                  <tspan x={center} dy="-0.55em">
                    {derived.mixedRows ? front.columnLabel : `coluna ${front.column + 1}`}
                  </tspan>
                  <tspan x={center} dy="1.15em">{front.label}</tspan>
                </>
              )}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function FurnitureSide({
  project,
  padTop,
  padX,
  frontStick,
  labelSize,
}: {
  project: FurnitureProject
  padTop: number
  padX: number
  frontStick: number
  labelSize: number
}) {
  const { input, derived } = project
  const y = (fromFloor: number, size = 0) => padTop + input.heightMm - fromFloor - size
  const boxHeight = derived.boxHeightMm
  const x = padX + frontStick
  const sideTop = derived.feetHeightMm + derived.sideHeightMm
  return (
    <g>
      <HatchDefs prefix="side" />
      {derived.topSitsOnCarcass ? (
        <rect x={padX} y={y(input.heightMm)} width={derived.topDepthMm} height={input.thicknessMm} fill="url(#side-horiz)" />
      ) : (
        <rect x={x} y={y(input.heightMm)} width={derived.sideDepthMm} height={input.thicknessMm} fill="url(#side-horiz)" />
      )}
      <rect
        x={x + derived.sideDepthMm}
        y={y(derived.feetHeightMm + derived.plinthHeightMm, derived.backHeightMm)}
        width={input.backThicknessMm}
        height={derived.backHeightMm}
        fill="url(#side-dots)"
      />
      <rect
        x={x}
        y={y(derived.feetHeightMm + derived.plinthHeightMm + input.thicknessMm)}
        width={derived.sideDepthMm}
        height={input.thicknessMm}
        fill="url(#side-horiz)"
      />
      {derived.feetHeightMm > 0 ? (
        <g>
          <rect x={x} y={y(derived.feetHeightMm)} width={derived.feetSectionMm} height={derived.feetHeightMm} fill="url(#side-grid)" />
          <text x={x - labelSize * 0.15} y={y(derived.feetHeightMm / 2)} textAnchor="end" dominantBaseline="middle" className="draw-label">
            pé
          </text>
        </g>
      ) : null}
      {derived.hasBaseFrame ? (
        <rect
          x={x - input.thicknessMm}
          y={y(derived.feetHeightMm + derived.frameHeightMm)}
          width={input.thicknessMm}
          height={derived.frameHeightMm}
          fill="none"
          stroke="#161616"
          strokeWidth={4}
        />
      ) : null}
      {derived.hasTopFrame ? (
        <rect
          x={x - input.thicknessMm}
          y={y(sideTop, derived.frameHeightMm)}
          width={input.thicknessMm}
          height={derived.frameHeightMm}
          fill="none"
          stroke="#161616"
          strokeWidth={4}
          strokeDasharray="10 6"
        />
      ) : null}
      {derived.slideCenterFromFloorMm.map((center, index) => {
        const boxBottom = center - boxHeight / 2
        const frontBottom = boxBottom - (derived.frontHeightMm - boxHeight) / 2
        return (
          <g key={center}>
            <rect
              x={x}
              y={y(frontBottom, derived.frontHeightMm)}
              width={input.thicknessMm}
              height={derived.frontHeightMm}
              fill="url(#side-diag)"
            />
            <rect
              x={x + input.thicknessMm}
              y={y(boxBottom, boxHeight)}
              width={derived.boxDepthMm}
              height={boxHeight}
              fill="none"
              className="draw-box"
            />
            <text
              x={x + input.thicknessMm + 12}
              y={y(boxBottom, boxHeight) + boxHeight / 2}
              dominantBaseline="middle"
              className="draw-label draw-label-start"
            >
              {index + 1}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function HatchDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <pattern id={`${prefix}-diag`} patternUnits="userSpaceOnUse" width="14" height="14">
        <rect width="14" height="14" fill="#fbf7ef" />
        <path d="M-2,14 L14,-2 M-2,7 L7,-2 M7,14 L16,5" stroke="#161616" strokeWidth="1.4" />
      </pattern>
      <pattern id={`${prefix}-horiz`} patternUnits="userSpaceOnUse" width="12" height="12">
        <rect width="12" height="12" fill="#fbf7ef" />
        <path d="M0,6 H12" stroke="#161616" strokeWidth="1.4" />
      </pattern>
      <pattern id={`${prefix}-vert`} patternUnits="userSpaceOnUse" width="12" height="12">
        <rect width="12" height="12" fill="#fbf7ef" />
        <path d="M6,0 V12" stroke="#161616" strokeWidth="1.4" />
      </pattern>
      <pattern id={`${prefix}-dots`} patternUnits="userSpaceOnUse" width="14" height="14">
        <rect width="14" height="14" fill="#fbf7ef" />
        <circle cx="4" cy="4" r="1.5" fill="#161616" />
      </pattern>
      <pattern id={`${prefix}-cross`} patternUnits="userSpaceOnUse" width="14" height="14">
        <rect width="14" height="14" fill="#fbf7ef" />
        <path d="M0,0 L14,14 M14,0 L0,14" stroke="#161616" strokeWidth="1.4" />
      </pattern>
      <pattern id={`${prefix}-grid`} patternUnits="userSpaceOnUse" width="16" height="16">
        <rect width="16" height="16" fill="#fbf7ef" />
        <path d="M8,0 V16 M0,8 H16" stroke="#161616" strokeWidth="1.4" />
      </pattern>
    </defs>
  )
}

function Dimension({
  x1,
  y1,
  x2,
  y2,
  label,
  labelSize,
  vertical = false,
}: {
  x1: number
  y1: number
  x2: number
  y2: number
  label: string
  labelSize: number
  vertical?: boolean
}) {
  const midX = (x1 + x2) / 2
  const midY = (y1 + y2) / 2
  const gap = labelSize * 0.55
  const textX = vertical ? midX - gap : midX
  const textY = vertical ? midY : midY - gap
  return (
    <g className="draw-dim">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <text x={textX} y={textY} textAnchor="middle" transform={vertical ? `rotate(-90 ${textX} ${textY})` : undefined}>
        {label}
      </text>
    </g>
  )
}
