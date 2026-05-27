# RFC: Projection Payload Split V1

日期：2026-05-27

状态：proposal / docs-first

目标版本名：`projection-payload@2`

相关目标：M22.33 Semantic System Optimization

实现状态：M22.39 已按本 RFC 的 Phase 3/4 第一批范围实现七个内置 namespace 的 V2 dual-write、projection version bump 与 startup rebuild；M22.42 已通过 owner-path proof 证明七个 namespace 的 declared fields 无需 `legacy` mirror 即可读取，并识别阻止公共 flattened surface 静默切换的 mirror-only 历史字段；M22.43 已新增显式 owned 读取 surface，同时保持默认 compatibility surface 不变；M22.44 已把 mirror-only blocker 转成机器可读 inventory；M22.45 已把 warning/fail 口径和 mirror removal readiness 固化为 compatibility deprecation policy；M22.46 已证明当前 no-legacy runtime adapter 不能完整覆盖 object summary compatibility leaks。本文件保留 M22.33 当时的 docs-first 决策作为迁移依据。

## Summary

当前内置 projection 已经补齐 Field Catalog / Application Contract / Projection Registry 的字段 owner metadata，但部分 projection payload 仍是 legacy flattened 形态。尤其是 object summary 族 projection 通过同一个 `objectSummaryProjection()` 计算函数生成：

- `walletSummary`
- `personSummary`
- `projectSummary`
- `taskSummary`

这些 payload 同时包含通用对象活动字段、钱包字段、项目字段和兼容字段。metadata 能解释字段 owner，但 payload shape 本身仍会让 Builder、profile 和未来第三方 app 误以为这些字段都属于同一层语义。

本 RFC 的决策是：在当前 `atom@1.3.0-rc.9` 源码线继续保留 legacy flattened payload，不立刻迁移 IndexedDB 缓存；同时定义下一代 `projection-payload@2` envelope、字段所有权、version/rebuild 策略和双写迁移路线。真正执行拆分时必须进入独立实现阶段，并评估 `PROJECTION_VERSIONS`。

## Current Boundary

当前 projection record 结构仍是：

```ts
interface ProjectionRecord {
  projectionId: string;
  namespace: string;
  key: string;
  ownerType: string;
  ownerId?: string;
  payload: Record<string, unknown>;
  dependencies: string[];
  dirty: boolean;
  computedAt: number;
  version: string;
}
```

当前问题不在 `ProjectionRecord` 外壳，而在 `payload`：

```ts
payload: {
  objectId,
  objectType,
  name,
  sourcePath,
  atomCount,
  eventCount,
  transactionCount,
  totalTime,
  averageEmotion,
  totalAmount,
  balance,
  currentBalance,
  debt,
  availableCredit,
  expectedEffort,
  expectedCost,
  projectTag,
  lastActivityAt
}
```

这个 flattened payload 兼容旧视图，但字段层级混合：

| 字段组 | 当前 payload 位置 | 语义 owner |
| --- | --- | --- |
| 对象身份 | flattened | Core/object identity |
| 活动摘要 | flattened | common object activity |
| 钱包摘要 | flattened | wallet app |
| 项目摘要 | flattened | project app |
| 兼容字段 | flattened | legacy compatibility |

M22.20-M22.22 已通过 metadata 缓解字段误导，但还没有改变 payload 结构。

## Decision

本 RFC 采用分阶段策略。

### 当前阶段保留 legacy flattened

M22.33 不修改：

- projection payload shape。
- `PROJECTION_VERSIONS`。
- `PARSER_VERSION`。
- `INDEX_SCHEMA_VERSION`。
- `PRISM_SCHEMA_V1`。
- profile / Builder / app view 的读取逻辑。

原因：

- 当前 release candidate 线已有大量 view、tests 和用户数据依赖 flattened read path。
- 直接迁移 payload 会要求缓存重建、旧 projection 兼容读取和 profile/app view 逐步切换。
- 当前 Field Catalog metadata 已经能解释 owner，短期风险可控。

### 下一代 shape 使用 envelope

下一代建议 shape 名称为 `projection-payload@2`：

```ts
interface ProjectionPayloadV2 {
  schema: "projection-payload@2";
  namespace: string;
  objectType?: string;
  ownerId?: string;
  generatedAt: number;
  common: Record<string, unknown>;
  app: Record<string, Record<string, unknown>>;
  facets?: Record<string, unknown>;
  legacy?: Record<string, unknown>;
}
```

建议 persisted payload 形态：

