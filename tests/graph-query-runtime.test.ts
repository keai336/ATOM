import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { executeGraphQuery, GRAPH_QUERY_SCHEMA_V1, type GraphQuerySpecV1 } from "../src/graph/graph-query";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import type { ContractOwnedRelation } from "../src/contracts/application-contracts";
import type { AtomLinkRecord, AtomRecord, ObjectRecord } from "../src/types";

describe("Graph Query read-only runtime", () => {
  it("traverses multi-hop atom-object links with trace without changing Prism scope", async () => {
    const store = await graphStore();
    const result = await executeGraphQuery(store, graphSpec({
      start: { kind: "object", target: "Projects/Huading.md" },
      traversal: {
        direction: "both",
        depth: 2,
        edges: [{ type: "atom-object-link", roles: ["object", "wallet"] }]
      },
      output: { kind: "objects", includeTrace: true }
    }));

    assert.equal(result.schema, GRAPH_QUERY_SCHEMA_V1);
    assert.equal(result.diagnostics.truncated, false);
    assert.equal(result.edges.every((edge) => edge.type === "atom-object-link"), true);
    const paths = result.records.map((record) => "sourcePath" in record ? record.sourcePath : "");
    assert.deepEqual(paths.includes("Projects/Huading.md"), true);
    assert.deepEqual(paths.includes("Wallets/中国银行.md"), true);

    const wallet = result.records.find((record) => "sourcePath" in record && record.sourcePath === "Wallets/中国银行.md");
    assert.ok(wallet);
    assert.equal(wallet.graphTrace?.length, 2);
    assert.match(wallet.graphTrace?.[0]?.label ?? "", /华鼎装饰/);
    assert.match(wallet.graphTrace?.[1]?.label ?? "", /中国银行/);

    for (const file of ["src/prism/prism-spec.ts", "src/prism/prism-executor.ts", "src/prism/prism-serializer.ts"]) {
      assert.doesNotMatch(readFileSync(file, "utf8"), /graph-query|executeGraphQuery|GraphQuery/);
    }
  });

  it("keeps link role and object identity filters separate", async () => {
    const store = await graphStore();
    store.atoms.set("bad-role", atom({ atomId: "bad-role", displayText: "role wallet but project target" }));
    store.atomLinks.set("bad-role-project", link("bad-role-project", "bad-role", "Projects/Huading.md", "华鼎装饰", "wallet", 0));

    const result = await executeGraphQuery(store, graphSpec({
      start: { kind: "atom", target: "bad-role" },
      traversal: {
        direction: "outgoing",
        depth: 1,
        edges: [{ type: "atom-object-link", roles: ["wallet"] }],
        objectFilter: { supertags: ["钱包"] }
      },
      output: { kind: "objects", includeTrace: true }
    }));

    assert.equal(result.records.length, 0);
    assert.equal(result.diagnostics.scannedEdges, 1);
    assert.equal(result.diagnostics.truncated, false);
  });

  it("clamps traversal depth to explicit budget and avoids cycle expansion", async () => {
    const store = await graphStore();
    const result = await executeGraphQuery(store, graphSpec({
      start: { kind: "object", target: "Projects/Huading.md" },
      traversal: {
        direction: "both",
        depth: 3,
        edges: [{ type: "atom-object-link", roles: ["object", "wallet"] }]
      },
      budget: { maxDepth: 1, maxNodes: 20, maxEdges: 20, timeoutMs: 50 },
      output: { kind: "objects", includeTrace: true }
    }));

    const paths = result.records.map((record) => "sourcePath" in record ? record.sourcePath : "");
    assert.deepEqual(paths, ["Projects/Huading.md"]);
    assert.equal(result.diagnostics.maxDepth, 1);
    assert.match(result.diagnostics.warnings.join("\n"), /traversal\.depth 3 exceeded budget\.maxDepth 1/);
    assert.equal(result.diagnostics.truncated, false);
  });

  it("traverses app-owned relation provider declarations with owner trace", async () => {
    const store = await graphStore();
    store.objects.set("project-huading", object({
      objectId: "project-huading",
      objectType: "project",
      supertag: "项目",
      sourcePath: "Projects/Huading.md",
      name: "华鼎装饰",
      props: { primaryWallet: "[[Wallets/中国银行.md]]" }
    }));

    const result = await executeGraphQuery(store, graphSpec({
      start: { kind: "object", target: "Projects/Huading.md" },
      traversal: {
        direction: "outgoing",
        depth: 1,
        edges: [{ type: "app-owned-relation", namespace: "project", relation: "primaryWallet" }]
      },
      output: { kind: "objects", includeTrace: true }
    }), { relations: [projectWalletRelation()] });

    assert.equal(result.diagnostics.truncated, false);
    assert.doesNotMatch(result.diagnostics.warnings.join("\n"), /provider yet/);
    assert.equal(result.edges.length, 1);
    assert.equal(result.edges[0]?.type, "app-owned-relation");
    assert.equal(result.edges[0]?.source, "contract");
    assert.equal(result.edges[0]?.namespace, "project");
    assert.equal(result.edges[0]?.relation, "primaryWallet");
    assert.match(result.edges[0]?.basis ?? "", /object-prop:primaryWallet/);

    const wallet = result.records.find((record) => "sourcePath" in record && record.sourcePath === "Wallets/中国银行.md");
    assert.ok(wallet);
    assert.equal(wallet.graphTrace?.length, 1);
    assert.match(wallet.graphTrace?.[0]?.label ?? "", /app-owned-relation:project\/primaryWallet/);
  });
});

