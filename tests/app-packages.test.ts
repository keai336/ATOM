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
    assert.deepEqual(billApps, ["events", "finance", "finance-suite", "living-cost", "person", "project", "task", "wallet"]);
    assert.deepEqual(registry.appsForAtom("task"), []);

    const diagnostics = registry.diagnostics();
    assert.equal(diagnostics.warningCount, 0);
    assert.ok(diagnostics.appCount >= 5);
    assert.ok(diagnostics.actionCount >= 20);
    assert.ok(diagnostics.queryPlanCount >= diagnostics.appCount);
  });

  it("does not model task as a shared atom", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    assert.equal(registry.listAtoms().some((atom) => atom.id === "task"), false);
    for (const appId of ["person", "project", "task"]) {
      const app = registry.get(appId);
      assert.ok(app);
      assert.deepEqual(app.atomRefs, ["event", "bill"]);
      assert.ok(app.consumes.some((binding) => binding.resourceRef?.endsWith("Summary") && binding.relation === "resourceOfObject"));
    }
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
    assert.deepEqual(wallet.actions, ["wallet.create", "wallet.bill", "wallet.view"]);
    assert.deepEqual(registry.actions("wallet").map((action) => action.id), ["wallet.create", "wallet.bill", "wallet.view"]);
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
    const financeCollectionDir = join(root, "src", "apps", "collections", "finance");

    for (const appId of ["wallet", "finance", "finance-suite", "living-cost"]) {
      const appDir = join(financeCollectionDir, appId);
      assert.equal(existsSync(join(appDir, "manifest.ts")), true, `${appId} manifest.ts should exist`);
      assert.equal(existsSync(join(appDir, "index.ts")), true, `${appId} index.ts should exist`);
      if (appId !== "finance-suite") assert.equal(existsSync(join(appDir, "actions.ts")), true, `${appId} actions.ts should exist`);
      assert.equal(existsSync(join(appDir, "views.ts")), true, `${appId} app view registration should exist`);
      assert.equal(existsSync(join(appDir, "contract.ts")), true, `${appId} application contract should exist`);
      assert.equal(existsSync(join(appDir, "scripts", "register.ts")), true, `${appId} registration script should exist`);
      if (appId !== "finance" && appId !== "finance-suite") {
        assert.equal(existsSync(join(appDir, "contracts", "runtime.ts")), true, `${appId} runtime contract should exist`);
      }
      assert.equal(existsSync(join(appDir, "docs", "README.md")), true, `${appId} README should exist`);
      assert.equal(existsSync(join(appDir, "docs", "contract.md")), true, `${appId} contract doc should exist`);
      assert.equal(existsSync(join(appDir, "docs", "relation.mmd")), true, `${appId} relation graph should exist`);
      assert.equal(existsSync(join(appDir, "contracts", "README.md")), true, `${appId} contracts folder should exist`);
      assert.equal(existsSync(join(appDir, "resources", "README.md")), true, `${appId} resources folder should exist`);
      assert.equal(existsSync(join(appDir, "views", "README.md")), true, `${appId} views folder should exist`);
      assert.equal(existsSync(join(appDir, "templates", "README.md")), true, `${appId} templates folder should exist`);
    }

    for (const appId of ["events", "person", "project", "task"]) {
      const appDir = join(root, "src", "apps", appId);
      assert.equal(existsSync(join(appDir, "manifest.ts")), true, `${appId} manifest.ts should exist`);
      assert.equal(existsSync(join(appDir, "index.ts")), true, `${appId} index.ts should exist`);
      assert.equal(existsSync(join(appDir, "actions.ts")), true, `${appId} actions.ts should exist`);
      assert.equal(existsSync(join(appDir, "views.ts")), true, `${appId} app view registration should exist`);
      assert.equal(existsSync(join(appDir, "contract.ts")), true, `${appId} application contract should exist`);
      assert.equal(existsSync(join(appDir, "scripts", "register.ts")), true, `${appId} registration script should exist`);
      if (appId !== "events") {
        assert.equal(existsSync(join(appDir, "contracts", "runtime.ts")), true, `${appId} runtime contract should exist`);
      }
      assert.equal(existsSync(join(appDir, "docs", "README.md")), true, `${appId} README should exist`);
      assert.equal(existsSync(join(appDir, "docs", "contract.md")), true, `${appId} contract doc should exist`);
      assert.equal(existsSync(join(appDir, "docs", "relation.mmd")), true, `${appId} relation graph should exist`);
      assert.equal(existsSync(join(appDir, "contracts", "README.md")), true, `${appId} contracts folder should exist`);
      assert.equal(existsSync(join(appDir, "resources", "README.md")), true, `${appId} resources folder should exist`);
      assert.equal(existsSync(join(appDir, "views", "README.md")), true, `${appId} views folder should exist`);
      assert.equal(existsSync(join(appDir, "templates", "README.md")), true, `${appId} templates folder should exist`);
    }
  });

  it("keeps manifest templates backed by app-owned template files", () => {
    const root = process.cwd();
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    for (const app of registry.list()) {
      const appDir = ["wallet", "finance", "finance-suite", "living-cost"].includes(app.id)
        ? join(root, "src", "apps", "collections", "finance", app.id)
        : join(root, "src", "apps", app.id);
      for (const templateId of app.templates) {
        assert.equal(
          existsSync(join(appDir, "templates", templateFileName(templateId))),
          true,
          `${app.id} template ${templateId} should be implemented by an app-owned template file`
        );
      }
      for (const script of app.scripts ?? []) {
        assert.equal(
          existsSync(join(appDir, script.path)),
          true,
          `${app.id} script ${script.id} should be implemented by ${script.path}`
        );
      }
    }
  });

  it("resolves app-owned templates for command insertion", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    const walletTemplates = registry.templates("wallet");
    assert.ok(walletTemplates.length >= 3);
    assert.ok(walletTemplates.some((template) => template.id === "wallet:wallet.bill.minimal"));
    assert.ok(walletTemplates.some((template) => template.id === "wallet:wallet.object"));
    assert.ok(walletTemplates.some((template) => template.id === "wallet:wallet.object.content"));
    assert.ok(walletTemplates.every((template) => template.appId === "wallet" && template.appTitle.length > 0));
    assert.equal(walletTemplates.find((template) => template.id === "wallet:wallet.bill.minimal")?.action?.actionId, "wallet.bill");

    const eventTemplates = registry.templates("events");
    assert.ok(eventTemplates.some((template) => template.id === "activity:activity.diary-profile.view"));
    assert.ok(eventTemplates.some((template) => template.id === "activity:activity.event-stream.view"));
    assert.equal(eventTemplates.find((template) => template.id === "activity:activity.diary-profile.view")?.action?.actionId, "activity.diary-profile");
  });

  it("validates app-owned action declarations and registrations", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    assert.equal(registry.findAction("wallet.bill")?.appId, "wallet");
    assert.equal(registry.findAction("activity.emotion-chart")?.appId, "events");
    assert.equal(registry.diagnostics("wallet").warningCount, 0);

    const custom = new AppPackageRegistry();
    const manifest: AppPackageManifest = {
      id: "custom-app",
      title: "Custom App",
      version: "1",
      description: "Invalid action ownership fixture.",
      atomRefs: [],
      objectRefs: [],
      contracts: [],
      consumes: [],
      resources: [],
      views: [],
      templates: [],
      actions: ["custom.missing"],
      docs: [],
      relationGraph: "custom"
    };
    custom.registerPackage(manifest);

    const diagnostics = custom.diagnostics("custom-app");
    assert.equal(diagnostics.actionCount, 0);
    assert.match(diagnostics.warnings.join("\n"), /declared action custom\.missing has no registered action definition/);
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

function templateFileName(templateId: string): string {
  const name = templateId.split(".").slice(1).join(".");
  const mapped: Record<string, string> = {
    "bill.minimal": "bill-minimal.ts",
    "bill.example": "bill-example.ts",
    object: "object.ts",
    view: "view.ts",
    atom: "atom.ts",
    "profile-view": "profile-view.ts",
    "collection-view": "collection-view.ts"
  };
  return mapped[name] ?? `${name.replace(/\./g, "-")}.ts`;
}
