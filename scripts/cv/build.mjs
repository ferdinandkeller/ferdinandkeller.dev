// Builds the header of the printable CV (/cv): the same photo as the home
// page, rendered as a static 8×8 Bayer dither, with a window where the photo
// is left undithered (the face).
//
//   node scripts/cv/build.mjs [source.jpg]
//
// Writes:
//   src/assets/cv/dither.svg   the ink dots as ONE vector path (inlined by the page)
//   src/assets/cv/face.jpg     the undithered window, toned ink → paper, opaque
//   src/assets/cv/meta.json    band + window geometry, in mm (the page positions from it)
//
// Built for fast PDFs: a single filled path is the cheapest thing a viewer can
// draw (no image to decode or colour-convert on each repaint, sharp at any
// zoom), and nothing is transparent or blended.
//
// Same maths as src/lib/dither/dither.wgsl (tone curve, unsharp mask, Bayer 8×8
// with a frozen drift), so it reads as the same picture, frozen. Inside the
// window, the photo gets the exact tone the dots average to, so only the
// texture changes at the edge. Every number below is in mm on the A4 page.

import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

// face position in the source photo (same as scripts/portrait/build.mjs)
const FOCUS = { x: 0.643, y: 0.239 }

const PAGE_W = 210
const BAND_H = 88
const DOT = 0.5 // one dither dot, ≈ 2 CSS px like the site

const PHOTO_H = 132 // the photo's height on the page
const FACE = { x: 161, y: 37 } // where the face lands on the page

// the undithered window, relative to the face
const WINDOW = { left: -21, top: -21.5, width: 42, height: 52 }

const INK = [0x14, 0x14, 0x13] // --fg (light)
const PAPER = [0xff, 0xff, 0xff] // the CV sheet's --bg (cv.astro)

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const source = resolve(root, process.argv[2] ?? "photo.jpg")
const outDir = join(root, "src/assets/cv")
mkdirSync(outDir, { recursive: true })

const input = sharp(source).rotate().toColourspace("b-w")
const { width: srcW, height: srcH } = await input.clone().metadata()
const aspect = srcW / srcH
const PHOTO_W = PHOTO_H * aspect
const photoLeft = FACE.x - FOCUS.x * PHOTO_W
const photoTop = FACE.y - FOCUS.y * PHOTO_H

// ---------------------------------------------------------------- helpers --
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const fract = (x) => x - Math.floor(x)
const mix = (a, b, t) => a + (b - a) * t

const bayer2 = (x, y) =>
  fract(0.5 * Math.floor(x) + Math.floor(y) * Math.floor(y) * 0.75)
const bayer4 = (x, y) => bayer2(0.5 * x, 0.5 * y) * 0.25 + bayer2(x, y)
const bayer8 = (x, y) => bayer4(0.5 * x, 0.5 * y) * 0.25 + bayer2(x, y)

function hash(x, y) {
  let px = fract(x * 123.34)
  let py = fract(y * 456.21)
  const d = px * (px + 45.32) + py * (py + 45.32)
  px += d
  py += d
  return fract(px * py)
}
function noise(x, y) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const wx = fx * fx * (3 - 2 * fx)
  const wy = fy * fy * (3 - 2 * fy)
  return mix(
    mix(hash(ix, iy), hash(ix + 1, iy), wx),
    mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), wx),
    wy
  )
}

/** Greyscale photo resampled so one pixel = `mm` on the page, clamped past its edges. */
async function sampler(mm, blur = 0) {
  const w = Math.round(PHOTO_W / mm)
  const h = Math.round(PHOTO_H / mm)
  let img = input.clone().resize(w, h, { kernel: "lanczos3" })
  if (blur) img = img.blur(blur)
  const { data } = await img.raw().toBuffer({ resolveWithObject: true })
  return (x, y) => {
    const px = clamp(Math.floor((x - photoLeft) / mm), 0, w - 1)
    const py = clamp(Math.floor((y - photoTop) / mm), 0, h - 1)
    return data[py * w + px] / 255
  }
}

