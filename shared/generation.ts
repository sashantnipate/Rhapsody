export type GenerationSettings = {
  resolution: 512 | 1024 | 1536
  seed: number
  decimationTarget: number
  textureSize: number
}

export const defaultGenerationSettings: GenerationSettings = {
  // Spatial detail preset; independent of the exported texture's pixel size.
  resolution: 1024,
  // Reproducible default when randomization is off; zero is a valid seed.
  seed: 0,
  // Target triangle count after mesh simplification, not a guaranteed count.
  decimationTarget: 300000,
  // Exported texture width/height in pixels.
  textureSize: 2048,
}

// These limits match the sidebar and Python worker's accepted settings.
export function generationSettingsError(settings: GenerationSettings) {
  if (![512, 1024, 1536].includes(settings.resolution)) {
    return "Choose a supported resolution."
  }

  // Limit seeds to the nonnegative signed 32-bit range (2^31 - 1).
  if (
    !Number.isInteger(settings.seed) ||
    settings.seed < 0 ||
    settings.seed > 2147483647
  ) {
    return "Seed must be an integer between 0 and 2147483647."
  }

  // Product controls allow 100k-500k triangles, in increments of 10k.
  if (
    !Number.isInteger(settings.decimationTarget) ||
    settings.decimationTarget < 100000 ||
    settings.decimationTarget > 500000 ||
    settings.decimationTarget % 10000 !== 0
  ) {
    return "Decimation target must be 100000–500000 in steps of 10000."
  }

  // Pixel dimensions offered by the UI; larger textures increase export cost.
  if (![1024, 2048, 3072, 4096].includes(settings.textureSize)) {
    return "Choose a texture size of 1024, 2048, 3072, or 4096."
  }

  // No validation error. Callers display a message only when one is returned.
  return null
}
