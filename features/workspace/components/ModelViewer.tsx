"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import type {
  Object3D,
  Mesh,
  Texture,
  Material,
  MeshStandardMaterial,
} from "three"
import {
  defaultModelRenderSettings,
  type ModelRenderSettings,
} from "./model-controls/settings"
import { Alert, AlertDescription } from "@/components/ui/alert"
import ModelLoading from "./ModelLoading"

function disposeModel(root: Object3D) {
  const textures = new Set<Texture>()
  const materials = new Set<Material>()
  root.traverse((object) => {
    const mesh = object as Mesh
    mesh.geometry?.dispose()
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
}: {
  url: string
  settings?: ModelRenderSettings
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
          }
          opacity: number
          transparent: boolean
          depthWrite: boolean
        }
      >()
      asset.traverse((object) => {
        const mesh = object as Mesh
        if (!mesh.material) return
        for (const material of Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material]) {
          const pbr = material as MeshStandardMaterial
          if (!pbr.isMeshStandardMaterial || originals.has(pbr)) continue
          const adjustments = {
            roughness: { value: 0 },
            metalness: { value: 0 },
          }
          // Offset the sampled PBR values; changing the material factors instead
          // can saturate at 1 before the texture has been sampled.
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
          }
          pbr.customProgramCacheKey = () => "rhapsody-pbr-adjustments-v1"
          originals.set(pbr, {
            color: pbr.color.clone(),
            adjustments,
            opacity: pbr.opacity,
            transparent: pbr.transparent,
            depthWrite: pbr.depthWrite,
          })
        }
      })
      applySettings.current = (value) => {
        const tint = new THREE.Color(value.tint)
        for (const [material, original] of originals) {
          material.color.copy(original.color).multiply(tint)
          original.adjustments.roughness.value = value.roughness
          original.adjustments.metalness.value = value.metalness
          material.opacity = original.opacity * value.opacity
          const transparent = original.transparent || value.opacity < 1
          if (material.transparent !== transparent) {
            material.transparent = transparent
            material.needsUpdate = true
          }
          material.depthWrite = value.opacity < 1 ? false : original.depthWrite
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
        <div className="absolute inset-x-3 top-3">
          <Alert variant="destructive">
            <AlertDescription>
              {error} You can still try downloading the GLB.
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
