# SDK Naming Alias And Deprecation Policy

Status: M25.37 docs/test policy for `LifeOS*` naming migration.

This RFC defines how the current `LifeOS*` symbols may move toward `Atom*` names without breaking existing trusted extensions, scripts, views, docs, or historical reports. It is documentation and test evidence only: it does not add aliases, remove symbols, change runtime behavior, change persisted data, or refresh the release artifact.

## Current Inventory

| Current symbol | Proposed Atom alias | Surface | Classification | Current boundary |
| --- | --- | --- | --- | --- |
| `LifeOSConsumers` | `AtomConsumers` | `AtomExtensionAPI.consumers`, script context, view context | Stable public facade | Keep existing name until additive alias exists and a deprecation window is published. |
| `LifeOSUICore` | `AtomUICore` | `ViewExtensionContext.ui`, internal views, developer docs | Stable public facade | Keep as the current UI facade. Add alias before docs prefer `AtomUICore`. |
| `LifeOSApplicationContractDefinition` | `AtomApplicationContractDefinition` | Extension API contract registration and contract registry metadata | SDK-facing type | Add alias before new developer docs use the Atom name. Do not change the manifest or contract object shape. |
| `LifeOSDataset` | `AtomDataset` | Consumer return types, profile/debug datasets, ViewKit helpers | SDK-facing data type | Add alias only as a type alias. Do not rename `kind`, `items`, `source`, `debugTrace`, or related payload fields. |
| `LifeOSSettings` | `AtomPluginSettings` | Plugin settings source and internal normalization | Internal config type | Do not expose as SDK surface unless settings become a public extension contract. |
| `LifeOSChartTheme` | `AtomChartTheme` | Chart adapter theme object | Internal UI helper type | Treat as internal unless chart theming becomes a supported SDK surface. |

## Stability Rules

- Existing `LifeOS*` exports remain compatibility names during the current RC line.
- Atom* names must be additive aliases first. Removing `LifeOS*` names requires a separate deprecation signoff.
- Aliases must not change runtime object identity, class construction behavior, method names, property names, persisted payloads, parser output, index schema, projection payloads, PrismSpec, or package manifests.
- Developer docs may prefer `Atom*` names only after the alias exists in source and type exports.
- Historical reports and migration evidence should not be mass-renamed. They remain trace evidence for the older naming line.

## Migration Phases

| Phase | Action | Version rule | Required evidence |
| --- | --- | --- | --- |
| Phase 0 inventory | Classify current `LifeOS*` symbols and publish this policy. | No version bump; docs/test-only. | `tests/sdk-naming-policy.test.ts`, current-line evidence, no version file diff. |
| Phase 1 additive aliases | Add `AtomConsumers`, `AtomUICore`, `AtomApplicationContractDefinition`, and `AtomDataset` aliases while keeping `LifeOS*`. | No parser/index/projection bump. Runtime package bump only when shipping a refreshed artifact. | Type export tests, Extension API docs, full typecheck/test. |
| Phase 2 docs preference | New SDK docs prefer `Atom*` while documenting `LifeOS*` as compatibility aliases. | Docs-only if source aliases already exist. | Doc tests and release notes entry. |
| Phase 3 deprecation window | Publish deprecation window for old names. | Release note required. No removal yet. | Consumer audit, migration examples, compatibility tests. |
| Phase 4 removal decision | Remove old names only if the deprecation window and release signoff are complete. | Breaking change or major/final signoff required. | API diff, upgrade/rollback evidence, full release gates. |

## No-Go Boundaries

- Do not remove or rename `LifeOSConsumers`, `LifeOSUICore`, `LifeOSApplicationContractDefinition`, `LifeOSDataset`, `LifeOSSettings`, or `LifeOSChartTheme` in the same change that introduces this RFC.
- Do not change `AtomExtensionAPI.consumers`, `ViewExtensionContext.ui`, app package manifests, contract metadata shape, dataset payload shape, or script context object shape as part of a naming-only migration.
- Do not use this migration to change parser semantics, projection compatibility, Prism execution, CSS ownership, or release artifact contents.
- Do not mass-edit historical reports only to replace `LifeOS*` wording.

## Required Gates

For Phase 0 docs/test policy work:

- `node --test --import tsx tests/sdk-naming-policy.test.ts tests/extension-api-schema.test.ts tests/current-line-evidence-index.test.ts`
- `npm run typecheck`
- `npm run check:unused`
- `git diff --check`

For Phase 1 additive aliases, also run:

- `npm test`
- `npm run check:worktree-hygiene`
- `npm run check:css-source-modules`
- `npm run check:css-ownership`

For any shipped plugin artifact containing source aliases, bump the next artifact line to `1.3.0-rc.20` and rerun release package, install, acceptance, performance, bundle, semantic, UI smoke/screenshot, export, and parity gates.
