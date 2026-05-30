import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultApplicationContractRegistry } from "../src/contracts/application-contracts";
import {
  extractProtocolTokenOccurrences,
  protocolTokenDefinitionsFromSemanticDefinitions,
  type ProtocolTokenDefinitionInventoryLike
} from "../src/parser/protocol-token-provenance";
import { extractProtocolTokenOccurrencesFromDefinitions, normalizeProtocolTokenDefinitions } from "../src/parser/protocol-tokens";

describe("parser protocol token provenance", () => {
  it("extracts neutral protocol token occurrences from app-owned semantic definitions", () => {
    const semantic = createDefaultApplicationContractRegistry().semanticDefinitions();
    const text = [
      "- [[中国银行]] [[华鼎装饰]] 支出 #记账",
      "  - -20",
      "  - BILL:2026-05-20; MULTI:3",
      "  - LIFE:30@10",
      "  - SOURCE:[[票据]]",
      "  - REPAY:2026-06-15",
      "  - 还款:2026-06-16"
    ].join("\n");

    const occurrences = extractProtocolTokenOccurrences(text, semantic);
    const byAlias = new Map(occurrences.map((occurrence) => [occurrence.alias, occurrence]));

    assert.equal(byAlias.get("#记账")?.token, "#记账");
    assert.equal(byAlias.get("#记账")?.ownerApp, "wallet");
    assert.equal(byAlias.get("#记账")?.evidence, "tag");

    assert.equal(byAlias.get("BILL")?.ownerApp, "wallet");
    assert.equal(byAlias.get("BILL")?.value, "2026-05-20");
    assert.equal(byAlias.get("MULTI")?.ownerApp, "wallet");
    assert.equal(byAlias.get("MULTI")?.value, "3");

    assert.equal(byAlias.get("LIFE")?.ownerApp, "living-cost");
    assert.equal(byAlias.get("LIFE")?.value, "30@10");

    assert.equal(byAlias.get("SOURCE")?.ownerApp, "source");
    assert.equal(byAlias.get("SOURCE")?.evidence, "link-role");
    assert.equal(byAlias.get("SOURCE")?.value, "[[票据]]");

    assert.equal(byAlias.get("REPAY")?.token, "REPAY/还款");
    assert.equal(byAlias.get("REPAY")?.ownerApp, "wallet");
    assert.equal(byAlias.get("REPAY")?.evidence, "protocol-line");
    assert.equal(byAlias.get("REPAY")?.value, "2026-06-15");
    assert.equal(byAlias.get("还款")?.token, "REPAY/还款");
    assert.equal(byAlias.get("还款")?.value, "2026-06-16");
  });

  it("keeps the owner lookup dynamic for third-party protocol metadata", () => {
    const inventory: ProtocolTokenDefinitionInventoryLike = {
      protocolTokens: [{
        token: "MOOD",
        aliases: ["MOOD"],
        kind: "directive",
        source: "app-contract",
        description: "Third-party mood protocol.",
        contractId: "mood",
        namespace: "mood",
        ownerApp: "mood"
      }]
    };

    const occurrences = extractProtocolTokenOccurrences("MOOD:focused", inventory);

    assert.equal(occurrences.length, 1);
    assert.equal(occurrences[0].token, "MOOD");
    assert.equal(occurrences[0].alias, "MOOD");
    assert.equal(occurrences[0].ownerApp, "mood");
    assert.equal(occurrences[0].value, "focused");
  });

  it("keeps adjacent inline directive values bounded", () => {
    const semantic = createDefaultApplicationContractRegistry().semanticDefinitions();
    const occurrences = extractProtocolTokenOccurrences(
      "[[中国银行]] [[华鼎装饰]] 付款 #记账 BILL:2026-05-20 SOURCE:[[票据]] -500 LIFE:30@10",
      semantic
    );
    const byAlias = new Map(occurrences.map((occurrence) => [occurrence.alias, occurrence]));

    assert.equal(byAlias.get("BILL")?.value, "2026-05-20");
    assert.equal(byAlias.get("SOURCE")?.value, "[[票据]]");
    assert.equal(byAlias.get("LIFE")?.value, "30@10");
  });

  it("normalizes definitions without interpreting business meaning", () => {
    const semantic = createDefaultApplicationContractRegistry().semanticDefinitions();
    const definitions = protocolTokenDefinitionsFromSemanticDefinitions(semantic);
    const tokens = definitions.map((definition) => definition.token).sort();

    assert.deepEqual(tokens, ["#记账", "BILL", "LIFE", "MULTI", "REPAY/还款", "SOURCE"].sort());
    assert.ok(definitions.every((definition) => definition.ownerApp && definition.contractId && definition.namespace));
    assert.ok(definitions.every((definition) => definition.aliases.length > 0));
  });

  it("keeps the compatibility provenance facade equivalent to the split token helpers", () => {
    const semantic = createDefaultApplicationContractRegistry().semanticDefinitions();
    const text = [
      "- [[中国银行]] 支出 #记账",
      "  - BILL:2026-05-20; SOURCE:[[票据]]",
      "  - REPAY:2026-06-15"
    ].join("\n");

    const viaFacade = extractProtocolTokenOccurrences(text, semantic);
    const viaHelpers = extractProtocolTokenOccurrencesFromDefinitions(text, normalizeProtocolTokenDefinitions(semantic));

    assert.deepEqual(viaHelpers, viaFacade);
  });
});
