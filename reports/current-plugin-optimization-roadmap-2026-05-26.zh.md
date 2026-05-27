# 当前插件优化报告与路线图（atom 1.3.0-beta.10）

日期：2026-05-26
对象：`lifeos-plugin` / Obsidian 插件 `atom`
版本状态：`1.3.0-beta.10`
配套报告：`reports/current-plugin-comprehensive-assessment-2026-05-26.zh.md`

## 1. 报告定位

这份报告不是重新描述插件现状，而是在当前综合评估基础上回答一个更实际的问题：

> 接下来要怎样优化，才能把 `atom` 从“可安装 beta”推进到“可交付 final candidate”，再推进到“可长期演进的平台型插件”？

因此本文重点是：

- 优化原则
- 优先级判断
- 分阶段路线图
- 每阶段交付物
- 验收标准
- 风险控制
- 模块拆解顺序
- 性能、UI、扩展性、文档和发布纪律的治理方案

## 2. 当前总体判断

当前插件已经具备较完整的平台型插件形态：

- Markdown 作为事实源
- IndexedDB 作为可重建缓存
- Parser、Contract、Projection、Consumer、View 分层成立
- 内置 app packages 已经形成产品集合
- Prism 提供无代码观察层
- Template Workflow 支撑写入入口
- UI smoke、perf budget、bundle audit、release audit、parity check 已经形成验证链路

但当前还没有到 final/stable，主要原因不是功能不足，而是工程纪律、证据闭环和长期维护性还差几步：

- 核心版本常量和发布版本不一致
- changelog 缺少当前 beta 记录
- 当前 beta 的部分证据没有正式落盘
- 大库真实性能证据不足
- UI 和诊断模块仍有复杂度热点
- 扩展 API 中 experimental 区域还需要晋级规则
- 外部 app package 生态尚未通过多案例验证

一句话优化目标：

> 先修发布可信度，再补真实验收证据，然后拆热点，最后推进 API 稳定化和生态样例。

## 3. 优化总原则

### 3.1 不推倒重来

当前架构方向是成立的，主链路也有测试保护。后续优化不应该做大范围重构，而应该采用“小切片、强验收”的方式推进。

每次改动应满足：

- 只改一个明确边界
- 有对应测试或 smoke 保护
- 不改变 Markdown 事实源理念
- 不破坏 app package 和 contract 的职责分离
- 不把业务语义下沉到 Core

### 3.2 先可信，再漂亮

当前最优先的问题是发布可信度，而不是 UI 微调或抽象升级。版本、changelog、证据索引、安装验收这些事情看起来不如新功能显眼，但它们决定 beta 是否能进入 final candidate。

### 3.3 Core 保持窄，App 保持有主权

Core 的职责应继续保持为：

- source/index/runtime protocol
- contract application
- projection lifecycle
- readonly API
- diagnostics foundation

App 的职责应继续保持为：

- 业务解释
- 模板
- 视图
- 资源
- actions
- prism presets
- domain diagnostics

不能因为某个内置 app 很重要，就把它的语义塞进 Core。

### 3.4 UI 拆分按行为，不按文件大小

大文件不一定要立刻拆。应该优先拆那些“状态变化边界清楚、测试可表达、复用价值高”的部分。例如 Prism Builder 的 filter editor、visual editor、preview renderer，比单纯按行数切文件更稳。

### 3.5 性能用场景验收，不只用函数耗时

现有 performance budget 很有价值，但下一阶段需要增加真实用户场景：

- 首次安装后 rebuild
- 日常编辑一个文件后的刷新
- 打开仪表盘
- Prism 查询和切换 visual
- 移动端打开重视图
- 大量 tag/link 的 facet 聚合

## 4. 路线图总览

建议分为 5 个阶段推进：

| 阶段 | 目标 | 建议版本 | 时间投入 | 结果 |
| --- | --- | --- | --- | --- |
| Phase 0 | 发布可信度修复 | `1.3.0-beta.11` | 0.5 到 1 天 | 当前 beta 证据闭环，不再有版本断点 |
| Phase 1 | 真实安装和大库验收 | `1.3.0-rc.0` 前 | 1 到 2 天 | 证明插件能在真实 Obsidian 和大 vault 中稳定运行 |
| Phase 2 | UI 与复杂模块降风险 | `1.3.0-rc.0` 到 `rc.1` | 2 到 4 天 | 降低 Prism、Workflow、Diagnostics、UICore 回归风险 |
| Phase 3 | 扩展 API 与 app package 稳定化 | `1.3.0-rc.1` 到 `final` | 2 到 3 天 | 对外可说明哪些 API 稳定，哪些仍 experimental |
| Phase 4 | 生态与长期维护 | `1.3.x` | 持续 | 建立 app package 样例、迁移策略、长期质量门禁 |

