"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import type {
  Object3D,
  Mesh,
  Texture,
  Material,
  MeshStandardMaterial,
  MeshPhysicalMaterial,
} from "three"
import {
  defaultModelRenderSettings,
  type ModelRenderSettings,
} from "./model-controls/settings"
import { readGlassMask } from "./model-controls/texture-masks"
import { Alert, AlertDescription } from "@/components/ui/alert"
import ModelLoading from "./ModelLoading"

function disposeModel(root: Object3D) {
  const geometries = new Set<Mesh["geometry"]>()
  const textures = new Set<Texture>()
  const materials = new Set<Material>()
  root.traverse((object) => {
    const mesh = object as Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    if (mesh.material) {
      for (const material of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]) {
        materials.add(material)
        for (const value of Object.values(material)) {
          if (
            value &&
            typeof value === "object" &&
            "isTexture" in value &&
            value.isTexture
          )
            textures.add(value as Texture)
        }
      }
    }
  })
  geometries.forEach((geometry) => geometry.dispose())
  textures.forEach((texture) => {
    const image = texture.source.data
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap)
      image.close()
    texture.dispose()
  })
  materials.forEach((material) => material.dispose())
}

export default function ModelViewer({
  url,
  settings = defaultModelRenderSettings,
  showDownloadHint = true,
}: {
  url: string
  settings?: ModelRenderSettings
  showDownloadHint?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const applySettings = useRef<((value: ModelRenderSettings) => void) | null>(
    null
  )
  const applyLatestSettings = useEffectEvent(() =>
    applySettings.current?.(settings)
  )

  useEffect(() => {
    applySettings.current?.(settings)
  }, [settings])

  useEffect(() => {
    const host = container.current
    if (!host) return
    const abort = new AbortController()
    let disposed = false
    let cleanup = () => {}

    async function start() {
      const [THREE, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }] =
        await Promise.all([
          import("three"),
          import("three/addons/loaders/GLTFLoader.js"),
          import("three/addons/controls/OrbitControls.js"),
          import("three/addons/environments/RoomEnvironment.js"),
        ])
      if (disposed || !host) return
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.domElement.setAttribute(
        "aria-label",
        "Interactive 3D model. Drag to rotate and scroll to zoom."
      )
      renderer.domElement.setAttribute("role", "img")
      renderer.domElement.tabIndex = 0
      host.appendChild(renderer.domElement)
      const initialWidth = Math.max(host.clientWidth, 1)
      const initialHeight = Math.max(host.clientHeight, 1)
      renderer.setSize(initialWidth, initialHeight)
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(
        40,
        initialWidth / initialHeight,
        0.01,
        100
      )
      camera.position.set(1.5, 1, 2)
      const controls = new OrbitControls(camera, renderer.domElement)
      controls.listenToKeyEvents(renderer.domElement)
      controls.enableDamping = true
      const pmrem = new THREE.PMREMGenerator(renderer)
      const room = new RoomEnvironment()
      const environment = pmrem.fromScene(room)
      scene.environment = environment.texture
      room.dispose()
      pmrem.dispose()
      let asset: Object3D | null = null
      const glassTextures = new Map<Texture, Texture | null>()
      const resize = new ResizeObserver(() => {
        const width = Math.max(host.clientWidth, 1),
          height = Math.max(host.clientHeight, 1)
        renderer.setSize(width, height)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      })
      resize.observe(host)
      renderer.setAnimationLoop(() => {
        controls.update()
        renderer.render(scene, camera)
      })
      cleanup = () => {
        applySettings.current = null
        resize.disconnect()
        renderer.setAnimationLoop(null)
        controls.dispose()
        if (asset) disposeModel(asset)
        for (const texture of glassTextures.values()) texture?.dispose()
        environment.dispose()
        renderer.dispose()
        renderer.domElement.remove()
      }
      const response = await fetch(url, { signal: abort.signal })
      if (!response.ok) throw new Error("The model could not be downloaded.")
      const bytes = await response.arrayBuffer()
      if (disposed) return
      const gltf = await new GLTFLoader().parseAsync(bytes, "")
      if (disposed) {
        disposeModel(gltf.scene)
        return
      }
      asset = gltf.scene
      const originals = new Map<
        MeshStandardMaterial,
        {
          color: MeshStandardMaterial["color"]
          adjustments: {
            roughness: { value: number }
            metalness: { value: number }
            useGlassMask: { value: boolean }
            glassOpacity: { value: Texture | null }
          }
          opacity: number
          transparent: boolean
          depthWrite: boolean
          nativeGlass: boolean
          transmission: number | undefined
        }
      >()
      function configureMaterial(
        pbr: MeshStandardMaterial,
        textureAlphaPass?: "solid" | "translucent"
      ) {
        if (originals.has(pbr)) return
        const adjustments = {
          roughness: { value: 0 },
          metalness: { value: 0 },
          useGlassMask: { value: false },
          glassOpacity: { value: null as Texture | null },
        }
        // Offset sampled PBR values to avoid saturating the material factors.
        pbr.onBeforeCompile = (shader) => {
          shader.uniforms.roughnessAdjustment = adjustments.roughness
          shader.uniforms.metalnessAdjustment = adjustments.metalness
          shader.fragmentShader = `
              uniform float roughnessAdjustment;
              uniform float metalnessAdjustment;
            ${shader.fragmentShader}`
            .replace(
              "#include <roughnessmap_fragment>",
              `#include <roughnessmap_fragment>
                roughnessFactor = clamp(roughnessFactor + roughnessAdjustment, 0.0, 1.0);`
            )
            .replace(
              "#include <metalnessmap_fragment>",
              `#include <metalnessmap_fragment>
                metalnessFactor = clamp(metalnessFactor + metalnessAdjustment, 0.0, 1.0);`
            )
          if (textureAlphaPass) {
            shader.uniforms.useGlassMask = adjustments.useGlassMask
            shader.uniforms.glassOpacity = adjustments.glassOpacity
            const comparison = textureAlphaPass === "solid" ? "<" : ">="
            shader.fragmentShader = `
              uniform bool useGlassMask;
              uniform sampler2D glassOpacity;
              ${shader.fragmentShader}`.replace(
              "#include <alphatest_fragment>",
              `#include <alphatest_fragment>
                if (useGlassMask) {
                  diffuseColor.a = opacity * texture2D(glassOpacity, vMapUv).r;
                  if (diffuseColor.a ${comparison} opacity * (254.5 / 255.0)) discard;
                  if (diffuseColor.a <= 0.0) discard;
                } else {
                  diffuseColor.a = opacity;
                }`
            )
          }
        }
        pbr.customProgramCacheKey = () =>
          `rhapsody-pbr-adjustments-${textureAlphaPass ?? "default"}`
        const transmission =
          "transmission" in pbr
            ? (pbr as MeshPhysicalMaterial).transmission
            : undefined
        originals.set(pbr, {
          color: pbr.color.clone(),
          adjustments,
          opacity: pbr.opacity,
          transparent: pbr.transparent,
          depthWrite: pbr.depthWrite,
          nativeGlass:
            !textureAlphaPass && (pbr.transparent || (transmission ?? 0) > 0),
          transmission,
        })
      }

      const translucentMeshes: Array<{
        parent: Object3D
        mesh: Mesh
        source: Texture
      }> = []
      const translucentMaterials = new Map<
        MeshStandardMaterial,
        MeshStandardMaterial
      >()
      asset.traverse((object) => {
        const mesh = object as Mesh
        if (!mesh.isMesh) return
        if (Array.isArray(mesh.material)) {
          for (const material of mesh.material) {
            const pbr = material as MeshStandardMaterial
            if (pbr.isMeshStandardMaterial) configureMaterial(pbr)
          }
          return
        }
        const pbr = mesh.material as MeshStandardMaterial
        if (!pbr.isMeshStandardMaterial) return
        // TRELLIS bakes alpha into one base-color texture and exports it as opaque.
        if (!mesh.parent || !pbr.map || pbr.transparent || pbr.alphaTest > 0) {
          configureMaterial(pbr)
          return
        }
        let translucent = translucentMaterials.get(pbr)
        if (!translucent) {
          translucent = pbr.clone()
          translucent.transparent = true
          translucent.depthWrite = false
          translucentMaterials.set(pbr, translucent)
          configureMaterial(translucent, "translucent")
        }
        // Let solid texels write depth before blending the translucent ones.
        configureMaterial(pbr, "solid")
        const overlay = mesh.clone(false)
        overlay.material = translucent
        translucentMeshes.push({
          parent: mesh.parent,
          mesh: overlay,
          source: pbr.map,
        })
      })
      for (const { parent, mesh } of translucentMeshes) parent.add(mesh)
      function createMaskTexture(
        source: Texture,
        mask: NonNullable<ReturnType<typeof readGlassMask>>
      ) {
        const texture = new THREE.DataTexture(
          mask.data,
          mask.width,
          mask.height,
          THREE.RedFormat
        )
        texture.flipY = source.flipY
        texture.wrapS = source.wrapS
        texture.wrapT = source.wrapT
        texture.minFilter = THREE.LinearFilter
        texture.magFilter = THREE.LinearFilter
        texture.needsUpdate = true
        return texture
      }
      for (const { source } of translucentMeshes) {
        if (!glassTextures.has(source)) {
          const mask = readGlassMask(source)
          glassTextures.set(source, mask && createMaskTexture(source, mask))
        }
      }
      for (const [material, { adjustments }] of originals) {
        const source = material.map
        if (!source) continue
        const glassMask = glassTextures.get(source)
        adjustments.glassOpacity.value = glassMask ?? null
      }
      applySettings.current = (value) => {
        const tint = new THREE.Color(value.tint)
        for (const { mesh, source } of translucentMeshes) {
          mesh.visible =
            value.textureTransparency && Boolean(glassTextures.get(source))
        }
        for (const [material, original] of originals) {
          material.color.copy(original.color).multiply(tint)
          original.adjustments.roughness.value = value.roughness
          original.adjustments.metalness.value = value.metalness
          original.adjustments.useGlassMask.value =
            value.textureTransparency &&
            Boolean(original.adjustments.glassOpacity.value)
          const glassDisabled =
            original.nativeGlass && !value.textureTransparency
          material.opacity =
            (glassDisabled ? 1 : original.opacity) * value.opacity
          if (original.transmission !== undefined) {
            const physical = material as MeshPhysicalMaterial
            physical.transmission = glassDisabled ? 0 : original.transmission
          }
          const transparent =
            (!glassDisabled && original.transparent) || value.opacity < 1
          if (material.transparent !== transparent) {
            material.transparent = transparent
            material.needsUpdate = true
          }
          material.depthWrite =
            value.opacity < 1 ? false : glassDisabled || original.depthWrite
        }
        renderer.toneMappingExposure = value.exposure
        scene.environmentIntensity = value.environment
      }
      applyLatestSettings()
      const box = new THREE.Box3().setFromObject(asset)
      if (box.isEmpty()) throw new Error("The model has no visible geometry.")
      const size = box.getSize(new THREE.Vector3()).length()
      const center = box.getCenter(new THREE.Vector3())
      asset.position.sub(center)
      scene.add(asset)
      const distance =
        Math.max(size, 0.1) /
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
        Math.min(camera.aspect, 1)
      camera.position.set(distance * 0.7, distance * 0.4, distance)
      camera.near = Math.max(size / 1000, 0.001)
      camera.far = Math.max(size * 100, 10)
      camera.updateProjectionMatrix()
      controls.minDistance = size * 0.1
      controls.maxDistance = size * 10
      controls.target.set(0, 0, 0)
      controls.update()
      setLoaded(true)
    }
    void start().catch((cause) => {
      cleanup()
      cleanup = () => {}
      if (!disposed)
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to display this model."
        )
    })
    return () => {
      disposed = true
      abort.abort()
      cleanup()
    }
  }, [url])

  return (
    <div className="relative flex min-h-0 flex-1">
      <div ref={container} className="absolute inset-0" />
      {!loaded && !error && <ModelLoading />}
      {error && (
        <div className="absolute inset-x-3 top-1/2 -translate-y-1/2">
          <Alert variant="destructive">
            <AlertDescription>
              {error}{showDownloadHint && " You can still try downloading the GLB."}
            </AlertDescription>
          </Alert>
        </div>
      )}
      {loaded && (
        <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-muted-foreground">
          Drag to rotate · Scroll to zoom
        </p>
      )}
    </div>
  )
}
