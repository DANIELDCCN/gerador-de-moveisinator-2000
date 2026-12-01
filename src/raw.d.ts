declare module "*.ts?raw" {
  const content: string
  export default content
}

declare module "*.tsx?raw" {
  const content: string
  export default content
}

declare module "*.jpg" {
  const src: string
  export default src
}
