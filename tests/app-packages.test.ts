import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  AppPackageRegistry,
  createDefaultAppPackageRegistry,
  type AppPackageManifest
} from "../src/apps/app-registry";
import type { AppActionTemplate } from "../src/apps/app-actions";
import { createAtomExtensionAPI } from "../src/api";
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
    assert.equal(diagnostics.presetCount, 3);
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

  it("surfaces semantic preflight issues in app package diagnostics", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    registry.registerPackage({
      id: "alt-wallet",
      title: "Alt Wallet",
      version: "1",
      description: "Package with conflicting semantic ownership.",
      atomRefs: ["bill"],
      objectRefs: [],
      contracts: [],
      consumes: [],
      resources: [],
      views: [],
      templates: [],
      actions: [],
      docs: [],
      relationGraph: "alt wallet",
      semanticDefinitions: {
        objectDefinitions: [{
          objectType: "wallet",
          supertags: ["账户"],
          source: "app-contract",
          description: "Conflicts with the built-in wallet object definition."
        }],
        protocolTokens: [{
          token: "#记账",
          aliases: ["#记账", "记账"],
          kind: "tag",
          source: "app-contract",
          appliesToAtomTypes: ["bill"],
          description: "Reuses the built-in wallet journal tag."
        }]
      }
    });

    const diagnostics = registry.diagnostics("alt-wallet");
    assert.ok(diagnostics.semanticPreflightIssueCount >= 2);
    assert.ok(diagnostics.semanticPreflightIssues.some((issue) => issue.severity === "fail" && issue.code === "object-type"));
    assert.ok(diagnostics.semanticPreflightIssues.some((issue) => issue.severity === "shadowed" && issue.code === "protocol-token"));
    assert.match(diagnostics.warnings.join("\n"), /semantic preflight fail: Semantic conflict: objectType "wallet"/);
    assert.match(diagnostics.warnings.join("\n"), /semantic preflight shadowed: Semantic conflict: protocol token "记账"/);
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

  it("publishes app-owned Prism presets with tag and direct-link semantics", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });

    const finance = registry.findPreset("finance.prism-expense-tags");
    const events = registry.findPreset("activity.prism-related-links");
    const project = registry.findPreset("project.prism-current-activity-tags");
    assert.ok(finance);
    assert.ok(events);
    assert.ok(project);
    assert.equal(finance.spec.transform.groupBy, "tag");
    assert.ok(finance.spec.facets?.some((facet) => facet.dimension === "tag" && facet.exclude?.includes("转账")));
    assert.equal(events.spec.transform.groupBy, "link");
    assert.equal(events.spec.transform.linkRole, "object");
    assert.equal(project.spec.scope?.kind, "linked-to-current");
    assert.equal(project.spec.transform.groupBy, "tag");

    const graph = registry.graph("finance");
    assert.ok(graph.nodes.some((node) => node.id === "preset:finance.prism-expense-tags" && node.kind === "preset"));
    assert.ok(graph.edges.some((edge) => edge.from === "app:finance" && edge.to === "preset:finance.prism-expense-tags" && edge.kind === "owns-preset"));

    const api = createAtomExtensionAPI({
      appPackages: registry,
      status: () => ({ started: true, backend: "memory", queue: null })
    } as never);
    assert.equal(api.appPackages.presets().length, 3);
    assert.equal(api.appPackages.findPreset("activity.prism-related-links")?.appId, "events");
  });

  it("backs built-in app packages with app-owned folders and docs", () => {
    const root = process.cwd();
    const financeCollectionDir = join(root, "src", "apps", "collections", "finance");

    for (const appId of ["wallet", "finance", "finance-suite", "living-cost"]) {
      const appDir = join(financeCollectionDir, appId);
      assert.equal(existsSync(join(appDir, "manifest.ts")), true, `${appId} manifest.ts should exist`);
      assert.equal(existsSync(join(appDir, "index.ts")), true, `${appId} index.ts should exist`);
      if (appId !== "finance-suite") assert.equal(existsSync(join(appDir, "actions.ts")), true, `${appId} actions.ts should exist`);
      if (appId === "finance") assert.equal(existsSync(join(appDir, "presets.ts")), true, `${appId} presets.ts should exist`);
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
      if (appId === "events" || appId === "project") assert.equal(existsSync(join(appDir, "presets.ts")), true, `${appId} presets.ts should exist`);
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
    assert.equal(diagnostics.declaredActionCount, 1);
    assert.equal(diagnostics.registeredActionCount, 0);
    assert.equal(diagnostics.unresolvedActionCount, 1);
    assert.match(diagnostics.warnings.join("\n"), /declared action custom\.missing has no registered action definition/);

    const action: AppActionTemplate = {
      id: "custom.missing",
      appId: "custom-app",
      category: "view",
      mode: "simple",
      label: "Open Custom App",
      description: "Runtime-provided action for custom app.",
      target: "editor",
      fields: [],
      render: () => "custom"
    };
    const unregister = custom.registerActions("custom-app", [action]);
    const resolvedDiagnostics = custom.diagnostics("custom-app");
    assert.equal(resolvedDiagnostics.warningCount, 0);
    assert.equal(resolvedDiagnostics.actionCount, 1);
    assert.equal(resolvedDiagnostics.declaredActionCount, 1);
    assert.equal(resolvedDiagnostics.registeredActionCount, 1);
    assert.equal(resolvedDiagnostics.unresolvedActionCount, 0);

    unregister();
    const unresolvedAgain = custom.diagnostics("custom-app");
    assert.equal(unresolvedAgain.actionCount, 0);
    assert.equal(unresolvedAgain.unresolvedActionCount, 1);
    assert.match(unresolvedAgain.warnings.join("\n"), /declared action custom\.missing has no registered action definition/);
  });

  it("lets trusted extensions resolve external action declarations through the Extension API", () => {
    const registry = new AppPackageRegistry();
    const api = createAtomExtensionAPI({
      appPackages: registry,
      status: () => ({ started: true, backend: "memory", queue: null })
    } as never);
    const manifest: AppPackageManifest = {
      id: "external-app",
      title: "External App",
      version: "1",
      description: "External package fixture.",
      atomRefs: [],
      objectRefs: [],
      contracts: [],
      consumes: [],
      resources: [],
      views: [],
      templates: [],
      actions: ["external.open"],
      docs: [],
      relationGraph: "external"
    };
    const action: AppActionTemplate = {
      id: "external.open",
      appId: "external-app",
      category: "view",
      mode: "simple",
      label: "Open External App",
      description: "Trusted runtime action.",
      target: "editor",
      fields: [],
      render: () => "external"
    };

    api.registerAppPackage(manifest);
    assert.equal(api.appPackages.diagnostics("external-app").unresolvedActionCount, 1);
    const unregisterActions = api.registerAppActions("external-app", [action]);

    assert.equal(api.appPackages.findAction("external.open")?.render({}, { currentDate: "2026-05-23" }), "external");
    assert.equal(api.appPackages.diagnostics("external-app").warningCount, 0);

    unregisterActions();
    assert.equal(api.appPackages.findAction("external.open"), null);
    assert.equal(api.appPackages.diagnostics("external-app").unresolvedActionCount, 1);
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