优先顺序：

1. Phase 0 必须先做。
2. Phase 1 决定能否进入 RC。
3. Phase 2 决定 RC 是否能稳定迭代。
4. Phase 3 决定 final 对外承诺边界。
5. Phase 4 是平台化长期价值。

## 5. Phase 0：发布可信度修复

### 5.1 目标

消除当前版本证据中的不一致，让 `1.3.0-beta.10` 或后续 `beta.11` 的状态可以被一眼验证。

### 5.2 必做项

| 任务 | 文件 / 模块 | 优先级 | 验收标准 |
| --- | --- | --- | --- |
| 修正核心版本常量 | `src/core/version.ts` | P0 | `PLUGIN_VERSION` 与 `package.json`、`manifest.json` 一致 |
| 补 changelog | `CHANGELOG.md` | P0 | 存在 `1.3.0-beta.9` 和 `1.3.0-beta.10` 条目 |
| 扩展 release audit | `scripts/audit-release-package.mjs` 或同类脚本 | P0 | 审计能检查 core version 与 changelog |
| 归档 beta.10 parity | `reports/` | P0 | 当前版本 parity 报告落盘，current evidence index 指向 beta.10 |
| 更新 current evidence index | `reports/current-line-evidence-index-2026-05-26.zh.md` | P0 | 入口报告不再引用过期 beta.9 证据作为当前主证据 |

### 5.3 建议执行顺序

1. 改 `src/core/version.ts`
2. 补 `CHANGELOG.md`
3. 修改 release audit，使它失败于版本断点
4. 复跑：
   - `npm run typecheck`
   - `npm test`
   - `npm run audit:release-package`
   - `npm run audit:bundle-budget`
5. 生成 beta.10/beta.11 parity 报告
6. 更新 current evidence index

### 5.4 出口条件

Phase 0 完成后应满足：

- 任意开发者只看 package、manifest、core version、changelog、evidence index，都能确认当前版本一致
- release audit 能自动阻止类似断点再次发生
- 没有“当前版本报告引用旧版本主证据”的情况

### 5.5 不建议在 Phase 0 做的事

- 不要大规模重构 UI
- 不要新增复杂 app
- 不要调整 contract 语义
- 不要改 Parser 语法

Phase 0 的价值是让发布链路可信，不是改变功能。

## 6. Phase 1：真实安装与大库验收

### 6.1 目标

从“合成测试通过”推进到“真实 Obsidian 环境可用、大 vault 有基本证据”。

### 6.2 真实安装验收清单

建议建立 `reports/install-acceptance-1.3.0-rc.0.zh.md`，包含：

| 项 | 验收动作 | 期望结果 |
| --- | --- | --- |
| 安装 | 从 zip 安装到测试 vault | 插件能被 Obsidian 识别并启用 |
| 启动 | 打开 Obsidian 并启用插件 | 无启动异常，status 正常 |
| Rebuild | 执行 rebuild index | 完成并给出合理 diagnostics |
| 基础视图 | 打开 wallet/person/project/task/activity 等视图 | 无空白、无明显异常 |
| Prism Builder | 创建或编辑一个 Prism spec | 预览正常，滚动状态保留 |
| Template Workflow | 插入一个模板或执行 app action | 选择和 work pane 正常 |
| Settings | 打开设置页 | 移动端/窄屏结构可用 |
| App Graph | 搜索和检查 app package | inspector 正常 |
| Diagnostics | 查看 runtime/release/index 状态 | 当前版本和证据展示正确 |
| 禁用重启 | 禁用再启用插件 | 不产生不可恢复状态 |

### 6.3 大库 benchmark

建议增加三档 fixture：

| 档位 | Markdown 文件数 | 用途 |
| --- | ---: | --- |
| small | 1,000 | 低门槛回归基准 |
| medium | 5,000 | 常见重度 vault |
| large | 20,000 | 压力上限和趋势判断 |

每档应包含：

- 普通笔记
- 带 frontmatter 的对象文件
- bill atom
- event atom
- tag 密集文件
- link 密集文件
- app package 相关模板/视图样例
- finance/person/project/task 数据混合

### 6.4 性能指标建议

