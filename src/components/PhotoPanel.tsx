import { useEffect, useMemo, useRef, useState } from "react"
import { photoEstimateEntries } from "../config/photoEstimates"
import type { FormState } from "../form/parse"
import { FrontGridView } from "./FrontGrid"
import { readGeminiKey, writeGeminiKey } from "../vision/keyStorage"
import { buildFrontGrid, CELL_OPTIONS, DEFAULT_CELL_CM, type CellCm } from "../vision/grid"
import { placeFrontRegions, type FrontRegionInput } from "../vision/regions"
import {
  dimensionPhotoNotes,
  knownFromForm,
  photoUndoSnapshot,
  scaleSourceSummary,
  type MergeResult,
  type PhotoChange,
  type PhotoField,
  type PhotoUndoSnapshot,
} from "../vision/merge"
import { applyPhotoReading } from "../vision/translate"
import { VisionError } from "../vision/messages"
import { GEMINI_MODEL, readFurniturePhoto } from "../vision/reading"

interface Props {
  form: FormState
  photoFields: readonly PhotoField[]
  resetSignal: number
  onApply: (patch: Partial<FormState>, notes: Partial<Record<"heightMm" | "widthMm" | "depthMm", string>>) => void
  onUndo: (patch: Partial<FormState>, photoFields: readonly PhotoField[]) => void
}

export function PhotoPanel({ form, photoFields, resetSignal, onApply, onUndo }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const previewRef = useRef<string | null>(null)
  const [apiKey, setApiKey] = useState("")
  const [report, setReport] = useState<MergeResult | null>(null)
  const [undo, setUndo] = useState<PhotoUndoSnapshot | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [rawResponse, setRawResponse] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [cellCm, setCellCm] = useState<CellCm>(DEFAULT_CELL_CM)
  const [regions, setRegions] = useState<FrontRegionInput[]>([])
  const grid = useMemo(() => buildFrontGrid(form.widthMm, form.heightMm, cellCm), [form.widthMm, form.heightMm, cellCm])
  const placed = useMemo(() => (grid.ok ? placeFrontRegions(grid.grid, regions) : null), [grid, regions])

  useEffect(() => {
    setApiKey(readGeminiKey())
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  useEffect(() => {
    setReport(null)
    setUndo(null)
    setRegions([])
  }, [resetSignal])

  function choose(next: File | null) {
    setMessage(null)
    setFile(next)
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    const url = next ? URL.createObjectURL(next) : null
    previewRef.current = url
    setPreview(url)
  }

  function changeKey(value: string) {
    setApiKey(value)
    writeGeminiKey(value)
  }

  function removeKey() {
    setApiKey("")
    writeGeminiKey("")
    setMessage("Chave removida deste navegador.")
  }

  async function estimate() {
    if (!file) return
    if (!apiKey.trim()) {
      setMessage("Informe sua chave do Gemini para ler a foto.")
      return
    }
    setReading(true)
    setMessage(null)
    setRawResponse(null)
    try {
      const imageBase64 = await fileToBase64(file)
      const result = await readFurniturePhoto({
        imageBase64,
        mediaType: file.type || "image/jpeg",
        apiKey,
      })
      const merged = applyPhotoReading(knownFromForm(form), result, grid.ok ? grid.grid : null, form)
      setReport(merged)
      setRegions(result.regions)
      if (Object.keys(merged.patch).length > 0) {
        const snapshot = photoUndoSnapshot(form, merged.patch, photoFields)
        onApply(merged.patch, dimensionPhotoNotes(merged.lines))
        setUndo(snapshot)
      }
    } catch (error) {
      if (error instanceof VisionError) {
        setMessage(error.message)
        setRawResponse(error.detail)
      } else {
        setMessage("Não foi possível ler a foto.")
        setRawResponse(null)
      }
    } finally {
      setReading(false)
    }
  }

  function undoAnalysis() {
    if (!undo) return
    onUndo(undo.previous, undo.tags)
    setUndo(null)
    setReport(null)
    setMessage("Análise da foto desfeita. Voltaram os valores de antes.")
  }

  const wroteThisReading = report != null && Object.keys(report.patch).length > 0
  const changed = wroteThisReading ? report.changes.filter((change) => change.changed) : []

  return (
    <section className="panel" aria-labelledby="foto-titulo">
      <form onSubmit={(event) => event.preventDefault()}>
        <h2 id="foto-titulo">Foto do móvel</h2>
        <p>
          Uma leitura bem-sucedida entra nos campos que consegue inferir e substitui o exemplo ou o que você tinha
          digitado.           Altura, largura e profundidade podem vir em centímetros estimados. O formulário grava milímetros
          (1 cm = 10 mm) e marca o campo como da foto. É estimativa, não medida de trena. Se já houver uma medida
          válida, ela é a âncora e o resto acompanha a proporção. Sem medida válida, entra a estimativa do Gemini em
          centímetros; se esse eixo não veio, entra um objeto conhecido; se também não houver, entra um tamanho
          típico. A lista diz a origem de cada número. A grade preenchida acerta gavetas, colunas, pés, roda-pé e
          sobra do tampo. Base sem pé liga o roda-pé. Pé e base juntos deixam os pés ligados e o roda-pé desligado.
          Moldura só entra se a grade mostrar uma moldura que este gaveteiro já constrói. Cada faixa de gaveta
          pode ser a largura toda ou duas metades iguais. Travessa de cima e travessa de baixo entram com alturas
          separadas. Montante entra na ponta ou no centro. Porta, nicho, rodízio e o que não cabe nisso ficam só no
          aviso. O que você alterar depois fica, até analisar outra foto. Desfazer devolve o formulário anterior.
        </p>
        <fieldset>
          <legend>Tamanho da célula da grade</legend>
          <p id="celula-dica" className="hint">
            A grade da fachada usa esta célula. O padrão é 5 cm. Trocar a célula ou uma medida do formulário refaz a
            grade e encaixa de novo as faixas da última foto. A profundidade não entra aqui. A grade pode acertar o
            formulário deste gaveteiro. O que ele ainda não corta fica no aviso.
          </p>
          <div className="choices" role="radiogroup" aria-describedby="celula-dica">
            {CELL_OPTIONS.map((option) => {
              const selected = cellCm === option.cm
              return (
                <label key={option.cm} className={selected ? "choice is-on" : "choice"}>
                  <input
                    type="radio"
                    name="cellCm"
                    value={option.cm}
                    checked={selected}
                    onChange={() => setCellCm(option.cm)}
                  />
                  <span>
                    <strong>{option.label}</strong>
                    <span className="choice-state">{selected ? "Selecionado" : "Não selecionado"}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
        {grid.ok && placed ? (
          <FrontGridView grid={grid.grid} placed={placed} />
        ) : !grid.ok ? (
          <p className="callout" role="status">
            <span className="badge">Nota</span> {grid.message}
          </p>
        ) : null}
        <div className="field file-field">
          <label htmlFor="foto" className="btn btn-secondary">
            Escolher uma imagem
          </label>
          <input
            id="foto"
            className="visually-hidden"
            type="file"
            accept="image/*"
            onChange={(event) => choose(event.target.files?.[0] ?? null)}
          />
        </div>
        {preview ? (
          <figure className="photo-preview">
            <img src={preview} alt={file ? `Prévia da foto ${file.name}` : "Prévia da foto"} />
            <figcaption>{file?.name}. A foto fica só nesta aba, até você pedir a leitura.</figcaption>
          </figure>
        ) : (
          <p className="hint">Nenhuma foto escolhida. O projeto segue com as medidas do formulário.</p>
        )}
        <fieldset>
          <legend>Sua chave do Gemini</legend>
          <div className="field">
            <label htmlFor="api-key">Sua chave do Gemini</label>
            <p id="chave-dica" className="hint">
              A chave fica só neste navegador e só é enviada ao Google para ler a foto. Ela não entra no projeto nem em
              outro servidor. O modelo é {GEMINI_MODEL}.
            </p>
            <input
              id="api-key"
              type="password"
              value={apiKey}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="chave-dica"
              onChange={(event) => changeKey(event.target.value)}
            />
          </div>
          <div className="actions">
            <button type="button" className="btn btn-secondary" onClick={removeKey}>
              Remover chave
            </button>
            <button type="button" className="btn" disabled={!file || reading} onClick={() => void estimate()}>
              {reading ? "Lendo a foto…" : "Estimar pela foto"}
            </button>
          </div>
        </fieldset>
        {message ? (
          <div className="callout" role="status">
            <p>
              <span className="badge">Nota</span> {message}
            </p>
            {rawResponse ? (
              <details className="raw-response">
                <summary>Ver a resposta bruta</summary>
                <pre>{rawResponse}</pre>
              </details>
            ) : null}
          </div>
        ) : null}
        {report ? (
          <div className="confirm" role="region" aria-live="polite" aria-labelledby="resultado-visao">
            <h3 id="resultado-visao">Estimativa da foto</h3>
            <p>{scaleSourceSummary(report.scaleSource)}</p>
            {wroteThisReading ? (
              <p>
                Esta análise já está no formulário e o projeto foi recalculado. Campos marcados com{" "}
                <span className="badge photo-tag">da foto</span>
                <span className="photo-estimate-note">estimativa</span> vieram dela. Edite o que quiser: essa edição
                não é reescrita, a menos que você analise uma foto de novo.
              </p>
            ) : (
              <p>Esta leitura não alterou o formulário.</p>
            )}
            {report.structureWarnings.length > 0 ? (
              <div className="callout">
                <p>
                  <span className="badge">Atenção</span> A grade viu isto e o formulário não recebeu esses itens.
                </p>
                <ul>
                  {report.structureWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {changed.length > 0 ? (
              <>
                <h4>O que mudou</h4>
                <ul className="estimates">
                  {changed.map((change) => (
                    <li key={change.field}>
                      <span className="badge">mudou</span>
                      {describeChange(change)}
                    </li>
                  ))}
                </ul>
              </>
            ) : wroteThisReading ? (
              <p>Nenhum número mudou. A foto confirmou o que já estava no formulário.</p>
            ) : null}
            <ul className="estimates">
              {report.lines.map((line) => (
                <li key={line.id}>
                  <span className="badge">estimativa</span>
                  <strong>{line.label}. </strong>
                  {line.text}
                </li>
              ))}
            </ul>
            {undo ? (
              <div className="actions">
                <button type="button" className="btn" onClick={undoAnalysis}>
                  Desfazer análise da foto
                </button>
              </div>
            ) : null}
            {undo ? (
              <p className="hint">
                Desfazer devolve os valores de antes da última análise que entrou no formulário, mesmo que você tenha
                editado algum campo depois.
              </p>
            ) : null}
          </div>
        ) : null}
        <details>
          <summary>Tamanhos típicos e objetos de escala [CONFIRMAR]</summary>
          <p>
            Usados só na estimativa da foto, quando o formulário não tem medida válida. Não entram no corte e não
            mudam os valores de <code>src/config/carpentry.ts</code>. A lista está em{" "}
            <code>src/config/photoEstimates.ts</code>.
          </p>
          <dl className="ref-list">
            {photoEstimateEntries().map((entry) => (
              <div key={entry.id}>
                <dt>{entry.label}</dt>
                <dd>
                  <strong>{entry.value}</strong>
                  <span>{entry.why}</span>
                </dd>
              </div>
            ))}
          </dl>
        </details>
      </form>
    </section>
  )
}

function describeChange(change: PhotoChange): string {
  const unitless = new Set(["drawerCount", "columnCount", "drawerRows", "feetEnabled", "plinthEnabled", "frame"])
  const unit = unitless.has(change.field) ? "" : " mm"
  const before = change.previous ? `${change.previous}${unit}` : "vazio"
  return `${change.label}: ${before} passou a ${change.next}${unit}.`
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ""
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}
