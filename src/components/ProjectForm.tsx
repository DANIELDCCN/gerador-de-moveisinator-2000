import { CARPENTRY, referenceCatalog } from "../config/carpentry"
import { MATERIALS } from "../domain/materials"
import type { FieldError } from "../domain/types"
import type { FormState } from "../form/parse"
import type { PhotoField } from "../vision/merge"

interface Props {
  form: FormState
  errors: FieldError[]
  slideHint: string | null
  photoFields: readonly PhotoField[]
  photoNotes: Partial<Record<"heightMm" | "widthMm" | "depthMm", string>>
  onChange: (patch: Partial<FormState>) => void
  onSample: () => void
}

export function ProjectForm({ form, errors, slideHint, photoFields, photoNotes, onChange, onSample }: Props) {
  const message = (field: string) => errors.find((error) => error.field === field)?.message
  const fromPhoto = (field: PhotoField) => photoFields.includes(field)
  return (
    <form
      className="panel"
      onSubmit={(event) => event.preventDefault()}
      aria-labelledby="dados-titulo"
    >
      <h2 id="dados-titulo">Dados do gaveteiro</h2>
      <p>
        Medidas externas, em milímetros. A conta usa exatamente o que está aqui. Se o campo diz da foto, o número é
        estimativa, não medida de trena.
      </p>
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={onSample}>
          Carregar exemplo 900 × 600 × 450 mm, 4 gavetas
        </button>
      </div>
      {errors.length > 0 ? (
        <div className="callout" role="alert">
          <p>
            <span className="badge">Erro</span> O projeto não fecha. {errors.length === 1 ? "Há 1 correção." : `Há ${errors.length} correções.`}
          </p>
          <ul>
            {errors.map((error) => (
              <li key={`${error.field}-${error.message}`}>
                <a href={`#${error.field}`}>{error.message}</a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <TextField
        id="projectName"
        label="Nome do projeto"
        value={form.projectName}
        onChange={(projectName) => onChange({ projectName })}
      />
      <NumberField
        id="heightMm"
        label="Altura externa"
        value={form.heightMm}
        suffix="mm"
        hint={measureHint("Do piso ao topo, incluindo o roda-pé se houver.", fromPhoto("heightMm"), photoNotes.heightMm)}
        error={message("heightMm")}
        fromPhoto={fromPhoto("heightMm")}
        photoNote={photoNotes.heightMm}
        onChange={(heightMm) => onChange({ heightMm })}
      />
      <NumberField
        id="widthMm"
        label="Largura externa"
        value={form.widthMm}
        suffix="mm"
        hint={measureHint("De uma lateral até a outra, por fora.", fromPhoto("widthMm"), photoNotes.widthMm)}
        error={message("widthMm")}
        fromPhoto={fromPhoto("widthMm")}
        photoNote={photoNotes.widthMm}
        onChange={(widthMm) => onChange({ widthMm })}
      />
      <NumberField
        id="depthMm"
        label="Profundidade externa"
        value={form.depthMm}
        suffix="mm"
        hint={measureHint("Da frente até o painel traseiro, por fora.", fromPhoto("depthMm"), photoNotes.depthMm)}
        error={message("depthMm")}
        fromPhoto={fromPhoto("depthMm")}
        photoNote={photoNotes.depthMm}
        onChange={(depthMm) => onChange({ depthMm })}
      />

      <fieldset>
        <legend>Espessura do MDF da caixa</legend>
        <div className="choices">
          {CARPENTRY.allowedPanelThicknessMm.map((thickness) => {
            const selected = form.thicknessMm === String(thickness)
            return (
              <label key={thickness} className={selected ? "choice is-on" : "choice"}>
                <input
                  type="radio"
                  name="thicknessMm"
                  value={thickness}
                  checked={selected}
                  onChange={() => onChange({ thicknessMm: String(thickness) })}
                />
                <span>
                  <strong>{thickness} mm</strong>
                  <span className="choice-state">{selected ? "Selecionado" : "Não selecionado"}</span>
                </span>
              </label>
            )
          })}
        </div>
        {message("thicknessMm") ? <FieldError message={message("thicknessMm")!} /> : null}
      </fieldset>

      <fieldset>
        <legend>Espessura do traseiro e do fundo da gaveta</legend>
        <div className="choices">
          {CARPENTRY.allowedBackThicknessMm.map((thickness) => {
            const selected = form.backThicknessMm === String(thickness)
            return (
              <label key={thickness} className={selected ? "choice is-on" : "choice"}>
                <input
                  type="radio"
                  name="backThicknessMm"
                  value={thickness}
                  checked={selected}
                  onChange={() => onChange({ backThicknessMm: String(thickness) })}
                />
                <span>
                  <strong>{thickness} mm</strong>
                  <span className="choice-state">{selected ? "Selecionado" : "Não selecionado"}</span>
                </span>
              </label>
            )
          })}
        </div>
        {message("backThicknessMm") ? <FieldError message={message("backThicknessMm")!} /> : null}
      </fieldset>

      <fieldset id="columnCount">
        <legend>
          Colunas
          {fromPhoto("columnCount") ? <PhotoTag /> : null}
        </legend>
        <p id="colunas-dica" className="hint">
          1 coluna é uma pilha de gavetas na largura toda. 2 colunas são faixas de duas metades iguais, com divisória no centro. Para misturar, use as faixas abaixo.
        </p>
        <div className="choices">
          {([1, 2] as const).map((count) => {
            const selected = form.columnCount === String(count)
            return (
              <label key={count} className={selected ? "choice is-on" : "choice"}>
                <input
                  type="radio"
                  name="columnCount"
                  value={count}
                  checked={selected}
                  aria-describedby="colunas-dica"
                  onChange={() => onChange({ columnCount: String(count), drawerRows: "" })}
                />
                <span>
                  <strong>{count === 1 ? "1 coluna" : "2 colunas"}</strong>
                  <span className="choice-state">{selected ? "Selecionado" : "Não selecionado"}</span>
                </span>
              </label>
            )
          })}
        </div>
        {message("columnCount") ? <FieldError message={message("columnCount")!} /> : null}
      </fieldset>

      <NumberField
        id="drawerCount"
        label="Gavetas por coluna"
        value={form.drawerCount}
        suffix="un"
        hint={
          form.drawerRows.trim()
            ? "Número de faixas, de cima para baixo. Cada faixa é largura toda ou duas metades."
            : "Frentes iguais, uma em cima da outra, em cada coluna. Com 1 coluna, este número é o total."
        }
        error={message("drawerCount")}
        fromPhoto={fromPhoto("drawerCount")}
        onChange={(drawerCount) => onChange(resizeDrawerCount(form, drawerCount))}
      />

      <fieldset id="drawerRows">
        <legend>
          Faixas da frente, de cima para baixo
          {fromPhoto("drawerRows") ? <PhotoTag /> : null}
        </legend>
        <p id="faixas-dica" className="hint">
          Cada faixa é uma gaveta na largura toda, ou duas metades iguais lado a lado. Largura toda e duas metades
          dizem o que está escolhido. Metades ganham uma divisória só na altura daquela faixa.
        </p>
        {message("drawerRows") ? <FieldError message={message("drawerRows")!} /> : null}
        <div className="row-editor">
          {shownRows(form).map((kind, index) => (
            <fieldset key={`${index}-${shownRows(form).length}`} className="row-band">
              <legend>Faixa {index + 1}</legend>
              <div className="choices">
                {(["cheia", "meia"] as const).map((option) => {
                  const selected = kind === option
                  return (
                    <label key={option} className={selected ? "choice is-on" : "choice"}>
                      <input
                        type="radio"
                        name={`drawerRow-${index}`}
                        value={option}
                        checked={selected}
                        aria-describedby="faixas-dica"
                        onChange={() => onChange(setDrawerRow(form, index, option))}
                      />
                      <span>
                        <strong>{option === "cheia" ? "Largura toda" : "Duas metades"}</strong>
                        <span className="choice-state">{selected ? "Selecionado" : "Não selecionado"}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </fieldset>

      <NumberField
        id="topRailHeightMm"
        label="Travessa de cima"
        value={form.topRailHeightMm}
        suffix="mm"
        hint="0 não coloca a peça. A altura é só desta travessa, independente da de baixo. Não é moldura."
        error={message("topRailHeightMm")}
        fromPhoto={fromPhoto("topRailHeightMm")}
        onChange={(topRailHeightMm) => onChange({ topRailHeightMm })}
      />
      <NumberField
        id="bottomRailHeightMm"
        label="Travessa de baixo"
        value={form.bottomRailHeightMm}
        suffix="mm"
        hint="0 não coloca a peça. Pode ser mais baixa ou mais alta que a de cima. Não é moldura."
        error={message("bottomRailHeightMm")}
        fromPhoto={fromPhoto("bottomRailHeightMm")}
        onChange={(bottomRailHeightMm) => onChange({ bottomRailHeightMm })}
      />
      <NumberField
        id="edgeStileMm"
        label="Montante da ponta"
        value={form.edgeStileMm}
        suffix="mm"
        hint="Largura da face de cada ponta, esquerda e direita. 0 não coloca. A célula da foto não é essa medida."
        error={message("edgeStileMm")}
        fromPhoto={fromPhoto("edgeStileMm")}
        onChange={(edgeStileMm) => onChange({ edgeStileMm })}
      />
      <NumberField
        id="centerStileMm"
        label="Montante do centro"
        value={form.centerStileMm}
        suffix="mm"
        hint="Largura da face no centro. 0 não coloca. Quando há divisória, ele fica na frente dela e não a substitui."
        error={message("centerStileMm")}
        fromPhoto={fromPhoto("centerStileMm")}
        onChange={(centerStileMm) => onChange({ centerStileMm })}
      />

      <div className={form.feetEnabled ? "choice is-on checkline" : "choice checkline"}>
        <label>
          <input
            type="checkbox"
            checked={form.feetEnabled}
            onChange={(event) =>
              onChange({
                feetEnabled: event.target.checked,
                plinthEnabled: event.target.checked ? false : form.plinthEnabled,
              })
            }
          />
          <span>
            <strong>
              Com pés levantados
              {fromPhoto("feetEnabled") ? <PhotoTag /> : null}
            </strong>
            <span className="choice-state">{form.feetEnabled ? "Marcado" : "Desmarcado"}</span>
          </span>
        </label>
      </div>
      <p className="hint">
        O corpo fica acima dos pés. Pé curvo vira um pé reto de {CARPENTRY.defaultFeetSectionMm} × {CARPENTRY.defaultFeetSectionMm} mm,
        sem entalhe. Com pés, o roda-pé sai da conta.
      </p>
      <NumberField
        id="feetHeightMm"
        label="Altura dos pés"
        value={form.feetHeightMm}
        suffix="mm"
        hint={
          form.feetEnabled
            ? "Do piso até o corpo. Entra na altura externa."
            : "Não entra nesta conta enquanto os pés estiverem desmarcados. O valor fica guardado."
        }
        error={message("feetHeightMm")}
        fromPhoto={fromPhoto("feetHeightMm")}
        onChange={(feetHeightMm) => onChange({ feetHeightMm })}
      />

      <NumberField
        id="topOverhangMm"
        label="Sobra do tampo"
        value={form.topOverhangMm}
        suffix="mm"
        hint="0 mantém o tampo entre as laterais. Acima de 0, o tampo fica por cima e sobra esse tanto na frente e em cada lateral."
        error={message("topOverhangMm")}
        fromPhoto={fromPhoto("topOverhangMm")}
        onChange={(topOverhangMm) => onChange({ topOverhangMm })}
      />

      <div className="field">
        <label htmlFor="frame">
          Moldura
          {fromPhoto("frame") ? <PhotoTag /> : null}
        </label>
        <p id="moldura-dica" className="hint">
          Peças retas em volta da base, do tampo, ou das duas. Sem entalhe e sem curva.
        </p>
        <select
          id="frame"
          value={form.frame}
          aria-describedby="moldura-dica"
          onChange={(event) => onChange({ frame: event.target.value })}
        >
          <option value="nenhuma">Nenhuma</option>
          <option value="base">Na base</option>
          <option value="tampo">No tampo</option>
          <option value="ambas">Na base e no tampo</option>
        </select>
        {message("frame") ? <FieldError message={message("frame")!} /> : null}
      </div>
      <NumberField
        id="frameHeightMm"
        label="Altura da face da moldura"
        value={form.frameHeightMm}
        suffix="mm"
        hint={
          form.frame === "nenhuma"
            ? "Não entra nesta conta enquanto a moldura estiver em nenhuma. O valor fica guardado."
            : "Altura da faixa reta. A espessura é a do corpo e é o quanto ela sai para fora."
        }
        error={message("frameHeightMm")}
        fromPhoto={fromPhoto("frameHeightMm")}
        onChange={(frameHeightMm) => onChange({ frameHeightMm })}
      />

      <div className={form.plinthEnabled ? "choice is-on checkline" : "choice checkline"}>
        <label>
          <input
            type="checkbox"
            checked={form.plinthEnabled}
            onChange={(event) =>
              onChange({
                plinthEnabled: event.target.checked,
                feetEnabled: event.target.checked ? false : form.feetEnabled,
              })
            }
          />
          <span>
            <strong>
              Com roda-pé
              {fromPhoto("plinthEnabled") ? <PhotoTag /> : null}
            </strong>
            <span className="choice-state">{form.plinthEnabled ? "Marcado" : "Desmarcado"}</span>
          </span>
        </label>
      </div>
      <NumberField
        id="plinthHeightMm"
        label="Altura do roda-pé"
        value={form.plinthHeightMm}
        suffix="mm"
        hint={
          form.plinthEnabled
            ? "Entra na altura externa. O recuo do pé está no arquivo de referência."
            : "Não entra nesta conta enquanto o roda-pé estiver desmarcado. O valor fica guardado."
        }
        error={message("plinthHeightMm")}
        onChange={(plinthHeightMm) => onChange({ plinthHeightMm })}
      />

      <fieldset>
        <legend>Material de cada parte</legend>
        <p className="hint">
          O plano de corte separa por material. Metal não entra na chapa: vai só para a lista de compras. Madeira maciça
          não leva fita de borda.
        </p>
        <MaterialField
          id="materialCarcass"
          label="Corpo"
          hint="Laterais, tampo, base, divisória, roda-pé e moldura."
          value={form.materialCarcass}
          error={message("materialCarcass")}
          onChange={(materialCarcass) => onChange({ materialCarcass })}
        />
        <MaterialField
          id="materialBack"
          label="Fundo"
          hint="Painel traseiro e fundo das gavetas."
          value={form.materialBack}
          error={message("materialBack")}
          onChange={(materialBack) => onChange({ materialBack })}
        />
        <MaterialField
          id="materialFronts"
          label="Frentes"
          hint="Frentes decorativas das gavetas."
          value={form.materialFronts}
          error={message("materialFronts")}
          onChange={(materialFronts) => onChange({ materialFronts })}
        />
        <MaterialField
          id="materialDrawerBox"
          label="Caixas das gavetas"
          hint="Laterais, frente e contrafrente da caixa."
          value={form.materialDrawerBox}
          error={message("materialDrawerBox")}
          onChange={(materialDrawerBox) => onChange({ materialDrawerBox })}
        />
        <MaterialField
          id="materialFeet"
          label="Pés"
          hint="Só entra na conta quando os pés estão marcados."
          value={form.materialFeet}
          error={message("materialFeet")}
          onChange={(materialFeet) => onChange({ materialFeet })}
        />
      </fieldset>

      <div className="field">
        <label htmlFor="slideTypeId">Tipo de corrediça</label>
        <select
          id="slideTypeId"
          value={form.slideTypeId}
          onChange={(event) => onChange({ slideTypeId: event.target.value })}
        >
          {CARPENTRY.slideTypes.map((type) => (
            <option key={type.id} value={type.id}>
              {type.label}
            </option>
          ))}
        </select>
        {message("slideTypeId") ? <FieldError message={message("slideTypeId")!} /> : null}
      </div>
      <div className="field">
        <label htmlFor="slideLengthMm">Comprimento da corrediça</label>
        <p id="slide-dica" className="hint">
          Automática escolhe a maior medida comercial que cabe.
          {slideHint ? ` ${slideHint}` : ""}
        </p>
        <select
          id="slideLengthMm"
          value={form.slideLengthMm}
          aria-describedby="slide-dica"
          onChange={(event) => onChange({ slideLengthMm: event.target.value })}
        >
          <option value="auto">Automática</option>
          {CARPENTRY.standardSlideLengthsMm.map((length) => (
            <option key={length} value={String(length)}>
              {length} mm
            </option>
          ))}
        </select>
        {message("slideLengthMm") ? <FieldError message={message("slideLengthMm")!} /> : null}
      </div>

      <details>
        <summary>Ajustes de oficina</summary>
        <NumberField
          id="slideClearancePerSideMm"
          label="Folga da corrediça por lado"
          value={form.slideClearancePerSideMm}
          suffix="mm"
          hint={`Valor de referência: ${CARPENTRY.slideClearancePerSideMm} mm.`}
          error={message("slideClearancePerSideMm")}
          onChange={(slideClearancePerSideMm) => onChange({ slideClearancePerSideMm })}
        />
        <NumberField
          id="drawerGapMm"
          label="Folga entre frentes"
          value={form.drawerGapMm}
          suffix="mm"
          hint={`Valor de referência: ${CARPENTRY.drawerGapMm} mm.`}
          error={message("drawerGapMm")}
          onChange={(drawerGapMm) => onChange({ drawerGapMm })}
        />
        <NumberField
          id="kerfMm"
          label="Kerf da serra"
          value={form.kerfMm}
          suffix="mm"
          hint="Espaço entre as peças no plano de corte."
          error={message("kerfMm")}
          onChange={(kerfMm) => onChange({ kerfMm })}
        />
        <NumberField
          id="sheetMarginMm"
          label="Margem da chapa"
          value={form.sheetMarginMm}
          suffix="mm"
          hint="Nenhuma peça encosta na borda de fábrica."
          error={message("sheetMarginMm")}
          onChange={(sheetMarginMm) => onChange({ sheetMarginMm })}
        />
        <NumberField
          id="sheetLengthMm"
          label="Comprimento da chapa"
          value={form.sheetLengthMm}
          suffix="mm"
          error={message("sheetLengthMm")}
          onChange={(sheetLengthMm) => onChange({ sheetLengthMm })}
        />
        <NumberField
          id="sheetWidthMm"
          label="Largura da chapa"
          value={form.sheetWidthMm}
          suffix="mm"
          error={message("sheetWidthMm")}
          onChange={(sheetWidthMm) => onChange({ sheetWidthMm })}
        />
      </details>

      <details>
        <summary>Valores de referência para confirmar ({referenceCatalog().length})</summary>
        <p>
          Cada item abaixo está marcado no código com [CONFIRMAR], em <code>src/config/carpentry.ts</code>. A tela não
          altera o arquivo: para mudar o padrão de um projeto novo, edite lá.
        </p>
        <dl className="ref-list">
          {referenceCatalog().map((entry) => (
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
  )
}

function shownRows(form: FormState): Array<"cheia" | "meia"> {
  const written = form.drawerRows
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part === "cheia" || part === "meia")
  if (written.length > 0) return written
  const count = Math.max(1, Math.min(10, Number(form.drawerCount) || 1))
  const kind = form.columnCount === "2" ? "meia" : "cheia"
  return Array.from({ length: count }, () => kind)
}

function rowsPatch(rows: Array<"cheia" | "meia">): Partial<FormState> {
  const allFull = rows.every((row) => row === "cheia")
  const allHalf = rows.every((row) => row === "meia")
  return {
    drawerRows: allFull || allHalf ? "" : rows.join(","),
    drawerCount: String(rows.length),
    columnCount: allHalf ? "2" : "1",
  }
}

function setDrawerRow(form: FormState, index: number, kind: "cheia" | "meia"): Partial<FormState> {
  const rows = shownRows(form)
  rows[index] = kind
  return rowsPatch(rows)
}

function resizeDrawerCount(form: FormState, drawerCount: string): Partial<FormState> {
  if (!form.drawerRows.trim()) return { drawerCount }
  const count = Number(drawerCount)
  if (!Number.isInteger(count) || count < 1) return { drawerCount, drawerRows: form.drawerRows }
  const rows = shownRows(form)
  while (rows.length < count) rows.push("cheia")
  return rowsPatch(rows.slice(0, count))
}

function measureHint(base: string, fromPhoto: boolean, photoNote?: string): string {
  if (!fromPhoto) return base
  return `${base} ${photoNote ?? "Estimativa da foto, não é medida. O valor está em milímetros."}`
}

function PhotoTag({ note }: { note?: string }) {
  return (
    <>
      <span className="badge photo-tag">da foto</span>
      <span className="photo-estimate-note">{note ?? "estimativa"}</span>
    </>
  )
}

function TextField({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} value={value} autoComplete="off" onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function NumberField({
  id,
  label,
  value,
  suffix,
  hint,
  error,
  fromPhoto,
  photoNote,
  onChange,
}: {
  id: string
  label: string
  value: string
  suffix: string
  hint?: string
  error?: string
  fromPhoto?: boolean
  photoNote?: string
  onChange: (value: string) => void
}) {
  const hintId = hint ? `${id}-dica` : undefined
  const errorId = error ? `${id}-erro` : undefined
  const described = [hintId, errorId].filter(Boolean).join(" ") || undefined
  return (
    <div className={error ? "field has-error" : "field"}>
      <label htmlFor={id}>
        {label}
        {fromPhoto ? <PhotoTag note={photoNote} /> : null}
      </label>
      {hint ? (
        <p id={hintId} className="hint">
          {hint}
        </p>
      ) : null}
      <div className="control">
        <input
          id={id}
          value={value}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="suffix">{suffix}</span>
      </div>
      {error ? <FieldError id={errorId} message={error} /> : null}
    </div>
  )
}

function MaterialField({
  id,
  label,
  hint,
  value,
  error,
  onChange,
}: {
  id: string
  label: string
  hint: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const hintId = `${id}-dica`
  const errorId = error ? `${id}-erro` : undefined
  return (
    <div className={error ? "field has-error" : "field"}>
      <label htmlFor={id}>{label}</label>
      <p id={hintId} className="hint">
        {hint}
      </p>
      <select
        id={id}
        value={value}
        aria-describedby={errorId ? `${hintId} ${errorId}` : hintId}
        onChange={(event) => onChange(event.target.value)}
      >
        {MATERIALS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
            {option.supply === "pronto" ? " (compra pronta, sem chapa)" : ""}
          </option>
        ))}
      </select>
      {error ? <FieldError id={errorId} message={error} /> : null}
    </div>
  )
}

function FieldError({ message, id }: { message: string; id?: string }) {
  return (
    <p id={id} className="error" role="alert">
      <span className="badge">Erro</span> {message}
    </p>
  )
}