| 指标 | small 目标 | medium 目标 | large 目标 |
| --- | ---: | ---: | ---: |
| 冷启动初始化 | < 1.5s | < 4s | < 10s |
| 首次 full rebuild | < 3s | < 12s | < 45s |
| 单文件修改刷新 | < 150ms | < 250ms | < 500ms |
| Prism 常见聚合 | < 200ms | < 500ms | < 1.5s |
| 打开主 dashboard | < 500ms | < 1s | < 2.5s |
| memory fallback 基础可用 | 可用 | 可用 | 允许降级提示 |

这些数字可以在首次 benchmark 后调整，但需要先有目标，才知道性能是否退化。

### 6.5 出口条件

Phase 1 完成后：

- 有一份真实 Obsidian 安装验收报告
- 有 small/medium/large 三档 benchmark 报告
- 当前性能预算不只覆盖函数级合成数据，也覆盖端到端场景
- 能判断是否进入 `1.3.0-rc.0`

## 7. Phase 2：UI 与复杂模块降风险

### 7.1 目标

减少当前最大的维护热点，提高 UI 修改的可预测性。

重点不是“让文件变短”，而是让状态和职责变清楚。

### 7.2 Prism Builder 拆分路线

当前风险：

- 文件约 870 行
- 包含 spec state、filter/condition、visual config、preview、evidence、scroll restore、mobile pane 等多类逻辑
- 交互回归风险高

建议拆分：

| 子模块 | 职责 | 验收 |
| --- | --- | --- |
| `prism-builder-state.ts` | spec draft、selection、dirty 状态 reducer | unit test 覆盖 state transition |
| `prism-filter-editor.ts` | filters/conditions UI | Builder smoke 不退化 |
| `prism-visual-editor.ts` | visual/groupBy/metric 配置 | groupBy rerender smoke 通过 |
| `prism-preview-panel.ts` | preview/evidence rendering | preview fixture 可测试 |
| `prism-pane-state.ts` | desktop/mobile pane 和 scroll restore | scroll preservation smoke 通过 |

执行顺序：

1. 先抽纯 state reducer
2. 再抽 preview panel
3. 再抽 filter/visual editor
4. 最后抽 pane/scroll controller

原因：state 和 preview 更容易单测，pane/scroll 对 DOM 依赖更强，应最后处理。

### 7.3 Template Workflow 拆分路线

当前状态较 Prism Builder 稳，但仍建议继续整理：

| 子模块 | 职责 |
| --- | --- |
| workflow state | 当前 app/action/template/prism 选择 |
| workflow selection pane | 左侧/移动端选择区 |
| workflow work pane | 右侧工作区 |
| workflow scroll memory | content/selection/work scroll 保留 |
| workflow action renderer | app action/template/prism entry 渲染 |

验收：

- Workflow desktop layout smoke 通过
- Workflow mobile pane smoke 通过
- Workflow scroll preservation smoke 通过

### 7.4 Diagnostics 拆分路线

`diagnostics.ts` 当前是最大文件，建议优先拆：

| 子模块 | 职责 |
| --- | --- |
| diagnostics-data.ts | 收集 runtime/store/projection/release 数据 |
| diagnostics-summary.ts | 顶部状态摘要 |
| diagnostics-index-panel.ts | index/parser/source 状态 |
| diagnostics-projection-panel.ts | projection 状态 |
| diagnostics-release-panel.ts | package/version/evidence |
| diagnostics-ui-panel.ts | smoke/perf/bundle 状态 |
| diagnostics-actions.ts | rebuild/export/open report 等动作 |

拆分收益：

- 减少 UI 与数据采集混合
- 让 release evidence 的展示更容易维护
- 让未来增加健康检查项更安全

### 7.5 UICore / ViewKit 拆分路线

UICore 已经拆出 calendar/chart/list，但 facade 仍接近 1000 行。建议按稳定层级拆：

| 层 | 建议 |
| --- | --- |
| public facade | 保持兼容，避免 app view 大规模改动 |
| chart helpers | 继续由 chart adapter 管理 |
| list/rank/record | 保持 micro UI 模块化 |
| source open/export | 可拆成 utility module |
| filter bar/roster | 独立组件化 |
| legacy wrapper | 标记并逐步减少新调用 |

执行原则：

- 先不改 public API
- 先移动内部实现
- 每次移动后跑 UICore 相关测试和 UI smoke

### 7.6 CSS 治理

