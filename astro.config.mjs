// @ts-check
import { defineConfig, fontProviders } from "astro/config"
import mdx from "@astrojs/mdx"
import sitemap from "@astrojs/sitemap"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  site: "https://ferdinandkeller.dev",
  trailingSlash: "ignore",
  compressHTML: true,
  integrations: [mdx(), sitemap()],
  vite: { plugins: [tailwindcss()] },
  markdown: {
    shikiConfig: {
      themes: { light: "github-light", dark: "github-dark-dimmed" },
      wrap: false
    }
  },
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: "Geist Mono",
      cssVariable: "--font-geist-mono",
      weights: ["300 700"],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["ui-monospace", "monospace"]
    },
    {
      provider: fontProviders.fontsource(),
      name: "Geist",
      cssVariable: "--font-geist",
      weights: ["300 700"],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["system-ui", "sans-serif"]
    },
    // Static cuts for the CV (/cv) only: Chrome embeds variable fonts in a PDF
    // as Type 3 (every glyph a vector drawing, slow to scroll). Exact weights
    // make fontsource serve static files, which embed as real TrueType.
    {
      provider: fontProviders.fontsource(),
      name: "Geist Mono",
      cssVariable: "--font-geist-mono-static",
      weights: [400, 600],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["ui-monospace", "monospace"]
    },
    {
      provider: fontProviders.fontsource(),
      name: "Geist",
      cssVariable: "--font-geist-static",
      weights: [400],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["system-ui", "sans-serif"]
    }
  ]
})
