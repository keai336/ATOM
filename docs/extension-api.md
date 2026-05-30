# Atom Extension API

This document describes the current `AtomExtensionAPI` stability boundary for trusted plugin extensions and app packages.

## Stability Levels

| Level | Surface | Status | Notes |
| --- | --- | --- | --- |
| Stable readonly | `consumers`, `store`, `contracts.*`, `appPackages.*` read methods | Supported | Safe for app packages that need query, metadata, diagnostics, graph, template, action, and Prism preset reads. |
| Stable metadata registration | `registerAppPackage()`, `registerAppActions()` | Supported for trusted package registration | Registers declarative package metadata and action definitions. Callers must keep and invoke the returned unregister callbacks. |
| Experimental registration | `registerAtomType()`, `registerObjectType()`, `registerContract()`, `registerApplicationContract()`, `registerProjection()`, `registerView()` | Experimental | These mutate parser, contract, projection, and view runtime surfaces. Compatibility may change before a stable SDK package is published. |
| Admin operations | `rebuildIndex()`, `diagnostics()` | Admin | Intended for maintenance tooling and diagnostics. Do not call during ordinary render paths. |

The Extension API is trusted-local. It is not a browser sandbox and it does not execute untrusted remote code.

## Readonly Store

`store` exposes only readonly `IndexStore` methods:

- `getMeta`
- `listSourceFiles`
- `getSourceFile`
- `queryObjects`
- `queryAtoms`
- `queryLinks`
- `queryTags`
- `queryExtensions`
- `queryProjections`
- `queryOwnedProjections`
- `stats`

The API intentionally does not expose low-level write methods, raw IndexedDB handles, or Obsidian app internals.

Starting with the post-`1.3.0-rc.10` M22.39 source line, built-in projection rows are persisted internally with the `projection-payload@2` envelope. `store.queryProjections()` remains a stable readonly compatibility surface: it returns the flattened legacy-compatible payload view during the migration period rather than exposing the internal envelope as a breaking change.

M22.42 adds an internal ownership proof path: declared builtin projection fields can be reconstructed from registered `payloadPath` values in `common`, `app.*`, and `facets` without reading the persisted `legacy` mirror. This does not change the stable readonly contract above. Some legacy flattened rows expose undeclared mirror-only keys, so switching `store.queryProjections()` to the owned view requires an explicit compatibility/deprecation decision and a later release.

M22.43 splits the gate precisely: Core semantic ownership and declared-field owned reads are Go, while silent default compatibility switching and persisted `legacy` mirror removal remain No-Go until a later deprecation/signoff. Trusted callers that want the migration shape can use `store.queryOwnedProjections()`. It returns projection payloads built only from registered field `payloadPath` values; `store.queryProjections()` remains the default flattened compatibility surface.

M22.44 records the mirror-only compatibility leak inventory in `reports/projection-payload-mirror-only-inventory-2026-05-27.json`. The current inventory has no fully undeclared mirror-only fields, but stable callers should still treat mirror-only keys as compatibility-only and migrate new code to `queryOwnedProjections()` when it needs owner-owned payload shape.

M22.45 records `projection-payload-compatibility-policy@1`. Current warning gates are not failed gates: semantic-boundary warnings are registered compatibility debt, and bundle-budget warning means the runtime bundle is above the warning threshold but below the fail threshold. Do not remove persisted `legacy` mirror until the policy readiness gates have consumer audit, migration/deprecation evidence, version/rebuild planning, fresh/upgrade/rollback evidence, and release signoff.

M22.46 records `projection-runtime-compatibility-coverage@1`. A no-legacy runtime compatibility view can cover finance/living-cost global summaries, but object summaries still have 48 compatibility field pairs that require persisted `legacy` under the current writer shape. Extension authors should continue treating `queryProjections()` as the flattened compatibility surface and use `queryOwnedProjections()` for owner-owned payloads.

## App Package Metadata

External and built-in app packages use `AppPackageManifest` metadata for package identity, ownership, declared dependencies, docs, scripts, actions, Prism presets, and optional semantic ownership declarations.

Schema artifact:

- `schemas/atom-app-package.schema.json`
- Compatibility matrix: `docs/extension-sdk-compatibility-matrix.md`
- Naming alias/deprecation policy: `docs/rfcs/sdk-naming-alias-deprecation-policy.md`

Local validation command:

```bash
npm run validate:app-package -- examples/app-package/minimal/atom-app.json
```

Loader-compatible examples use `manifest.json` and can be validated by folder:

- `examples/app-package/read-only-dashboard`
- `examples/app-package/prism-preset`
- `examples/app-package/semantic-shadow`

The validator accepts a manifest file or a package folder containing `manifest.json` or `atom-app.json`. It checks required metadata, lowercase kebab-case app ids, lowercase dot-notation action ids, consume binding semantics, safe relative doc/script paths, optional `semanticDefinitions` shape, and declared local files.

The schema mirrors the current loader contract:

- `id` must be lowercase kebab-case.
- `atomRefs`, `objectRefs`, `contracts`, `resources`, `views`, `templates`, and `docs` are required arrays.
- `consumes[]` must declare exactly one of `atomRef`, `objectRef`, `extensionRef`, or `resourceRef`.
- `consumes[].relation` is one of `any`, `linkedToSelf`, `resourceOfObject`, or `extensionOfAtom`.
- `actions[]` use lowercase dot notation, for example `finance.view`.
- `scripts[]` are declarations only during external manifest loading; the loader reads script metadata and file existence, but does not execute the script file.
- `prismPresets[]` use `schema: "prism-preset@1"` and must contain a `PrismSpecV1`-shaped `spec`.
- `semanticDefinitions` may declare app-owned object definitions and protocol tokens. External loading runs semantic preflight against built-in owners: `fail` blocks loading, while `warn` / `shadowed` loads with diagnostics.

## Registration Rules

Registration methods return unregister callbacks. Trusted extensions should hold those callbacks and call them on plugin unload, hot reload, or package disable.

App packages should prefer metadata-first registration:

1. Register `AppPackageManifest` with `registerAppPackage()`.
2. Register app-owned actions with `registerAppActions(appId, actions)`.
3. Register application contracts, projections, and views only when the package actually owns runtime behavior.

External app package loading remains metadata-first. Runtime execution of external package scripts is out of scope for the current line and would require a separate trust-model milestone.

## Compatibility Rule

Stable readonly and metadata registration surfaces should remain source-compatible within the current beta line unless a release note explicitly says otherwise.

Experimental registration and admin operations are available to trusted extensions, but callers should treat them as lifecycle-sensitive and pin to the plugin version they were tested against.

## Naming Compatibility

The trusted Extension API currently exposes `LifeOS*` names through consumer, view, contract, dataset, settings, and chart-theme surfaces. Their migration is governed by `docs/rfcs/sdk-naming-alias-deprecation-policy.md`.

M25.38 records the no-alias compatibility decision: no `Atom*` compatibility aliases are exported in the current RC line. Existing `LifeOS*` names remain the current supported names until a separate breaking rename proposal, release note, compatibility audit, migration plan, rollback plan, and release signoff are complete.
