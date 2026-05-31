# atom

<p align="center">
  <img src="assets/brand/atom-logo-256.png" alt="atom logo" width="144" height="144">
</p>

<p align="center">
  A local-first Markdown runtime for Obsidian.
</p>

`atom` indexes Markdown notes into a rebuildable local IndexedDB cache, attaches app-owned contracts and projections, and renders finance, wallet, people, project, task, activity, calendar, diagnostics, Prism, and app-package views through `atom-view` blocks.

Current release line: `1.3.0-rc.20`.

## Why

- Markdown files remain the source of truth.
- IndexedDB is only a local cache and can be rebuilt.
- App semantics live in contracts, extensions, projections, consumers, and views instead of being hard-coded into the parser.
- The plugin is designed for private Obsidian vaults, local-first workflows, and repeatable diagnostics.

## Features

- Local Markdown index for bills, events, objects, links, tags, extensions, and projections.
- Built-in finance apps for wallets, cash flow, category analysis, living cost, and finance-suite navigation.
- Object-oriented views for people, projects, tasks, and activity records.
- Prism builder and Prism views for filtered, explainable, reusable record analysis.
- App package metadata, templates, commands, docs, and contract diagnostics.
- Query, Script, Graph Query, and UICore rendering primitives for advanced local workflows.
- Mobile-capable Obsidian plugin surface: `isDesktopOnly: false`.

## Install

Download the release zip from GitHub Releases, then install it into:

```text
.obsidian/plugins/atom/
```

The plugin folder must contain:

```text
manifest.json
main.js
styles.css
package.json
apps/
```

Enable `atom` in Obsidian after copying the files.

## Quick Start

1. Run `atom: rebuild index`.
2. Insert a view block:

````markdown
```atom-view
type: wallet-collection
```
````

3. Open `atom: open diagnostics` to confirm source, atom, object, extension, and projection counts.
4. Open `atom: open app map` to inspect app contracts, resources, views, templates, and diagnostics.

## Common Views

- Finance analysis:

````markdown
```atom-view
type: finance-analysis
```
````

- Wallet collection:

````markdown
```atom-view
type: wallet-collection
```
````

- App map:

````markdown
```atom-view
type: app-map
```
````

- Diagnostics:

````markdown
```atom-view
type: diagnostics
```
````

## Commands

- `atom: rebuild index`
- `atom: open diagnostics`
- `atom: open app map`
- `atom: create page`
- `atom: insert content`
- `atom: insert prism view`
- `atom: system maintenance`

`atom: system maintenance` can clear the local index and export an index snapshot manifest. Disabling the plugin does not modify Markdown data.

## Architecture

```text
Markdown/frontmatter
  -> parser atoms and objects
  -> app-owned contracts and extensions
  -> local IndexedDB index
  -> app-owned projections
  -> consumers
  -> atom-view UI
```

Core rules:

- Parser output stays small and generic: the base atom types are `bill` and `event`.
- Contracts attach business meaning without changing the source files.
- Projections cache aggregate summaries such as `walletSummary`.
- Consumers assemble view datasets from index records and projections.
- UICore and ViewKit own shared rendering primitives.
- Chart.js is used through the chart adapter boundary for larger charts.

## App Packages

External app packages live under the plugin private directory by default:

```text
.obsidian/plugins/atom/apps/
```

Root-level vault app package folders are not part of the current runtime surface.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Prepare a local release package:

```bash
npm run release:prepare
```

Release output is written to:

```text
dist/atom/
dist/atom-<version>.zip
```

`dist/` is ignored by Git. Release archives should be attached to GitHub Releases, not committed to the repository.

## Versioning

The public plugin version must stay aligned across:

- `package.json`
- `manifest.json`
- `src/core/version.ts`
- `CHANGELOG.md`

The current GitHub publication branch keeps `1.3.0-rc.20`; README and brand assets do not require a runtime version bump.

Schema-bearing changes must explicitly document whether they change:

- `PARSER_VERSION`
- `INDEX_SCHEMA_VERSION`
- `PROJECTION_VERSIONS`
- `PRISM_SCHEMA_V1`

No compatibility alias layer is added for renamed SDK or runtime surfaces. Breaking renames require a separate migration plan, release note, rollback path, and acceptance evidence.

## Documentation

- User guide: [docs/user-guide.md](docs/user-guide.md)
- Developer guide: [docs/developer-guide.md](docs/developer-guide.md)
- Architecture docs: [docs/architecture/README.md](docs/architecture/README.md)
- App docs: [docs/apps/README.md](docs/apps/README.md)
- Extension API: [docs/extension-api.md](docs/extension-api.md)
- Release checklist: [docs/release-checklist.md](docs/release-checklist.md)
- Brand assets: [assets/brand/README.md](assets/brand/README.md)

## License

MIT. See [LICENSE](LICENSE).
