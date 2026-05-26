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
- `stats`

The API intentionally does not expose low-level write methods, raw IndexedDB handles, or Obsidian app internals.

## App Package Metadata

External and built-in app packages use `AppPackageManifest` metadata for package identity, ownership, declared dependencies, docs, scripts, actions, and Prism presets.

Schema artifact:

- `schemas/atom-app-package.schema.json`

Local validation command:

```bash
npm run validate:app-package -- examples/app-package/minimal/atom-app.json
```

The validator accepts a manifest file or a package folder containing `manifest.json` or `atom-app.json`. It checks required metadata, lowercase kebab-case app ids, lowercase dot-notation action ids, consume binding semantics, safe relative doc/script paths, and declared local files.

The schema mirrors the current loader contract:

- `id` must be lowercase kebab-case.
- `atomRefs`, `objectRefs`, `contracts`, `resources`, `views`, `templates`, and `docs` are required arrays.
- `consumes[]` must declare exactly one of `atomRef`, `objectRef`, `extensionRef`, or `resourceRef`.
- `consumes[].relation` is one of `any`, `linkedToSelf`, `resourceOfObject`, or `extensionOfAtom`.
- `actions[]` use lowercase dot notation, for example `finance.view`.
- `scripts[]` are declarations only during external manifest loading; the loader reads script metadata and file existence, but does not execute the script file.
- `prismPresets[]` use `schema: "prism-preset@1"` and must contain a `PrismSpecV1`-shaped `spec`.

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
