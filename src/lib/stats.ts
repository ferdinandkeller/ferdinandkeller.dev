// Build-time stats for the projects list. Every fetch is best-effort: a slow or
// failing API must never break a deploy, it just hides the number.

type Stat =
  | { kind: "crate"; crate: string }
  | { kind: "github"; repo: string }
  | { kind: "modrinth"; user: string }

const UA = "ferdinandkeller.dev build (https://github.com/ferdinandkeller/ferdinandkeller.dev)"

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "application/json" },
      signal: AbortSignal.timeout(5000)
    })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  }
}

const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1
})

export async function fetchStat(stat: Stat | undefined): Promise<string | null> {
  if (!stat) return null
  switch (stat.kind) {
    case "crate": {
      const data = await getJson<{ crate: { downloads: number } }>(
        `https://crates.io/api/v1/crates/${stat.crate}`
      )
      return data ? `${compact.format(data.crate.downloads)} downloads` : null
    }
    case "github": {
      const data = await getJson<{ stargazers_count: number }>(
        `https://api.github.com/repos/${stat.repo}`
      )
      return data ? `★ ${data.stargazers_count}` : null
    }
    case "modrinth": {
      const data = await getJson<{ downloads: number }[]>(
        `https://api.modrinth.com/v2/user/${stat.user}/projects`
      )
      if (!data) return null
      const total = data.reduce((sum, p) => sum + p.downloads, 0)
      return `${data.length} mods · ${compact.format(total)} downloads`
    }
  }
}