`styles.css` 仍在预算内，但已经是维护热点。建议短期不引入复杂构建链，先做规则治理：

- 所有新增 class 必须带所属前缀
- 禁止跨 app 随意覆盖
- ViewKit/UICore/App view/Plugin shell 各自维护命名空间
- 每个复杂视图的 responsive CSS 写在同一段落附近
- 新增 UI smoke 前先确认窄屏下无重叠

如果后续继续增长到 120 KiB 以上，再考虑拆分源 CSS 并构建合并。

## 8. Phase 3：扩展 API 与 app package 稳定化

### 8.1 目标

明确插件作为平台对外承诺什么，不承诺什么。

### 8.2 API 晋级规则

建议为 API 增加 promotion checklist：

| 状态 | 进入条件 |
| --- | --- |
| experimental | 内部可用，接口可能变 |
| beta | 至少 2 个内置 app 使用，测试覆盖主要路径 |
| stable | 至少 1 个外部 app package 示例使用，文档完整，迁移成本可控 |
| deprecated | 有替代方案，至少保留一个 minor 周期 |

### 8.3 当前 API 建议分类

| API 区域 | 建议状态 | 理由 |
| --- | --- | --- |
| readonly consumers | stable | 已广泛使用，风险较低 |
| readonly store query | stable | 对视图和脚本有基础价值 |
| app package metadata | stable | 外部扩展核心 |
| app actions metadata | stable | Template Workflow 已依赖 |
| projection registration | beta/experimental | 生命周期影响大 |
| contract registration | experimental | 语义和 reindex 风险较高 |
| view registration | beta | 可控但 UI 兼容需要更多证据 |
| admin rebuild/diagnostics | admin | 不应作为普通 app API |
| script context | trusted-local beta | 需继续强调非 sandbox |

### 8.4 App package schema 稳定化

建议为 app package schema 做三件事：

1. 写 `docs/app-package-schema-versioning.md`
2. 给 manifest 增加 schema version 的升级策略说明
3. 做两个外部样例：
   - minimal app
   - dashboard app
   - domain app，例如 habit 或 reading

每个样例都应包含：

- manifest
- templates
- one view
- one action
- one prism preset
- validation command
- screenshot or smoke fixture

### 8.5 外部执行策略

当前 external loader 不执行任意外部脚本，这个策略建议继续保持。

未来如果要开放执行型扩展，不应该直接复用当前 `atom-script`。应单独设计：

- 权限声明
- 用户确认
- 本地来源标记
- 能力白名单
- 审计日志
- 禁用开关
- 崩溃隔离

## 9. Phase 4：生态与长期维护

### 9.1 目标

让插件不只是一个当前版本可用的系统，而是一个可以持续添加 app、contract、projection、view 的平台。

### 9.2 长期质量门禁

建议每次 release 必跑：

- `npm run typecheck`
- `npm test`
- `npm run audit:bundle-budget`
- `npm run audit:release-package`
- `npm run audit:perf-budget`
- `npm run smoke:ui`
- `npm run export:app`
- `npm run parity:check`
- app package validation
- install acceptance checklist

建议每周或每个 RC 必跑：

- large vault benchmark
- Obsidian real install smoke
- mobile/narrow viewport smoke
- external app package sample validation

### 9.3 文档结构建议

建议将文档分为四层：

| 层 | 面向对象 | 内容 |
| --- | --- | --- |
| User docs | 普通用户 | 如何安装、如何写 atom、如何用 view/prism/template |
| App author docs | 应用作者 | app package、templates、actions、views、presets |
| Extension docs | 高级开发者 | contracts、projections、API stability |
| Maintainer docs | 维护者 | release、audit、performance、architecture decisions |

这样可以避免所有复杂度都暴露给普通用户。

### 9.4 版本节奏建议

| 版本 | 目标 |
| --- | --- |
| `1.3.0-beta.11` | 修复版本纪律和证据链 |
| `1.3.0-rc.0` | 完成真实安装和大库验收 |
| `1.3.0-rc.1` | 完成主要 UI/diagnostics 风险拆分 |
| `1.3.0` | API 承诺清晰，release evidence 完整 |
| `1.3.1+` | 生态样例、外部 app package 增强、性能优化 |

## 10. 按模块的具体优化建议

### 10.1 Core Runtime

当前状态：架构成立，但 `AtomRuntime` 仍是关键热点。

建议：

