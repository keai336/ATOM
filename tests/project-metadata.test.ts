import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine } from "../src/projection/projection-engine";
import { projectionRecordWithReadablePayload } from "../src/projection/projection-payload";
import { CONTRACT_VERSIONS, PROJECTION_VERSIONS } from "../src/constants";
import { LifeOSConsumers } from "../src/consumer/consumers";

describe("project metadata contract and projection", () => {
  it("promotes owned project fields into projectConfig and projectSummary", async () => {
    const { extensions, summary } = await indexProject(`---
tags: [项目]
项目标签: 健康
期望努力值: 120
期望投入值: 5000
---

# 健康项目
`);

    const config = extensions.find((extension) => extension.namespace === "projectConfig");
    assert.equal(config?.version, CONTRACT_VERSIONS.projectConfig);
    assert.equal(config?.payload.projectTag, "健康");
    assert.equal(config?.payload.expectedEffort, 120);
    assert.equal(config?.payload.expectedCost, 5000);
    assert.equal(summary.version, `projectSummary@${PROJECTION_VERSIONS.projectSummary}`);
    assert.equal(summary.payload.projectTag, "健康");
    assert.equal(summary.payload.expectedEffort, 120);
    assert.equal(summary.payload.expectedCost, 5000);
  });

  it("ignores identity tags when deriving the project business tag", async () => {
    const { summary } = await indexProject(`---
tags: [项目]
标签:
  - 项目
  - 健康
---

# 标签项目
`);

    assert.equal(summary.payload.projectTag, "健康");
  });

  it("normalizes frontmatter tag notation without treating type as a project tag", async () => {
    const hashTag = await indexProject(`---
tags: [项目]
项目标签: "#健康"
---

# 标签格式项目
`);
    const typeOnly = await indexProject(`---
tags: [项目]
类型: 内部研发
---

# 类型项目
`, "04 项目/类型项目.md");

    assert.equal(hashTag.summary.payload.projectTag, "健康");
    assert.equal(typeOnly.summary.payload.projectTag, "");
    assert.deepEqual(typeOnly.summary.payload.fieldFacets, ["内部研发"]);
  });

  it("keeps the live project collection fields consumed by the compass aligned with its summary contract", async () => {
    const { store } = await indexProject(`---
tags: [项目]
标签: [项目, 健康]
期望努力值: 120
期望投入值: 5000
---

# 健康项目
`);
    const parser = new MarkdownParserRuntime();
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-26 项目收支.md", "- [[健康项目]] 原型采购 #记账\n  - -120\n");
    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });

    const item = (await new LifeOSConsumers(store).project.collection()).items[0];
    assert.equal(item?.totalAmount, -120);
    assert.equal(item?.projectTag, "健康");
    assert.equal(item?.expectedEffort, 120);
    assert.equal(item?.expectedCost, 5000);
  });
});

async function indexProject(markdown: string, path = "04 项目/健康项目.md") {
  const store = new MemoryIndexStore();
  await store.open();
  const parser = new MarkdownParserRuntime();
  const snapshot = snapshotFromMarkdown(path, markdown);
  const parsed = await parser.parse(snapshot);
  const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
  await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
  await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
  const projections = await store.queryProjections({ namespace: "projectSummary" });
  const summary = projections.map(projectionRecordWithReadablePayload).find((projection) => projection.payload.sourcePath === path);
  assert.ok(summary);
  return { store, extensions, summary };
}
