import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { ContractRegistry } from "../src/contracts/contract-registry";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { AtomTypeRegistry, ObjectTypeRegistry, frontmatterTags } from "../src/parser/registries";
import { AtomQueryService, linkedAtomsForTargets } from "../src/consumer/query-services";
import type { AtomRecord, ObjectRecord } from "../src/types";

describe("M5.1 focused coverage", () => {
  it("parser registries support custom atom and object definitions", async () => {
    const atomRegistry = new AtomTypeRegistry();
    atomRegistry.register({
      type: "habit",
      matches: (text) => /\bHABIT\s*:/i.test(text),
      parseValue: (text) => ({
        score: Number(text.match(/\bHABIT\s*:\s*(\d+)/i)?.[1] ?? 0),
        done: /done/i.test(text)
      })
    });
    const objectRegistry = new ObjectTypeRegistry();
    objectRegistry.register({ objectType: "habitArea", supertags: ["habit-area"], version: "habitArea@1" });

    const parser = new MarkdownParserRuntime({ atomRegistry, objectRegistry });
    const parsed = await parser.parse(snapshotFromMarkdown("Areas/Health.md", `---
tags: [habit-area]
aliases: [Wellness]
---
- Morning routine HABIT:7 done
`));

    assert.equal(parsed.objects[0]?.objectType, "habitArea");
    assert.equal(parsed.objects[0]?.props.objectProtocolVersion, "habitArea@1");
    assert.equal(parsed.atoms[0]?.atomType, "habit");
    assert.deepEqual(parsed.atoms[0]?.value, { score: 7, done: true });
    assert.deepEqual(frontmatterTags({ tags: "#habit-area focus" }), ["habit-area", "focus"]);
  });

  it("contract registry returns warning extensions when a parser throws", () => {
    const atom = fakeAtom({ atomType: "event", rawText: "BROKEN" });
    const registry = new ContractRegistry();
    registry.register({
      namespace: "broken",
      ownerType: "atom",
      version: "broken@1",
      appliesTo: () => true,
      parse: () => {
        throw new Error("bad payload");
      }
    });

    const [extension] = registry.apply([atom], [], { now: 123 });

    assert.equal(extension.namespace, "broken");
    assert.deepEqual(extension.payload, { sourcePath: atom.sourcePath });
    assert.equal(extension.warnings[0]?.code, "contract_error");
    assert.equal(extension.updatedAt, 123);
  });

  it("built-in contracts tolerate empty protocol payloads and malformed numeric config", () => {
    const atom = fakeAtom({ atomType: "bill", value: {}, rawText: "[[Wallet]] empty bill BILL:bad MULTI:not-a-number LIFE:abc SOURCE:notalink" });
    const object = fakeObject({ objectType: "wallet", props: { creditLimit: "not-a-number", repaymentTerms: "x,y,z" } });
    const extensions = createDefaultContractRegistry().apply([atom], [object]);
    const wallet = extensions.find((extension) => extension.namespace === "wallet");
    const walletConfig = extensions.find((extension) => extension.namespace === "walletConfig");

    assert.equal(wallet?.payload.amount, null);
    assert.equal(wallet?.payload.billingDate, null);
    assert.equal(wallet?.payload.walletTarget, "Wallet");
    assert.deepEqual(wallet?.payload.repaymentRecords, []);
    assert.equal(walletConfig?.payload.creditLimit, null);
    assert.equal(walletConfig?.payload.repaymentTerms, null);
  });

  it("query services handle empty targets, source links, aliases, and missing tags", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    const parser = new MarkdownParserRuntime();
    const snapshot = snapshotFromMarkdown("Daily.md", "- [[Project/Alias Target|Alias]] shipped\n  - 1, 0\n- SOURCE:[[Evidence]] ignored\n  - 1, 0\n");
    const parsed = await parser.parse(snapshot);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions: [] });

    assert.deepEqual(await linkedAtomsForTargets(store, []), []);
    assert.deepEqual(await new AtomQueryService(store).byTag("missing"), []);
    assert.equal((await linkedAtomsForTargets(store, ["Project/Alias Target"])).length, 1);
    assert.equal((await linkedAtomsForTargets(store, ["Alias"])).length, 1);
    assert.equal((await linkedAtomsForTargets(store, ["Evidence"])).length, 0);
  });

  it("parses single-line bill atoms containing amount, date, wallet link and tag directly", async () => {
    const parser = new MarkdownParserRuntime();
    const parsed = await parser.parse(snapshotFromMarkdown("Journal.md", `
- BILL: 2026-05-15 -10 [[样例现金]] #记账
`));

    assert.equal(parsed.atoms.length, 1);
    const atom = parsed.atoms[0];
    assert.equal(atom.atomType, "bill");
    assert.deepEqual(atom.value, { amount: -10, billDate: "2026-05-15" });
  });
});

function fakeAtom(overrides: Partial<AtomRecord> = {}): AtomRecord {
  return {
    atomId: "atom:test",
    atomType: "event",
    sourcePath: "Daily.md",
    text: "test",
    cleanText: "test",
    displayText: "test",
    displayParts: [{ type: "text", text: "test" }],
    value: {},
    rawText: "test",
    sourceHash: "hash",
    parserVersion: "test",
    ...overrides
  };
}

function fakeObject(overrides: Partial<ObjectRecord> = {}): ObjectRecord {
  return {
    objectId: "object:test",
    objectType: "wallet",
    supertag: "wallet",
    sourcePath: "Wallet.md",
    name: "Wallet",
    aliases: [],
    props: {},
    sourceHash: "hash",
    ...overrides
  };
}
