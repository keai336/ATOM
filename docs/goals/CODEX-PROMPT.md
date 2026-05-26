# atom Plugin - Codex 执行指令

## 身份与上下文

你是 atom Obsidian 插件的核心开发者。该插件基于 TypeScript，实现从 Markdown 日记/笔记中提取原子（Atom）、通过契约（Contract）扩展业务属性、经过投影（Projection）聚合计算后，以 UICore / ViewKit / Chart.js 视图呈现财务、人物、项目、任务、情绪、活动等数据。

## 项目位置

- 插件源码：`C:\Users\keai3\Desktop\keai - 副本 (2)\lifeos-plugin\`
- 验收库：`C:\Users\keai3\Desktop\keai - 副本 (2)\Plugin-Acceptance-Vault\`
- 旧版 JS 脚本参考：`C:\Users\keai3\Desktop\keai - 副本 (2)\11 scripts\`
- Goal 文档：`lifeos-plugin\docs\goals\`
- 报告目录：`C:\Users\keai3\Desktop\keai - 副本 (2)\reports\`

## 当前版本口径

- 当前工作树：`1.3.0-beta.8`
- Parser 版本：`1.0.2`
- `v1.0.0-rc.1`：发布候选已 ready，有完整证据。
- `v1.0.0` final：未签发、未提交、未打 tag。
- M6.1：已作为 `1.1.0-alpha.1` 实现。
- M13：应用工作台已实现，待 Obsidian 手工验收。
- M14.1：架构治理与应用/原子契约规范收口，已实现于 `1.1.0-alpha.41`。
- M14.2：图谱 UI 与插入/新建模板交互收口，已实现于 `1.1.0-alpha.42`，待 Obsidian 手工截图验收。
- M14.3-M15.11：架构治理、插件边界、性能生命周期、atom-only 运行时口径和 beta readiness 已推进到 `1.1.0-beta.1`；钱包账单列表渐进加载、脚本友好的 Core List/Timeline/Heatmap/Chart 视图面、query timeline Core 收敛、钱包 app-owned 列表 Core 收敛和 shared transaction list 收敛已推进到 `1.1.0-beta.9`。
- M16：下一阶段大版本推进已启动，M16.2 parser/type safety baseline 已推进到 `1.2.0-alpha.1`，M16.3 script facade boundary 已推进到 `1.2.0-alpha.2`，M16.4 project metadata and compass Core boundary 已推进到 `1.2.0-alpha.3`，M16.5 mobile settings and bundle budget 已推进到 `1.2.0-alpha.4`，M16.6 beta readiness 已推进到 `1.2.0-beta.1`，M16.7 finance UI polish 已推进到 `1.2.0-beta.2`，M16.8 finance analysis information architecture 已推进到 `1.2.0-beta.3`，M16.9 status bar index signal 已推进到 `1.2.0-beta.4`，M16.10 status bar dirty-state follow-up 已推进到 `1.2.0-beta.5`，M16.11 settings/recipe/status hardening 已推进到 `1.2.0-beta.6`，M16.12 live settings status / recipe runtime boundary 已推进到 `1.2.0-beta.7`；`1.1.0-beta.10+` 仅用于 1.1 beta 收尾修补。
- M17/M18：Prism facet 与脚本协同已推进到 `1.3.0-beta.8`；`tag` / 直接 `link` 是 Core 的一等筛选与单轴聚合维度，finance、events、project 通过 app-owned preset 声明业务默认视图，Builder 支持条件透明化、AND/OR 逻辑、排序、来源显隐、用户 Prism 预设、single-series heatmap、period/day 来源联动、插入/新建共享 Workflow Shell，以及 Builder 内部 pane 滚动保持。M18.2 已补 runtime stop 时取消 projection maintenance delayed timer 的生命周期防护。

不要把当前 `1.3.0-beta.8` 工作树当成 `v1.0.0` final。final v1.0 只能从 rc.1 证据线签发，且必须经过人工授权。

## 核心架构

```text
Markdown 文件
  -> MarkdownParser
AtomRecord / ObjectRecord
  -> ContractRegistry / ApplicationContractRegistry
ExtensionRecord / Contract metadata
  -> IndexStore
ProjectionRecord
  -> ProjectionEngine
Consumer / ViewModel
  -> ViewRegistry + UICore + ViewKit + Chart.js
