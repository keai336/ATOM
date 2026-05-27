# RFC: Graph Query V1

日期：2026-05-27

状态：proposal / docs-first

目标版本名：`graph-query@1`（M22.28 已进入 read-only runtime；M22.30 已接入 app-owned relation provider；仍未作为持久 block schema）

相关目标：M22.8 Semantic System Optimization

## Summary

Graph Query V1 为多跳关系查询提供独立模型，避免继续把复杂关系遍历塞进 Prism V1 的 direct-link scope。

Prism V1 的 `linked-to-current`、`linked-to-target`、`linked-to-supertag` 必须继续保持直接链接语义。Graph Query 是另一层查询协议：先按显式 edge、direction、depth、filter 和 budget 计算一个 subgraph 或一组 atom/object/source id，再由 Script、Prism 或 app consumer 读取这个结果。

## M22.28 Runtime Slice

M22.28 已交付第一版只读 runtime：`src/graph/graph-query.ts` 实现 `graph-query@1` 的 parser-derived `atom-object-link` 与 `source-evidence` 遍历，并通过 trusted `atom-script` 暴露 `query.graph(spec)`。

这一切片仍保持 RFC 的边界：Prism V1 不新增 graph traversal scope；`object-object-relation` 和 `app-owned-relation` 需要后续 app/contract provider；Graph Query 输出必须带 budget diagnostics，并可在 `includeTrace=true` 时返回路径 trace。

## M22.30 App-Owned Relation Provider Slice

M22.30 已交付第一版 app-owned relation provider：`ApplicationContractRegistry.relations()` 从 application contract 的 `resources.relations` 输出 owner、namespace、relation、from/to endpoint 和 `object-prop` source metadata；`executeGraphQuery(store, spec, { relations })` 能把这些声明生成 `app-owned-relation` edge，并通过 trusted `atom-script query.graph()` 消费 runtime `applicationContracts.relations()`。

这一切片仍保持 RFC 边界：Core 只执行 relation declaration、object identity resolution、direction/depth/budget 和 path trace，不解释 relation 的业务含义；Prism V1 scope 不新增 graph traversal；`object-object-relation` 仍未实现 provider。

## Goals

- 给多跳关系查询一个独立名称和独立预算。
- 明确边类型、方向、深度、角色、对象类型、循环处理和输出形态。
- 保持 Prism V1 scope 简单、可解释、可序列化。
- 让复杂业务关系进入 app-owned relation、consumer 或 `atom-script`，而不是回流到 Prism Core。
- 让用户能解释“这条记录通过哪条路径被纳入”，而不是只看到最终结果。

## Non-Goals

- 不改变 `PrismScopeKindV1`。
- 不让 `linked-to-supertag` 变成多跳查询。
- 不让 `linkRole=wallet` 等价于目标对象是 wallet。
- 不把贷款、还款、生活成本、项目成本等业务口径写入 graph core。
- 不在本 RFC 中新增 IndexedDB edge store 或 runtime API。
- 不定义 app 私有关系的业务含义，只定义 app 如何声明和暴露 relation edge。

## Current Boundary

当前 Prism V1 scope：

| Scope | 语义 |
| --- | --- |
| `linked-to-current` | atom 直接链接当前文件 |
| `linked-to-target` | atom 直接链接指定目标 |
| `linked-to-supertag` | atom 直接链接 supertag/objectType 匹配的一组对象 |

这些都是 direct-link scope，深度固定为 1。它们不沿对象关系继续扩散，不沿 source/evidence 回溯，不通过 app-owned relation 做业务扩展。

## Graph Model

### Nodes

Graph Query V1 使用稳定 node id：

| Node kind | Id 形态 | 来源 |
| --- | --- | --- |
| `atom` | `atom:<atomId>` | `AtomRecord.atomId` |
| `object` | `object:<objectId>` | `ObjectRecord.objectId` |
| `source` | `source:<path-or-hash>` | `SourceFileRecord.path` 或 evidence target |
| `external` | `external:<normalized-target>` | URL、未索引 source、外部证据 |

Node metadata 只用于解释和过滤，不替代原始事实记录。

### Edge Types

