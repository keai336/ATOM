# Prism Builder Host Adapter Boundary

Status: M25.32 host-effect test boundary. This document defines the preconditions for a future `PrismBuilderHostAdapter`; it does not move host effects and introduces no runtime source change.

## Current Host Effects

`PrismBuilderModal` still owns the following Obsidian/browser effects:

| Effect | Current owner | Required behavior to preserve |
| --- | --- | --- |
| Success and error notices | `new Notice(...)` in preset update/save/delete and commit paths | User-visible messages remain the same, and caught errors still surface through Notice. |
| Save-as prompt | `window.prompt("保存为我的 Prism 预设", title)` | Empty or cancelled labels still abort without saving. |
| Delete confirmation | `window.confirm(...)` | Cancelled confirmation still aborts before mutating settings. |
| Settings persistence | `plugin.saveSettings()` | User preset mutations must update settings before success Notice and rerender. |
| Active editor insert | `workspace.getActiveViewOfType(MarkdownView)` and `replaceSelection(markdown)` | New Prism blocks require an editable Markdown view and insert the serialized block at the cursor. |
| Existing block replace | `commitBlock(markdown)` | Editing an existing block must keep the source range replacement path and not fall back to active-editor insert. |
| Modal close | `this.close()` after successful commit | Close only happens after successful insert or replace. |

## Adapter Preconditions

Do not introduce `PrismBuilderHostAdapter` until tests keep these boundaries covered:

- Notice success and error paths.
- Prompt/confirm abort behavior.
- Settings save order around user preset state changes.
- Active editor insert path with missing-editor error.
- Existing block replace path through `commitBlock`.

M25.32 adds static boundary tests for those host-effect paths. A later implementation slice may inject a small adapter, but it must keep the same call order and messages unless the UI contract tests and release notes explicitly change.

## Version Boundary

M25.32 is docs/test-only. It does not change `src/plugin/prism-builder-modal.ts`, PrismSpec, user preset schema, runtime source, parser output, index schema, projection payload, CSS, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh remains `1.3.0-rc.20`.
