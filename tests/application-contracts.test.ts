import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ApplicationContractRegistry,
  createDefaultApplicationContractRegistry,
  type LifeOSApplicationContractDefinition
} from "../src/contracts/application-contracts";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";

describe("application contract metadata registry", () => {
  it("registers built-in contracts with resources, views, docs, and templates", () => {
    const registry = createDefaultApplicationContractRegistry();
    const contracts = registry.list();

    assert.ok(contracts.length >= 9);
    assert.ok(registry.get("wallet"));
    assert.ok(registry.get("living-cost"));
    assert.ok(registry.get("finance-analysis"));
    assert.ok(registry.get("activity"));
    assert.ok(registry.get("calendar-heatmap"));
    assert.ok(registry.templates("finance-analysis").some((template) => template.id === "finance-analysis:finance.bill-heatmap-tag"));
    assert.ok(registry.templates("finance-analysis").some((template) => template.id === "finance-analysis:finance.bill-heatmap-link"));
    assert.ok(registry.templates("activity").some((template) => template.id === "activity:activity.diary-profile.view"));
    assert.ok(registry.templates("activity").some((template) => template.id === "activity:activity.event-stream.view"));
    const heatmapTag = registry.templates("finance-analysis").find((template) => template.id === "finance-analysis:finance.bill-heatmap-tag");
    assert.ok(heatmapTag);
    assert.match(heatmapTag.description, /exclude/i);
    assert.deepEqual(heatmapTag.fields?.find((field) => field.name === "kind")?.options, ["账单", "专注", "全部"]);
    assert.deepEqual(heatmapTag.fields?.find((field) => field.name === "measure")?.options, ["auto", "amount", "time", "count"]);
    assert.match(String(heatmapTag.fields?.find((field) => field.name === "tags")?.default ?? ""), /!转账/);

    const diagnostics = registry.diagnostics();
    assert.equal(diagnostics.warningCount, 0);
    assert.equal(diagnostics.semanticConflictCount, 0);
    assert.ok(diagnostics.templateCount >= contracts.length);
    assert.ok(registry.resources().some((resource) => resource.namespace === "walletSummary"));
    assert.ok(contracts.every((contract) => contract.docs.summary && contract.docs.fields.length && contract.docs.examples.length));
  });

  it("exposes app-owned semantic definitions for parser migration", () => {
    const registry = createDefaultApplicationContractRegistry();
    const semantic = registry.semanticDefinitions();

    const objectTypes = semantic.objectDefinitions.map((definition) => definition.objectType).sort();
    assert.deepEqual(objectTypes, ["person", "project", "task", "wallet"]);
    assert.deepEqual(semantic.objectDefinitions.find((definition) => definition.objectType === "person")?.supertags, ["人物", "人"]);
    assert.equal(semantic.objectDefinitions.find((definition) => definition.objectType === "wallet")?.ownerApp, "wallet");

    for (const token of ["#记账", "BILL", "LIFE", "MULTI", "REPAY/还款", "SOURCE"]) {
      assert.ok(semantic.protocolTokens.some((definition) => definition.token === token), `${token} should be declared by an app/contract`);
    }

    const journalTag = semantic.protocolTokens.find((definition) => definition.token === "#记账");
    assert.equal(journalTag?.ownerApp, "wallet");
    assert.equal(journalTag?.kind, "tag");
    assert.deepEqual(journalTag?.aliases, ["#记账", "记账"]);

    const life = semantic.protocolTokens.find((definition) => definition.token === "LIFE");
    assert.equal(life?.ownerApp, "living-cost");
    assert.equal(life?.kind, "directive");

    const source = semantic.protocolTokens.find((definition) => definition.token === "SOURCE");
    assert.equal(source?.ownerApp, "source");
    assert.equal(source?.kind, "link-role");

    const walletSemantic = registry.semanticDefinitions("wallet");
    assert.deepEqual(walletSemantic.objectDefinitions.map((definition) => definition.objectType), ["wallet"]);
    assert.deepEqual(walletSemantic.protocolTokens.map((definition) => definition.token).sort(), ["#记账", "BILL", "MULTI", "REPAY/还款"].sort());
  });

  it("surfaces app-owned semantic definition conflicts without changing registry contents", () => {
    const registry = createDefaultApplicationContractRegistry();
    const unregister = registry.register(conflictingSemanticContract());

    const diagnostics = registry.diagnostics("alt-wallet");
    assert.ok(diagnostics.semanticConflictCount >= 4);
    assert.ok(diagnostics.warningCount >= diagnostics.semanticConflictCount);
    assert.ok(diagnostics.semanticConflicts.some((conflict) => conflict.kind === "object-type" && conflict.key === "wallet" && conflict.severity === "fail"));
    assert.ok(diagnostics.semanticConflicts.some((conflict) => conflict.kind === "object-supertag" && conflict.key === "钱包" && conflict.severity === "fail"));
    assert.ok(diagnostics.semanticConflicts.some((conflict) => conflict.kind === "protocol-token" && conflict.key === "记账" && conflict.severity === "warn"));
    assert.ok(diagnostics.semanticConflicts.some((conflict) => conflict.kind === "protocol-alias" && conflict.key === "记账" && conflict.severity === "warn"));
    assert.match(diagnostics.warnings.join("\n"), /objectType "wallet"/);
    assert.match(diagnostics.warnings.join("\n"), /supertag "钱包"/);
    assert.match(diagnostics.warnings.join("\n"), /protocol token "记账"/);

    const semantic = registry.semanticDefinitions("alt-wallet");
    assert.deepEqual(semantic.objectDefinitions.map((definition) => definition.objectType).sort(), ["account", "wallet"]);
    assert.deepEqual(semantic.protocolTokens.map((definition) => definition.token), ["#记账"]);

    unregister();
    assert.equal(registry.diagnostics().semanticConflictCount, 0);
  });

  it("preflights third-party semantic definitions with fail and shadowed severity", () => {
    const registry = createDefaultApplicationContractRegistry();

    const failing = registry.preflight(conflictingSemanticContract());
    assert.equal(failing.accepted, false);
    assert.ok(failing.summary.failed >= 2);
    assert.ok(failing.issues.some((issue) => issue.severity === "fail" && issue.code === "object-type"));
    assert.ok(failing.issues.some((issue) => issue.severity === "fail" && issue.code === "object-supertag"));
    assert.ok(failing.issues.some((issue) => issue.severity === "shadowed" && issue.code === "protocol-token"));

    const shadowed = registry.preflight(shadowedJournalTagContract());
    assert.equal(shadowed.accepted, true);
    assert.equal(shadowed.summary.failed, 0);
    assert.ok(shadowed.summary.shadowed >= 1);
    assert.match(shadowed.issues.map((issue) => issue.message).join("\n"), /shadowed: Semantic conflict: protocol token "记账"/);

    assert.equal(registry.get("journal-shadow"), null);
  });

  it("exposes app-owned projection field ownership", () => {
    const registry = createDefaultApplicationContractRegistry();
    const fields = registry.projectionFields();

    const currentBalance = fields.find((field) => field.field === "currentBalance");
    assert.equal(currentBalance?.ownerApp, "wallet");
    assert.equal(currentBalance?.projectionNamespace, "walletSummary");
    assert.equal(currentBalance?.kind, "number");
    assert.deepEqual(currentBalance?.applicableObjectTypes, ["wallet"]);
    assert.equal(currentBalance?.payloadPath, "app.wallet.currentBalance");
    assert.equal(currentBalance?.legacyFlattened, true);

    const expectedEffort = fields.find((field) => field.field === "expectedEffort");
    assert.equal(expectedEffort?.ownerApp, "project");
    assert.equal(expectedEffort?.projectionNamespace, "projectSummary");
    assert.deepEqual(expectedEffort?.applicableObjectTypes, ["project"]);
    assert.equal(expectedEffort?.payloadPath, "app.project.expectedEffort");

    const walletFields = registry.projectionFields("wallet").map((field) => field.field);
    assert.ok(walletFields.includes("currentBalance"));
    assert.equal(walletFields.includes("expectedEffort"), false);

    const financeFields = registry.projectionFields("finance-analysis");
    assert.equal(financeFields.find((field) => field.field === "day")?.ownerApp, "finance-analysis");
    assert.equal(financeFields.find((field) => field.field === "category")?.projectionNamespace, "financeCategorySummary");
    assert.equal(financeFields.find((field) => field.field === "day")?.dateStorage, "date-string");
    assert.equal(financeFields.find((field) => field.field === "day")?.payloadPath, "app.finance.day");

    const livingCostFields = registry.projectionFields("living-cost").map((field) => field.field);
    assert.deepEqual(livingCostFields.sort(), ["count", "dailyAverage", "totalAmount", "totalDays"].sort());

    const maintenance = registry.projectionMaintenance("finance-analysis");
    assert.equal(maintenance.length, 1);
    assert.equal(maintenance[0]?.ownerApp, "finance-analysis");
    assert.equal(maintenance[0]?.metaKey, "financeProjectionDependencyVersion");
    assert.equal(maintenance[0]?.version, 1);
    assert.deepEqual(maintenance[0]?.rebuildNamespaces, ["financeDailySummary", "financeCategorySummary"]);
  });

  it("exposes app-owned relation provider declarations", () => {
    const registry = new ApplicationContractRegistry();
    registry.register(relationContract());

    const relations = registry.relations("project-relations");
    assert.equal(relations.length, 1);
    assert.equal(relations[0]?.contractId, "project-relations");
    assert.equal(relations[0]?.ownerApp, "project-relations");
    assert.equal(relations[0]?.namespace, "project");
    assert.equal(relations[0]?.relation, "primaryWallet");
    assert.equal(relations[0]?.source.kind, "object-prop");
    assert.equal(relations[0]?.source.field, "primaryWallet");
    assert.deepEqual(relations[0]?.from.objectTypes, ["project"]);
    assert.deepEqual(relations[0]?.to.supertags, ["钱包"]);
    assert.equal(registry.resources("project-relations").some((resource) => resource.kind === "relation" && resource.namespace === "project"), true);
    assert.equal(registry.diagnostics("project-relations").warningCount, 0);
  });

  it("keeps app-owned projection fields aligned with runtime projection registry metadata", () => {
    const contracts = createDefaultApplicationContractRegistry();
    const projections = createDefaultProjectionRegistry();

    const walletRuntimeFields = new Set(projections.fields("walletSummary").map((field) => field.field));
    for (const field of contracts.projectionFields("wallet")) {
      assert.ok(walletRuntimeFields.has(field.field), `walletSummary runtime fields should include ${field.field}`);
    }

    const projectRuntimeFields = new Set(projections.fields("projectSummary").map((field) => field.field));
    for (const field of contracts.projectionFields("project")) {
      assert.ok(projectRuntimeFields.has(field.field), `projectSummary runtime fields should include ${field.field}`);
    }

    for (const namespace of ["financeDailySummary", "financeCategorySummary"]) {
      const runtimeFields = new Set(projections.fields(namespace).map((field) => field.field));
      for (const field of contracts.projectionFields("finance-analysis").filter((field) => field.projectionNamespace === namespace)) {
        assert.ok(runtimeFields.has(field.field), `${namespace} runtime fields should include ${field.field}`);
      }
    }

    const livingCostRuntimeFields = new Set(projections.fields("livingCostSummary").map((field) => field.field));
    for (const field of contracts.projectionFields("living-cost")) {
      assert.ok(livingCostRuntimeFields.has(field.field), `livingCostSummary runtime fields should include ${field.field}`);
    }
  });

  it("renders templates as Markdown without mutating runtime state", async () => {
    const registry = createDefaultApplicationContractRegistry();
    const markdown = await registry.renderTemplate("wallet:wallet.bill.minimal", {
      date: "2026-05-15",
      amount: -12.5,
      wallet: "样例现金"
    });

    assert.equal(markdown, "- [[样例现金]] 日常支出 #记账\n  - -12.5\n  - BILL:2026-05-15");

    const objectMarkdown = await registry.renderTemplate("wallet:wallet.object", {
      name: "样例钱包"
    });
    assert.match(objectMarkdown, /type: wallet-profile/);
    assert.match(objectMarkdown, /还款日: \[15, 14, 15\]/);
    assert.doesNotMatch(objectMarkdown, /^type: cash$/m);
    assert.doesNotMatch(objectMarkdown, /^账单日:/m);
    assert.doesNotMatch(objectMarkdown, /^初始余额:/m);

    const contentMarkdown = await registry.renderTemplate("wallet:wallet.object.content", {
      name: "样例钱包"
    });
    assert.match(contentMarkdown, /# 样例钱包/);
    assert.match(contentMarkdown, /wallet-profile/);
    assert.doesNotMatch(contentMarkdown, /walletType|billingDay|repaymentDay/);

    const diaryMarkdown = await registry.renderTemplate("activity:activity.diary-profile.view", {});
    assert.equal(diaryMarkdown, "```atom-view\ntype: diary-profile\n```\n");

    const diaryPathMarkdown = await registry.renderTemplate("activity:activity.diary-profile.view", {
      path: "01 日记/2026-05-18 周一.md"
    });
    assert.match(diaryPathMarkdown, /path: 01 日记\/2026-05-18 周一\.md/);
  });

  it("supports third-party contract registration and unregistration", () => {
    const registry = createDefaultApplicationContractRegistry();
    const unregister = registry.register(thirdPartyContract());

    assert.ok(registry.get("mood"));
    assert.ok(registry.templates("mood").some((template) => template.id === "mood:mood.atom"));
    assert.equal(registry.diagnostics("mood").warningCount, 0);
    assert.equal(registry.diagnostics("mood").semanticConflictCount, 0);

    unregister();
    assert.equal(registry.get("mood"), null);
  });

  it("surfaces malformed metadata warnings without breaking diagnostics", () => {
    const registry = new ApplicationContractRegistry();
    registry.register({
      ...thirdPartyContract(),
      id: "bad",
      templates: [],
      docs: {
        summary: "",
        mentalModel: "",
        syntax: "",
        fields: [],
        semantics: [],
        examples: [],
        pitfalls: []
      }
    });

    const diagnostics = registry.diagnostics("bad");
    assert.ok(diagnostics.warningCount > 0);
    assert.match(diagnostics.warnings.join("\n"), /docs|template|binding/i);
  });
});

function thirdPartyContract(): LifeOSApplicationContractDefinition {
  return {
    id: "mood",
    label: "Mood",
    version: "mood@1",
    namespace: "mood",
    description: "Third-party mood atom metadata.",
    bindings: {
      atoms: [{ type: "event", description: "Event atom with mood marker." }]
    },
    resources: {
      metrics: [{ key: "mood.count", unit: "count", description: "Mood atom count." }]
    },
    templates: [{
      id: "mood.atom",
      label: "Mood atom",
      description: "Insert a mood atom.",
      kind: "atom",
      target: "editor",
      preview: "MOOD: {{value}}",
      render: (params) => `MOOD: ${String(params.value ?? "ok")}`
    }],
    views: [],
    docs: {
      summary: "Mood",
      mentalModel: "Mood metadata remains Markdown-first.",
      syntax: "MOOD: ok",
      fields: [{ name: "value", type: "string", description: "Mood value." }],
      semantics: ["Mood atoms are parsed from source text."],
      examples: [{ id: "mood", title: "Mood", markdown: "MOOD: ok", explanation: "Example mood atom." }],
      pitfalls: [{ title: "No direct cache writes", description: "Write Markdown first." }]
    }
  };
}

function conflictingSemanticContract(): LifeOSApplicationContractDefinition {
  return {
    ...thirdPartyContract(),
    id: "alt-wallet",
    label: "Alt Wallet",
    namespace: "altWallet",
    description: "Third-party semantic definitions that intentionally collide with the built-in wallet contract.",
    semanticDefinitions: {
      objectDefinitions: [
        {
          objectType: "wallet",
          supertags: ["账户"],
          source: "app-contract",
          description: "Conflicting wallet object type declaration."
        },
        {
          objectType: "account",
          supertags: ["钱包"],
          source: "app-contract",
          description: "Conflicting account object supertag declaration."
        }
      ],
      protocolTokens: [{
        token: "#记账",
        aliases: ["#记账", "记账"],
        kind: "tag",
        source: "app-contract",
        appliesToAtomTypes: ["event"],
        description: "Conflicting journal tag declaration."
      }]
    }
  };
}

function shadowedJournalTagContract(): LifeOSApplicationContractDefinition {
  return {
    ...thirdPartyContract(),
    id: "journal-shadow",
    label: "Journal Shadow",
    namespace: "journalShadow",
    description: "Third-party semantic definition that reuses a built-in wallet protocol tag.",
    semanticDefinitions: {
      protocolTokens: [{
        token: "#记账",
        aliases: ["#记账", "记账"],
        kind: "tag",
        source: "app-contract",
        appliesToAtomTypes: ["bill"],
        description: "Journal tag declaration that would be shadowed by the built-in wallet owner."
      }]
    }
  };
}

function relationContract(): LifeOSApplicationContractDefinition {
  return {
    ...thirdPartyContract(),
    id: "project-relations",
    label: "Project Relations",
    namespace: "project",
    description: "Project-owned object relations for graph query.",
    bindings: {
      objects: [
        { objectType: "project", supertags: ["项目"], description: "Project source object." },
        { objectType: "wallet", supertags: ["钱包"], description: "Wallet target object." }
      ]
    },
    resources: {
      relations: [{
        id: "primary-wallet",
        label: "Primary wallet",
        description: "Project object prop that points to the primary wallet object.",
        relation: "primaryWallet",
        from: { kind: "object", objectTypes: ["project"] },
        to: { kind: "object", supertags: ["钱包"] },
        source: { kind: "object-prop", field: "primaryWallet" }
      }]
    },
    templates: [],
    views: [],
    docs: {
      summary: "Project Relations",
      mentalModel: "Relations are declared by the app and executed by graph query.",
      syntax: "primaryWallet: [[Wallets/中国银行.md]]",
      fields: [{ name: "primaryWallet", type: "link", description: "Primary wallet relation." }],
      semantics: ["Core executes relation declarations without owning project or wallet business meaning."],
      examples: [{ id: "project-wallet", title: "Project wallet", markdown: "primaryWallet: [[Wallets/中国银行.md]]", explanation: "Graph Query can traverse this relation." }],
      pitfalls: [{ title: "No core business shortcut", description: "Do not encode project-cost policy in Core." }]
    }
  };
}
