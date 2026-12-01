// Everything on the CV (/cv) that isn't already in src/site.ts or the
// projects / blog collections. Edit this file to update the CV.
//
// Sources: the 2023 CV (github.com/ferdinandkeller/curriculum) and the GitHub
// profile README. Lines marked TODO are guesses to confirm.

export const cv = {
  // TODO: confirm the headline
  headline: "data & ai engineer",
  summary:
    "I build data pipelines, put ML models in production and run the infrastructure under them, with GDPR compliance designed in from day one. I like knowing how things work all the way down.",

  experience: [
    {
      // TODO: start date at yuzu
      from: "20??",
      to: "now",
      role: "data & ai engineer",
      org: "yuzu",
      url: "https://yuzu.hr",
      place: "montpellier",
      // TODO: rewrite with real scope / numbers
      points: [
        "Data pipelines and ML models, from prototype to production.",
        "Production infrastructure: Kubernetes, infrastructure as code, observability.",
        "Systems that handle personal data lawfully and securely: GDPR by design."
      ]
    },
    {
      from: "2021",
      to: "2023",
      role: "junior data scientist",
      org: "caregame",
      kind: "2-year internship",
      points: [
        "Designed and deployed a new data architecture for a mobile cloud-gaming platform, in several countries.",
        "Real-time AI image analysis to improve the user experience.",
        "UI and UX design, to get information across clearly."
      ]
    }
  ],

  education: [
    {
      from: "2020",
      to: "2023",
      title: "engineering degree, data science & ai",
      org: "esilv",
      place: "courbevoie",
      note: "Machine learning, big data, advanced programming."
    },
    {
      from: "2018",
      to: "2020",
      title: "classes préparatoires mpsi / mp",
      org: "lycée joffre",
      place: "montpellier",
      note: "Intensive maths and physics, for the grandes écoles entrance exams."
    }
  ],

  // ■ marks a favourite (the 🥰 ones from the GitHub README)
  skills: [
    {
      group: "languages",
      items: [
        "Python ■",
        "Rust ■",
        "TypeScript",
        "Swift",
        "C",
        "Zig",
        "Kotlin / Java",
        "Bash"
      ]
    },
    {
      group: "ai / ml",
      items: [
        "PyTorch",
        "LangChain",
        "RAG",
        "LoRA / QLoRA",
        "llama.cpp",
        "Marimo",
        "LiveKit"
      ]
    },
    {
      group: "data",
      items: [
        "PostgreSQL / Citus",
        "MongoDB",
        "SQLite",
        "Redis / Valkey",
        "Kafka",
        "ChromaDB"
      ]
    },
    {
      group: "infra",
      items: [
        "Docker",
        "Kubernetes",
        "Talos Linux",
        "Pulumi",
        "OpenTofu",
        "Ansible",
        "ArgoCD",
        "Nix",
        "GitHub Actions"
      ]
    },
    { group: "telemetry", items: ["OpenTelemetry", "Grafana LGTM"] },
    { group: "cloud", items: ["AWS", "GCP", "Scaleway", "OVH"] },
    { group: "apps", items: ["SwiftUI ■", "React", "Svelte", "Vue", "Tauri"] },
    { group: "tools", items: ["Linux", "Jujutsu ■", "Git", "WebRTC"] }
  ],

  // TODO: confirm (English C1 is from the 2023 CV)
  languages: ["French, native", "English, C1"]
} as const