async function graphStore(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  store.objects.set("project-huading", object({
    objectId: "project-huading",
    objectType: "project",
    supertag: "项目",
    sourcePath: "Projects/Huading.md",
    name: "华鼎装饰"
  }));
  store.objects.set("wallet-bank", object({
    objectId: "wallet-bank",
    objectType: "wallet",
    supertag: "钱包",
    sourcePath: "Wallets/中国银行.md",
    name: "中国银行"
  }));
  store.atoms.set("bill-project", atom({ atomId: "bill-project", displayText: "华鼎装修付款", value: { amount: -500 } }));
  store.atoms.set("bill-wallet", atom({ atomId: "bill-wallet", displayText: "普通银行消费", value: { amount: -20 } }));
  store.atomLinks.set("bill-project-project", link("bill-project-project", "bill-project", "Projects/Huading.md", "华鼎装饰", "object", 0));
  store.atomLinks.set("bill-project-wallet", link("bill-project-wallet", "bill-project", "Wallets/中国银行.md", "中国银行", "wallet", 1));
  store.atomLinks.set("bill-wallet-wallet", link("bill-wallet-wallet", "bill-wallet", "Wallets/中国银行.md", "中国银行", "wallet", 0));
  return store;
}

function graphSpec(overrides: Partial<GraphQuerySpecV1>): GraphQuerySpecV1 {
  return {
    schema: GRAPH_QUERY_SCHEMA_V1,
    start: { kind: "object", target: "Projects/Huading.md" },
    traversal: {
      direction: "both",
      depth: 2,
      edges: [{ type: "atom-object-link", roles: ["object", "wallet"] }]
    },
    budget: { maxDepth: 2, maxNodes: 50, maxEdges: 100, timeoutMs: 50 },
    output: { kind: "atoms", includeTrace: true },
    ...overrides
  };
}

function atom(overrides: Partial<AtomRecord>): AtomRecord {
  return {
    atomId: "atom",
    atomType: "bill",
    sourcePath: "Daily.md",
    text: "text",
    cleanText: "text",
    displayText: "text",
    displayParts: [{ type: "text", text: "text" }],
    value: {},
    rawText: "text",
    sourceHash: "hash",
    parserVersion: "test",
    ...overrides
  };
}

function object(overrides: Partial<ObjectRecord>): ObjectRecord {
  return {
    objectId: "object",
    objectType: "object",
    supertag: "对象",
    sourcePath: "Objects/Object.md",
    name: "Object",
    aliases: [],
    props: {},
    sourceHash: "hash",
    ...overrides
  };
}

function link(
  id: string,
  atomId: string,
  targetPath: string,
  targetName: string,
  role: AtomLinkRecord["role"],
  position: number
): AtomLinkRecord {
  return { id, atomId, targetPath, targetName, role, position };
}

function projectWalletRelation(): ContractOwnedRelation {
  return {
    id: "primary-wallet",
    label: "Primary wallet",
    description: "Project object prop that points to the primary wallet object.",
    namespace: "project",
    relation: "primaryWallet",
    from: { kind: "object", objectTypes: ["project"] },
    to: { kind: "object", supertags: ["钱包"] },
    source: { kind: "object-prop", field: "primaryWallet" },
    contractId: "project",
    ownerApp: "project"
  };
}
