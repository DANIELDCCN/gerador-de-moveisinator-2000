/**
 * Materiais de cada parte do gaveteiro.
 * MDF continua o caminho já testado. Os outros materiais mudam o nome da chapa,
 * a fita e, no metal, se a peça entra no plano de corte.
 */

export type MaterialId = "mdf" | "madeira-macica" | "compensado" | "metal"

export interface MaterialOption {
  id: MaterialId
  label: string
  /** chapa: entra no plano de corte. pronto: só na lista de compras. */
  supply: "chapa" | "pronto"
  /** Fita de borda. Madeira maciça e metal não levam fita. */
  edgeBand: boolean
}

export const MATERIALS: readonly MaterialOption[] = [
  { id: "mdf", label: "MDF", supply: "chapa", edgeBand: true },
  { id: "madeira-macica", label: "Madeira maciça", supply: "chapa", edgeBand: false },
  { id: "compensado", label: "Compensado", supply: "chapa", edgeBand: true },
  { id: "metal", label: "Metal", supply: "pronto", edgeBand: false },
]

export interface PartMaterials {
  /** Laterais, tampo, base, divisória, roda-pé e moldura. */
  carcass: MaterialId
  /** Painel traseiro e fundo das gavetas. */
  back: MaterialId
  /** Frentes decorativas. */
  fronts: MaterialId
  /** Laterais, frente e contrafrente da caixa da gaveta. */
  drawerBox: MaterialId
  /** Pés. */
  feet: MaterialId
}

export const DEFAULT_MATERIALS: PartMaterials = {
  carcass: "mdf",
  back: "mdf",
  fronts: "mdf",
  drawerBox: "mdf",
  feet: "mdf",
}

export function materialOption(id: MaterialId): MaterialOption {
  return MATERIALS.find((option) => option.id === id) ?? MATERIALS[0]!
}

export function isMaterialId(value: string): value is MaterialId {
  return MATERIALS.some((option) => option.id === value)
}

export function materialTakesEdgeBand(id: MaterialId): boolean {
  return materialOption(id).edgeBand
}

export function materialIsSheet(id: MaterialId): boolean {
  return materialOption(id).supply === "chapa"
}
