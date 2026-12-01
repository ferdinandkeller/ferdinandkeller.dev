// Everything personal lives here: edit this file to update the home page.

export const site = {
  name: "Ferdinand Keller",
  domain: "ferdinandkeller.dev",
  role: "data & ai engineer",
  company: { name: "yuzu", url: "https://yuzu.hr" },
  location: "montpellier, france",
  description:
    "Ferdinand Keller — data & AI engineer in Montpellier. Data pipelines, ML in production, infrastructure, and writing about all of it.",
  bio: [
    "I build data pipelines, deploy ML models and run production infrastructure, with GDPR compliance designed in from day one.",
    "I like Rust, Python, SwiftUI and jujutsu, and I like knowing how things work all the way down."
  ],
  email: "ferdinand.keller@proton.me",
  // printed from /cv by `just cv`, served from public/
  cv: "/ferdinand-keller-cv.pdf",
  links: [
    { label: "github", href: "https://github.com/ferdinandkeller" },
    { label: "linkedin", href: "https://www.linkedin.com/in/ferdinandkeller/" },
    { label: "medium", href: "https://ferdinandkeller.medium.com" }
  ],
  repo: "https://github.com/ferdinandkeller/ferdinandkeller.dev"
} as const