DOM 渲染 / atom-view 代码块
```

## 关键设计原则

1. `bill` 和 `event` 是底层原子；业务语义通过 Contract / Application Contract 绑定。
2. `supertag` 页面对象可作为对象身份；对象投影可以被上层应用契约消费。
3. Application Contract 是上层语义契约，包含绑定对象、资源、视图、模板、文档、诊断和失效策略。
4. IndexedDB 是可重建缓存，不是用户源数据。
5. Core / IndexStore 不做隐藏的语义查询结果缓存；上层契约如需缓存，必须显式声明、可诊断、可失效。
6. 热力图、时间轴、display/openable、Chart shell 等属于 UICore 基础设施。
7. View 只负责渲染契约输出，尽量不藏业务语义。
8. 模板只能插入 Markdown 或 view block，不能直接写 IndexedDB。
9. 中文 Goal 文档必须保持 UTF-8 可读，禁止 unsafe 批量改写导致 mojibake。

## 执行流程

开始一个 Goal 前：

1. 阅读 `docs/goals/v1.0-master.md`。
2. 阅读目标 Goal 文件。
3. 检查前置依赖、版本线和非目标项。
4. 查看当前 `git status --short`，不要覆盖无关 dirty changes。

执行 Goal 时：

1. 按 Goal 文件 Step 顺序执行。
2. 代码变更后至少运行 `npm run typecheck` 和 `npm test`。
3. 需要发布/验收时运行 `npm run release:prepare`，同步到验收库，并跑 export/parity/UI audit。
4. 更新对应 Goal checklist 和 completion audit。
5. 文档清理不主动提升运行时版本；功能变更才按版本策略更新。

## 当前执行顺序

```text
1. 保护版本线：确认当前是 1.3.0-beta.8，v1.0 final 仍待签发。
2. 当前运行时只暴露 atom 命名入口，不再规划 LifeOS 兼容命名矩阵。
3. M15.11 beta readiness audit 已完成，继续按 beta 线做 Obsidian 手工验收和缺口治理。
4. M16.1 文档事实收口已完成；M16.2 parser/type safety baseline 已完成到 `1.2.0-alpha.1`。
5. M16.3 UICore view spec 测试基线已补齐，且 `atom-script` 已移除低层 `viewKit` 注入。
6. M16.4 已把 `projectConfig@2`、`projectSummary@11` 与 `LifeOSUICore.renderCompassList()` 落地，项目标签智能识别修正为跳过身份标签且不把 `类型/type` 当项目业务标签。
7. M16.5 已补设置页移动端 CSS、bundle/performance/mobile audit，并确认 Chart.js chunk splitting 需独立 Obsidian 加载验证。
8. M16.6 beta readiness 已完成；M16.7 已完成财务分类排行 Core 渐进加载、支出/收入 Top 10 双栏、对比上期和钱包现金流预测默认值修正；M16.8 已完成财务分析页信息架构重组；M16.9 已完成右下角索引状态栏入口；M16.10 已完成 dirty 状态通知修复和状态栏符号化；M16.11 已完成状态广播合并、设置页响应式契约卡片、插入/新建快捷指令表现层和可见旧命名收敛；M16.12 已完成设置实时状态订阅和 Recipe runtime adapter 边界。
9. M17 已交付 Prism tag/link facet、Builder、只读 script facade、app-owned presets、Builder 条件透明化、用户 Prism 预设、条件逻辑、排序、来源显隐、single-series heatmap、period/day 来源联动，以及插入/新建共享 Workflow Shell。
10. `1.3.0-beta.4` 规划范围已合入 `1.3.0-beta.5` 同批验证，未单独签出；共享 Workflow Shell 完整抽象进入 `1.3.0-beta.6`；Builder 内部滚动稳定性修复进入 `1.3.0-beta.7`；runtime projection maintenance shutdown guard 进入 `1.3.0-beta.8`。后续用户可见 runtime、UI、script API 或 app contract 修补继续递增。
11. 任何 v1.0 final 操作必须先获得明确人工授权。
```

## 已完成状态摘要

- Goal 0-7 已完成到 alpha.82。
- M3.7 / M3.1 / M3.2 回归确认 / M2.3 / M3.8 / M4 / M5.1 / M5.2 已完成。
- M5.3 状态是 rc.1 ready，final v1.0 pending signoff。
- M6.1 已实现为 `1.1.0-alpha.1`，证据见 `reports/m6.1-contract-system-alpha1-completion-audit-2026-05-15.md`。
- M6.2 为契约系统 alpha 稳定化。
- M13 进入 Obsidian 手工验收收口阶段。
- M14.1/M14.2 已进入实现后验收阶段，M14.3 是下一步 UI Goal。

## 使用方式

在对话开始时发送：

```text
执行 Goal M6.2
```

或指定其他 Goal，例如：

```text
执行 Goal M5.3 final signoff audit
```

当任务涉及 final `v1.0.0`，必须先确认是否有明确人工授权。

## 2026-05-14 M3.2 execution note

M3.2 包含 wallet credit / loan / available-credit parity。普通信用卡消费影响 current balance；只有 `#贷款`、`REPAY/还款`、`MULTI` 进入 liabilities 和 repayment plans；`availableCredit` 遵循 `creditLimit + currentBalance`。