- 保持 `AtomRuntime` 作为 orchestrator，不继续塞业务逻辑
- 新增能力优先落到专门 controller/service
- 将 diagnostics 数据收集从 runtime UI 表达中分离
- 对 startup/rebuild/dirty flush 增加更明确的 trace event

验收：

- runtime 相关测试不减少
- dirty tracking 测试继续通过
- hot-swap 测试继续通过
- diagnostics 能展示更清楚的 lifecycle 状态

### 10.2 Parser

当前状态：功能完整，但 parser 是长期兼容风险点。

建议：

- base atom 语法继续保持严格
- 新语法必须带 parser version bump
- 新增 parser fixture 时同时写反例
- 对 list-tree metadata 和 frontmatter 解析保持清晰边界

不建议：

- 在 final 前新增大语法
- 将 app 业务语义写入 parser

### 10.3 Contract / Projection

当前状态：插件平台化能力的核心。

建议：

- 继续用 fingerprint 驱动 reindex
- contract parse/normalize 错误必须可诊断
- projection rebuild 继续按 namespace 和 dirty source 优化
- 对 projection registration 保持 beta/experimental，等外部样例验证后再 stable

验收：

- contract hot-swap 测试通过
- projection rebuild 性能预算通过
- app export parity 不退化

### 10.4 Consumers

当前状态：领域查询层有效，但 `consumer-utils.ts` 偏大。

建议：

- 将 batch helpers、domain mapping、format helpers 分离
- 保持 consumer API 面向 view 简单
- 不让 view 直接拼 index 细节

验收：

- wallet/person/project/task/finance/living-cost consumer 测试通过
- app view 输出不变
- parity 通过

### 10.5 Views / UICore / ViewKit

当前状态：产品能力强，维护复杂度高。

建议：

- Public facade 不急着变
- 内部实现逐步模块化
- 新复杂控件必须有 fixture 或 smoke
- Chart.js 继续只用于宏观图表，micro UI 继续用 DOM/CSS
- 移动端窄屏作为默认验收条件之一

验收：

- UI smoke 通过
- screenshot/audit fixture 无重叠
- bundle 和 CSS budget 不退化

### 10.6 Prism

当前状态：V1 成立，是插件最重要的可视化/观察能力之一。

建议：

- 固化 Prism spec 的 versioning
- Builder 与 executor 解耦继续加强
- app-owned presets 保持，不让 Core 决定业务 preset
- Builder 拆分时优先保护 scroll preservation

验收：

- Prism spec/executor tests 通过
- Builder smoke 通过
- app presets validation 通过

### 10.7 Template Workflow

当前状态：已经有 shell 和移动端 pane，近期修了滚动保留。

建议：

- 将 action/template/prism 三类 entry 的渲染策略明确分层
- workflow state 和 DOM rendering 分开
- template insertion 的 source/result diagnostics 更清楚

验收：

- desktop layout smoke 通过
- mobile pane smoke 通过
- scroll preservation smoke 通过

### 10.8 Diagnostics

当前状态：能力很强，但复杂度最高。

建议：

- 把 diagnostics 当成一组健康面板，而不是一个巨型 view
- release/version/evidence 成为独立面板
- index/projection/parser/runtime 各自有数据 collector
- 增加“当前阻塞 final 的事项”摘要

验收：

- 用户能在 diagnostics 里看到当前版本、zip、audit、smoke、known issues
- 维护者能从 diagnostics 快速定位 index/projection/app package 问题

## 11. 里程碑验收表

### Milestone A：可信 beta

目标版本：`1.3.0-beta.11`

必须满足：

- 版本常量一致
- changelog 完整
- release audit 能检查版本和 changelog
- current evidence index 指向当前版本
- typecheck/test/release/bundle/perf/UI smoke/parity 全通过

通过后判断：

- 可以继续 beta 安装试用
- 可以进入 RC 准备

### Milestone B：RC 候选

目标版本：`1.3.0-rc.0`

必须满足：

- 真实 Obsidian 安装验收通过
- small/medium/large benchmark 有报告
- 关键 UI 流程真实或浏览器 smoke 通过
- app package 示例至少 1 个通过 validation
- known issues 列表清楚，无 P0/P1 阻塞

通过后判断：

- 可以对外称 release candidate
- 可以冻结大功能，只修质量问题

### Milestone C：稳定版候选

目标版本：`1.3.0-rc.1`

必须满足：

- Prism Builder 至少完成 state/preview 拆分
- Diagnostics 完成 release/index/projection 面板拆分
- API stability matrix 发布
- docs 分层入口完成
- 大库 benchmark 没有明显退化

