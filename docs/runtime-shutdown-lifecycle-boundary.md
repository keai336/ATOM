# Runtime Shutdown Lifecycle Boundary

Status: M25.58 runtime test-stability hardening.

## Problem

Runtime shutdown must close the index store only after every task that can still read or write derived records has settled. The previous shutdown path canceled the first known timers, but several producers could still finish later and schedule more work:

- contract and registry rebuilds;
- lazy dirty-source flushes;
- the initial background scan;
- dynamic projection registration rebuilds;
- in-flight vault delete and rename handling;
- `SourceIndexer` debounce and drain timers;
- queued IndexedDB batch replacements;
- delayed snapshot writes.

That gap intermittently surfaced after `tests/contract-hot-swap.test.ts` teardown as `Error: IndexStore is not open`.

## Ownership

| Owner | Shutdown responsibility |
| --- | --- |
| `AtomRuntime` | Set the stopping barrier, stop new scheduling, await tracked runtime tasks, stop the indexer, cancel snapshot writes again after producers settle, then close the store. |
| `VaultEventController` | Unsubscribe immediately and await delete or rename tasks that already entered execution. |
| `SourceIndexer` | Cancel debounce and drain timers, clear queued items, await the active drain, and prevent a drain tail from scheduling another pass. |
| `IndexedDbIndexStore` | Reject new replacements while closing and await queued batch-write tasks before closing IndexedDB. |

## Shutdown Order

```text
await pending start
  -> set runtime stopping barrier
  -> unsubscribe status, vault, and contract listeners
  -> cancel lazy flush, snapshot, initial scan, maintenance, and status timers
  -> await in-flight vault event tasks
  -> await contract, registry, lazy flush, initial scan, projection registration, and maintenance tasks
  -> stop SourceIndexer debounce/drain work
  -> cancel snapshot writes again and await an active snapshot write
  -> await IndexedDB queued batch writes and close the store
```

The second snapshot cancellation is intentional. A producer that was already running before shutdown may reach its snapshot scheduling point after the first cancellation.

## Regression Gates

Run:

```bash
node --test --import tsx tests/source-indexer.test.ts tests/vault-event-controller.test.ts tests/indexeddb-index-store.test.ts tests/contract-hot-swap.test.ts
```

The focused gates lock:

- pending indexer debounce cancellation;
- in-flight vault delete waiting;
- queued IndexedDB replacement draining;
- runtime waiting for dynamic projection registration rebuilds;
- the existing hot-swap shutdown suite.

For stress validation, repeat:

```powershell
1..8 | ForEach-Object { node --test --import tsx tests/contract-hot-swap.test.ts }
```

## Version Boundary

M25.58 changes runtime shutdown behavior only. It does not change Markdown parser output, atom identity, index schema, persisted projection payload, PrismSpec schema, CSS, SDK naming, or the signed `atom@1.3.0-rc.19` zip artifact. The accumulated source-ahead runtime line still requires an `atom@1.3.0-rc.20` artifact refresh and full release gates before distribution.

Do not add `Atom*` compatibility aliases. `LifeOS*` remain the current supported names.
