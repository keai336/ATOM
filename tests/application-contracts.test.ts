import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ApplicationContractRegistry,
  createDefaultApplicationContractRegistry,
  type LifeOSApplicationContractDefinition
} from "../src/contracts/application-contracts";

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
    assert.ok(diagnostics.templateCount >= contracts.length);
    assert.ok(registry.resources().some((resource) => resource.namespace === "walletSummary"));
    assert.ok(contracts.every((contract) => contract.docs.summary && contract.docs.fields.length && contract.docs.examples.length));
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
