# Brand Assets

This folder contains generated logo assets for the GitHub release surface.

## Files

- `atom-logo.png`: generated source logo.
- `atom-logo-512.png`: large app or release image.
- `atom-logo-256.png`: README logo.
- `atom-logo-128.png`: small preview logo.
- `atom-social-preview.png`: GitHub social preview image.

## Generation Prompt

The source logo was generated with the built-in image generation workflow from this prompt:

```text
Create a polished square app logo for a local-first Markdown knowledge runtime named "atom".
Use an abstract atom-like orbital mark fused with a small Markdown document/grid motif, suggesting local indexing, knowledge graphs, and rebuildable data.
Use a vector-friendly modern app icon style with crisp geometric shapes, high contrast, and a premium open-source tooling feel.
Center the icon on a simple square canvas with generous padding so it remains readable at small sizes.
Use deep charcoal, warm off-white, electric teal, fresh green, and a small amber accent.
Avoid a one-note purple or dark-blue palette.
Do not use text, letters, watermarks, the Obsidian logo, or any existing brand mark.
```

The social preview was composed locally from the generated logo and the current release version.

## Usage Notes

- Keep these files in the repository so README and GitHub metadata do not depend on local generated-image paths.
- Do not replace the logo in a patch that also changes runtime behavior.
- If the release version changes, regenerate or update `atom-social-preview.png` in the same release documentation patch.