| Edge type | Direction | 说明 |
| --- | --- | --- |
| `atom-object-link` | `atom -> object` | atom 中的 wiki link 命中对象；可带 `role: wallet/object/source/unknown` |
| `object-object-relation` | `object -> object` | 对象 frontmatter 或 app contract 声明的对象关系 |
| `source-evidence` | `atom -> source` 或 `object -> source` | `SOURCE:[[...]]`、URL、证据文件或引用来源 |
| `app-owned-relation` | app 声明 | app contract、consumer 或 projection 暴露的 namespace 化关系 |

Edge 必须携带 provenance：

- `source`: `parser`、`contract`、`projection`、`app`、`script`
- `namespace`: app 或 contract namespace，可选
- `role`: `wallet`、`object`、`source`、`unknown` 或 app-owned role
- `basis`: `targetPath`、`targetName`、`alias`、`basename`、`frontmatter`、`projection`
- `label`: UI 可显示文本

## Query Shape

提案 JSON 形态：

```json
{
  "schema": "graph-query@1",
  "start": {
    "kind": "object",
    "target": "04 项目/华鼎装饰.md"
  },
  "traversal": {
    "direction": "both",
    "depth": 2,
    "edges": [
      { "type": "atom-object-link", "roles": ["object"] },
      { "type": "object-object-relation" },
      { "type": "app-owned-relation", "namespace": "project" }
    ],
    "objectFilter": {
      "objectTypes": ["wallet"],
      "supertags": ["钱包"]
    }
  },
  "budget": {
    "maxDepth": 2,
    "maxNodes": 500,
    "maxEdges": 2000,
    "timeoutMs": 50
  },
  "output": {
    "kind": "atoms",
    "distinct": true,
    "includeTrace": true
  }
}
```

字段说明：

| 字段 | 要求 |
| --- | --- |
| `schema` | 必须是 `graph-query@1` |
| `start.kind` | `atom`、`object`、`source` 或 `selection` |
| `traversal.direction` | `outgoing`、`incoming`、`both` |
| `traversal.depth` | 默认 1；不得超过 `budget.maxDepth` |
| `traversal.edges` | 必须显式列出允许的 edge type |
| `objectFilter.objectTypes` | 只匹配 object endpoint，不改变 linkRole |
| `objectFilter.supertags` | 只匹配 object endpoint，不等于普通 tag |
| `budget` | 必须存在；UI 可提供默认值，但 serialized query 应显式保存 |
| `output.kind` | `atoms`、`objects`、`sources` 或 `subgraph` |

## Direction

| Direction | 含义 |
| --- | --- |
| `outgoing` | 从 start node 沿 edge 正向走 |
| `incoming` | 沿 edge 反向找引用 start node 的节点 |
| `both` | 双向遍历，但每条 visited state 必须记录进入方向 |

`both` 不是“无限扩散”。它仍受 edge allowlist、depth、budget 和 visited set 约束。

## Depth And Budget

默认：

- `defaultDepth: 1`
- `maxDepth: 2` for UI/Prism consumers
- `maxDepth: 3` for trusted `atom-script` when explicit budget is present
- `maxNodes: 500`
- `maxEdges: 2000`
- `timeoutMs: 50`

实现必须在以下任一条件满足时停止：

- depth 超过 `maxDepth`
- node 数超过 `maxNodes`
- edge 扫描数超过 `maxEdges`
- runtime 超过 `timeoutMs`
- 调用方取消或视图卸载

停止时应返回 partial result，并在 trace/diagnostics 中标注 `truncated: true` 和触发原因。

## Cycle Handling

Graph Query 必须使用 visited set 防止循环：

```text
visitedKey = nodeId + edgeType + direction + depth
```

同一个 node 可以在更短路径被重新保留，但不能在同一 depth、edge type 和 direction 下重复扩展。输出 trace 应保留最短路径；如果存在多条同长路径，保留前 N 条，默认 N=3。

## Filters

### Role Filter

`role` 过滤只作用于 edge：

- built-in role：`wallet`、`object`、`source`、`unknown`
- app-owned role：必须带 namespace，例如 `project:owner`、`crm:customer`

`role=wallet` 仍然只是 link role，不代表目标对象一定是 wallet object。

### Object Filter

`objectType` 和 `supertag` 过滤只作用于 object node：

```json
{
  "objectTypes": ["wallet"],
  "supertags": ["钱包"]
}
```

它不自动排除同一条 atom 上的其他 object link。排除项目相关记录仍应由 app policy、facet exclude、condition 或 script 明确表达。

### App-Owned Relation Filter

App-owned relation 必须由 app contract 或 trusted app runtime 声明：

