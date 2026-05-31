# Prism Builder Modal Responsibilities

Status: M25.27 remaining-responsibility inventory, updated by M25.28 catalog split, M25.29 semantic conflict split, M25.31 preview orchestration split, M25.32 host-effect boundary tests, M25.33 HostAdapter split, M25.34 preview execution split, M25.39 preview renderer split, M25.40 preview flow split, M25.41 preview result controller split, M25.42 preview catalog state split, M25.43 host workflow split, M25.45 form renderer split, M25.46 catalog option read split, M25.47 object scope refresh split, M25.48 preset binding split, M25.54 pane scroll state split, M25.55 DOM scroll state split, and M25.56 pane shell renderer split. This document is a guardrail for future Prism Builder splits; it does not authorize unrelated behavior changes by itself.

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
| `src/plugin/prism-builder-preview-catalog-state.ts` | Preview field/facet/object catalog state container and signature-based apply helpers. |
| `src/plugin/prism-builder-preview-orchestration.ts` | Preview result action decision for field catalog rerender, facet catalog rerender, or direct preview render. |
| `src/plugin/prism-builder-preview-execution.ts` | Preview `parsePrismParams()`, `serializePrismBlock()`, and read-only `executePrism()` input assembly for `currentPath`, `sampleSize`, and `traceSampleSize`. |
| `src/plugin/prism-builder-preview-flow.ts` | Preview reset/source/execute/stale/result/error flow sequencing. |
| `src/plugin/prism-builder-preview-result-controller.ts` | Preview result callback/state continuation for catalog rerender, scroll-preserving rerender, and preview render callback dispatch. |
| `src/plugin/prism-builder-preview-renderer.ts` | Preview host reset, Markdown source write, successful preview render continuation, and error block rendering. |
| `src/plugin/prism-builder-preview-semantics.ts` | Preview step counts, execution-flow notes, warning notes, and sample trace rendering. |
| `src/plugin/prism-builder-persistence.ts` | Prism block serialization and pure user preset create/update/replace/delete helpers. |
| `src/plugin/prism-builder-footer.ts` | Footer action button specs and footer renderer. |
| `src/plugin/prism-builder-catalogs.ts` | Field catalog signatures, facet suggestion catalogs, protocol tag suggestions, link suggestion normalization, and object scope suggestion merge helpers. |
| `src/plugin/prism-builder-semantic-conflicts.ts` | Semantic conflict key normalization, marker construction, owner sorting, and chip label formatting. |
| `src/plugin/prism-builder-host-adapter.ts` | Obsidian/browser host effects for Notice, prompt/confirm, settings save, active editor insert, and existing block replace. |
| `src/plugin/prism-builder-host-workflow.ts` | User preset update/save-as/delete and Markdown commit ordering around HostAdapter effects. |
| `src/plugin/prism-builder-form-renderer.ts` | Legacy section, select, text, and datalist DOM rendering behind a minimal `Setting` factory. |
| `src/plugin/prism-builder-catalog-options.ts` | Field catalog fallback reads, selected-field retention, field labels, default fields, and visual-specific sort options. |
| `src/plugin/prism-builder-object-scope-refresh.ts` | Async object query fallback and object-scope suggestion state application behind runtime-bound callbacks. |
| `src/plugin/prism-builder-preset-bindings.ts` | App/user preset select options, selection loading, clear-state transitions, and source-label fallback behind Modal-bound callbacks. |
| `src/plugin/prism-builder-pane-scroll-state.ts` | Independent mobile `config` and `preview` outer content scroll positions behind Modal-bound pane switch callbacks. |
| `src/plugin/prism-builder-dom-scroll-state.ts` | DOM-bound outer content and inner pane `scrollTop` capture/restore behind Modal-owned lifecycle timing. |
| `src/plugin/prism-builder-pane-shell-renderer.ts` | Header, mobile tabs, config/preview layout hosts, and preview host DOM behind Modal-bound callbacks. |

## Boundary Evidence

| Artifact | Purpose |
| --- | --- |
| `docs/prism-builder-host-adapter-boundary.md` | Defines the `PrismBuilderHostAdapter` boundary for Notice, prompt/confirm, settings save, active editor insert, existing block replace, and modal close. |
| `tests/prism-builder-host-boundary.test.ts` | Locks the adapter-owned host effects and Modal-owned call-order signals. |
| `tests/prism-builder-preview-execution.test.ts` | Locks preview parse/source/execute input assembly while keeping stale-run guard and rerender decision in the Modal and render/error continuation in the renderer helper. |
| `tests/prism-builder-preview-flow.test.ts` | Locks reset, source-before-execute, async execute, stale-run skip, result handling, and error rendering order. |
| `tests/prism-builder-preview-catalog-state.test.ts` | Locks field/facet/object catalog state apply helpers while keeping runtime query callback and UI wiring in the Modal. |
| `tests/prism-builder-preview-result-controller.test.ts` | Locks catalog update ordering, rerender-before-render branching, render callback dispatch, and Modal-owned renderer/scroll callback wiring. |
| `tests/prism-builder-preview-renderer.test.ts` | Locks preview host reset, source-before-execute call order, render continuation helper ownership, and error display class/message. |
| `tests/prism-builder-host-workflow.test.ts` | Locks preset mutation/save/Notice/rerender order, prompt/confirm aborts, origin metadata, commit Notice/close order, and Modal binding ownership. |
| `tests/prism-builder-form-renderer.test.ts` | Locks section/select/text/datalist DOM rendering while leaving normalization, rerender, and preview scheduling explicit in Modal bindings. |
| `tests/prism-builder-catalog-options.test.ts` | Locks field catalog fallback reads, projection metadata labels, live catalog precedence, selected missing-field retention, default fields, sort options, and Modal/helper ownership. |
| `tests/prism-builder-object-scope-refresh.test.ts` | Locks successful object query application, rejected-query fallback retention, semantic metadata propagation, and Modal/helper ownership. |
| `tests/prism-builder-preset-bindings.test.ts` | Locks preset option order/labels, app/user load transitions, clear-state fallback, missing-id behavior, and Modal/helper ownership. |
| `docs/prism-builder-pane-shell-scroll-boundary.md` | Defines the desktop inner-pane versus mobile outer-content scroll boundary and future split order. |
| `tests/prism-builder-pane-scroll-state.test.ts` | Locks independent mobile pane outer scroll positions and Modal-owned three-stage restoration timing. |
| `tests/prism-builder-pane-shell-scroll-boundary.test.ts` | Locks sticky mobile tabs, summary offset, fixture round-trip evidence, and rc20 source-ahead boundary. |
| `docs/prism-builder-dom-scroll-helper-boundary.md` | Defines the DOM-only scroll helper ownership and keeps three-stage scheduling in the Modal. |
| `tests/prism-builder-dom-scroll-state.test.ts` | Locks DOM-bound capture/restore, missing-pane fallback, selector ownership, and Modal-owned restoration timing. |
| `tests/prism-builder-dom-scroll-helper-boundary.test.ts` | Locks M25.55 browser evidence, M25.54/M25.55 screenshot parity, and source-ahead version discipline. |
| `docs/prism-builder-pane-shell-renderer-boundary.md` | Defines pane shell DOM ownership and the narrow Builder shell stop point. |
| `tests/prism-builder-pane-shell-renderer.test.ts` | Locks stable shell DOM order, active tab state, callback forwarding, and Modal-owned pane transitions. |
| `tests/prism-builder-pane-shell-renderer-boundary.test.ts` | Locks M25.56 browser evidence, M25.55/M25.56 screenshot parity, and source-ahead version discipline. |
| Host adapter code signals | `new Notice`, `window.prompt`, `window.confirm`, `plugin.saveSettings`, `MarkdownView`, `replaceSelection`, and `commitBlock` now belong behind `prism-builder-host-adapter.ts`. |
| Host workflow code signals | `input.host.notice()`, `input.host.prompt()`, `input.host.confirm()`, `input.host.saveSettings()`, and `input.host.commitMarkdown()` now belong behind `prism-builder-host-workflow.ts`. |
| Form renderer code signals | `createPrismBuilderFormSection()`, `renderPrismBuilderSelect()`, `renderPrismBuilderText()`, and `renderPrismBuilderTextWithSuggestions()` now own section/select/text/datalist DOM rendering behind a minimal `Setting` factory. |
| Catalog option read code signals | `prismBuilderConditionFieldOptions()`, `prismBuilderFieldSelectOptions()`, `prismBuilderNumericFieldSelectOptions()`, `prismBuilderDefaultFilterField()`, `prismBuilderDefaultNumericField()`, `prismBuilderSortSelectOptions()`, and `prismBuilderFieldOption()` now own field catalog UI reads behind a structural state interface. |
| Object scope refresh code signals | `refreshPrismBuilderObjectScopeSuggestions()`, `queryObjects()`, `semanticDefinitions`, and `semanticConflictMarker` now own optional async object query fallback and state apply behind Modal-bound callbacks. |
| Preset binding code signals | `createPrismBuilderPresetBindings()`, `selectAppPreset()`, `selectUserPreset()`, `appOptions`, and `userOptions` now own preset-specific selection transitions behind Modal-bound registry, normalize, and rerender callbacks. |
| DOM scroll code signals | `capturePrismBuilderScrollState()`, `restorePrismBuilderScrollState()`, `.atom-prism-builder-config`, and `.atom-prism-builder-preview` now own DOM-bound scroll reads and writes behind Modal-owned scheduling. |
| Pane shell renderer code signals | `renderPrismBuilderPaneShell()`, `spec.onPaneChange()`, `.atom-prism-builder-mobile-tabs`, and `.atom-prism-builder-layout` now own stable shell DOM behind Modal-owned pane transitions. |

