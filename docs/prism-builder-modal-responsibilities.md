# Prism Builder Modal Responsibilities

Status: M25.27 remaining-responsibility inventory, updated by M25.28 catalog split and M25.29 semantic conflict split. This document is a guardrail for future Prism Builder splits; it does not authorize behavior changes by itself.

## Already Split

| Module | Responsibility |
| --- | --- |
| `src/plugin/prism-builder-state.ts` | Initial params, preset merge, source label, dirty reset, and user preset state helpers. |
| `src/plugin/prism-builder-preview-controller.ts` | Preview debounce, cancellation, and stale-run guard. |
| `src/plugin/prism-builder-facet-inputs.ts` | Facet chip state, suggestion filtering, token text, include/exclude toggles, and removal helpers. |
| `src/plugin/prism-builder-facet-renderer.ts` | Facet token input row, chip, datalist, suggestion buttons, and keyboard active suggestion rendering. |
| `src/plugin/prism-builder-condition-state.ts` | Condition params read/write, logic inference, filter flattening, and advanced JSON fallback. |
| `src/plugin/prism-builder-condition-editor.ts` | Operator transitions, value fallback, input type, and date/number/path display/storage conversion. |
| `src/plugin/prism-builder-condition-renderer.ts` | Condition row/value DOM renderer and multi-value chip/datalist rendering. |
| `src/plugin/prism-builder-preview-semantics.ts` | Preview step counts, execution-flow notes, warning notes, and sample trace rendering. |
| `src/plugin/prism-builder-persistence.ts` | Prism block serialization and pure user preset create/update/replace/delete helpers. |
| `src/plugin/prism-builder-footer.ts` | Footer action button specs and footer renderer. |
| `src/plugin/prism-builder-catalogs.ts` | Field catalog signatures, facet suggestion catalogs, protocol tag suggestions, link suggestion normalization, and object scope suggestion merge helpers. |
| `src/plugin/prism-builder-semantic-conflicts.ts` | Semantic conflict key normalization, marker construction, owner sorting, and chip label formatting. |

## Still Owned By `PrismBuilderModal`

| Responsibility | Current code signal | Why it stays for now | Next safe cut |
| --- | --- | --- | --- |
| Obsidian modal lifecycle and pane shell | `extends Modal`, `contentEl`, `render()`, `renderPaneButton()` | It owns the actual modal host and Obsidian DOM lifecycle. | Keep in modal unless a generic modal shell exists. |
| Host-side preview execution | `refreshPreview()`, `executePrism()` | Preview reads runtime store, handles stale runs, and triggers structural rerenders. | Extract preview result/catalog orchestration only after preserving stale-run and scroll tests. |
| Field/facet/object catalog refresh orchestration | `updateFieldCatalog()`, `updateFacetSuggestionCatalog()`, `refreshObjectScopeSuggestions()` | Modal still applies helper output, owns signatures, and decides whether a catalog change triggers `renderPreservingScroll()`. | Keep orchestration in Modal unless preview execution is split; pure catalog math now lives in `prism-builder-catalogs.ts`. |
| Semantic conflict warning placement | `prismBuilderSemanticConflictMarker()`, `prismBuilderSemanticConflictChip()`, `semanticWarnings()` | Modal still decides where conflict warnings appear in facet suggestions, object scope suggestions, and current-condition warnings. | Keep placement in Modal unless preview/result orchestration is split. |
| Obsidian host side effects | `new Notice`, `window.prompt`, `window.confirm`, `plugin.saveSettings()` | These are host effects, not pure Builder state. | Introduce a host adapter only when tests cover Notice/prompt/confirm and settings save paths. |
| Markdown editor commit | `MarkdownView`, `replaceSelection()`, `commitBlock` | Insert/replace is the real write boundary for Prism blocks. | Keep until commit adapter has source-range and active-editor coverage. |
| Scroll restoration | `renderPreservingScroll()`, `captureScrollState()`, `restoreScrollState()` | It depends on live modal DOM panes. | Keep until pane shell extraction has browser-level regression evidence. |
| Legacy form control helpers | `section()`, `dropdown()`, `select()`, `text()`, `textWithSuggestions()` | These are local DOM shorthands with direct `setParam()` and rerender coupling. | Extract only if a local form renderer removes duplication without hiding state transitions. |

## Non-Negotiable Boundaries

- Do not change PrismSpec schema or Prism block serialization while splitting Modal responsibilities.
- Do not change live preview `executePrism()` input, stale-run guard, or read-only behavior.
- Do not lose existing block source range replacement through `commitBlock`.
- Do not change user preset schema, order, labels, or save/delete fallback behavior.
- Do not change semantic conflict wording without updating Builder UI contract tests.
- Do not change mobile pane switch or scroll restoration without browser/screenshot evidence.

## Recommended Next Cuts

1. Preview result orchestration: only after preserving `executePrism()` input, stale-run guard, catalog rerender, and scroll restoration tests.
2. `PrismBuilderHostAdapter`: only after host-effect tests cover Notice, prompt/confirm, settings save, active editor insert, and existing block replace.
3. Legacy form controls: only if a local form renderer removes duplication without hiding direct `setParam()` and rerender transitions.

## Version Boundary

M25.29 moved semantic conflict key/marker/chip helpers into `prism-builder-semantic-conflicts.ts`. It changes plugin UI source only, with PrismSpec, user preset schema, runtime source, parser output, index schema, projection payload, CSS, and release package contents unchanged. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh still belongs to the accumulated runtime/plugin source line and must bump to `1.3.0-rc.20`.
