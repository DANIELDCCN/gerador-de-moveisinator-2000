import type { FrontGrid } from "../vision/grid"
import { gridSlots, type PlacedFront } from "../vision/regions"

export function FrontGridView({ grid, placed }: { grid: FrontGrid; placed: PlacedFront }) {
  const rows = gridSlots(grid, placed)
  return (
    <div className="front-grid-block">
      <div className="front-grid-summary" aria-live="polite">
        {grid.summary.split(". ").map((part) => {
          const sentence = part.endsWith(".") ? part : `${part}.`
          return (
            <p key={sentence} className="front-grid-line">
              {sentence}
            </p>
          )
        })}
      </div>
      <p id="grade-dica" className="hint">
        Célula com a palavra borda e com hachura: borda externa. Célula branca só com o endereço em negrito: corpo do
        móvel. Uma faixa preenchida mostra o tipo em texto. A palavra fina marca o que não enche a célula. A frase
        passa da borda marca o que continua fora, sem criar célula nova. A profundidade não entra aqui. Se o móvel for
        grande, a grade rola. O texto não encolhe.
      </p>
      {placed.warnings.length > 0 ? (
        <div className="callout" role="status">
          <p>
            <span className="badge">Atenção</span> A grade não forçou região inválida nem sobreposta.
          </p>
          <ul>
            {placed.warnings.map((warning) => (
              <li key={`${warning.range}-${warning.text}`}>{warning.text}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="front-grid-scroll" tabIndex={0} aria-describedby="grade-dica" aria-label="Grade da fachada">
        <table className="front-grid">
          <caption>{grid.caption}</caption>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row[0]?.key ?? `linha-${index}`}>
                {row.map((slot) => (
                  <td
                    key={slot.key}
                    colSpan={slot.colspan}
                    rowSpan={slot.rowspan}
                    className={slotClass(slot)}
                  >
                    {slot.typeLabel ? <span className="cell-type">{slot.typeLabel}</span> : null}
                    <span className="cell-address">{slot.address}</span>
                    {slot.border ? <span className="cell-role">borda</span> : null}
                    {slot.fina ? <span className="cell-role">fina</span> : null}
                    {slot.passaDaBorda ? <span className="cell-role">passa da borda</span> : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function slotClass(slot: { border: boolean; typeLabel: string | null; fina: boolean }): string {
  if (slot.typeLabel) return slot.fina ? "is-region is-fina" : "is-region"
  return slot.border ? "is-border" : "is-body"
}
