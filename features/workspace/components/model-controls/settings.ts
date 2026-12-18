export type ModelRenderSettings = {
  tint: string
  roughness: number
  metalness: number
  opacity: number
  textureTransparency: boolean
  imageLighting: boolean
  lightIntensity: number
  exposure: number
  environment: number
}

export const defaultModelRenderSettings: ModelRenderSettings = {
  tint: "#ffffff",
  roughness: 0,
  metalness: 0,
  opacity: 1,
  textureTransparency: true,
  imageLighting: false,
  lightIntensity: 1,
  exposure: 1,
  environment: 1,
}