/** How much of the photo shows at (x, y): spotlight, text scrim, clear top, melt. */
function strength(x, y) {
  const u = x / PAGE_W
  const v = y / BAND_H
  // soft spotlight on the subject (in band heights, like the shader)
  const dx = (x - FACE.x) / BAND_H
  const dy = ((y - FACE.y) / BAND_H - 0.26) * 0.85
  const spot = 1 - smoothstep(0.22, 0.9, Math.hypot(dx, dy))
  let s = 0.32 + 0.68 * spot
  // keep the name readable, bottom-left
  s *= 1 - 0.9 * (1 - smoothstep(0.34, 0.6, u)) * smoothstep(0.42, 0.66, v)
  // melt into the page
  s *= 1 - smoothstep(0.7, 0.98, v)
  return s
}

const toneOf = (L) => smoothstep(0.05, 0.95, L)

const win = {
  x: FACE.x + WINDOW.left,
  y: FACE.y + WINDOW.top,
  w: WINDOW.width,
  h: WINDOW.height
}

// ----------------------------------------------------------------- dither --
// one path in dot units: each horizontal run of ink dots is a 1-dot-tall
// rectangle. Dots hidden under the window are skipped.
const cols = Math.round(PAGE_W / DOT)
const rows = Math.round(BAND_H / DOT)
const sharpL = await sampler(DOT)
const ringL = await sampler(DOT, 1.5)

const underWindow = (i, j) =>
  i * DOT >= win.x && (i + 1) * DOT <= win.x + win.w && j * DOT >= win.y && (j + 1) * DOT <= win.y + win.h
let path = ""
let inked = 0
let runs = 0
for (let j = 0; j < rows; j++) {
  let start = -1
  for (let i = 0; i <= cols; i++) {
    let ink = false
    if (i < cols && !underWindow(i, j)) {
      const x = (i + 0.5) * DOT
      const y = (j + 0.5) * DOT
      const c = sharpL(x, y)
      const L = clamp(c + 0.6 * (c - ringL(x, y)), 0, 1)
      const value = mix(1, toneOf(L), strength(x, y))
      const drift = noise(i * 0.09, j * 0.09) - 0.5
      const threshold = clamp(bayer8(i, j) + drift * 0.16, 0.001, 0.999)
      ink = value < threshold
    }
    if (ink) inked++
    if (ink && start < 0) start = i
    if (!ink && start >= 0) {
      path += `M${start} ${j}h${i - start}v1h-${i - start}z`
      runs++
      start = -1
    }
  }
}
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("")
const svg =
  `<svg class="dither" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="none" aria-hidden="true">` +
  `<path fill="${hex(INK)}" d="${path}"/></svg>\n`
writeFileSync(join(outDir, "dither.svg"), svg)

// ----------------------------------------------------------------- window --
// native resolution of the source over the window, no upscaling
const pxPerMm = srcH / PHOTO_H
const fw = Math.round(win.w * pxPerMm)
const fh = Math.round(win.h * pxPerMm)
const fullL = await sampler(1 / pxPerMm)
const face = Buffer.alloc(fw * fh * 3)
for (let j = 0; j < fh; j++) {
  for (let i = 0; i < fw; i++) {
    const x = win.x + ((i + 0.5) / fw) * win.w
    const y = win.y + ((j + 0.5) / fh) * win.h
    // same value the dots average to, shown as a continuous tone
    const value = mix(1, toneOf(fullL(x, y)), strength(x, y))
    const o = (j * fw + i) * 3
    for (let k = 0; k < 3; k++)
      face[o + k] = Math.round(mix(INK[k], PAPER[k], value))
  }
}
const faceInfo = await sharp(face, {
  raw: { width: fw, height: fh, channels: 3 }
})
  .jpeg({ quality: 88, mozjpeg: true, chromaSubsampling: "4:4:4" })
  .toFile(join(outDir, "face.jpg"))

const round = (n) => Math.round(n * 1000) / 1000
const meta = {
  page: { width: PAGE_W, height: 297 },
  band: { height: BAND_H, dot: DOT },
  face: FACE,
  window: { x: round(win.x), y: round(win.y), width: win.w, height: win.h }
}
writeFileSync(join(outDir, "meta.json"), JSON.stringify(meta, null, 2) + "\n")
console.log(
  `dither.svg ${cols}×${rows} dots, ${runs} runs (${(svg.length / 1024).toFixed(0)} KB, ${((100 * inked) / (cols * rows)).toFixed(1)}% ink)`,
  `· face.jpg ${fw}×${fh} (${(faceInfo.size / 1024).toFixed(0)} KB)`
)
