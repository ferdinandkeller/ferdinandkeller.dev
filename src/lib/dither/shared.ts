// Shared between the WebGPU and WebGL2 backends.
//
// The canvas has ONE PIXEL PER DITHER DOT and the browser scales it up with
// `image-rendering: pixelated`. A dot is 2 CSS px (4×4 device px on a retina
// screen), so this is ~16× fewer pixels to shade, copy to the compositor and
// reallocate on resize than rendering at device resolution.

export type Layout = {
  /** canvas size, in dots */
  cols: number
  rows: number
  /** CSS px per dot (a whole number of device px) */
  cellCss: number
  /** wide screens: subject on the right, text on the left */
  side: boolean
  /** where the face goes on the canvas, 0..1 */
  anchor: { x: number; y: number }
}

export type Scene = {
  photo: HTMLImageElement
  /** photo width / height */
  aspect: number
  /** face position in the photo, 0..1 */
  focus: { x: number; y: number }
}

export type Frame = {
  time: number
  /** 0..1 "developing" intro */
  reveal: number
  /** dot colour, 0..1 */
  ink: [number, number, number]
  /** 1 on a light page, 0 on a dark one */
  bgLum: number
}

export interface Backend {
  readonly kind: "webgpu" | "webgl"
  resize(layout: Layout): void
  draw(frame: Frame): void
  destroy(): void
}

export function computeLayout(
  width: number,
  height: number,
  dpr: number,
  cellCss: number,
  focus: { x: number; y: number }
): Layout {
  const cellDevice = Math.max(1, Math.round(cellCss * dpr))
  const cell = cellDevice / dpr
  const side = width / height > 1.05
  return {
    cols: Math.max(1, Math.ceil(width / cell)),
    rows: Math.max(1, Math.ceil(height / cell)),
    cellCss: cell,
    side,
    anchor: { x: side ? 0.7 : 0.5, y: focus.y }
  }
}
