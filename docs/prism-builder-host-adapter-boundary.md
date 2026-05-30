# Prism Builder Host Adapter Boundary

Status: M25.33 host-effect adapter split. M25.32 defined the preconditions; M25.33 introduces `src/plugin/prism-builder-host-adapter.ts` and moves Obsidian/browser host effects behind `PrismBuilderHostAdapter` as plugin UI source only.

## Current Host Effects

`PrismBuilderHostAdapter` now owns the following Obsidian/browser effects. `PrismBuilderModal` still owns the user workflow ordering around these calls.

| Effect | Current owner | Required behavior to preserve |
| --- | --- | --- |
| Success and error notices | `PrismBuilderHostAdapter.notice()` -> `new Notice(...)` | User-visible messages remain the same, and caught errors still surface through Notice. |
| Save-as prompt | `PrismBuilderHostAdapter.prompt()` -> `window.prompt("保存为我的 Prism 预设", title)` | Empty or cancelled labels still abort without saving. |
| Delete confirmation | `PrismBuilderHostAdapter.confirm()` -> `window.confirm(...)` | Cancelled confirmation still aborts before mutating settings. |
| Settings persistence | `PrismBuilderHostAdapter.saveSettings()` -> `plugin.saveSettings()` | User preset mutations must update settings before success Notice and rerender. |
| Active editor insert | `PrismBuilderHostAdapter.commitMarkdown()` -> `workspace.getActiveViewOfType(MarkdownView)` and `replaceSelection(markdown)` | New Prism blocks require an editable Markdown view and insert the serialized block at the cursor. |
| Existing block replace | `PrismBuilderHostAdapter.commitMarkdown()` -> `commitBlock(markdown)` | Editing an existing block must keep the source range replacement path and not fall back to active-editor insert. |
| Modal close | `this.close()` after successful commit | Close only happens after successful insert or replace. |

## Adapter Contract

The adapter must keep these boundaries covered:

- Notice success and error paths.
- Prompt/confirm abort behavior.
- Settings save order around user preset state changes.
- Active editor insert path with missing-editor error.
- Existing block replace path through `commitBlock`.

`PrismBuilderModal` should call `this.host.*` for host effects and keep the workflow order, state updates, rerender, and modal close semantics. `PrismBuilderHostAdapter` should stay small: it should not know PrismSpec, preview execution, field/facet catalog state, scroll restoration, or user preset schema.

## Version Boundary

M25.33 changes plugin UI source only. It does not change PrismSpec, user preset schema, runtime source, parser output, index schema, projection payload, CSS, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh remains `1.3.0-rc.20`.
