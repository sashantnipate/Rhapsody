import type { Texture } from "three"

const opaque = 255
const candidateOpacity = 224

function filterOpacity(rgba: Uint8ClampedArray, width: number, height: number) {
  const pixelCount = width * height
  const opacity = new Uint8Array(pixelCount).fill(opaque)
  let foundCandidate = false

  // Require support from neighboring texels before using a low alpha value.
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x
      let count = 0
      let sum = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const alpha = rgba[(index + dy * width + dx) * 4 + 3]
          if (alpha > candidateOpacity) continue
          count++
          sum += alpha
        }
      }
      if (count < 5) continue
      opacity[index] = Math.round(sum / count)
      foundCandidate = true
    }
  }
  if (!foundCandidate) return null

  // Clear isolated clusters and keep connected translucent surfaces.
  const minArea = Math.max(12, Math.ceil(pixelCount / 40_000))
  const visited = new Uint8Array(pixelCount)
  const region = new Uint32Array(pixelCount)
  const directions = [-1, 1, -width, width]
  let foundRegion = false
  for (let index = 0; index < pixelCount; index++) {
    if (opacity[index] === opaque || visited[index]) continue
    visited[index] = 1
    region[0] = index
    let size = 1
    for (let current = 0; current < size; current++) {
      for (const offset of directions) {
        const neighbor = region[current] + offset
        if (opacity[neighbor] === opaque || visited[neighbor]) continue
        visited[neighbor] = 1
        region[size++] = neighbor
      }
    }
    if (size >= minArea) {
      foundRegion = true
    } else {
      for (let pixel = 0; pixel < size; pixel++) opacity[region[pixel]] = opaque
    }
  }
  return foundRegion ? opacity : null
}

function readTexturePixels(texture: Texture, maxSize: number) {
  const image: unknown = texture.source.data
  if (!(
    image instanceof HTMLImageElement ||
    (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap)
  )) {
    return null
  }
  const sourceWidth =
    image instanceof HTMLImageElement ? image.naturalWidth : image.width
  const sourceHeight =
    image instanceof HTMLImageElement ? image.naturalHeight : image.height
  if (sourceWidth < 3 || sourceHeight < 3) return null

  const scale = Math.min(1, maxSize / Math.max(sourceWidth, sourceHeight))
  const width = Math.max(3, Math.round(sourceWidth * scale))
  const height = Math.max(3, Math.round(sourceHeight * scale))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return null

  try {
    context.drawImage(image, 0, 0, width, height)
    return context.getImageData(0, 0, width, height)
  } catch {
    return null
  }
}

export function readGlassMask(texture: Texture) {
  const pixels = readTexturePixels(texture, 1024)
  if (!pixels) return null
  const { width, height } = pixels
  const data = filterOpacity(pixels.data, width, height)
  return data ? { data, width, height } : null
}
