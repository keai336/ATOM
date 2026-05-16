import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  AppPackageRegistry,
  createDefaultAppPackageRegistry,
  type AppPackageManifest
} from "../src/apps/app-registry";
import { createDefaultApplicationContractRegistry } from "../src/contracts/application-contracts";
import { createDefaultAtomRegistry, createDefaultObjectRegistry } from "../src/parser/registries";

describe("app package registry", () => {
  it("keeps shared atom definitions separate from app contracts", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    const bill = registry.listAtoms().find((atom) => atom.id === "bill");
    assert.ok(bill);

    const billApps = registry.appsForAtom("bill").map((app) => app.id).sort();
    assert.deepEqual(billApps, ["finance", "living-cost", "person", "project", "task", "wallet"]);

    const diagnostics = registry.diagnostics();
    assert.equal(diagnostics.warningCount, 0);
    assert.ok(diagnostics.appCount >= 5);
    assert.ok(diagnostics.queryPlanCount >= diagnostics.appCount);
  });

  it("declares wallet collection through wallet object resources instead of redefining bill atoms", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    const wallet = registry.get("wallet");
    assert.ok(wallet);
    assert.deepEqual(wallet.atomRefs, ["bill"]);
    assert.deepEqual(wallet.objectRefs, ["wallet"]);
    assert.ok(wallet.consumes.some((binding) => binding.atomRef === "bill" && binding.relation === "linkedToSelf"));
    assert.ok(wallet.consumes.some((binding) => binding.resourceRef === "walletSummary" && binding.relation === "resourceOfObject"));
    assert.ok(wallet.views.includes("wallet.collection"));
  });

  it("surfaces package graph nodes and consumes edges for settings and diagnostics", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    const graph = registry.graph("wallet");
    assert.ok(graph.nodes.some((node) => node.id === "app:wallet"));
    assert.ok(graph.nodes.some((node) => node.id === "atom:bill"));
    assert.ok(graph.nodes.some((node) => node.id === "object:wallet"));
    assert.ok(graph.edges.some((edge) => edge.from === "app:wallet" && edge.to === "atom:bill" && edge.kind === "references-atom"));
    assert.ok(graph.edges.some((edge) => edge.from === "app:wallet" && edge.to === "atom:bill" && edge.kind === "consumes"));
  });

  it("backs built-in app packages with app-owned folders and docs", () => {
    const root = process.cwd();
    for (const appId of ["wallet", "person", "project", "task", "finance", "living-cost"]) {
      const appDir = join(root, "src", "apps", appId);
      assert.equal(existsSync(join(appDir, "manifest.ts")), true, `${appId} manifest.ts should exist`);
      assert.equal(existsSync(join(appDir, "index.ts")), true, `${appId} index.ts should exist`);
      assert.equal(existsSync(join(appDir, "views.ts")), true, `${appId} app view registration should exist`);
      assert.equal(existsSync(join(appDir, "docs", "README.md")), true, `${appId} README should exist`);
      assert.equal(existsSync(join(appDir, "docs", "contract.md")), true, `${appId} contract doc should exist`);
      assert.equal(existsSync(join(appDir, "docs", "relation.mmd")), true, `${appId} relation graph should exist`);
      assert.equal(existsSync(join(appDir, "contracts", "README.md")), true, `${appId} contracts folder should exist`);
      assert.equal(existsSync(join(appDir, "resources", "README.md")), true, `${appId} resources folder should exist`);
      assert.equal(existsSync(join(appDir, "views", "README.md")), true, `${appId} views folder should exist`);
      assert.equal(existsSync(join(appDir, "templates", "README.md")), true, `${appId} templates folder should exist`);
    }
  });

  it("warns when an app package references a missing shared atom", () => {
    const registry = new AppPackageRegistry();
    const manifest: AppPackageManifest = {
      id: "bad-app",
      title: "Bad App",
      version: "1",
      description: "Invalid package for diagnostics.",
      atomRefs: ["missing"],
      objectRefs: [],
      contracts: [],
      consumes: [{ atomRef: "missing", relation: "any", description: "Invalid consume binding." }],
      resources: [],
      views: [],
      templates: [],
      docs: [],
      relationGraph: "missing atom"
    };

    registry.registerPackage(manifest);

    const diagnostics = registry.diagnostics("bad-app");
    assert.ok(diagnostics.warningCount > 0);
    assert.match(diagnostics.warnings.join("\n"), /missing shared atom|missing atom/i);
  });
});
