import {
  Color,
  DirectionalLight,
  Group,
  Vector2,
  Vector3,
  Vector4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from "three"

const grid = 80
const resolution = grid * 2
const maxLights = 12

function canvas(size: number) {
  const element = document.createElement("canvas")
  element.width = element.height = size
  const context = element.getContext("2d")
  if (!context) throw new Error("Canvas unavailable")
  return context
}

function pixels(image: CanvasImageSource, size: number) {
  const ctx = canvas(size)
  ctx.drawImage(image, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

// Compare compact bright cores with their surroundings. Ignore transparent
// padding and broad patches of solid color, which often belong to the backdrop.
function analyze(data: Uint8ClampedArray) {
  const n = resolution
  const lightness = new Float32Array(n * n)
  let left = n,
    top = n,
    right = 0,
    bottom = 0
  for (let i = 0; i < n * n; i++) {
    if (data[i * 4 + 3] < 100) continue
    const x = i % n,
      y = Math.floor(i / n)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
    lightness[i] =
      0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
  }
  const width = right - left + 1,
    height = bottom - top + 1
  const candidates = []
  for (let y = 2; y < n - 2; y++)
    for (let x = 2; x < n - 2; x++) {
      const i = y * n + x
      if (lightness[i] < 48) continue
      const rgb = [data[4 * i], data[4 * i + 1], data[4 * i + 2]]
      const peak = Math.max(...rgb)
      if (peak < 158) continue
      let ring = 0,
        count = 0,
        support = 0
      const color = new Color(0, 0, 0)
      for (let dy = -6; dy <= 6; dy++)
        for (let dx = -6; dx <= 6; dx++) {
          if (x + dx < 0 || x + dx >= n || y + dy < 0 || y + dy >= n) continue
          const j = i + dy * n + dx
          if (data[j * 4 + 3] < 100) continue
          const d = dx * dx + dy * dy
          if (d >= 20 && d <= 36) {
            ring += lightness[j]
            count++
          } else if (d <= 4 && lightness[j] > lightness[i] * 0.62) {
            support++
            color.r += data[j * 4]
            color.g += data[j * 4 + 1]
            color.b += data[j * 4 + 2]
          }
        }
      if (count < 25 || support < 3) continue
      const contrast = lightness[i] - ring / count
      const saturation = (peak - Math.min(...rgb)) / peak
      if (
        contrast < 82 - 58 * saturation ||
        (saturation < 0.15 && lightness[i] < 225)
      )
        continue
      color
        .multiplyScalar(1 / Math.max(color.r, color.g, color.b))
        .convertSRGBToLinear()
      candidates.push({
        x: (x - left + 0.5) / width,
        y: (y - top + 0.5) / height,
        color,
        score: contrast * (0.65 + saturation) * Math.min(1, support / 8),
        support,
      })
    }
  const lights: typeof candidates = []
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (
      lights.some(
        (l) => Math.hypot((l.x - c.x) * width, (l.y - c.y) * height) < 7
      )
    )
      continue
    lights.push(c)
    if (lights.length === maxLights) break
  }
  const reference = new Float32Array(grid * grid).fill(-1)
  for (let i = 0; i < reference.length; i++) {
    const x = left + Math.floor((((i % grid) + 0.5) * width) / grid)
    const y = top + Math.floor(((Math.floor(i / grid) + 0.5) * height) / grid)
    const j = y * n + x
    if (data[j * 4 + 3] >= 100) reference[i] = lightness[j] / 255
  }
  // Estimate ambient brightness and the direction of broad illumination
  // separately from small emitters. Transparent padding contributes neither.
  let sum = 0,
    area = 0,
    weight = 0,
    horizontal = 0,
    vertical = 0
  const tint = new Color(0, 0, 0)
  for (let i = 0; i < reference.length; i++) {
    const value = reference[i]
    if (value < 0) continue
    area++
    sum += value
    const w = value ** 3
    weight += w
    horizontal += w * (((i % grid) + 0.5) / grid - 0.5)
    vertical += w * (0.5 - (Math.floor(i / grid) + 0.5) / grid)
    const x = left + Math.floor((((i % grid) + 0.5) * width) / grid)
    const y = top + Math.floor(((Math.floor(i / grid) + 0.5) * height) / grid)
    const index = 4 * (y * n + x)
    tint.r += w * data[index]
    tint.g += w * data[index + 1]
    tint.b += w * data[index + 2]
  }
  tint
    .multiplyScalar(1 / Math.max(1, tint.r, tint.g, tint.b))
    .convertSRGBToLinear()
  tint.lerp(new Color(1, 1, 1), 0.35)
  return {
    lights,
    reference,
    aspect: width / height,
    brightness: sum / Math.max(1, area),
    tint,
    horizontal: horizontal / Math.max(1, weight),
    vertical: vertical / Math.max(1, weight),
  }
}

type Sample = { position: Vector3; color: Color }

// Use the original surfaces only. The viewer adds a duplicate glass pass.
function sampleModel(root: Object3D, overlays: Set<Mesh>) {
  const meshes: Mesh[] = []
  let total = 0
  root.updateMatrixWorld(true)
  root.traverse((object) => {
    const mesh = object as Mesh
    if (
      !mesh.isMesh ||
      overlays.has(mesh) ||
      !mesh.geometry.attributes.position
    )
      return
    meshes.push(mesh)
    total += mesh.geometry.attributes.position.count
  })
  const samples: Sample[] = []
  const uv = new Vector2()
  for (const mesh of meshes) {
    const { position, uv: coords } = mesh.geometry.attributes
    const mat = (
      Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    ) as MeshStandardMaterial
    const map = mat.map
    const data =
      map?.image && coords ? pixels(map.image as CanvasImageSource, 512) : null
    if (map?.matrixAutoUpdate) map.updateMatrix()
    const stride = Math.max(1, total / 48000)
    for (let k = 0; k < position.count; k += stride) {
      const i = Math.floor(k)
      const point = new Vector3()
        .fromBufferAttribute(position, i)
        .applyMatrix4(mesh.matrixWorld)
      const color = new Color(0.5, 0.5, 0.5)
      if (data && map) {
        uv.set(coords.getX(i), coords.getY(i))
        map.transformUv(uv)
        const j =
          4 *
          (Math.min(511, Math.floor(uv.y * 512)) * 512 +
            Math.min(511, Math.floor(uv.x * 512)))
        color.setRGB(data[j] / 255, data[j + 1] / 255, data[j + 2] / 255)
      }
      samples.push({ position: point, color })
    }
  }
  return samples
}

// Fit an orthographic view independently of the user's orbit camera. A small
// depth buffer keeps the nearest surface sample in each projected cell.
function project(
  samples: Sample[],
  azimuth: number,
  elevation: number,
  input: ReturnType<typeof analyze>
) {
  const direction = new Vector3().setFromSphericalCoords(
    1,
    Math.PI / 2 - elevation,
    azimuth
  )
  const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth))
  const down = right.clone().cross(direction)
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity
  for (const { position: p } of samples) {
    const x = p.dot(right),
      y = p.dot(down)
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const width = Math.max(1e-6, x1 - x0),
    height = Math.max(1e-6, y1 - y0)
  const visible = new Array<Sample | undefined>(grid * grid)
  const depth = new Float32Array(grid * grid).fill(-Infinity)
  for (const sample of samples) {
    const p = sample.position
    const x = Math.min(
      grid - 1,
      Math.floor(((p.dot(right) - x0) * grid) / width)
    )
    const y = Math.min(
      grid - 1,
      Math.floor(((p.dot(down) - y0) * grid) / height)
    )
    const i = y * grid + x,
      z = p.dot(direction)
    if (z > depth[i]) {
      depth[i] = z
      visible[i] = sample
    }
  }
  let loss = 0
  for (let i = 0; i < visible.length; i++) {
    const c = visible[i]?.color,
      ref = input.reference[i]
    if (c && ref >= 0)
      loss += Math.abs(0.299 * c.r + 0.587 * c.g + 0.114 * c.b - ref)
    else if (c || ref >= 0) loss += 0.75
  }
  loss =
    loss / visible.length +
    0.16 * Math.abs(Math.log(width / height / input.aspect))
  return { visible, loss, direction, width, height, azimuth, elevation }
}

export async function reconstructLighting(
  url: string,
  root: Object3D,
  modelSize: number,
  overlays: Set<Mesh>,
  signal: AbortSignal
) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error("Image unavailable")
  const image = await createImageBitmap(await response.blob())
  let input: ReturnType<typeof analyze>
  try {
    signal.throwIfAborted()
    input = analyze(pixels(image, resolution))
    input.aspect *= image.width / image.height
  } finally {
    image.close()
  }
  if (!input.brightness || !Number.isFinite(input.aspect)) return null
  const samples = sampleModel(root, overlays)
  if (!samples.length) return null
  let best = project(samples, 0, 0, input)
  for (let a = 0; a < 16; a++) {
    // Yield between batches so the user can cancel or switch models.
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    signal.throwIfAborted()
    for (const e of [0, 20, 35, 55, -20]) {
      const view = project(
        samples,
        (a * Math.PI) / 8,
        (e * Math.PI) / 180,
        input
      )
      if (view.loss < best.loss) best = view
    }
  }
  const { azimuth, elevation } = best
  for (const a of [-1, 0, 1])
    for (const e of [-1, 0, 1]) {
      const view = project(
        samples,
        azimuth + (a * Math.PI) / 32,
        elevation + (e * Math.PI) / 24,
        input
      )
      if (view.loss < best.loss) best = view
    }
  const surfaces: Color[] = []
  const sources: Vector4[] = [],
    colors: Color[] = []
  const span = Math.max(best.width, best.height)
  for (const light of input.lights) {
    let match: Sample | undefined
    let cost = Infinity
    const target = light.color.clone().convertLinearToSRGB()
    // Neutral highlights are often reflections on paper, glass or walls.
    if (Math.min(target.r, target.g, target.b) > 0.78) continue
    for (let i = 0; i < best.visible.length; i++) {
      const sample = best.visible[i]
      if (!sample) continue
      const distance = Math.hypot(
        ((i % grid) + 0.5) / grid - light.x,
        (Math.floor(i / grid) + 0.5) / grid - light.y
      )
      if (distance > 0.04) continue
      const c = sample.color
      const peak = Math.max(c.r, c.g, c.b, 0.01)
      if (peak < 0.34 || Math.min(c.r, c.g, c.b) > peak * 0.84) continue
      const difference = Math.hypot(
        c.r / peak - target.r,
        c.g / peak - target.g,
        c.b / peak - target.b
      )
      if (difference > 0.43) continue
      const score = distance + 0.055 * difference - 0.009 * peak
      if (score < cost) {
        match = sample
        cost = score
      }
    }
    if (!match || cost > 0.038) continue
    const point = match.position
    const radius = span * (0.012 + light.support * 0.0009)
    if (
      sources.some(
        (s) =>
          Math.hypot(s.x - point.x, s.y - point.y, s.z - point.z) < radius + s.w
      )
    )
      continue
    surfaces.push(match.color.clone().convertSRGBToLinear())
    sources.push(new Vector4(point.x, point.y, point.z, radius))
    colors.push(
      light.color.clone().multiplyScalar(Math.min(0.85, light.score / 140))
    )
  }
  const group = new Group()
  const right = new Vector3(Math.cos(best.azimuth), 0, -Math.sin(best.azimuth))
  const up = best.direction.clone().cross(right)
  const key = new DirectionalLight(input.tint, 0.85 + 2 * input.brightness)
  key.position
    .copy(best.direction)
    .multiplyScalar(0.55)
    .addScaledVector(right, 5 * input.horizontal)
    .addScaledVector(up, 0.45 + 4 * input.vertical)
    .setLength(modelSize)
  // The centered model fits inside a sphere with the bounding-box diagonal
  // as its diameter, regardless of the inferred light direction.
  const extent = modelSize * 0.53
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, {
    left: -extent,
    right: extent,
    top: extent,
    bottom: -extent,
    near: modelSize - extent,
    far: modelSize + extent,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = modelSize * 0.0008
  key.shadow.bias = -0.00015
  key.shadow.radius = 2
  key.shadow.autoUpdate = false
  key.shadow.needsUpdate = true
  group.add(key)
  // Local illumination is bounded in the surface shader. Inverse-square
  // point lights can blow out glass when placed close to the mesh.
  const count = sources.length
  const baseIntensity = key.intensity
  const intensity = { value: 1 }
  return {
    group,
    count,
    setIntensity(value: number) {
      key.intensity = baseIntensity * value
      intensity.value = value
    },
    refreshShadows() {
      key.shadow.needsUpdate = true
    },
    environmentScale: Math.min(0.92, 0.58 + 0.48 * input.brightness),
    compile(shader: Parameters<MeshStandardMaterial["onBeforeCompile"]>[0]) {
      if (!count) return
      shader.uniforms.imageLightIntensity = intensity
      shader.uniforms.imageSources = { value: sources }
      shader.uniforms.imageColors = { value: colors }
      shader.uniforms.imageSurfaces = { value: surfaces }
      shader.fragmentShader = `
        uniform float imageLightIntensity;
        uniform vec4 imageSources[${count}];
        uniform vec3 imageColors[${count}];
        uniform vec3 imageSurfaces[${count}];
        ${shader.fragmentShader}`.replace(
        "#include <emissivemap_fragment>",
        `
        #include <emissivemap_fragment>
        #ifdef USE_MAP
        // Compare against the original texel before the editor's tint.
        vec3 texel = sampledDiffuseColor.rgb;
        float peak = max(max(texel.r,texel.g),texel.b);
        vec3 chroma = texel / max(peak,0.001);
        vec3 glow = vec3(0.0);
        vec3 bounce = vec3(0.0);
        for(int i=0;i<${count};i++){
          vec4 source=imageSources[i];
          vec3 delta=((viewMatrix*vec4(source.xyz,1.0)).xyz+vViewPosition)/source.w;
          float d2=dot(delta,delta);
          vec3 surface = imageSurfaces[i];
          float refPeak = max(max(surface.r,surface.g),surface.b);
          float similarity = 1.0-smoothstep(0.10,0.42,
            distance(chroma,surface/max(refPeak,0.001)));
          float detail = smoothstep(0.18,1.25,peak/max(refPeak,0.001));
          float mask = similarity * detail * exp(-0.5*d2);
          glow = max(glow,imageColors[i]*mask);
          float facing=max(0.0,dot(normal,delta)*inversesqrt(max(0.001,d2)));
          bounce += imageColors[i] * facing * exp(-0.12*d2);
        }
        totalEmissiveRadiance += imageLightIntensity *
          (2.8*glow + 1.15*diffuseColor.rgb*min(bounce,vec3(1.0)));
        #endif`
      )
    },
    dispose() {
      group.removeFromParent()
      key.shadow.dispose()
    },
  }
}
