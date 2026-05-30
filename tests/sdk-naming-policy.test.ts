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
    assert.match(policy, /Status: M25\.38 no-alias compatibility decision/);
    assert.match(policy, /current RC line must not add `Atom\*` compatibility aliases/);
    assert.match(extensionApi, new RegExp(escapeRegExp(policyPath)));
    assert.match(postAudit, new RegExp(escapeRegExp(policyPath)));
    assert.match(currentLine, new RegExp(escapeRegExp(policyPath)));
  });

  it("classifies every current LifeOS naming surface with an Atom rename target decision", () => {
    for (const [current, target, classification] of [
      ["LifeOSConsumers", "AtomConsumers", "Stable public facade"],
      ["LifeOSUICore", "AtomUICore", "Stable public facade"],
      ["LifeOSApplicationContractDefinition", "AtomApplicationContractDefinition", "SDK-facing type"],
      ["LifeOSDataset", "AtomDataset", "SDK-facing data type"],
      ["LifeOSSettings", "AtomPluginSettings", "Internal config type"],
      ["LifeOSChartTheme", "AtomChartTheme", "Internal UI helper type"]
    ]) {
      assert.match(policy, new RegExp(escapeRegExp(current)));
      assert.match(policy, new RegExp(escapeRegExp(target)));
      assert.match(policy, new RegExp(escapeRegExp(classification)));
      assert.match(sourceFor(current), new RegExp(escapeRegExp(current)));
    }
  });

  it("locks the no-alias migration phases and no-go boundaries", () => {
    for (const token of [
      "Phase 0 inventory",
      "Phase 1 no-alias decision",
      "Phase 2 breaking rename proposal",
      "Phase 3 release/deprecation plan",
      "Phase 4 implementation/removal decision",
      "`Atom*` compatibility aliases are not exported in the current RC line",
      "Any future `Atom*` rename must be a separate breaking rename proposal",
      "Do not mass-edit historical reports"
    ]) {
      assert.match(policy, new RegExp(escapeRegExp(token)));
    }

    assert.match(policy, /Do not change `AtomExtensionAPI\.consumers`/);
    assert.match(policy, /Do not change .*`ViewExtensionContext\.ui`/);
    assert.match(policy, /Do not change .*dataset payload shape/);
    assert.match(policy, /No version bump; docs\/test-only/);
    assert.match(policy, /approved release plan/);
  });

  it("keeps the current line free of Atom compatibility aliases", () => {
    const apiTypes = readFileSync("src/api-types.d.ts", "utf8");
    assert.doesNotMatch(apiTypes, /AtomConsumers|AtomUICore|AtomApplicationContractDefinition|AtomDataset/);
    assert.doesNotMatch(sourceFor("LifeOSConsumers"), /as AtomConsumers/);
    assert.doesNotMatch(sourceFor("LifeOSUICore"), /as AtomUICore/);
    assert.doesNotMatch(sourceFor("LifeOSApplicationContractDefinition"), /AtomApplicationContractDefinition/);
    assert.doesNotMatch(sourceFor("LifeOSDataset"), /AtomDataset/);
    assert.match(extensionApi, /no-alias compatibility decision/);
    assert.match(policy, /Do not add `AtomConsumers`/);
    assert.match(currentLine, /M25\.37 SDK Naming Alias Policy/);
    assert.match(currentLine, /M25\.38 SDK Naming No-Alias Decision/);
    assert.match(currentLine, /不新增 `Atom\*` compatibility alias/);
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
