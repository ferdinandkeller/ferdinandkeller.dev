import { getCollection, type CollectionEntry } from "astro:content"

export type Post = CollectionEntry<"blog">

export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection("blog", ({ data }) => import.meta.env.DEV || !data.draft)
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf())
}

export const formatDate = (date: Date) => date.toISOString().slice(0, 10)

export function readingTime(body: string | undefined) {
  const words = (body ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .split(/\s+/)
    .filter(Boolean).length
  return `${Math.max(1, Math.round(words / 220))} min read`
}
