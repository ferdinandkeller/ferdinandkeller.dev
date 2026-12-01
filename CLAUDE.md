# CLAUDE.md

Static Astro 7 site, hosted on Vercel. Run everything through `just` (see `just --list`): it calls yarn through `mise exec` so the tool versions in `mise.lock` apply. Before committing, `just check` and `just build` must pass and `just format` must have run.

## Hard rules

- **Never commit raw photos.** `IMG_*` files hold GPS EXIF and `photo.jpg` is the unprocessed header source; both are gitignored. Only commit the stripped outputs of `just portrait` and `just cv-assets`.
- **Pushing `main` deploys production** (ferdinandkeller.dev). Work on a branch and check its Vercel preview first.
- **No AI attribution in commits or PRs** (no `Co-Authored-By: Claude` trailer, no "Generated with" line).

## How it fits together

- `src/site.ts`: name, bio, links, email; the one home for these facts.
- Header dither: `src/lib/dither/`. WebGPU (`dither.wgsl`) is the primary renderer and WebGL2 (`dither.frag.glsl`) the fallback, so a change to one shader goes to the other in the same commit. The animated Bayer 8×8 look is deliberate: no static dither, no other dither algorithm.
- Blog: `src/content/blog/<slug>/index.md`, imported once from Medium and hand-edited since. `yarn import:medium --force` overwrites those edits.
- CV: `src/pages/cv.astro` with content in `src/data/cv.ts`. Vercel can't print it, so after any change to the CV run `just cv` and commit `public/ferdinand-keller-cv.pdf`.
- Project stats (`src/lib/stats.ts`) are fetched at build time and fail soft; never claim more about the numbers than the APIs say.

## Writing code and docs

The bar: "if I had more time, I would have written a shorter letter."

- Less does more. Write the simplest code that does the job: no speculative options, meaningless/useless layers or helpers, and systematically delete what isn't used.
- Stay DRY, say each thing once. Every fact has one home; elsewhere, link to it.
- Explicit over implicit: no hidden defaults (in config, code or tools), state each value where it applies, even if it matches a default. Only skip it when spelling it out would hurt understanding.
- Comments explain why, or a constraint the code can't show, in one line when possible. Never narrate what the code already says.
- Short, never incomplete: keep every caveat that matters.
- Plain text by default. Bold and uppercase are for what is truly critical, like the hard rules. Unless linting says otherwise.
- Match the existing style: terse lowercase comments, lowercase UI copy.
- Markdown: one line per paragraph or bullet, no hard wraps (editors soft-wrap). Keep code block lines short, they don't wrap when rendered.