## Still Owned By `PrismBuilderModal`

| Responsibility | Current code signal | Why it stays for now | Next safe cut |
| --- | --- | --- | --- |
| Obsidian modal lifecycle and pane shell binding | `extends Modal`, `contentEl.empty()`, `render()`, `renderPrismBuilderPaneShell()`, `selectPane()` | `prism-builder-pane-shell-renderer.ts` owns stable shell DOM. Modal still owns the actual Obsidian lifecycle, pane state transition, summary/config callbacks, footer binding, and preview scheduling. | Keep in Modal unless a new responsibility audit proves concrete duplication or change-risk reduction. |
| Host-side preview flow | `refreshPreview()`, `runPrismBuilderPreviewFlow()`, `createPrismBuilderPreviewExecution()`, `handlePrismBuilderPreviewResult()`, `run.isCurrent()`, `renderPrismBuilderPreviewResult()`, `renderPrismBuilderPreviewError()` | Preview execution input now lives in `prism-builder-preview-execution.ts`; preview sequence now lives in `prism-builder-preview-flow.ts`; preview result callback/state continuation now lives in `prism-builder-preview-result-controller.ts`; preview catalog state apply helpers now live in `prism-builder-preview-catalog-state.ts`; preview host reset/source/result/error rendering now lives in `prism-builder-preview-renderer.ts`; Modal still owns callback wiring for execution creation, source-before-execute, catalog helper calls, renderer helper calls, and scroll restoration. | Keep catalog callback implementations, renderer helper inputs, and scroll restoration in Modal unless a controller can preserve catalog rerender, renderer helper calls, and scroll restoration tests. |
| Field/facet/object catalog state application | `updateFieldCatalog()`, `updateFacetSuggestionCatalog()`, `refreshObjectScopeSuggestions()`, `refreshPrismBuilderObjectScopeSuggestions()`, `updatePrismBuilderFieldCatalogState()`, `updatePrismBuilderFacetSuggestionCatalogState()`, `updatePrismBuilderObjectScopeSuggestionState()` | `prism-builder-preview-catalog-state.ts` owns the mutable catalog state container, signatures, and field/facet/object apply helpers. `prism-builder-catalog-options.ts` owns field catalog fallback reads, labels, defaults, and sort choices. `prism-builder-object-scope-refresh.ts` owns optional async object query fallback and object-scope state apply. Modal still owns runtime store binding, semantic definition access, conflict marker callback, option binding, and rerender timing. Preview result action choice still lives in `prism-builder-preview-orchestration.ts`; pure catalog math still lives in `prism-builder-catalogs.ts`. | Keep runtime callback binding, option binding, and rerender timing in Modal unless another controller can preserve catalog rerender, object scope suggestions, renderer helper calls, and scroll restoration tests. |
| Semantic conflict warning placement | `prismBuilderSemanticConflictMarker()`, `prismBuilderSemanticConflictChip()`, `semanticWarnings()` | Modal still decides where conflict warnings appear in facet suggestions, object scope suggestions, and current-condition warnings. | Keep placement in Modal unless preview/result orchestration is split. |
| Host workflow binding | `userPresetWorkflowInput()`, `runPrismBuilderUpdateOrSaveUserPresetWorkflow()`, `runPrismBuilderSaveAsUserPresetWorkflow()`, `runPrismBuilderDeleteUserPresetWorkflow()`, `runPrismBuilderCommitWorkflow()` | `prism-builder-host-workflow.ts` owns preset mutation/save/Notice/rerender order and Markdown commit Notice/close order. Modal still binds plugin settings mutation, app preset lookup, live rerender, and actual modal close callbacks. | Keep binding in Modal unless a generic shell can preserve settings state, app preset origin metadata, source-range replacement, rerender, and close tests. |
| Scroll restoration lifecycle | `renderPreservingScroll()`, `capturePrismBuilderScrollState()`, `restorePrismBuilderScrollState()`, `switchPrismBuilderPaneScrollTops()` | `prism-builder-dom-scroll-state.ts` owns DOM reads/writes. Desktop still depends on live inner panes; mobile uses outer content plus per-pane state from `prism-builder-pane-scroll-state.ts`. | Keep synchronous, animation-frame, and zero-delay restoration timing in Modal. |
| Preset selection binding | `presetBindings()`, `createPrismBuilderPresetBindings()`, `appPackages.presets()`, `appPackages.findPreset()`, `normalize()`, `renderPreservingScroll()` | `prism-builder-preset-bindings.ts` owns app/user preset options, selection loading, clear-state transitions, and source-label fallback. Modal still binds runtime app package registry, settings-backed user presets, state application, normalization, and scroll-preserving rerender callbacks. | Keep registry/settings/render bindings in Modal unless a generic shell can preserve initial preset load, source labels, user preset order, params normalization, and scroll behavior. |
| Legacy form control binding | `dropdown()`, `select()`, `text()`, `textWithSuggestions()`, `new Setting()` | `prism-builder-form-renderer.ts` now owns section/select/text/datalist DOM rendering behind a minimal `Setting` factory. Modal still creates Obsidian `Setting`, calls `setParam()`, runs `normalizePrismFacetStoredValue()`, and chooses `normalize()`, `renderPreservingScroll()`, or `schedulePreviewRefresh()`. | Keep direct param transitions in Modal unless a dedicated state controller can preserve params normalization, rerender, and preview scheduling tests. |

## Non-Negotiable Boundaries

- Do not change PrismSpec schema or Prism block serialization while splitting Modal responsibilities.
- Do not change live preview `executePrism()` input, stale-run guard, or read-only behavior.
- Do not lose existing block source range replacement through `commitBlock`.
- Do not change user preset schema, order, labels, or save/delete fallback behavior.
- Do not change semantic conflict wording without updating Builder UI contract tests.
- Do not change mobile pane switch or scroll restoration without browser/screenshot evidence.

## Recommended Next Cuts

1. Stop the narrow Builder shell series after M25.56. Do not extract lifecycle timing, preview scheduling, or footer binding merely to reduce line count.
2. CSS source segmentation: use the M25.53 stop audit and write a docs-first proposal before moving any remaining selector groups.

## Version Boundary

M25.48 moves preset select option assembly, app/user selection loading, clear-state transitions, and source-label fallback into `prism-builder-preset-bindings.ts`. It changes plugin UI source only, with Modal-owned runtime app package registry binding, settings-backed user presets, state apply callback, params normalization, scroll-preserving rerender, preview scheduling, HostAdapter effects, PrismSpec, user preset schema, runtime source, parser output, index schema, projection payload, CSS, and release package contents unchanged. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh still belongs to the accumulated runtime/plugin source line and must bump to `1.3.0-rc.20`.

M25.54 moves independent mobile pane outer scroll positions into `prism-builder-pane-scroll-state.ts`, keeps restoration timing in the Modal, and makes mobile pane tabs sticky with a non-overlapping summary offset. It changes plugin UI source and responsive CSS behavior, but keeps PrismSpec, preview execution, HostAdapter, preset schema, runtime source, parser output, index schema, projection payload, SDK alias policy, and the signed release artifact unchanged. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh must bump to `1.3.0-rc.20`.

M25.55 moves DOM-bound scroll capture/restore into `prism-builder-dom-scroll-state.ts` while keeping synchronous, animation-frame, and zero-delay restoration scheduling in `PrismBuilderModal`. It changes plugin UI source and tracked root `main.js`, but keeps pane behavior, CSS, PrismSpec, preview execution, HostAdapter, preset schema, runtime source, parser output, index schema, projection payload, SDK alias policy, and the signed release artifact unchanged. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh must bump to `1.3.0-rc.20`.

M25.56 moves stable pane shell DOM into `prism-builder-pane-shell-renderer.ts` while keeping lifecycle, pane state transitions, DOM scroll capture/restore, three-stage restore scheduling, footer workflow, and preview scheduling in `PrismBuilderModal`. It changes plugin UI source and tracked root `main.js`, but keeps CSS, PrismSpec, preview execution, HostAdapter, preset schema, runtime source, parser output, index schema, projection payload, SDK alias policy, and the signed release artifact unchanged. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh must bump to `1.3.0-rc.20`.
