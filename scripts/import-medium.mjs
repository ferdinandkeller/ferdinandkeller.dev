// Imports Medium posts (from the public RSS feed) into src/content/blog/<slug>/index.md
//
//   node scripts/import-medium.mjs [feed-url-or-file] [--force]
//
// - downloads the cover image next to the post so astro:assets can optimize it
// - converts Medium's HTML to Markdown (code blocks, lists, quotes, YouTube embeds)
// - drops Medium's tracking pixel
// - never overwrites an existing post unless --force is passed (posts get hand-edited
//   after import: code block languages, descriptions…)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import TurndownService from "turndown"
import { gfm } from "turndown-plugin-gfm"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const blogDir = join(root, "src/content/blog")
const args = process.argv.slice(2)
const force = args.includes("--force")
const feedSource =
  args.find((a) => !a.startsWith("--")) ??
  "https://medium.com/feed/@ferdinandkeller"

// Medium slugs can be very long; shorter URLs on the site.
const SLUG_OVERRIDES = {
  "creating-a-production-ready-self-hosted-kubernetes-cluster-from-scratch-on-a-vps-ipv6-compatible":
    "self-hosted-kubernetes-on-a-vps",
  "creating-a-docker-in-docker-dind-container-with-any-base-image":
    "docker-in-docker-with-any-base-image"
}

const UA = "Mozilla/5.0 (compatible; ferdinandkeller.dev importer)"

const decode = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")

// CDATA sections hold raw HTML: return them verbatim (decoding entities there
// would turn escaped text like `&lt;&lt;EOF` into bogus tags).
const unwrap = (s) => {
  const cdata = s.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/)
  return cdata ? cdata[1] : decode(s)
}
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))
  return m ? unwrap(m[1]).trim() : undefined
}
const tags = (xml, name) =>
  [...xml.matchAll(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "g"))].map(
    (m) => unwrap(m[1]).trim()
  )

const yamlString = (s) => JSON.stringify(s) // JSON strings are valid YAML scalars

function guessLanguage(code) {
  if (/^\s*(FROM|RUN|COPY|ENTRYPOINT|CMD)\s/m.test(code)) return "dockerfile"
  if (/^\s*apiVersion:|^\s*kind:\s/m.test(code)) return "yaml"
  if (/^\s*(\$ |sudo |apt |curl |kubectl |helm |docker |systemctl |export |echo |cat |mkdir |cd |git |jj )/m.test(code))
    return "sh"
  if (/^\s*\[[\w.-]+\]\s*$/m.test(code) && /=/.test(code)) return "toml"
  return ""
}

function makeTurndown() {
  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "*",
    strongDelimiter: "**"
  })
  td.use(gfm)

  // Medium <pre> blocks use <br> for newlines and carry no language.
  td.addRule("mediumPre", {
    filter: "pre",
    replacement(_content, node) {
      const html = node.innerHTML
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
      const code = decode(html).replace(/\n+$/, "")
      const lang = guessLanguage(code)
      const fence = code.includes("```") ? "````" : "```"
      return `\n\n${fence}${lang}\n${code}\n${fence}\n\n`
    }
  })

  // Embedly-wrapped YouTube iframes → privacy-friendly embed.
  td.addRule("youtube", {
    filter: (node) => node.nodeName === "IFRAME",
    replacement(_content, node) {
      const src = decode(node.getAttribute("src") ?? "")
      const id = src.match(/youtube\.com%2Fembed%2F([\w-]+)|youtube\.com\/embed\/([\w-]+)/)
      if (!id) return ""
      const videoId = id[1] ?? id[2]
      return `\n\n<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}" title="YouTube video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>\n\n`
    }
  })

  // Medium's stats tracking pixel.
  td.addRule("trackingPixel", {
    filter: (node) =>
      node.nodeName === "IMG" &&
      /medium\.com\/_\/stat/.test(node.getAttribute("src") ?? ""),
    replacement: () => ""
  })

  return td
}