```json
{
  "type": "app-owned-relation",
  "namespace": "project",
  "relation": "fundedBy"
}
```

Core 只执行 namespace、relation、direction 和 budget，不解释业务含义。

## Output

Graph Query 可以输出四种结果：

| Output | 用途 |
| --- | --- |
| `atoms` | 给 Prism、Query 或 Script 继续筛选/聚合 |
| `objects` | 给对象列表、关系面板或 app consumer 使用 |
| `sources` | 给证据视图或 source audit 使用 |
| `subgraph` | 给可视化、debug trace 或 graph inspector 使用 |

输出必须包含 diagnostics：

- `truncated`
- `visitedNodes`
- `visitedEdges`
- `maxDepth`
- `elapsedMs`
- `warnings`

当 `includeTrace=true` 时，每个输出记录应包含一条最短路径：

```text
object:华鼎装饰 -> atom:bill:123 via atom-object-link(role=object)
atom:bill:123 -> object:中国银行 via atom-object-link(role=wallet)
```

## Script Consumption

首个实现建议放在 trusted `atom-script`：

```js
const graph = await query.graph({
  schema: "graph-query@1",
  start: { kind: "object", target: "04 项目/华鼎装饰.md" },
  traversal: { direction: "both", depth: 2, edges: [{ type: "atom-object-link", roles: ["object", "wallet"] }] },
  budget: { maxDepth: 2, maxNodes: 500, maxEdges: 2000, timeoutMs: 50 },
  output: { kind: "atoms", includeTrace: true }
});

return views.list(graph.records);
```

Script 可以组合 graph result 与普通 query/prism：

- graph 负责找关系候选。
- query/prism 负责字段条件、排序、聚合、可视化。
- app script 负责业务口径，例如“排除项目相关记账”。

## Prism Consumption

Prism V1 不新增 graph traversal scope。

未来如果 Prism 需要消费 Graph Query，只能通过独立名称表达，例如：

- `source.kind = "graph-result"`（新 schema 才允许）
- `scope.kind = "graph-query"`（需要 Prism schema bump）
- app-owned preset 先运行 graph query，再把 atom ids materialize 给 Prism executor

无论采用哪种形式，都必须满足：

- 独立 `graph-query@1` spec。
- 独立 budget。
- UI 明确显示 graph traversal step。
- Trace 显示路径，不伪装成 direct-link scope。
- 旧的 `linked-to-current`、`linked-to-target`、`linked-to-supertag` 结果不变。

## User Case Boundary

例子：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

如果查询是：

```yaml
scope: linked-to-supertag
target: 钱包
```

这条记录应被包含，因为它直接链接到钱包对象。它同时链接项目对象不是错误。

如果业务问题是“钱包流水里排除项目成本”，应使用：

- Prism facet exclude link/tag；
- app-owned finance/project preset；
- consumer/projection 业务策略；
- `atom-script` 显式过滤；
- 或未来 Graph Query 中的 app-owned relation + explicit exclude policy。

不能把该业务口径折叠进 `linked-to-supertag`。

## Versioning

本 RFC 不改变 runtime：

- `PARSER_VERSION` 不变。
- `INDEX_SCHEMA_VERSION` 不变。
- `PRISM_SCHEMA_V1` 不变。
- `CONTRACT_VERSIONS` / `PROJECTION_VERSIONS` 不变。
- 不刷新 release zip。

后续如果实现：

- 新增持久 graph query block：需要 `GRAPH_QUERY_SCHEMA_V1` 或等价 schema 常量。
- 改 IndexedDB edge store：评估 `INDEX_SCHEMA_VERSION`。
- app-owned relation payload 语义变化：评估 `CONTRACT_VERSIONS` 或 `PROJECTION_VERSIONS`。
- Prism 持久 spec 消费 graph query：评估 Prism schema 兼容策略。

## Acceptance Criteria

- RFC 包含 edge type、direction、depth、role filter、objectType/supertag filter、cycle handling 和 performance budget。
- RFC 明确 `linked-to-current`、`linked-to-target`、`linked-to-supertag` 仍是 direct-link。
- RFC 明确多跳查询必须使用独立 `graph-query@1` 名称和独立 budget。
- RFC 明确 Script/Prism 如何消费 graph result，且不改变 Prism V1 scope。
- M22 goal、语义报告和当前线证据索引指向本 RFC。
