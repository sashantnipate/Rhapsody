import * as THREE from "three"

// This module is loaded only after the authentication UI has hydrated.
export function mountSculpture(host: HTMLDivElement) {
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true })
  if (!context) return () => {}

  const renderer = new THREE.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.35
  canvas.className = "block size-full"
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 30)
  camera.position.set(0, 0.15, 8.4)
  camera.lookAt(0, 0, 0)

  const source = new THREE.TorusKnotGeometry(1.05, 0.35, 160, 20, 2, 3)
  const surface = source.toNonIndexed()
  source.dispose()
  const positions = surface.getAttribute("position")
  const normals = surface.getAttribute("normal")
  const solidPositions: number[] = []
  const wirePositions: number[] = []
  const solidNormals: number[] = []
  const wireNormals: number[] = []
  // One continuous object shifts from a finished surface into its construction mesh.
  for (let i = 0; i < positions.count; i += 3) {
    const x =
      (positions.getX(i) + positions.getX(i + 1) + positions.getX(i + 2)) / 3
    const targetPositions = x > 0.45 ? wirePositions : solidPositions
    const targetNormals = x > 0.45 ? wireNormals : solidNormals
    for (let j = i; j < i + 3; j++) {
      targetPositions.push(
        positions.getX(j),
        positions.getY(j),
        positions.getZ(j)
      )
      targetNormals.push(normals.getX(j), normals.getY(j), normals.getZ(j))
    }
  }
  surface.dispose()
  // Batch the two surfaces into two draw calls rather than one per triangle.
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([...solidPositions, ...wirePositions], 3)
  )
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute([...solidNormals, ...wireNormals], 3)
  )
  geometry.addGroup(0, solidPositions.length / 3, 0)
  geometry.addGroup(solidPositions.length / 3, wirePositions.length / 3, 1)
  const solid = new THREE.MeshStandardMaterial({
    roughness: 0.32,
    metalness: 0.12,
  })
  const wire = new THREE.MeshBasicMaterial({
    wireframe: true,
    transparent: true,
    opacity: 0.75,
  })
  const sculpture = new THREE.Mesh(geometry, [solid, wire])
  sculpture.rotation.set(0.25, -0.35, -0.4)
  sculpture.castShadow = true
  const turntable = new THREE.Group()
  turntable.add(sculpture)
  scene.add(turntable)

  const ambient = new THREE.HemisphereLight(0xffffff, 0x667588, 2.2)
  scene.add(ambient)
  const key = new THREE.DirectionalLight(0xffffff, 4)
  key.position.set(-3, 5, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.left = -4
  key.shadow.camera.right = 4
  key.shadow.camera.top = 4
  key.shadow.camera.bottom = -4
  key.shadow.normalBias = 0.04
  key.shadow.radius = 4
  scene.add(key)
  const fill = new THREE.DirectionalLight(0xffffff, 2)
  fill.position.set(3, 1, -2)
  scene.add(fill)

  const floorGeometry = new THREE.PlaneGeometry(200, 200)
  const floorMaterial = new THREE.ShadowMaterial({ opacity: 0.09 })
  const floor = new THREE.Mesh(floorGeometry, floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -2
  floor.receiveShadow = true
  scene.add(floor)

  const fallback = host.parentElement?.querySelector<HTMLElement>(
    "[data-sculpture-fallback]"
  )
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
  let frame = 0
  let previous = 0
  let elapsed = 0
  let pointerX = 0
  let pointerY = 0
  let lost = false
  let inView = true

  function render(time = 0) {
    frame = 0
    if (lost || document.hidden || !inView) return
    const delta = previous ? Math.min((time - previous) / 1000, 0.05) : 0
    previous = time
    if (!motion.matches) {
      elapsed += delta
      const ease = 1 - Math.exp(-delta * 4)
      turntable.rotation.y += (pointerX * 0.16 - turntable.rotation.y) * ease
      turntable.rotation.x += (pointerY * 0.1 - turntable.rotation.x) * ease
      sculpture.rotation.y = -0.35 + elapsed * 0.09
    }
    renderer.render(scene, camera)
    if (fallback) fallback.hidden = true
    if (!motion.matches) frame = requestAnimationFrame(render)
  }

  function requestRender() {
    if (!frame && !lost && !document.hidden && inView)
      frame = requestAnimationFrame(render)
  }

  function syncTheme() {
    // Resolve OKLCH CSS tokens through the browser to sRGB for Three.js.
    const probe = document.createElement("span")
    host.appendChild(probe)
    const sample = (token: string) => {
      probe.style.color = `var(${token})`
      const color = new THREE.Color()
      const pixel = document.createElement("canvas").getContext("2d")
      if (pixel) {
        pixel.fillStyle = getComputedStyle(probe).color
        pixel.fillRect(0, 0, 1, 1)
        const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data
        color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
      }
      return color
    }
    solid.color.copy(sample("--primary"))
    // The existing theme uses chart-2 for blue in light mode, chart-3 in dark mode.
    wire.color.copy(
      sample(
        document.documentElement.classList.contains("dark")
          ? "--chart-3"
          : "--chart-2"
      )
    )
    probe.remove()
    requestRender()
  }

  function resize() {
    const { width, height } = host.getBoundingClientRect()
    if (!width || !height) return
    renderer.setSize(width, height)
    camera.aspect = width / height
    camera.position.z = Math.max(7.7, 6.3 / camera.aspect)
    camera.updateProjectionMatrix()
    requestRender()
  }

  function onPointer(event: PointerEvent) {
    if (motion.matches) return
    const bounds = host.getBoundingClientRect()
    pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2
    pointerY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2
  }
  function resetPointer() {
    pointerX = 0
    pointerY = 0
  }
  function syncMotion() {
    cancelAnimationFrame(frame)
    frame = 0
    previous = 0
    if (motion.matches) {
      turntable.rotation.set(0, 0, 0)
      sculpture.rotation.set(0.25, -0.35, -0.4)
    }
    requestRender()
  }
  function visibility() {
    cancelAnimationFrame(frame)
    frame = 0
    previous = 0
    requestRender()
  }
  function contextLost(event: Event) {
    event.preventDefault()
    lost = true
    cancelAnimationFrame(frame)
    frame = 0
    canvas.hidden = true
    if (fallback) fallback.hidden = false
  }
  function contextRestored() {
    lost = false
    canvas.hidden = false
    previous = 0
    requestRender()
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    visibility()
  })
  intersectionObserver.observe(host)
  const themeObserver = new MutationObserver(syncTheme)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "style"],
  })
  host.addEventListener("pointermove", onPointer)
  host.addEventListener("pointerleave", resetPointer)
  canvas.addEventListener("webglcontextlost", contextLost)
  canvas.addEventListener("webglcontextrestored", contextRestored)
  document.addEventListener("visibilitychange", visibility)
  motion.addEventListener("change", syncMotion)
  syncTheme()
  resize()

  return () => {
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    intersectionObserver.disconnect()
    themeObserver.disconnect()
    host.removeEventListener("pointermove", onPointer)
    host.removeEventListener("pointerleave", resetPointer)
    canvas.removeEventListener("webglcontextlost", contextLost)
    canvas.removeEventListener("webglcontextrestored", contextRestored)
    document.removeEventListener("visibilitychange", visibility)
    motion.removeEventListener("change", syncMotion)
    geometry.dispose()
    solid.dispose()
    wire.dispose()
    floorGeometry.dispose()
    floorMaterial.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
    if (fallback) fallback.hidden = false
  }
}