```json
{
  "schema": "projection-payload@2",
  "namespace": "walletSummary",
  "objectType": "wallet",
  "ownerId": "04 钱包/中国银行.md",
  "generatedAt": 1772035200000,
  "common": {
    "objectId": "04 钱包/中国银行.md",
    "objectType": "wallet",
    "name": "中国银行",
    "sourcePath": "04 钱包/中国银行.md",
    "atomCount": 42,
    "eventCount": 3,
    "transactionCount": 39,
    "totalTime": 2,
    "averageEmotion": 0,
    "lastActivityAt": 1771950000000
  },
  "app": {
    "wallet": {
      "currentBalance": 1024,
      "positiveBalance": 1024,
      "debt": 0,
      "creditLimit": 0,
      "availableCredit": 1024,
      "futureInflow": 0,
      "futureOutflow": 0
    }
  },
  "facets": {
    "fieldFacets": ["储蓄卡"],
    "pageFieldFacets": ["储蓄卡"]
  },
  "legacy": {
    "currentBalance": 1024,
    "balance": 1024,
    "totalAmount": 1024
  }
}
```

`legacy` 只用于迁移期兼容读取，不是长期事实层。

## Field Ownership

### Common layer

`common` 只放跨 app/object 可解释的活动摘要：

| 字段 | 说明 |
| --- | --- |
| `objectId` | 对象 id |
| `objectType` | 对象类型 |
| `name` | 对象显示名 |
| `sourcePath` | 对象源文件 |
| `atomCount` | 直接链接到对象的 atom 数 |
| `eventCount` | 直接链接到对象的 event 数 |
| `transactionCount` | 直接链接到对象的 bill 数 |
| `totalTime` | 事件时间汇总 |
| `averageEmotion` | 事件情绪平均 |
| `lastActivityAt` | 最新直接链接 atom 时间 |

`common.totalAmount` 默认不新增。金额字段在不同 app 中含义差异过大，除非未来定义为明确的 `objectActivity.totalBillAmount`，否则不应放入 common。

### Wallet app layer

`app.wallet` 拥有钱包 summary 字段：

| 字段 | 说明 |
| --- | --- |
| `initialBalance` | 钱包配置初始余额 |
| `currentBalance` | 当前余额 |
| `balance` | flattened compatibility alias |
| `positiveBalance` | 正向余额 |
| `debt` | 负债 |
| `netWorth` | 净值 |
| `liabilities` | 负债额 |
| `creditLimit` | 信用额度 |
| `availableCredit` | 可用额度 |
| `futureBillCount` | 未来账单数 |
| `futureInflow` | 未来流入 |
| `futureOutflow` | 未来流出 |

### Project app layer

`app.project` 拥有项目 summary/config-facing 字段：

| 字段 | 说明 |
| --- | --- |
| `expectedEffort` | 项目对象 frontmatter 中的期望努力值 |
| `expectedCost` | 项目对象 frontmatter 中的期望投入值 |
| `projectTag` | 项目业务标签 |
| `totalAmount` | 项目关联账单合计，仅在 `app.project` namespace 内解释 |

`projectSummary.totalAmount` 与 `walletSummary.currentBalance` 不能再靠同名/近义字段让用户猜语义；Field Catalog 和 profile explanation 必须显示 namespace。

### Finance and living-cost global layer

全局 summary 不是 object summary，也应保持 namespace-local：

| Projection | V2 path |
| --- | --- |
| `financeDailySummary.day` | `app.finance.day` 或 `common.window.day`，由实现阶段决策 |
| `financeDailySummary.amount` | `app.finance.amount` |
| `financeCategorySummary.category` | `app.finance.category` |
| `financeCategorySummary.amount` | `app.finance.amount` |
| `livingCostSummary.count` | `app.livingCost.count` |
| `livingCostSummary.totalDays` | `app.livingCost.totalDays` |
| `livingCostSummary.totalAmount` | `app.livingCost.totalAmount` |
| `livingCostSummary.dailyAverage` | `app.livingCost.dailyAverage` |

## Field Catalog Contract

Field Catalog 应继续以 metadata 解释字段，而不是猜 payload shape：

- `field`
- `namespace`
- `ownerApp`
- `applicabilityScope`
- `projectionNamespace`
- `projectionVersion`
- `payloadPath`
- `legacyFlattened`

建议新增 metadata：

```ts
interface ProjectionFieldDefinitionV2 {
  field: string;
  payloadPath: string;
  legacyFlattened?: boolean;
}
```

示例：

| Field | Payload path | legacyFlattened |
| --- | --- | --- |
| `currentBalance` | `app.wallet.currentBalance` | true |
| `expectedCost` | `app.project.expectedCost` | true |
| `atomCount` | `common.atomCount` | true |
| `dailyAverage` | `app.livingCost.dailyAverage` | true |

在迁移完成前，Builder 可继续读取 flattened sample 值，但 UI 必须显示 owner/applicability。

## Query, Prism, and Profile Compatibility

兼容读取建议按下面顺序：

1. 如果 payload 带 `schema: "projection-payload@2"`，按 metadata `payloadPath` 读取。
2. 如果缺少 V2 envelope，从 flattened `payload[field]` 读取。
3. 如果字段 metadata 声明 `legacyFlattened: true`，允许显示 legacy compatibility label。
4. 如果同名字段跨 namespace 出现，Builder 必须显示 namespace / owner app。

Prism Core 不因 payload split 获得钱包、项目、生活成本等业务含义。Prism 只消费 Field Catalog metadata 和 projection sample values。

Profile views 可先走 adapter：

```ts
readProjectionField(payload, field, metadata)
```

避免每个 view 手写 V1/V2 分支。

## Version and Rebuild Strategy

M22.33 不 bump 任何版本。

执行 payload split 时，必须把 cache rebuild 当作发布门禁之一：

| 变化 | 版本策略 |
| --- | --- |
| 只新增 metadata `payloadPath` / `legacyFlattened` | 通常不 bump `PROJECTION_VERSIONS`，但需要 source/test/report |
| projection payload 双写 V2 envelope + legacy mirror | bump 受影响 namespace 的 `PROJECTION_VERSIONS` |
| 移除 flattened read path 或改变字段含义 | bump 受影响 namespace 的 `PROJECTION_VERSIONS`，并补 migration/rebuild |
| 改 `ProjectionRecord` store shape 或 snapshot 兼容 | 评估 `INDEX_SCHEMA_VERSION` |
| 改 parser 输出或 AtomRecord 事实字段 | 评估 `PARSER_VERSION` |
| 改 Prism block 持久 schema | 评估 `PRISM_SCHEMA_V1` |

最小 rebuild 对象：

- `walletSummary`
- `personSummary`
- `projectSummary`
- `taskSummary`
- `financeDailySummary`
- `financeCategorySummary`
- `livingCostSummary`

其中 object summary 族风险最高，因为现在共享同一个 flattened `objectSummaryProjection()`。

## Migration Plan

本节是后续实现阶段的 migration plan。

### Phase 1：RFC and guardrail

当前 M22.33：

- 新增本 RFC。
- 新增静态测试，防止后续误把 docs-first 决策改成 silent runtime change。
- 更新 goal、semantic dictionary、evidence index 和 full audit。

### Phase 2：Metadata path

- `ProjectionFieldDefinition` 增加 `payloadPath` / `legacyFlattened`。
- Field Catalog 显示 payload path 和 legacy status。
- 不改变 persisted payload。

### Phase 3：Dual-write

- 受影响 projection payload 写入 `projection-payload@2` envelope。
- `legacy` 保留 flattened mirror。
- `ProjectionRegistry` 或 adapter 提供统一读取。
- bump 受影响 `PROJECTION_VERSIONS`。
- rebuild namespaces。

### Phase 4：Read migration

- Builder / profile / app views 迁到 adapter。
- tests 同时覆盖 V1 flattened 和 V2 envelope。
- current-line evidence 明确旧缓存兼容策略。

### Phase 5：Legacy removal

- 独立 release line 后移除 `legacy` mirror。
- 再次 bump 受影响 projection versions。
- 保留 migration note 和 rollback path。
- M22.45 补充要求：删除前必须通过 `projection-payload-compatibility-policy@1` readiness gates；当前 warning gate 不是失败门禁，真正 No-Go 是缺少 consumer audit、runtime adapter 或弃用窗口、version/rebuild、fresh/upgrade/rollback 和 release signoff。
- M22.46 补充证据：当前 no-legacy runtime adapter 对 finance/living-cost global summaries 足够，但 object summaries 仍有 48 个 `requires-persisted-legacy-mirror` field pairs；删除前必须改 structured payload/version 或弃用这些 compatibility keys。

## Non-Goals

本 RFC 不做：

- 不在 M22.33 直接修改 projection payload。
- 不改变 profile 纳入规则。
- 不把 project/wallet/living-cost 业务语义写入 Core。
- 不改变 Prism V1 direct-link scope。
- 不新增 IndexedDB store。
- 不刷新 release zip。

## Acceptance

M22.33 的验收：

- 本 RFC 存在，并声明 `projection-payload@2`、legacy flattened、dual-write、version/rebuild/migration 策略。
- M22 goal、semantic dictionary 和 current-line evidence index 链接本 RFC。
- 静态测试覆盖 `PROJECTION_VERSIONS` / `PARSER_VERSION` / `INDEX_SCHEMA_VERSION` / `PRISM_SCHEMA_V1` 的不变决策。
- `npm run audit:semantic-boundary` 保持 0 fail；已有 3 个 warning 仍是登记过的兼容债。

## Progress Impact

本 RFC 让 Projection payload 的剩余问题从“开放疑问”变成“已定义迁移路线”。它不解决实际 payload 分层实现，但降低后续实现时误 bump、漏 rebuild 或把业务字段塞进 Core 的风险。
