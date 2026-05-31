# Prism Builder Host Adapter Boundary

Status: M25.43 host workflow split. M25.32 defined the preconditions; M25.33 introduced `src/plugin/prism-builder-host-adapter.ts`; M25.43 introduces `src/plugin/prism-builder-host-workflow.ts` and moves preset/commit ordering around the adapter behind workflow helpers as plugin UI source only.

## Current Host Effects

`PrismBuilderHostAdapter` owns the following Obsidian/browser effects. `prism-builder-host-workflow.ts` owns user workflow ordering around these calls. `PrismBuilderModal` binds live plugin state, rerender, and close callbacks.

| Effect | Current owner | Required behavior to preserve |
| --- | --- | --- |
| Success and error notices | `PrismBuilderHostAdapter.notice()` -> `new Notice(...)` | User-visible messages remain the same, and caught errors still surface through Notice. |
| Save-as prompt | `PrismBuilderHostAdapter.prompt()` -> `window.prompt("保存为我的 Prism 预设", title)` | Empty or cancelled labels still abort without saving. |
| Delete confirmation | `PrismBuilderHostAdapter.confirm()` -> `window.confirm(...)` | Cancelled confirmation still aborts before mutating settings. |
| Settings persistence | `PrismBuilderHostAdapter.saveSettings()` -> `plugin.saveSettings()` | User preset mutations must update settings before success Notice and rerender. |
| Active editor insert | `PrismBuilderHostAdapter.commitMarkdown()` -> `workspace.getActiveViewOfType(MarkdownView)` and `replaceSelection(markdown)` | New Prism blocks require an editable Markdown view and insert the serialized block at the cursor. |
| Existing block replace | `PrismBuilderHostAdapter.commitMarkdown()` -> `commitBlock(markdown)` | Editing an existing block must keep the source range replacement path and not fall back to active-editor insert. |
| Modal close | `runPrismBuilderCommitWorkflow()` -> `input.close()` after successful commit | Close only happens after successful insert or replace. |

## Adapter Contract

The adapter must keep these boundaries covered:

- Notice success and error paths.
- Prompt/confirm abort behavior.
- Settings save order around user preset state changes.
- Active editor insert path with missing-editor error.
- Existing block replace path through `commitBlock`.

`prism-builder-host-workflow.ts` should call `input.host.*` for host effects and keep workflow order, state updates, rerender, and modal close semantics. `PrismBuilderModal` should only bind plugin settings mutation, app preset lookup, live rerender, and close callbacks. `PrismBuilderHostAdapter` should stay small: it should not know PrismSpec, preview execution, field/facet catalog state, scroll restoration, or user preset schema.

## Version Boundary

M25.43 changes plugin UI source only. It does not change HostAdapter effects, PrismSpec, user preset schema, runtime source, parser output, index schema, projection payload, CSS, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh remains `1.3.0-rc.20`.
