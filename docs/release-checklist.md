# Release Checklist

- `npm run build` passes.
- `npm test` passes.
- `manifest.json` has `isDesktopOnly: false`.
- No plugin source imports top-level `fs`, `path`, `electron`, SQLite, or Node native modules.
- Production files are `manifest.json`, `main.js`, and `styles.css`.
- `npm run release:prepare` creates `dist/atom/` with `manifest.json`, `main.js`, `styles.css`, `package.json`, and the app folders it packages.
- The only active release candidates are `dist/atom/` and `dist/atom-<current package version>.zip`.
- Any `dist/lifeos-indexeddb-runtime*` entries are legacy historical artifacts and must not be used for acceptance or release.
- New app changes use `.github/PULL_REQUEST_TEMPLATE/new-app.md`.
- New atom proposals use `docs/templates/atom-contract-rfc.md`.
- User-visible workbench, graph, or action-wizard changes update app action tests and app graph renderer tests.
- Do not include `.obsidian/workspace*.json`, private Markdown data, release archives, `node_modules`, or diagnostics exports in a release package.
- Acceptance vault app packages should live under `.obsidian/plugins/atom/apps/`, not the old root-level `lifeos-apps/`.
- Clear index and rebuild index commands are available.
- Disabling the plugin does not change Markdown data.
