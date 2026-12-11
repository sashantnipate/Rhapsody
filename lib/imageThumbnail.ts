import "server-only"

import sharp from "sharp"

const thumbnailSize = 512
const visibleAlphaThreshold = 8

export async function createImageThumbnail(input: Uint8Array) {
  const image = sharp(input)
  const { data: alpha, info } = await image
    .clone()
    .ensureAlpha()
    .extractChannel("alpha")
    .raw()
    .toBuffer({ resolveWithObject: true })

  let left = info.width
  let top = info.height
  let right = -1
  let bottom = -1

  // Use alpha only: background removal preserves hidden RGB pixels, which
  // would make a colour-based trim include the original empty margins.
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (
        alpha[(y * info.width + x) * info.channels] <= visibleAlphaThreshold
      ) {
        continue
      }
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }

  // A small margin protects soft edges. Fully transparent images retain their
  // original frame rather than producing an invalid empty crop.
  if (right >= left && bottom >= top) {
    const margin = Math.ceil(
      Math.max(right - left + 1, bottom - top + 1) * 0.03
    )
    left = Math.max(0, left - margin)
    top = Math.max(0, top - margin)
    right = Math.min(info.width - 1, right + margin)
    bottom = Math.min(info.height - 1, bottom + margin)
    image.extract({
      left,
      top,
      width: right - left + 1,
      height: bottom - top + 1,
    })
  }

  return image
    .resize({
      width: thumbnailSize,
      height: thumbnailSize,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 85 })
    .toBuffer()
}
