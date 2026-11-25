import { defineCollection } from "astro:content"
import { file, glob } from "astro/loaders"
import { z } from "astro/zod"

const blog = defineCollection({
  loader: glob({
    pattern: "**/index.{md,mdx}",
    base: "./src/content/blog",
    // folder name is the slug: src/content/blog/<slug>/index.md → /blog/<slug>
    generateId: ({ entry }) => entry.split("/")[0]!
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      tags: z.array(z.string()).default([]),
      mediumUrl: z.url().optional(),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      coverCaption: z.string().optional(),
      draft: z.boolean().default(false)
    })
})

const projects = defineCollection({
  loader: file("src/data/projects.yaml"),
  schema: z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    url: z.url(),
    language: z.string(),
    tags: z.array(z.string()).default([]),
    // live numbers are fetched at build time (see src/lib/stats.ts)
    stat: z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("crate"), crate: z.string() }),
        z.object({ kind: z.literal("github"), repo: z.string() }),
        z.object({ kind: z.literal("modrinth"), user: z.string() })
      ])
      .optional(),
    order: z.number()
  })
})

export const collections = { blog, projects }
