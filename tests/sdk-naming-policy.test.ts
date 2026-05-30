import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("SDK naming alias and deprecation policy", () => {
  const policyPath = "docs/rfcs/sdk-naming-alias-deprecation-policy.md";
  const policy = readFileSync(policyPath, "utf8");
  const extensionApi = readFileSync("docs/extension-api.md", "utf8");
  const postAudit = readFileSync("reports/post-audit-non-website-optimization-guide-2026-05-29.zh.md", "utf8");
  const currentLine = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

  it("publishes the naming policy and links it from SDK-facing docs", () => {
    assert.ok(existsSync(policyPath));
    assert.match(policy, /Status: M25\.37 docs\/test policy/);
    assert.match(policy, /documentation and test evidence only/);
    assert.match(extensionApi, new RegExp(escapeRegExp(policyPath)));
    assert.match(postAudit, new RegExp(escapeRegExp(policyPath)));
    assert.match(currentLine, new RegExp(escapeRegExp(policyPath)));
  });

  it("classifies every current LifeOS naming surface with an Atom alias decision", () => {
    for (const [current, alias, classification] of [
      ["LifeOSConsumers", "AtomConsumers", "Stable public facade"],
      ["LifeOSUICore", "AtomUICore", "Stable public facade"],
      ["LifeOSApplicationContractDefinition", "AtomApplicationContractDefinition", "SDK-facing type"],
      ["LifeOSDataset", "AtomDataset", "SDK-facing data type"],
      ["LifeOSSettings", "AtomPluginSettings", "Internal config type"],
      ["LifeOSChartTheme", "AtomChartTheme", "Internal UI helper type"]
    ]) {
      assert.match(policy, new RegExp(escapeRegExp(current)));
      assert.match(policy, new RegExp(escapeRegExp(alias)));
      assert.match(policy, new RegExp(escapeRegExp(classification)));
      assert.match(sourceFor(current), new RegExp(escapeRegExp(current)));
    }
  });

  it("locks the additive-first deprecation phases and no-go boundaries", () => {
    for (const token of [
      "Phase 0 inventory",
      "Phase 1 additive aliases",
      "Phase 2 docs preference",
      "Phase 3 deprecation window",
      "Phase 4 removal decision",
      "Atom* names must be additive aliases first",
      "Removing `LifeOS*` names requires a separate deprecation signoff",
      "Do not mass-edit historical reports"
    ]) {
      assert.match(policy, new RegExp(escapeRegExp(token)));
    }

    assert.match(policy, /Do not change `AtomExtensionAPI\.consumers`/);
    assert.match(policy, /Do not change .*`ViewExtensionContext\.ui`/);
    assert.match(policy, /Do not change .*dataset payload shape/);
    assert.match(policy, /No version bump; docs\/test-only/);
    assert.match(policy, /1\.3\.0-rc\.20/);
  });

  it("keeps Phase 0 docs-only without source aliases or version changes", () => {
    const apiTypes = readFileSync("src/api-types.d.ts", "utf8");
    assert.doesNotMatch(apiTypes, /AtomConsumers|AtomUICore|AtomApplicationContractDefinition|AtomDataset/);
    assert.match(policy, /does not add aliases, remove symbols, change runtime behavior/);
    assert.match(currentLine, /M25\.37 SDK Naming Alias Policy/);
    assert.match(currentLine, /docs\/test-only/);
  });
});

function sourceFor(symbol: string): string {
  const filesBySymbol: Record<string, string> = {
    LifeOSConsumers: "src/consumer/consumers.ts",
    LifeOSUICore: "src/view/uicore.ts",
    LifeOSApplicationContractDefinition: "src/contracts/application-contracts.ts",
    LifeOSDataset: "src/types.ts",
    LifeOSSettings: "src/settings/types.ts",
    LifeOSChartTheme: "src/view/chart-adapter.ts"
  };
  return readFileSync(filesBySymbol[symbol], "utf8");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
