import type { FrontGrid } from "../vision/grid"

export function FrontGridView({ grid }: { grid: FrontGrid }) {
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
        móvel. A profundidade não entra aqui. Se o móvel for grande, a grade rola. O texto não encolhe.
      </p>
      <div className="front-grid-scroll" tabIndex={0} aria-describedby="grade-dica" aria-label="Grade da fachada">
        <table className="front-grid">
          <caption>{grid.caption}</caption>
          <tbody>
            {grid.cells.map((row) => (
              <tr key={row[0]?.address ?? "linha"}>
                {row.map((cell) => (
                  <td key={cell.address} className={cell.kind === "borda" ? "is-border" : "is-body"}>
                    <span className="cell-address">{cell.address}</span>
                    {cell.kind === "borda" ? <span className="cell-role">borda</span> : null}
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