async function download(url, destNoExt) {
  const res = await fetch(url, { headers: { "user-agent": UA } })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  const type = res.headers.get("content-type") ?? ""
  const ext = type.includes("png")
    ? "png"
    : type.includes("webp")
      ? "webp"
      : type.includes("gif")
        ? "gif"
        : "jpg"
  const file = `${destNoExt}.${ext}`
  writeFileSync(file, Buffer.from(await res.arrayBuffer()))
  return file
}

async function main() {
  const xml = feedSource.startsWith("http")
    ? await (await fetch(feedSource, { headers: { "user-agent": UA } })).text()
    : readFileSync(feedSource, "utf8")

  // turndown needs a DOM parser in Node; it ships with one (domino) for strings.
  const td = makeTurndown()
  const items = xml.split("<item>").slice(1)
  console.log(`found ${items.length} posts in feed`)

  for (const item of items) {
    const title = tag(item, "title")
    const link = tag(item, "link").split("?")[0]
    const pubDate = new Date(tag(item, "pubDate"))
    const categories = tags(item, "category")
    let html = tag(item, "content:encoded")

    const mediumSlug = link
      .split("/")
      .pop()
      .replace(/-[0-9a-f]{10,12}$/, "")
    const slug = SLUG_OVERRIDES[mediumSlug] ?? mediumSlug
    const dir = join(blogDir, slug)
    const file = join(dir, "index.md")
    if (existsSync(file) && !force) {
      console.log(`skip  ${slug} (exists, use --force to overwrite)`)
      continue
    }
    mkdirSync(dir, { recursive: true })

    // Leading <figure> becomes the cover image.
    let cover
    const fig = html.match(/^\s*<figure>([\s\S]*?)<\/figure>/)
    if (fig) {
      const img = fig[1].match(/<img[^>]*alt="([^"]*)"[^>]*src="([^"]+)"/)
      const caption = fig[1].match(/<figcaption>([\s\S]*?)<\/figcaption>/)
      if (img) {
        const src = decode(img[2]).replace(/\/max\/\d+\//, "/max/2400/")
        const saved = await download(src, join(dir, "cover"))
        cover = {
          file: `./${saved.split("/").pop()}`,
          alt: decode(img[1]),
          caption: caption ? td.turndown(caption[1]).trim() : undefined
        }
      }
      html = html.slice(fig[0].length)
    }

    // Medium uses h3/h4 for sections; the page title is the h1, so shift up one level.
    let body = td
      .turndown(html)
      .trim()
      .replace(/^(#{3,6}) /gm, (_m, hashes) => `${hashes.slice(1)} `)
    // Inline images (rare on these posts) are downloaded too.
    let n = 0
    for (const m of [...body.matchAll(/!\[([^\]]*)\]\((https:\/\/[^)]+)\)/g)]) {
      const saved = await download(
        m[2].replace(/\/max\/\d+\//, "/max/2400/"),
        join(dir, `image-${++n}`)
      )
      body = body.replace(m[2], `./${saved.split("/").pop()}`)
    }

    const firstParagraph = body
      .split("\n\n")
      .find((p) => p && !/^(#|`|!|<|-|\d+\.)/.test(p))
    const description = (firstParagraph ?? "")
      .replace(/[*_`[\]]|\([^)]*\)/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180)

    const fm = [
      "---",
      `title: ${yamlString(title)}`,
      `description: ${yamlString(description)}`,
      `pubDate: ${pubDate.toISOString().slice(0, 10)}`,
      `tags: [${categories.map(yamlString).join(", ")}]`,
      `mediumUrl: ${yamlString(link)}`,
      ...(cover
        ? [
            `cover: ${yamlString(cover.file)}`,
            `coverAlt: ${yamlString(cover.alt)}`,
            ...(cover.caption ? [`coverCaption: ${yamlString(cover.caption)}`] : [])
          ]
        : []),
      "---",
      ""
    ].join("\n")

    writeFileSync(file, fm + "\n" + body + "\n")
    console.log(`wrote ${slug}`)
  }
}

await main()
