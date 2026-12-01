// Prints the built CV (dist/) to an A4 PDF with the Chrome already on this
// machine. Run `astro build` first (`just cv` does both).
//
//   node scripts/cv/pdf.mjs [out.pdf]
//
// The default output is public/ferdinand-keller-cv.pdf, the file the "cv.pdf"
// button on the home page downloads: commit it so Vercel serves it.
//
// Set CHROME to the browser binary if it isn't in the default macOS location.

import { execFileSync, spawn } from "node:child_process"
import { existsSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const out = resolve(root, process.argv[2] ?? "public/ferdinand-keller-cv.pdf")
const chrome =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const port = 4329
const url = `http://localhost:${port}/cv/`

if (!existsSync(join(root, "dist/cv/index.html")))
  throw new Error("dist/cv/ is missing: run `astro build` first")
if (!existsSync(chrome))
  throw new Error(`Chrome not found at ${chrome}: set CHROME`)

const preview = spawn(
  join(root, "node_modules/.bin/astro"),
  ["preview", "--port", String(port), "--ignore-lock"],
  {
    cwd: root,
    stdio: "ignore"
  }
)

try {
  // wait for the preview server
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(url)).ok) break
    } catch {}
    if (i > 100) throw new Error(`preview server didn't answer on ${url}`)
    await new Promise((r) => setTimeout(r, 100))
  }

  execFileSync(
    chrome,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-pdf-header-footer",
      // lets fonts and images finish loading before printing
      "--virtual-time-budget=5000",
      `--print-to-pdf=${out}`,
      url
    ],
    { stdio: "ignore" }
  )
  console.log(`${out} (${(statSync(out).size / 1024).toFixed(0)} KB)`)
} finally {
  preview.kill()
}
