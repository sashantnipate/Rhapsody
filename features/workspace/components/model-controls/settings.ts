export type ModelRenderSettings = {
  tint: string
  roughness: number
  metalness: number
  opacity: number
  textureTransparency: boolean
  exposure: number
  environment: number
}

export const defaultModelRenderSettings: ModelRenderSettings = {
  tint: "#ffffff",
  roughness: 0,
  metalness: 0,
  opacity: 1,
  textureTransparency: true,
  exposure: 1,
  environment: 1,
}
