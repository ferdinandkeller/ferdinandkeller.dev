// Mounts the dithered header: picks a backend (WebGPU, else WebGL2), keeps the
// canvas sized to the header (one pixel per dot) and runs the animation at the
// display's refresh rate.

import { computeLayout, type Backend, type Layout, type Scene } from "./shared"
import { createWebGLBackend } from "./webgl"
import { createWebGPUBackend } from "./webgpu"

export type DitherOptions = {
  photo: string
  /** photo width / height */
  aspect: number
  /** face position in the photo, 0..1 */
  focus: { x: number; y: number }
  /** dot size in CSS px */
  cell?: number
  /** force a backend (debugging: `?dither=webgl`) */
  prefer?: "webgpu" | "webgl"
  /** called once the first frame is on screen */
  onReady?: (kind: Backend["kind"]) => void
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.trim().replace("#", "")
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h
  const n = parseInt(full.slice(0, 6), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const luminance = ([r, g, b]: [number, number, number]) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b

async function loadImage(src: string) {
  const img = new Image()
  img.decoding = "async"
  img.src = src
  await img.decode()
  return img
}

/**
 * Resolves to a cleanup function, or null when neither WebGPU nor WebGL2 is
 * available (the caller keeps showing the static fallback). The canvas must sit
 * in a positioned element that defines the header size.
 */
export async function mountDither(
  canvas: HTMLCanvasElement,
  options: DitherOptions
): Promise<(() => void) | null> {
  const host = canvas.parentElement
  if (!host) return null
  const scene: Scene = {
    photo: await loadImage(options.photo),
    aspect: options.aspect,
    focus: options.focus
  }

  // ---- backend ----------------------------------------------------------------
  let backend: Backend | null = null
  if (options.prefer !== "webgl") {
    try {
      backend = await createWebGPUBackend(canvas, scene)
    } catch (error) {
      console.warn("WebGPU setup failed, falling back to WebGL2", error)
    }
    if (!backend) {
      // a canvas is tied to the first context type requested from it
      const fresh = canvas.cloneNode() as HTMLCanvasElement
      canvas.replaceWith(fresh)
      canvas = fresh
    }
  }
  backend ??= createWebGLBackend(canvas, scene)
  if (!backend) return null
  const gpu = backend

  // ---- state ------------------------------------------------------------------
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
  const cellCss = options.cell ?? 2
  let layout: Layout | null = null
  let ink: [number, number, number] = [1, 1, 1]
  let bgLum = 0
  let visible = true
  let raf = 0
  let last = performance.now()
  let time = 0
  let reveal = reducedMotion.matches ? 1 : 0
  let ready = false

  const readColors = () => {
    const style = getComputedStyle(canvas)
    const bg = hexToRgb(style.getPropertyValue("--bg") || "#ffffff")
    ink = hexToRgb(style.getPropertyValue("--fg") || "#000000")
    bgLum = luminance(bg) > luminance(ink) ? 1 : 0
  }
  readColors()

  /** Only touches the canvas when the dot grid actually changes. */
  const resize = () => {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height) return
    const next = computeLayout(width, height, window.devicePixelRatio || 1, cellCss, scene.focus)
    if (
      layout &&
      next.cols === layout.cols &&
      next.rows === layout.rows &&
      next.cellCss === layout.cellCss &&
      next.side === layout.side
    )
      return
    layout = next
    // slightly larger than the header (up to one dot); the header clips it
    canvas.style.width = `${next.cols * next.cellCss}px`
    canvas.style.height = `${next.rows * next.cellCss}px`
    gpu.resize(next)
  }

  const draw = () => {
    if (!layout) return
    gpu.draw({ time, reveal, ink, bgLum })
    if (!ready) {
      ready = true
      options.onReady?.(gpu.kind)
    }
  }

  // The shimmer is dots flipping slowly: ~30 fps looks identical to 120 and
  // spares the GPU and compositor. The intro sweep is real motion, so it runs
  // at the display rate; resizes and theme changes redraw immediately anyway.
  const SHIMMER_INTERVAL = 1000 / 30
  let lastDraw = 0

  const frame = (now: number) => {
    raf = 0
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    const still = reducedMotion.matches
    if (!still) time += dt
    const revealing = reveal < 1
    reveal = still ? 1 : Math.min(1, reveal + dt / 1.6)
    // small tolerance so a 120 Hz display lands on every 4th frame, not every 5th
    if (revealing || still || now - lastDraw >= SHIMMER_INTERVAL - 2) {
      lastDraw = now
      draw()
    }
    // with reduced motion a single static frame is enough
    if (visible && !document.hidden && !still) schedule()
  }

  const schedule = () => {
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
  }

  // ---- events -----------------------------------------------------------------
  // Resizing wipes the canvas, and ResizeObserver runs *after* this frame's
  // requestAnimationFrame callbacks: redraw right here, before the browser
  // paints, or every resize step shows an empty canvas.
  const resizeObserver = new ResizeObserver(() => {
    resize()
    draw()
    schedule()
  })
  resizeObserver.observe(host)

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true
    if (visible) schedule()
  })
  intersection.observe(host)

  const onTheme = () => {
    readColors()
    draw()
    schedule()
  }
  const themeObserver = new MutationObserver(onTheme)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"]
  })
  const colorScheme = matchMedia("(prefers-color-scheme: dark)")
  const onVisibility = () => {
    if (!document.hidden) schedule()
  }

  colorScheme.addEventListener("change", onTheme)
  reducedMotion.addEventListener("change", schedule)
  document.addEventListener("visibilitychange", onVisibility)

  resize()
  draw()
  schedule()

  return () => {
    cancelAnimationFrame(raf)
    resizeObserver.disconnect()
    intersection.disconnect()
    themeObserver.disconnect()
    colorScheme.removeEventListener("change", onTheme)
    reducedMotion.removeEventListener("change", schedule)
    document.removeEventListener("visibilitychange", onVisibility)
    gpu.destroy()
  }
}