通过后判断：

- 可以进入 final smoke 周期

### Milestone D：Final

目标版本：`1.3.0`

必须满足：

- release evidence 完整
- install acceptance 完整
- API 稳定承诺清楚
- external app package 示例可用
- 文档入口清楚
- 无 P0/P1 已知问题
- final zip hash 归档

通过后判断：

- 可以标记 stable/final

## 12. 风险与应对

### 12.1 版本纪律风险

风险：版本号分散在 package、manifest、core、report、zip、changelog 中。
应对：release audit 必须成为唯一门禁，自动检查所有位置。

### 12.2 UI 回归风险

风险：复杂 modal 和视图状态多，容易修一个交互破坏另一个交互。
应对：每拆一个 UI 模块，先补或确认 smoke case，再移动代码。

### 12.3 性能错觉风险

风险：合成测试很快，但真实 vault 可能暴露 IndexedDB、DOM 或 tag/link 聚合瓶颈。
应对：引入大库 benchmark 和真实安装验收。

### 12.4 API 过早稳定风险

风险：过早承诺 experimental API 会锁死内部演进。
应对：公开 API stability matrix，只稳定 readonly 和 metadata-first 能力。

### 12.5 安全预期风险

风险：用户误以为 `atom-script` 是安全沙箱。
应对：所有文档和 UI 都使用 trusted-local 口径，不使用 sandbox 表述。

### 12.6 平台复杂度风险

风险：插件能力越来越多，普通用户难以理解。
应对：文档分层，默认 UI 面向任务，复杂概念放到 app author/maintainer docs。

## 13. 建议的工作拆分顺序

如果只有有限时间，建议按下面顺序做：

1. 修 `src/core/version.ts`
2. 补 `CHANGELOG.md`
3. 增强 release audit
4. 归档 beta.10/beta.11 parity
5. 更新 current evidence index
6. 做真实 Obsidian install acceptance
7. 建立 small/medium/large benchmark
8. 拆 Prism Builder state 和 preview
9. 拆 Diagnostics release/index/projection panels
10. 发布 API stability matrix
11. 增加外部 app package 示例
12. 准备 `1.3.0-rc.0`

## 14. 最小可执行计划

如果要用最短路径推进到 RC，建议只做这些：

### Day 1

- 修版本常量
- 补 changelog
- release audit 增加版本/changelog 检查
- 复跑完整验证
- 更新 evidence index

产出：`1.3.0-beta.11` 或 `beta.10+evidence fix`

### Day 2

- 做真实 Obsidian 安装验收
- 建立 1k/5k/20k benchmark fixture
- 生成 benchmark 报告
- 修发现的 P0/P1 问题

产出：RC readiness evidence

### Day 3 到 Day 4

- 拆 Prism Builder state/preview
- 拆 Diagnostics release/index/projection panels
- 扩展 UI smoke
- 更新 API stability matrix

产出：`1.3.0-rc.0`

这个路径不追求一次性解决所有长期问题，但能把当前插件从“强 beta”推进到“有依据的 RC”。

## 15. 推荐的最终路线

推荐路线如下：

```text
1.3.0-beta.10
  -> beta.11: version/changelog/evidence 修复
  -> rc.0: install acceptance + large vault benchmark
  -> rc.1: Prism/Diagnostics 风险拆分 + API stability matrix
  -> 1.3.0: final evidence + docs + external app sample
  -> 1.3.x: 生态样例、性能扩展、更多 app packages
```

判断标准：

- `beta.11` 解决可信度
- `rc.0` 解决真实可用性
- `rc.1` 解决维护风险
- `1.3.0` 解决对外承诺
- `1.3.x` 解决生态扩展

## 16. 结论

当前插件不缺方向，也不缺基础能力。真正需要的是把已经形成的工程体系再向前推进一层：

- 让发布版本完全可信
- 让证据链不依赖口头解释
- 让真实 Obsidian 和大 vault 验收成为门禁
- 让复杂 UI 模块逐步拆成可测的小单元
- 让扩展 API 的稳定边界被明确写出来
- 让 app package 生态有可复制样例

最重要的判断是：**现在不应该追求更多大功能，而应该优先把 beta 变成可信 RC。**

如果按本文路线执行，插件可以在较短周期内从当前 `1.3.0-beta.10` 推进到一个有证据支撑的 `1.3.0-rc.0`，再通过 UI 降风险和 API 稳定化进入 `1.3.0 final`。
