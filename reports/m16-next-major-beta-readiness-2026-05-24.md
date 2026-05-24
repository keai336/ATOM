# M16 Next Major Beta Readiness Audit

Date: 2026-05-24

Runtime: `1.2.0-beta.1`

Parser: `PARSER_VERSION = 1.0.2`

## Scope

This audit closes M16.6 for the post-v1 `1.2.0` line. It verifies atom-only runtime naming, automatic regression coverage, export/parity, strict UI screenshot audit, release packaging, acceptance-vault sync, and root/dist/vault artifact alignment.

`v1.0.0` final remains untouched. It still requires explicit manual authorization from the existing `v1.0.0-rc.1` evidence line.

## Atom-Only Boundary

- Active block processors register only `atom-view`, `atom-query`, and `atom-script`.
- Legacy `lifeos-view` and `lifeos-script` are kept only in negative regression assertions that prove they are not registered.
- User-visible CSV export filenames now use `atom-...csv`; the remaining `lifeos-...csv` prefix was removed from `src/view/views/shared.ts`.
- `lifeos-metadata` remains an internal parser metadata sentinel in `src/parser/markdown-parser.ts`; it was not changed because doing so would alter parser output and require a parser migration decision.
- Active docs references to `lifeos-apps/` and `dist/lifeos-indexeddb-runtime*` are legacy/deprecation warnings, not supported runtime entry points.
- The repository folder name `lifeos-plugin` may still appear in local validation instructions; this is a path label, not plugin identity or public API.

## Verification

| Gate | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm test` | Passed, 145 tests / 22 suites |
| `npm run release:prepare` | Passed, generated `dist/atom-1.2.0-beta.1.zip` |
| `npm run export:app` | Passed, generated `reports/plugin-app-output-2026-05-24.json` |
| `npm run parity:check` | Passed, 26 checks |
| `npm run audit:ui-screenshots -- --strict` | Passed, plugin desktop 10/10, tablet 10/10, mobile required 8/8; legacy desktop 10/10, tablet 10/10, mobile required 8/8 |

## Release Artifacts

| Artifact | Size |
| --- | ---: |
| `dist/atom/main.js` | 688,511 bytes |
| `dist/atom/styles.css` | 91,846 bytes |
| `dist/atom/package.json` | 1,528 bytes |
| `dist/atom/manifest.json` | 247 bytes |
| `dist/atom-1.2.0-beta.1.zip` | 350,714 bytes |

## Hash Alignment

Root, `dist/atom`, and `Plugin-Acceptance-Vault/.obsidian/plugins/atom` are aligned for the active plugin files:

| File | SHA-256 |
| --- | --- |
| `main.js` | `46EDCDE92AA7A9C6080728FD3163244DD31EC3C7F5D74D5D1BF01BA58ECF0259` |
| `manifest.json` | `1EFF5582349557E41DEF06FA7721F21706E77DB65ECFE50A05700AE1022AD238` |
| `styles.css` | `6C18F41317250D461BBB4549EB80825600B03A6477F210A6E6DBD271C3581029` |
| `package.json` | `D8852D3299E24BF8047449FF2119F8D99040B96B29B0ED1D419CD197D972E4BA` |

## Version Decision

M16 beta readiness passed, so runtime version was promoted from `1.2.0-alpha.4` to `1.2.0-beta.1`.

This slice changes release artifacts and user-visible export naming, so a runtime version bump is required. Parser output, atom id semantics, index schema semantics, and the internal metadata sentinel are unchanged, so `PARSER_VERSION` remains `1.0.2`.

