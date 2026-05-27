import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createDefaultApplicationContractRegistry } from "../src/contracts/application-contracts";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { createDefaultObjectRegistry, type ObjectTypeDefinition } from "../src/parser/registries";
import {
  createObjectRegistryFromSemanticDefinitions,
  objectTypeDefinitionsFromSemanticDefinitions
} from "../src/parser/semantic-object-registry";

describe("parser semantic object registry adapter", () => {
  it("generates an object registry equivalent to the parser compatibility defaults", async () => {
    const semantic = createDefaultApplicationContractRegistry().semanticDefinitions();
    const generated = objectTypeDefinitionsFromSemanticDefinitions(semantic);
    const defaults = createDefaultObjectRegistry().list().sort(compareObjectTypes);

    assert.deepEqual(generated, defaults);

    const parser = new MarkdownParserRuntime({
      objectRegistry: createObjectRegistryFromSemanticDefinitions(semantic)
    });
    for (const sample of [
      { path: "03 钱包/中国银行.md", tag: "钱包", objectType: "wallet" },
      { path: "04 人物/张三.md", tag: "人物", objectType: "person" },
      { path: "04 项目/华鼎装饰.md", tag: "项目", objectType: "project" },
      { path: "05 任务/验收.md", tag: "任务", objectType: "task" }
    ]) {
      const parsed = await parser.parse(snapshotFromMarkdown(sample.path, `---
tags: [${sample.tag}]
---

# ${sample.path}
`));
      assert.equal(parsed.objects[0]?.objectType, sample.objectType);
      assert.equal(parsed.objects[0]?.props.objectProtocolVersion, `${sample.objectType}Object@1`);
    }
  });

  it("merges duplicate app-owned object definitions without changing parser version shape", () => {
    const registry = createObjectRegistryFromSemanticDefinitions({
      objectDefinitions: [
        semanticObject("custom", ["Alpha", "#Beta"], "a"),
        semanticObject("custom", ["Beta", "Gamma"], "b")
      ]
    });

    assert.deepEqual(registry.list(), [{
      objectType: "custom",
      supertags: ["Alpha", "Beta", "Gamma"],
      version: "customObject@1"
    }]);
  });

  it("uses app-owned semantic object definitions in the AtomRuntime default parser path", () => {
    const runtimeSource = readFileSync("src/core/AtomRuntime.ts", "utf8");

    assert.match(runtimeSource, /createObjectRegistryFromSemanticDefinitions\(this\.applicationContracts\.semanticDefinitions\(\)\)/);
    assert.match(runtimeSource, /parserCompatObjectRegistry = createDefaultObjectRegistry\(\)/);
    assert.doesNotMatch(runtimeSource, /private readonly objectRegistry = createDefaultObjectRegistry\(\)/);
  });
});

function compareObjectTypes(left: ObjectTypeDefinition, right: ObjectTypeDefinition): number {
  return left.objectType.localeCompare(right.objectType);
}

function semanticObject(objectType: string, supertags: string[], contractId: string) {
  return {
    objectType,
    supertags,
    source: "app-contract" as const,
    description: `${objectType} definition`,
    contractId,
    namespace: contractId,
    ownerApp: contractId
  };
}
