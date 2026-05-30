# Extension SDK Compatibility Matrix

Status: M25.36 docs/test/example guardrail for the current external app package and Extension API surface.

This matrix describes what an external app package can rely on in the current `atom@1.3.0-rc.19` source line. It is documentation and test evidence only: it does not change the loader, the package schema, runtime behavior, persisted data, or release artifact.

## Version Scope

| Item | Current value | Compatibility rule |
| --- | --- | --- |
| Plugin line | `atom@1.3.0-rc.19` | Source remains ahead of the packaged artifact. The next plugin artifact refresh must bump to `1.3.0-rc.20` and rerun release gates. |
| Manifest schema artifact | `schemas/atom-app-package.schema.json` | Schema `$id` is the compatibility anchor. Changing required fields or enum semantics requires docs, tests, and a release/version decision. |
| Manifest package version | `version` field in each app package | Package-owned metadata. It is not a manifest schema version. |
| CLI validation | `npm run validate:app-package -- examples/app-package/minimal/atom-app.json` | Validates authoring shape and local declared files. It accepts a manifest file or a folder containing `manifest.json` or `atom-app.json`. |
| External loader discovery | `manifest.json` under the configured external app folder | Runtime external loading discovers `manifest.json` files and does not execute package script files. |

## Capability Matrix

| Surface | Status | Supported now | Rejected or unsupported now | Evidence |
| --- | --- | --- | --- | --- |
| Package identity | Stable metadata | `id`, `title`, `version`, `description`, `relationGraph`; `id` uses lowercase kebab-case. | Empty strings, malformed ids, non-object manifests. | `schemas/atom-app-package.schema.json`, `validateAppPackageManifest()`, `scripts/validate-app-package.mjs`. |
| References and consumes | Stable metadata | `atomRefs`, `objectRefs`, `contracts`, `resources`, `views`, `templates`, `docs`; `consumes[]` declares exactly one of `atomRef`, `objectRef`, `extensionRef`, or `resourceRef`; relation is `any`, `linkedToSelf`, `resourceOfObject`, or `extensionOfAtom`. | Multi-ref consume bindings, invalid relations, duplicate metadata entries. | `tests/extension-api-schema.test.ts`, `tests/external-app-loader.test.ts`, `tests/app-package-validator.test.ts`. |
| Action declarations | Stable metadata ids | `actions[]` contains lowercase dot-notation ids such as `sample-dashboard.open`; trusted code may register implementations through `registerAppActions()`. | Action implementation loading from external manifests. External manifests declare ids only. | `AppPackageManifest.actions`, `isStableActionId()`, `registerAppActions()`. |
| Prism preset declarations | Stable metadata | `prismPresets[]` uses `schema: "prism-preset@1"` and `PrismSpecV1`-shaped `spec`; `allowedOverrides` may include `scope`, `filters`, `visual`, and `title`. | Unsupported Prism schema names, invalid preset shapes, and unsupported override names. Invalid specs are surfaced as diagnostics rather than executed. | `validatePrismPreset()`, `tests/external-app-loader.test.ts`, `tests/extension-api-schema.test.ts`. |
| Semantic definitions | Guarded metadata | `semanticDefinitions.objectDefinitions[]` and `semanticDefinitions.protocolTokens[]`; external loading runs semantic preflight against built-in owners. | `fail` preflight blocks loading; malformed declaration shape is invalid. `warn` and `shadowed` load with diagnostics. | `preflightSemanticDefinitions()`, `preflightExternalPackageSemantics()`, `tests/external-app-loader.test.ts`. |
| Script declarations | Declaration-only | `scripts[]` records safe relative paths, kind, id, and description; file existence is checked. Supported kinds are `register`, `runtime-contract`, `application-contract`, `view`, `projection`, `template`, and `utility`. | External script execution. The loader must not import, eval, or run script files. Execution requires a separate trust-model milestone. | `validateScript()`, `validatePackageFiles()`, `docs/script-trust-model.md`, `tests/external-app-loader.test.ts`. |
| Docs and package files | Stable metadata | Safe relative `docs[]` and `scripts[].path` values within the package root. | Absolute paths, `.`/`..` traversal, missing declared files. | `resolvePackagePath()`, `scripts/validate-app-package.mjs`, `tests/app-package-validator.test.ts`. |
| Readonly Extension API | Stable readonly | `consumers`, `store`, `contracts.*`, and `appPackages.*` read methods; `store.queryProjections()` remains the flattened compatibility surface and `store.queryOwnedProjections()` is available for owner-owned payload reads. | Low-level store writes, raw IndexedDB handles, raw Obsidian app access. | `docs/extension-api.md`, `src/api.ts`. |
| Registration Extension API | Split by stability | Stable metadata registration includes `registerAppPackage()` and `registerAppActions()`. Runtime mutation methods such as `registerAtomType()`, `registerObjectType()`, `registerContract()`, `registerApplicationContract()`, `registerProjection()`, and `registerView()` remain experimental trusted APIs. | Treating experimental registration as a stable external package contract. | `docs/extension-api.md`, `tests/extension-api-schema.test.ts`. |
| Admin operations | Admin only | `rebuildIndex()` and `diagnostics()` for maintenance tooling. | Ordinary render-path calls from app packages. | `docs/extension-api.md`. |

## Example Coverage

| Example | Status | What it proves |
| --- | --- | --- |
| `examples/app-package/minimal/atom-app.json` | Current CLI example | Minimal metadata-only dashboard package with one atom consume binding, one view id, one action id, docs, and no executable scripts. |
| `examples/app-package/read-only-dashboard/manifest.json` | Current loader-compatible example | Metadata-first read-only dashboard package with atom/object consumes, resource ids, view ids, one action id, docs, and empty `scripts`. |
| `examples/app-package/prism-preset/manifest.json` | Current loader-compatible example | App-owned `prism-preset@1` metadata with `allowedOverrides` for `scope`, `filters`, `visual`, and `title`, without script execution. |
| `examples/app-package/semantic-shadow/manifest.json` | Current loader-compatible example | Semantic preflight shadowed diagnostic example that loads with warnings instead of blocking the package. |

## Required Gates

For docs/test-only SDK compatibility work:

- `node --test --import tsx tests/app-package-examples.test.ts tests/extension-sdk-compatibility-matrix.test.ts tests/extension-api-schema.test.ts tests/external-app-loader.test.ts tests/app-package-validator.test.ts tests/application-contracts.test.ts`
- `npm run validate:app-package -- examples/app-package/minimal/atom-app.json`
- `npm run validate:app-package -- examples/app-package/read-only-dashboard`
- `npm run validate:app-package -- examples/app-package/prism-preset`
- `npm run validate:app-package -- examples/app-package/semantic-shadow`
- `npm run typecheck`
- `npm run check:unused`
- `git diff --check`

For loader, schema, or package artifact changes, also run the full package validation, release package audit, install simulation, bundle/perf/semantic gates, and decide whether the next plugin artifact must bump to `1.3.0-rc.20`.

## Non-Goals

- No external script execution.
- No untrusted remote code loading.
- No schema field removal.
- No projection compatibility surface switch.
- No parser, index, projection, PrismSpec, or persisted payload change.
