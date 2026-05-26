# Atom Script Trust Model

`atom-script` is a trusted-local scripting convenience for advanced vault-local rendering. It is not a hard sandbox for hostile JavaScript.

## Intended Use

Use `atom-script` when built-in `atom-view`, `atom-query`, or Prism views are not expressive enough and a local maintainer needs a small custom rendering script.

The script context is read-oriented:

- query indexed atoms, objects, links, tags, extensions, and projections
- call `consumers`
- call stable `views.*` facades backed by UICore
- call `prism.execute()` and `prism.render()`
- render into the provided `container`
- call formatting helpers and `openSource`

## Non-Goals

`atom-script` does not claim to:

- isolate malicious code
- execute untrusted remote packages
- provide a browser-grade or OS-grade sandbox
- resist deliberate bypass attempts
- expose write APIs for facts, indexes, app packages, contracts, projections, or raw Obsidian state

The current security precheck is a defensive guardrail, not a proof of confinement.

## Blocked Capabilities

The runner blocks these high-risk capabilities before execution:

| Capability | Rule |
| --- | --- |
| Static or dynamic module import | `import` |
| CommonJS loading | `require()` |
| String evaluation | `eval()` |
| Dynamic function construction | `Function()` |
| Network fetch | `fetch()` / `window.fetch()` |
| XHR network access | `XMLHttpRequest` |
| Beacon network access | `navigator.sendBeacon()` |

The runner also rejects scripts over 10KB and reports an obvious synchronous infinite loop as a timeout.

## Exposed Boundary

The context intentionally does not expose:

- raw Obsidian `app`
- low-level `ViewKit`
- raw `IndexStore`
- Extension API registration methods
- app package registration methods
- contract/projection/view registration methods

For extension registration, use trusted plugin code and `AtomExtensionAPI`, not `atom-script`.

## Review Rule

New script-facing capabilities must be reviewed as API surface changes. If they add write access, package execution, network access, or raw app access, they require a separate runtime version decision and stronger documentation before release.
