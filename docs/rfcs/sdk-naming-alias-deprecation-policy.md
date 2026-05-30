# SDK Naming No-Alias And Deprecation Policy

Status: M25.38 no-alias compatibility decision for `LifeOS*` naming migration.

This RFC defines how the current `LifeOS*` symbols may move toward `Atom*` names without breaking existing trusted extensions, scripts, views, docs, or historical reports. M25.38 records the product decision that the current RC line must not add `Atom*` compatibility aliases. Existing `LifeOS*` names remain the current supported names until a separate breaking rename proposal, release note, compatibility audit, and release signoff are complete.

## Current Inventory

| Current symbol | Possible Atom rename target | Surface | Classification | Current boundary |
| --- | --- | --- | --- | --- |
| `LifeOSConsumers` | `AtomConsumers` | `AtomExtensionAPI.consumers`, script context, view context | Stable public facade | Keep as the current public facade. Do not add `AtomConsumers` as a compatibility alias in the current RC line. |
| `LifeOSUICore` | `AtomUICore` | `ViewExtensionContext.ui`, internal views, developer docs | Stable public facade | Keep as the current UI facade. Do not add `AtomUICore` as a compatibility alias in the current RC line. |
| `LifeOSApplicationContractDefinition` | `AtomApplicationContractDefinition` | Extension API contract registration and contract registry metadata | SDK-facing type | Keep as the current SDK-facing type. Do not change the manifest or contract object shape. |
| `LifeOSDataset` | `AtomDataset` | Consumer return types, profile/debug datasets, ViewKit helpers | SDK-facing data type | Keep as the current SDK-facing data type. Do not rename `kind`, `items`, `source`, `debugTrace`, or related payload fields. |
| `LifeOSSettings` | `AtomPluginSettings` | Plugin settings source and internal normalization | Internal config type | Do not expose as SDK surface unless settings become a public extension contract. |
| `LifeOSChartTheme` | `AtomChartTheme` | Chart adapter theme object | Internal UI helper type | Treat as internal unless chart theming becomes a supported SDK surface. |

## Stability Rules

- Existing `LifeOS*` exports remain the current supported names during the current RC line.
- `Atom*` compatibility aliases are not exported in the current RC line. Do not add alias shims for `AtomConsumers`, `AtomUICore`, `AtomApplicationContractDefinition`, or `AtomDataset`.
- Any future `Atom*` rename must be a separate breaking rename proposal with consumer audit, release note, migration examples, rollback plan, and release signoff.
- A naming-only decision must not change runtime object identity, class construction behavior, method names, property names, persisted payloads, parser output, index schema, projection payloads, PrismSpec, or package manifests.
- Developer docs must keep using `LifeOS*` names until an approved breaking rename actually lands.
- Historical reports and migration evidence should not be mass-renamed. They remain trace evidence for the older naming line.

## Migration Phases

| Phase | Action | Version rule | Required evidence |
| --- | --- | --- | --- |
| Phase 0 inventory | Classify current `LifeOS*` symbols and publish this policy. Completed in M25.37. | No version bump; docs/test-only. | `tests/sdk-naming-policy.test.ts`, current-line evidence, no version file diff. |
| Phase 1 no-alias decision | Record that the current RC line does not support `Atom*` compatibility aliases. Completed in M25.38. | No version bump; docs/test-only. | Static tests proving no alias exports, Extension API docs, current-line evidence. |
| Phase 2 breaking rename proposal | Draft a direct rename plan only if product explicitly approves a breaking SDK rename. | No runtime bump until implementation is approved. | API diff, consumer audit, migration examples, rollback plan. |
| Phase 3 release/deprecation plan | Publish how old names would be deprecated or removed if the rename is approved. | Release note and release signoff required. | Compatibility tests, migration docs, upgrade and rollback evidence. |
| Phase 4 implementation/removal decision | Rename or remove old names only after the proposal, deprecation plan, and release signoff are complete. | Breaking change or major/final signoff required. | API diff, full release gates, artifact refresh evidence. |

## No-Go Boundaries

- Do not add `AtomConsumers`, `AtomUICore`, `AtomApplicationContractDefinition`, or `AtomDataset` compatibility aliases in the current RC line.
- Do not remove or rename `LifeOSConsumers`, `LifeOSUICore`, `LifeOSApplicationContractDefinition`, `LifeOSDataset`, `LifeOSSettings`, or `LifeOSChartTheme` without a separate breaking rename signoff.
- Do not change `AtomExtensionAPI.consumers`, `ViewExtensionContext.ui`, app package manifests, contract metadata shape, dataset payload shape, or script context object shape as part of a naming-only migration.
- Do not use this migration to change parser semantics, projection compatibility, Prism execution, CSS ownership, or release artifact contents.
- Do not mass-edit historical reports only to replace `LifeOS*` wording.

## Required Gates

For M25.38 no-alias policy work:

- `node --test --import tsx tests/sdk-naming-policy.test.ts tests/extension-api-schema.test.ts tests/current-line-evidence-index.test.ts`
- `npm run typecheck`
- `npm run check:unused`
- `npm run check:worktree-hygiene`
- `npm run check:css-source-modules`
- `npm run check:css-ownership`
- `git diff --check`
- `npm test`

For any future shipped plugin artifact containing a breaking SDK rename, bump the next artifact line according to the approved release plan and rerun release package, install, acceptance, performance, bundle, semantic, UI smoke/screenshot, export, and parity gates.
