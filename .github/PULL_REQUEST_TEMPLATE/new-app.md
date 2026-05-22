# New App Package PR

## Scope

- App id:
- App title:
- App type: built-in app / suite / external package
- Owner folder:
- User-facing views:
- Runtime / contract surface changed:
- Version bump required:

## File Structure

- [ ] `manifest.ts`
- [ ] `contract.ts`
- [ ] `views.ts`
- [ ] `index.ts`
- [ ] `scripts/register.ts`
- [ ] `templates/`
- [ ] `resources/`
- [ ] `views/`
- [ ] `docs/`
- [ ] `contracts/` when extension parsing exists

## Contract Boundary

- [ ] The app owns business interpretation, templates, views, docs, and app-specific runtime extensions.
- [ ] The app does not redefine shared atom or object definitions it only consumes.
- [ ] Shared atom refs are limited to implemented parser atoms such as `bill` and `event`.
- [ ] Object identity is modeled through object refs and object config extensions.
- [ ] Projection-backed resources are used for repeated summaries.
- [ ] App actions, templates, and views share one source of truth for navigation and execution paths.

## Required Files

- [ ] `src/apps/<app-id>/manifest.ts`
- [ ] `src/apps/<app-id>/contract.ts`
- [ ] `src/apps/<app-id>/views.ts`
- [ ] `src/apps/<app-id>/index.ts`
- [ ] `src/apps/<app-id>/scripts/register.ts`
- [ ] `src/apps/<app-id>/templates/README.md`
- [ ] `src/apps/<app-id>/resources/README.md`
- [ ] `src/apps/<app-id>/views/README.md`
- [ ] `src/apps/<app-id>/docs/README.md`
- [ ] `src/apps/<app-id>/docs/contract.md`
- [ ] `src/apps/<app-id>/docs/relation.mmd`
- [ ] `src/apps/<app-id>/contracts/README.md`
- [ ] `src/apps/<app-id>/contracts/runtime.ts` when the app owns object or atom extension parsing.

## Registration Points

- [ ] Built-in application contract is exported from `src/apps/<app-id>/index.ts`.
- [ ] Built-in application contract is included in `src/apps/application-contracts.ts`.
- [ ] App package manifest is included in `src/apps/app-registry.ts`.
- [ ] Runtime contract is included in `src/apps/runtime-contracts.ts` when needed.
- [ ] Views are registered through the app's `views.ts` and the default view registration path.
- [ ] App actions reference only implemented templates, views, resources, and object/atom refs.
- [ ] External package shape still passes `loadExternalAppPackages()` schema validation.

## Version Management

- [ ] `package.json` version bumped for user-visible behavior.
- [ ] `package-lock.json` root version bumped to match.
- [ ] `manifest.json` version bumped to match.
- [ ] `src/core/version.ts` `PLUGIN_VERSION` bumped to match.
- [ ] `CONTRACT_VERSIONS` bumped when extension payload semantics changed.
- [ ] `PROJECTION_VERSIONS` bumped when projection payload or aggregation semantics changed.
- [ ] `PARSER_VERSION` bumped only when Markdown parsing or atom ids change.
- [ ] Version bump rationale recorded in the PR description.

## Verification

- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run release:prepare`
- [ ] `npm run export:app -- --out ../reports/plugin-app-output-<version>.json --md ../reports/plugin-app-output-<version>.md`
- [ ] Parity or screenshot audit added when the app changes existing user-facing views.
- [ ] Acceptance vault plugin files synced when manual Obsidian validation is expected.
- [ ] Manual acceptance report stored under `reports/`.

## Evidence

- App output report:
- Parity report:
- Screenshot report:
- Manual Obsidian notes:
