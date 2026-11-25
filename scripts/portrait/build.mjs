// Builds the header photo used by the dithered hero.
//
//   node scripts/portrait/build.mjs [source.jpg]
//
// Takes the (already black & white, wide) header picture, drops every bit of
// metadata (EXIF, XMP, IPTC, ICC), stores it as a single-channel greyscale JPEG
// sized by height, and writes:
//   src/assets/portrait/photo.jpg   header texture + no-WebGL fallback
//   src/assets/portrait/og.jpg      1200×630 social preview, centred on the face
//   src/assets/portrait/meta.json   aspect + face position
//
// FOCUS is where the face is in the source (fractions of width / height). The
// hero pins that point to a fixed spot on screen. Update it if you swap the photo.

import { writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const FOCUS = { x: 0.643, y: 0.239 }
const HEIGHT = 1200

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const source = resolve(root, process.argv[2] ?? "photo.jpg")
const outDir = join(root, "src/assets/portrait")

const input = sharp(source).rotate()
const { width, height } = await input.clone().metadata()

const info = await input
  .clone()
  .resize({ height: HEIGHT, withoutEnlargement: true })
  .toColourspace("b-w")
  .jpeg({ quality: 78, mozjpeg: true })
  .toFile(join(outDir, "photo.jpg"))

// social preview: full height, 1200:630, centred on the face where possible
const ogW = Math.round((height * 1200) / 630)
const ogLeft = Math.round(Math.min(Math.max(FOCUS.x * width - ogW / 2, 0), width - ogW))
await input
  .clone()
  .extract({ left: ogLeft, top: 0, width: ogW, height })
  .resize(1200, 630)
  .toColourspace("b-w")
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile(join(outDir, "og.jpg"))

const meta = { aspect: info.width / info.height, focus: FOCUS }
writeFileSync(join(outDir, "meta.json"), JSON.stringify(meta, null, 2) + "\n")
console.log(`photo.jpg ${info.width}x${info.height} (${(info.size / 1024).toFixed(0)} KB)`, meta)
