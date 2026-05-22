# Atom Contract RFC

## Summary

- Atom type:
- Proposed owner:
- Motivation:
- User-facing examples:
- Target version:
- Parser / contract / projection impact:
- Recommended version bump:

## Decision Gate

- [ ] This is a shared low-level fact, not a single app's private field.
- [ ] The fact can be rebuilt from Markdown without IndexedDB-only state.
- [ ] Existing `bill` or `event` atoms plus contract extensions cannot express it cleanly.
- [ ] The proposed syntax has stable positive and negative examples.
- [ ] The atom does not include projection, summary, or view-specific payloads.
- [ ] The RFC explains where app packages consume this atom and where they do not.

## Markdown Syntax

Positive examples:

```markdown
- Example record
```

Negative examples:

```markdown
- Similar text that must not match
```

## Parser Contract

- `AtomTypeDefinition.type`:
- `matches(text)` rule:
- `parseValue(text)` payload schema:
- `occurredAt` rule:
- Source path and line behavior:
- Stable id impact:
- Parser version bump rule:

## Extension And App Consumption

- Related runtime contract namespaces:
- Owning apps:
- Consuming apps:
- Query examples:
- View examples:
- App package / application contract references:

## Version Management

- [ ] Bump `PARSER_VERSION` when matching, parsing, or atom id stability changes.
- [ ] Bump affected `CONTRACT_VERSIONS` when extension payload semantics change.
- [ ] Bump affected `PROJECTION_VERSIONS` when projections consume the new atom or change payload.
- [ ] Bump `package.json`, `package-lock.json`, `manifest.json`, and `src/core/version.ts` for user-visible releases.
- [ ] Document whether the change is parser-only, contract-only, projection-only, or a full runtime release.

## Required Files

- [ ] Parser registry or parser implementation update.
- [ ] Runtime contract update when app-specific extensions are needed.
- [ ] Application contract docs explaining bindings and semantics.
- [ ] App package manifests updated to reference only implemented atom refs.
- [ ] User documentation updated with syntax and pitfalls.
- [ ] Migration notes for old Markdown if behavior changes.
- [ ] Goal or release note updated with the version rationale.

## Tests

- [ ] Parser positive and negative examples.
- [ ] Contract extension payload examples.
- [ ] Projection invalidation or rebuild behavior when applicable.
- [ ] Query behavior for the new atom.
- [ ] Existing `bill` and `event` behavior remains unchanged unless intentionally versioned.
- [ ] App package diagnostics or schema validation updated when references change.

## Verification

- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run release:prepare`
- [ ] App output report:
- [ ] Parity or screenshot report when views change:
