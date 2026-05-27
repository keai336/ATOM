# 当前语义系统优化点与问题报告

日期：2026-05-27

范围：`atom` / LifeOS 插件当前语义系统，覆盖 Markdown Parser、Atom/Object/Link/Tag、Runtime Contract、Application Contract、Projection/Consumer、Prism、Query、Script、Prism Builder UI 与发布证据。

当前代码基线：`atom@1.3.0-rc.9`

核心 schema 基线：

- `PARSER_VERSION = 1.0.2`
- `INDEX_SCHEMA_VERSION = 4`
- `PRISM_SCHEMA_V1 = prism@1`
- `CONTRACT_VERSIONS` 与 `PROJECTION_VERSIONS` 当前没有因 M22.5/M22.6/M22.7/M22.8/M22.9/M22.10/M22.11 改动而提升。

相关入口：

- `docs/concepts/semantic-system.md`
- `docs/concepts/prism.md`
- `docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md`
- `reports/current-semantic-system-optimization-audit-2026-05-27.zh.md`
- `reports/m22.2-prism-semantic-trace-2026-05-27.zh.md`
- `reports/m22.3-shared-semantic-operators-2026-05-27.zh.md`
- `reports/m22.4-object-identity-diagnostics-2026-05-27.zh.md`
- `reports/m22.5-field-catalog-applicability-2026-05-27.zh.md`
- `reports/m22.6-parser-provenance-trace-2026-05-27.zh.md`
- `reports/m22.7-semantic-boundary-audit-2026-05-27.zh.md`
- `reports/m22.8-graph-query-rfc-2026-05-27.zh.md`
- `reports/m22.9-semantic-residual-register-2026-05-27.zh.md`
- `reports/m22.10-parser-object-definition-ownership-2026-05-27.zh.md`
- `reports/m22.11-parser-protocol-token-ownership-2026-05-27.zh.md`

## 一句话结论

当前语义系统方向是对的：Markdown 是事实源，Index 是可重建缓存，Core 提供通用事实与观察协议，App/Contract/Script 承担业务解释。现在最需要优化的不是扩大 Prism Core 的业务能力，而是继续把“系统内部已经知道的语义”变成用户可见、可诊断、可测试、可扩展的解释层。

对于之前的钱包/项目混淆案例，正确语义仍应保持为：

> `linked-to-supertag target=钱包` = 筛选那些直接链接到 supertag/objectType 为钱包的对象的 atom。

它不应自动排除同一条记录上同时链接项目对象的账单。是否排除项目相关记账，是上层 app preset、consumer、projection 或 `atom-script` 的业务口径，不应硬写进 Prism Core。

## 本次复核新增判断

这次复核不是只看 UI 截图，而是对照了当前实现侧证据：

- `src/parser/registries.ts` 仍在 parser 默认注册 `wallet/person/project/task` 四类对象定义。它保证老库兼容，但对象定义所有权仍停留在 parser，而不是 app package/object definition registry。
- `src/parser/markdown-parser.ts` 仍包含项目 frontmatter、还款 frontmatter、`REPAY/还款` 协议行、账单首链接 `wallet` role 等兼容逻辑。这些不是立刻错误，但都属于需要迁移或登记的语义债。
- `src/prism/prism-executor.ts` 中 `linked-to-supertag` 当前按目标对象的 `supertag/objectType` 做直接链接匹配，并通过 trace/provenance 解释命中原因。它没有、也不应内置“排除项目记账”这类业务口径。
- `src/core/semantic-operators.ts` 已把日期 day equality、路径规范化、空值判断等比较语义共享给 Prism/Query/Script；但 query/script pushdown 仍需要持续 parity 测试守住。
- `src/prism/prism-field-catalog.ts` 已具备 `extension-payload/projection-payload/app-owned` 等来源枚举，但当前采样实现主要覆盖 `atom-base` 与 `atom-value`。因此 Field Catalog V1 是样本字段解释，不是完整字段所有权 registry。
- `docs/rfcs/graph-query-v1.md` 已把多跳关系查询定义为独立 `graph-query@1`，但 runtime/API 尚未实现。当前 Prism V1 scope 必须继续保持 direct-link。
- `scripts/semantic-boundary-residuals.json` 已登记 Prism provenance mirror、parser object definitions、parser protocol tokens 与 parser/core 历史残留；严格审计当前目标是 0 fail，但 warning 代表还有迁移债未还清。

因此，当前优化重点应从“继续扩 Prism Core 能力”转向“把语义所有权、解释 trace、字段 metadata 和 app/script 出口做完整”。

## 当前语义系统地图

```text
Markdown
  -> Parser
    -> Source / Object / Atom / Link / Tag
      -> Runtime Contract -> Extension
      -> Projection / Consumer
      -> Prism / Query / Script
        -> Builder / View / App UI
```

### 1. Markdown 与 Parser

Parser 当前负责：

- 从 frontmatter `tags` 识别对象，例如钱包、项目、人物、任务。
- 从列表项、frontmatter、子级数值行、协议片段中识别 atom。
- 抽取 wiki link 与 tag。
- 为 link 分配 `wallet`、`object`、`source`、`unknown` 角色。
- 为 bill/event 推断 `occurredAt`、`value`、`displayText`、`cleanText`。

关键实现：

- `src/parser/markdown-parser.ts`
- `src/parser/registries.ts`
- `src/types.ts`

优点：

- 对 Markdown 写法容忍度高。
- 能从普通列表、frontmatter、子级数值行中生成统一 AtomRecord。
- link/tag/line/sourcePath/rawText 都保留了追溯能力。

主要问题：

- Parser 仍含有业务线索：`#记账`、`BILL`、`LIFE`、`MULTI`、`SOURCE`、账单金额、账单首链接等。
- `bill` 中第一条普通链接被识别为 `wallet` role，这对记账体验有用，但对用户书写顺序敏感。
- 日期、金额、linkRole、atomType 的来源没有 provenance 字段或统一 trace，用户只能看到结果，无法知道 parser 为什么这样判。
- Parser 默认对象注册表仍拥有 `wallet/person/project/task` 的对象定义。短期这是兼容层；长期应迁到 app-owned object definition registry，让 parser 只消费注册结果。

### 2. Atom/Object/Link/Tag 基础事实层

当前基础事实模型大体成立：

| 记录 | 含义 | 现状 |
| --- | --- | --- |
| `SourceFileRecord` | Markdown 文件索引状态 | 稳定 |
| `ObjectRecord` | 被 supertag 标识的对象页 | 可用，已增强身份诊断 |
| `AtomRecord` | 账单、事件等事实原子 | 可用，但 parser provenance 不足 |
| `AtomLinkRecord` | atom 到对象/来源的链接 | 可用，role 语义仍需解释 |
| `AtomTagRecord` | atom 上的标签事实 | 可用，协议标签与业务标签仍混在同一层 |

关键判断：

- `Atom` 是事实，不是业务结论。
- `Object` 是带身份的页面，不等同于普通链接。
- `linkRole` 是链接在 atom 中的用途，不是目标对象的类型。
- `supertag/objectType` 是目标对象身份，不是 link role。

当前最容易误解的点仍然是：用户看到“链接角色=钱包”会自然理解成“目标对象是钱包”，但工程语义不是这样。这个问题已经通过 Builder 文案、trace 和 docs 降低，但还需要 parser provenance 与更强的 UI 提示继续补。

### 3. Runtime Contract 与 Application Contract

Runtime Contract 负责把基础事实解释为 extension。Application Contract 负责声明 app 拥有的模板、视图、资源、文档和语义边界。

优点：

- 业务解释没有完全塞进 Core。
- extension 带 namespace/version/sourceHash/warnings。
- app package 和 app contract 能表达钱包、财务、生活成本、项目、人物、任务等域的归属。

问题：

- contract namespace、projection namespace、app id、objectType 对用户来说仍然容易混淆。
- Application Contract 中的 `semantics` 仍偏文档说明，没有成为 Builder、Trace、Diagnostics 的一等解释数据源。
- Core/App 边界已有 M22.7/M22.9 自动化审计与残留登记。parser/core 的历史业务残留仍是 warning 级迁移债，但已带 reason 和 migration target；新增未登记残留会 fail。

优化方向：

- App contract 提供可读 metadata：protocol tags、business tags、owned fields、owned projections、owned presets。
- Builder 只消费这些 metadata 做提示，不改变 Prism Core 的通用语义。
- 持续运行 `audit:semantic-boundary`，守住 Core 不写 app 业务口径。

### 4. Projection / Consumer

Projection 是可重建聚合，不是事实源。Consumer 是视图读取数据的稳定入口。

当前优点：

- `walletSummary`、`projectSummary`、`taskSummary`、`financeDailySummary` 等 projection 有版本。
- Consumer 优先读 projection，必要时 live query，性能路径合理。
- 专业视图不需要每次手写 Prism 查询。

关键问题：

1. `objectSummaryProjection()` 仍是跨对象类型共享实现。
   - 钱包、项目、人物、任务 summary 通过同一个 `objectSummaryProjection()` 生成。
   - payload 中同时出现通用活动字段、钱包字段、项目字段。
   - 技术复用合理，但会误导 Field Catalog 和用户心智。

2. projection 中仍有 app 口径泄漏到共享模块。
   - 例如 finance category 计算中排除 `记账/转账` 标签，这是 finance app 语义。
   - 这不是立即错误，但边界不够干净。

3. Field Catalog 的 rc8 改进还只是第一层。
   - 当前已能区分基础 atom 字段与 atom value 字段。
   - 但 extension payload、projection payload、app-owned field 的 namespace/applicability metadata 还没有完全建立。

建议路线：

- 短期保留 `objectSummaryProjection()`，避免大迁移。
- Field Catalog V2 增加 projection/app namespace metadata。
- 中期拆分：
  - `objectActivitySummary`：通用对象活动字段。
  - `walletSummary`：钱包专属字段。
  - `projectSummary`：项目专属字段。
  - `taskSummary`：任务专属字段。

### 5. Prism Core

Prism 当前是系统中最重要的通用观察层。它的价值是可序列化、只读、可解释，而不是承载所有业务查询。

已具备能力：

- `source: atoms`
- `scope: all/current-file/linked-to-current/linked-to-target/linked-to-supertag`
- tag/link facet include/exclude
- 字段 filter 与 condition tree
- `count/sum/average`
- `records/group by day/tag/link`
- `list/timeline/heatmap/rank/doughnut/line`
- step counts
- sample semantic trace
- object identity diagnostics
- field source/applicability metadata

已落地改进：

| 版本 | 改进 | 价值 |
| --- | --- | --- |
| `1.3.0-rc.4` | 语义词典、Builder 执行链路、step counts、scope/facet/linkRole 提示 | 降低误解成本 |
| `1.3.0-rc.5` | Prism sample trace 与 Builder“语义解释” | 能解释样本为何纳入/排除 |
| `1.3.0-rc.6` | Prism/Query/Script 共享 semantic operators | 减少比较语义分裂 |
| `1.3.0-rc.7` | 对象身份诊断、链接建议元数据、trace match basis | 降低同名对象/alias 歧义 |
| `1.3.0-rc.8` | Field Catalog 字段来源与样本适用性 | 降低字段列表误导 |
| `1.3.0-rc.9` | Parser Provenance trace 与 Script pushdown parity | 解释 parser 来源并修复 script 日期等值一致性 |
| M22.7 / rc9 源码线 | Semantic Boundary Audit tooling/test/report | 将 Prism Core/App 边界变成可执行门禁 |
| M22.9 / rc9 源码线 | Semantic Residual Register | 将 parser/core 旧业务残留登记为可迁移、可防新增的 warning |
| M22.10 / rc9 源码线 | Parser Object Definition Ownership | 将 `wallet/person/project/task` 默认对象定义拆成独立 ownership guardrail |
| M22.11 / rc9 源码线 | Parser Protocol Token Ownership | 将 `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 拆成独立 ownership guardrail |

仍然存在的问题：

- `linked-to-supertag` 的语义已经明确，但它仍然容易被用户理解成业务范围。
- `linkRole` 是 parser role，而不是目标对象类型；这个差异仍需要 provenance 支撑。
- trace 是 sample 级，不是全量，不覆盖 profile/consumer/debug。
- field catalog 的 applicability 现在依赖当前样本，不能替代 contract/projection 级字段所有权声明。
- Prism V1 仍不支持多跳图遍历；M22.8 已通过 Graph Query V1 RFC 把它定义为独立层，保持为 Prism V1 non-goal。

### 6. Query 与 Script

Query 和 Script 是复杂上层业务的正确出口。用户明确说过：上层复杂情况应通过 JS 解决，不应把复杂业务都塞进 Prism Core。这个方向需要继续坚持。

当前优点：

- Query 支持 atoms/objects/extensions/projections 四类 source。
- Script 能访问 query、prism、views、consumers、ui、chart。
- `1.3.0-rc.6` 后 Prism/Query/Script 的比较逻辑已迁移到共享 `semantic-operators`。

需要注意的潜在问题：

- `1.3.0-rc.9` 已修复 `query.atoms()` 的 `occurredAt` 等值 pushdown：裸值和 `{ eq }` 都会先编译为当天 `[start, end]` 范围。
- 当前 parity test 已覆盖 `createScriptQuery(store).atoms()` facade 路径，不再只覆盖 `applyScriptFilter(allAtoms, ...)`。
- 后续新增 pushdown 规则仍要继续纳入 Prism/Query/Script parity 测试。

建议：

- 把日期区间、路径、枚举多值等后续 pushdown 规则都纳入同一 parity 套件。
- pushdown 优先做 narrowing，最终判断仍交给共享 `semanticCompare`。

### 7. Prism Builder UI

Builder 已经从“配置表单”向“语义工作台”推进：

- 固定条件摘要条。
- 执行链路。
- step counts。
- sample trace。
- 标签/链接 token 输入。
- 日期/数值/枚举/路径类型感知控件。
- link suggestion 显示路径、supertag/objectType、match basis、候选数量。
- field metadata 显示字段来源与适用范围。

仍需优化：

- 当前 token input 主要基于 datalist，体验还不是 Obsidian 原生 `#` / `[[` 的完整交互。
- 排除标签和多标签虽然支持 `!#tag`、空格、逗号、token，但还需要更强的候选选择、键盘导航、别名/路径展示。
- sticky 条目前主要固定在 Builder 配置滚动区内；如果需求是“整个 modal 头部不受内部滚动影响”，仍需明确滚动容器边界并做 UI 审计。
- 当前条件 chips 可以展示，但还可以进一步支持点击定位到对应配置区域。
- Builder 文案已经避免“对象标签”误导，但仍建议统一成“链接到某类对象”。

## 关键问题清单

### P0-1：Parser provenance 缺失

影响：

- 用户无法知道 `amount`、`billDate`、`occurredAt`、`atomType`、`linkRole` 是从哪里来的。
- `wallet role` 的首链接规则不可见，导致顺序错误时难以诊断。

当前状态：

- `1.3.0-rc.9` 已交付非持久 Parser Provenance trace 第一切片，覆盖 `atomType`、日期、金额和 linkRole 来源提示。
- M22.15 已接入 Profile/consumer debug trace 第一切片；M22.19 已让该 trace 消费 neutral protocol token owner。尚未把 provenance 写入 AtomRecord。

建议：

- 不急着改 parser 输出结构。
- 继续在 trace/diagnostics 中增强 provenance：
  - `amount`: child value / inline amount / frontmatter
  - `date`: BILL / inline `@date` / path date / frontmatter
  - `linkRole`: SOURCE prefix / bill first link / inherited link / fallback object
  - `atomType`: journal tag / amount signal / event value / default linked event / custom registry

版本影响：

- 如果 provenance 只是非持久 trace metadata，不需要 bump `PARSER_VERSION`。
- 如果进入 `AtomRecord` 持久字段，需要评估 parser/version/index snapshot。

### P0-2：Script query pushdown parity 需要持续守住

影响：

- `semantic-operators` 已共享，但 pushdown 发生在共享比较之前。
- `occurredAt` equality 漏洞已修复；后续新增 pushdown 规则仍可能绕开共享比较，需要同类 parity gate。

当前状态：

- `1.3.0-rc.9` 已修复 `query.atoms({ where: { occurredAt: day } })` 和 `{ occurredAt: { eq: day } }` 的 pushdown，等值查询先压成当天范围，再由共享 `semanticCompare` 校验 day equality。
- `tests/semantic-operators-parity.test.ts` 已覆盖 script query facade 路径，不再只覆盖 `applyScriptFilter()`。

建议：

- 继续把后续新增 pushdown 规则纳入 Prism/Query/Script parity 测试。

### P0-3：Field Catalog V1 只解决了 atom 字段来源

影响：

- rc8 已能说明 `amount` 来自 atom value，`sourcePath/occurredAt` 来自基础 atom。
- M22.13 已补 Field Catalog V2 metadata registry：`amount` 带 `atom.value.bill/parser`，`occurredAt` 带 `atom.core/core`，`currentBalance` 与 `expectedEffort` 等 projection-facing 字段带 owner namespace 和 applicable object type。
- 但 extension payload、app package/application contract 自动导出的 owned fields 还没有接入；当前 registry 仍是第一版静态解释表。

建议：

- 后续从 app package/application contract 自动收集 owned fields。
- 后续从 projection registry 自动收集 payload field metadata。
- Builder 继续使用 metadata 解释字段，不把所有字段当成同级通用字段。

### P0-4：Projection 跨域 payload 仍会误导用户

影响：

- `objectSummaryProjection()` 同时生成钱包、项目、人物、任务 summary 的通用和专属字段。
- 项目对象可能看到钱包字段，钱包对象也可能看到项目字段。

建议：

- 短期用 Field Catalog metadata 标注适用性。
- 中期拆 projection 层级。
- 不建议把 projection 混杂问题交给 Prism Core 用硬编码过滤解决。

### P0-5：`linkRole` 与目标对象类型仍需更强诊断

影响：

- 用户选择 `linkRole=wallet` 时，容易以为是在筛目标对象为钱包。
- 实际它筛的是 parser 给链接分配的钱包角色。

建议：

- Builder 文案保留“账单钱包角色”，不要写成“钱包对象”。
- Trace 中显示 role 来源，尤其是“账单第一普通链接”。
- 如果账单存在钱包对象链接但它不是 wallet role，给出 warning。

### P1-1：App contract metadata 没有进入 Builder 解释层

影响：

- 用户不知道 `#记账`、`#转账`、`#贷款` 这类标签是协议标签还是普通业务标签。
- 通用 Builder 只能显示标签本身，不能解释它来自哪个 app 的语义。
- M22.14 已补 app-owned semantic definitions registry，当前能声明 `wallet/person/project/task` 对象定义和 `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 协议词 owner；但 Builder 尚未消费这些 metadata。

建议：

- Builder 后续读取 `ApplicationContractRegistry.semanticDefinitions()`：
  - 区分协议标签与普通业务标签。
  - 显示对象定义 owner。
  - 显示协议词 owner 和 migration note。
- App contract 后续继续补：
  - businessTags policy
  - ownedFields
  - ownedPresets
  - relation patterns
- Builder 只读取这些声明做提示，不改 Prism Core 结果。

### P1-2：Core/App 边界已有登记制自动化审计

影响：

- M22.7/M22.9/M22.10/M22.11 已新增 `npm run audit:semantic-boundary` 与 `scripts/semantic-boundary-residuals.json`，严格模式当前为 7/10 pass、3 warn、0 fail。
- `src/prism` 的业务关键词只允许作为 parser provenance 镜像出现，不允许参与 Prism scope/facet/filter/group/measure 策略。
- 仍有 parser 历史业务残留：parser 的项目/还款协议识别与默认对象定义 registry；`AtomRuntime` 中的 finance projection dependency maintenance 已由 M22.23 迁到 app-owned projection maintenance metadata。
- 这些残留已经登记 reason 和 migration target；新增未登记残留会 fail。

建议：

- 按 register 将 parser object definition ownership、parser protocol token ownership 和 runtime projection maintenance ownership 拆成独立迁移目标。
- M22.10 已补 object definition ownership guardrail：parser 默认注册的 `wallet/person/project/task` 必须全部有迁移登记；新增 parser-owned 对象定义应 fail。
- M22.11 已补 protocol token ownership guardrail：parser 中的 `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 必须全部有迁移登记；新增 parser-owned 协议词应 fail。
- 后续新增协议关键词、projection payload 或 contract payload 时，必须让审计继续保持 0 fail。

### P1-3：对象身份已增强，但选择器体验仍可升级

影响：

- rc7 已能诊断重复 basename、重复 alias、同 supertag 下重名对象。
- Builder suggestion 已显示路径和依据。
- 但 datalist 体验仍不是 Obsidian 原生链接选择器级别。

建议：

- 做自定义 suggestion popover：
  - 支持键盘上下/回车。
  - 显示页面名、路径、alias、supertag/objectType、候选数量。
  - 支持输入 `[[` 触发。
  - 保存时尽量保存稳定路径。

### P1-4：Trace 还没有覆盖 Profile/Consumer

影响：

- Prism Builder 可解释样本。
- 专业 app 页面，例如钱包 profile、项目 profile，仍不能解释“这个 summary 为什么包含这条 atom”。

建议：

- Consumer 增加 debug trace option。
- Profile 页在开发/诊断模式下显示：
  - object identity
  - related atom query
  - projection dependency
  - included/excluded atom sample

### P2-1：图关系查询已有 RFC，runtime 尚未实现

影响：

- 现在 Prism scope 都是 direct-link。
- 需求迟早会出现多跳关系：项目 -> 钱包 -> 账单，人物 -> 项目 -> 任务，钱包组 -> 子钱包 -> 账单。

当前状态：

- M22.8 已新增 `docs/rfcs/graph-query-v1.md`。
- RFC 定义了 `graph-query@1`、edge type、direction、depth/budget、role/object filters、cycle handling、Script/Prism consumption boundary。
- `tests/graph-query-rfc.test.ts` 已锁定 Prism V1 direct-link scope 不变。

建议：

- 不把多跳塞进 Prism V1。
- 后续实现优先从 trusted `atom-script` 的 `query.graph()` 只读 facade 开始。
- 在没有路径 trace UI 前，不把 graph result 塞进 Builder 现有 scope 下拉。

## 性能评估

当前性能方向大体健康：

- IndexStore 有 IndexedDB 与 memory 双实现。
- Projection 让对象页、集合页避免重复全量聚合。
- Prism trace 默认 sample，不全量输出。
- Builder preview 有 debounce 和 scroll preserving。

潜在性能点：

1. `hydratePrismFacets()` 在存在 links 时会查询全部 objects，用于注入对象身份 metadata。
   - 小中型 vault 可接受。
   - 大 vault 下需要对象 identity cache 或按 link target narrowing。

2. Field Catalog 基于 preview sample。
   - 这让 UI 快，但 applicability 是样本适用性，不是全库绝对适用性。
   - UI 文案必须继续强调“当前样本”。

3. Projection 共享 summary 计算会拉 related atoms 与 extensions。
   - 当前适合 release candidate。
   - 未来若对象数/账单数很大，需要 per-object dirty dependency 和 partial recompute 更细化。

4. Builder datalist suggestion 数量已限制。
   - 当前 tag/link/object scope suggestions 有 slice 限制。
   - 后续自定义 popover 应保留预算与分页。

## 完成度评估

| 模块 | 完成度 | 判断 |
| --- | --- | --- |
| 基础事实模型 | 高 | Source/Object/Atom/Link/Tag 边界清晰 |
| Parser | 中 | 可用但 provenance 与业务线索边界不足 |
| Runtime Contract | 中高 | extension 模型成立，解释来源需更可见 |
| Application Contract | 中 | 文档/声明充分，运行时 enforcement 偏弱 |
| Projection/Consumer | 中 | 性能路径成立，跨域 payload 需收口 |
| Prism Core | 中高 | V1 能力完整，direct-link 语义应保持 |
| Query/Script | 中高 | 是复杂业务出口，但 pushdown parity 需补 |
| Builder UI | 中高 | 语义解释能力明显提升，原生输入体验可继续增强 |
| Diagnostics | 中 | object identity 与 Prism trace 已有，parser/profile trace 仍缺 |
| 自动化边界 | 中高 | M22.7/M22.9/M22.10/M22.11 已落地 semantic boundary audit、residual register、object definition ownership 与 protocol token ownership；登记旧债是 warning，新增未登记残留 fail |

## 优化路线图

### Phase A：当前线收口

优先级：P0

目标：

- 确认 `1.3.0-rc.9` 与 M22.7/M22.8/M22.9/M22.10/M22.11 tooling/docs 的报告、evidence index、current audit 一致。
- 保持 parser/index/prism schema 不变。

交付：

- 更新 current-line evidence index 到 rc9 + M22.7/M22.8/M22.9/M22.10/M22.11 guardrails。
- 当前语义审计报告标注 rc9 Parser Provenance、M22.7 Semantic Boundary Audit、M22.8 Graph Query RFC、M22.9 Residual Register、M22.10 Object Definition Ownership 与 M22.11 Protocol Token Ownership 已落地。
- 明确 M22.6/M22.7/M22.8/M22.9/M22.10/M22.11 已分别交付 parser provenance、semantic boundary audit、graph query RFC、residual register、object definition ownership guardrail 与 protocol token ownership guardrail。

### Phase B：Parser Provenance V1

优先级：P0

目标：

- 解释日期、金额、atomType、linkRole 的来源。
- 先做非持久 trace/diagnostics，避免 parser schema 迁移。
- 当前状态：`1.3.0-rc.9` 已交付第一版。

交付：

- `parseAtomProvenance()` 或 executor-side provenance derivation。
- Builder trace 增加：
  - `amount 来源`
  - `date 来源`
  - `atomType 来源`
  - `linkRole 来源`
- link order warning：账单存在 wallet object link 但 role 不是 wallet 时提示。

验收：

- 用户能看出“这条记录为什么是 bill”。
- 用户能看出“这个钱包角色来自首链接规则”。

### Phase C：Semantic Operators Pushdown Parity

优先级：P0

目标：

- 修补共享 operators 之外的 query pushdown 漏洞。

交付：

- Script facade parity test。
- occurredAt equality pushdown 修正。
- Query/Script/Prism 对同日 timestamp 的 equality 结果一致。

### Phase D：Field Catalog V2

优先级：P1

目标：

- 从“样本字段统计”升级到“字段来源 + namespace + app ownership + applicability”。

交付：

- Field metadata registry。
- Extension/projection/app-owned field metadata。
- Builder 字段列表按来源/适用对象分组或标注。

验收：

- 项目对象页面不把钱包余额字段暗示为项目固有字段。
- 钱包对象页面不把项目投入字段暗示为钱包固有字段。

### Phase E：Projection Boundary Split

优先级：P1

目标：

- 降低 `objectSummaryProjection()` 的跨域 payload 混杂。

交付选择：

- 保守方案：保留 payload，补 metadata 与 UI 标注。
- 深化方案：拆 `objectActivitySummary` 与 app-specific summary。

当前状态：

- M22.20 已选择保守方案第一切片：wallet/project projection-facing 字段 owner metadata 进入 app/application contract resource，并由 Builder 注入 Field Catalog。
- `objectSummaryProjection()` flattened payload 尚未改变。

版本影响：

- 如果改 projection payload，需要评估 `PROJECTION_VERSIONS`。
- 如果只补 UI metadata，可保持 projection version 不变。

### Phase F：Semantic Boundary Audit

优先级：P1

目标：

- 用自动化守住 Core/App 边界。
- 当前状态：M22.7 已交付第一版 semantic boundary audit；M22.9 已补 residual register；M22.10 已补 parser object definition ownership guardrail；M22.11 已补 parser protocol token ownership guardrail。当前严格审计 7/10 pass、3 warn、0 fail；未登记新增残留、parser-owned object definition 或 parser-owned protocol token 会 fail。

交付：

- `scripts/audit-semantic-boundary.mjs`
- `npm run audit:semantic-boundary`
- 报告输出：`reports/plugin-semantic-boundary-<version>.md`

后续：

- 将 register 中的 parser/core legacy residuals 按 migration target 拆成迁移切片。
- M22.10 已完成第一切片 Object Definition Ownership：把 parser 默认对象定义从“隐式内置”推进到“已登记迁移债”，并用审计确保不再新增未登记 parser-owned 对象类型。后续仍需做真正迁移：app-owned registry + parser consume registry。
- M22.11 已完成第二切片 Protocol Token Ownership：把 parser 协议词从“文档约束”推进到“已登记迁移债”，并用审计确保不再新增未登记 parser-owned 协议词。后续仍需做真正迁移：neutral protocol token + contract interpretation。
- 增加 changed-files 模式，并在迁移完成后删除对应 residual register 项。

### Phase G：Builder Native-Like Input

优先级：P1

目标：

- 标签/链接输入体验接近 Obsidian 原生操作。

交付：

- 自定义 tag/link suggestion popover。
- 支持 `#`、`[[`、alias、路径、键盘导航。
- 排除模式 token 化，不要求用户记语法。

### Phase H：Graph Query RFC

优先级：P2

目标：

- 给多跳关系独立建模，不污染 Prism V1 direct-link scope。
- 当前状态：M22.8 已交付 docs-first RFC 与静态验收测试，runtime/API 尚未实现。

交付：

- `docs/rfcs/graph-query-v1.md`。
- `tests/graph-query-rfc.test.ts`。
- edge/direction/depth/budget 定义。
- Script/Prism 如何消费 graph query 结果的边界说明。

## 不建议做的事

1. 不建议把 `linked-to-supertag=钱包` 改成自动排除项目链接。
   - 这是业务口径，不是 Core 通用语义。

2. 不建议让 `linkRole=wallet` 等同于目标对象是钱包。
   - role 是 parser 对链接用途的判断。
   - 目标对象类型应通过 `supertag/objectType` 判断。

3. 不建议继续把更多财务/项目业务规则塞进 parser。
   - 新业务应优先走 contract/app/script。

4. 不建议在 Prism V1 加多跳图遍历。
   - Prism V1 应保持 direct-link、可解释、可预算。

5. 不建议用文档替代 UI 解释。
   - 文档是基线，Builder 必须显示当前执行语义与匹配原因。

## 推荐下一步

下一步最合理的推进顺序：

1. 推进 Projection ownership split 后续切片：把 M22.20 的 app contract field metadata 接入 projection registry/runtime，并评估是否物理拆分 `objectSummaryProjection()`。
2. 做 Builder trace/chip metadata consumption：把 M22.17/M22.19 的 protocol owner/provenance 也显示到 Builder 执行解释里。
3. M22.23 已开 app-owned projection maintenance registry，把 `financeDailySummary`、`financeCategorySummary` 等 namespace-specific rebuild 从 `AtomRuntime` 迁出；下一步应推进 parser app-owned registry 默认消费。
4. 扩大 app package/application contract 与 projection registry 自动收集范围，覆盖更多 projection namespaces 并处理同名字段冲突。
5. 若确实需要多跳查询，实现 trusted `atom-script query.graph()` prototype，先不接入 Prism Builder。
6. 最后再决定是否拆 `objectSummaryProjection()`。

这个顺序的原因是：M22 已把 Prism Core 的当前混淆点用 trace、provenance、边界审计、Graph Query RFC、Field Catalog V2 metadata registry、app-owned semantic definitions、Profile protocol owner trace 和 Projection field owner metadata 收住；接下来真正需要动的是 projection registry/runtime ownership、Builder 解释面、runtime projection maintenance，以及是否值得实现 graph runtime。
