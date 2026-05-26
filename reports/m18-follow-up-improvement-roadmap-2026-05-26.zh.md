# M18 后续改进路线报告

日期：2026-05-26

基线：`1.3.0-beta.8`

前置报告：[M18 当前代码库全维度完成度评估报告](./m18-current-codebase-detailed-audit-2026-05-26.zh.md)

报告性质：后续改进路线，不包含代码实现。

## 1. 执行原则

后续改进应按“先补验证，再做重构，再补扩展契约和发布证据”的顺序推进。

原因：

- 当前主路径已经可用，问题不在于马上修一个阻塞 bug。
- 最大短板是 browser-level 交互防回归不足。
- UICore、Prism Builder、Workflow Shell、app graph、finance 等区域已经足够复杂，继续直接改代码会增加回归风险。
- M18.3 的 UICore 拆分应该建立在 M18.4 smoke guard 之后。

版本原则：

| 改进类型 | Runtime version | Parser version | Release package |
| --- | --- | --- | --- |
| 文档、报告、schema 草案、测试工具 | 不 bump | 不变 | 不需要 |
| 新增测试但不改 runtime 行为 | 不 bump | 不变 | 不需要 |
| 用户可见 UI/runtime 行为变化 | bump runtime | 视 parser 语义决定 | 需要 |
| Parser 输出、atom id、index schema 语义变化 | bump runtime + parser/index 评估 | 需要 bump | 需要 |

## 2. 路线总览

推荐分 5 个阶段推进：

| 阶段 | 优先级 | 目标 | 预期收益 | 是否应先做 |
| --- | --- | --- | --- | --- |
| R1 | P0 | Browser-level UI smoke suite | 把高风险 UI 交互纳入自动化防回归 | 是 |
| R2 | P1 | UICore source split | 降低最大 UI 文件集中度 | R1 后 |
| R3 | P1 | Extension API + external package schema | 降低第三方扩展维护风险 | R2 后或并行文档化 |
| R4 | P2 | Script trust model | 明确安全边界，避免误用 | R3 后 |
| R5 | P2 | Release evidence index | 降低后续审计成本 | 可随时做 |

不建议现在做：

- 不建议先大拆 `AtomRuntime`。
- 不建议先大拆整个 `src/view/uicore.ts`。
- 不建议在没有 browser smoke 前继续扩展 Prism Builder。
- 不建议把 script 扩展成更强能力，除非先完成 trust model。

## 3. R1 Browser-Level UI Smoke Suite

优先级：P0

目标：把当前最容易发生真实交互回归的 UI 流程变成可重复验证。

当前状态：

- screenshot audit 已通过，但主要证明“画面存在、矩阵完整”。
- Prism Builder 滚动跳顶 bug 已在 M17.4 修复。
- 但还缺一个能反复执行的 browser-level smoke suite，用来防止同类回归。

范围：

| Surface | 必测行为 |
| --- | --- |
| Prism Builder | 防回归验证：修改“聚合维度”后保留滚动位置；preview 更新；保存/插入按钮可用；mobile pane switch 不溢出。 |
| Workflow Shell | selection/work pane 切换；移动端单 pane；执行按钮可达；无横向溢出。 |
| App Graph | 搜索、节点点击、inspector 更新、graph host 不溢出。 |
| Settings | tabs 切换；health strip 更新；app graph host 在移动端不溢出。 |
| Finance tabs | tab 切换；长列表 progressive；移动端无横向溢出。 |

建议交付物：

- 新增一个可重复命令，例如 `npm run smoke:ui`。
- 新增 smoke fixture 或复用 `scripts/fixtures/prism-ui-evidence.html` 扩展。
- 新增 JSON/Markdown 报告输出到 workspace-level `../reports/`。
- 新增测试或脚本断言：
  - `scrollTop` 保持。
  - `scrollWidth <= innerWidth`。
  - 关键按钮存在且未 disabled。
  - pane/tab 切换后 active surface 正确。
  - preview/source markdown 随参数更新。

验收命令建议：

- `npm run typecheck`
- `npm test`
- `npm run smoke:ui`
- `npm run audit:ui-screenshots -- --strict`

版本策略：

- 如果只新增 smoke 脚本和 fixture，不改 runtime 行为：不 bump。
- 如果为了让 smoke 可测而改动 UI 行为：单独评估是否 bump runtime。

完成标准：

- Prism Builder 的 M17.4 scroll fix 被 smoke 覆盖为防回归项。
- Workflow Shell 和 Settings 至少有桌面/移动两个 viewport 的交互断言。
- 报告中能看到每个 surface 的 pass/fail 明细。

## 4. R2 UICore Source Split

优先级：P1

目标：降低 `src/view/uicore.ts` 的集中度，同时不破坏 public facade。

当前状态：

- M18.3 已完成 guardrails：
  - `docs/ui-css-ownership.md`
  - `npm run audit:bundle-budget`
  - `tests/bundle-budget.test.ts`
- `src/view/uicore.ts` 仍是最大文件，约 2,233 行。
- Source split 未完成。

执行策略：

- 一次只拆一个 cohesive primitive group。
- `LifeOSUICore` 继续作为 public facade。
- app/query/script/Prism 继续从 `src/view/uicore.ts` 导入，不改 public imports。
- 不在同一切片里改视觉、交互或业务行为。

建议第一拆分候选：

| 候选 | 推荐度 | 理由 |
| --- | --- | --- |
| Calendar heatmap helpers | 高 | 内聚度高，对外 facade 单一：`LifeOSUICore.renderCalendarHeatmap()`。 |
| Chart helpers | 中 | 逻辑集中，但与 `ChartAdapter`、fallback、legend 交互更多。 |
| Record/list helpers | 中 | 测试覆盖多，但被 app/query/script 高频使用，回归面更大。 |
| Roster/filter helpers | 中低 | 与 filter bar 和 source open 交织。 |

建议交付物：

- 新增内部模块，例如 `src/view/uicore-calendar.ts`。
- `src/view/uicore.ts` 只保留 public interface/type exports 与 facade method。
- 补充 targeted test，确保 public import path 不变。
- 更新 M18.3 goal 文档，从 “source-file split pending” 改成 “first source split complete”，但只在实际完成后更新。

验收命令建议：

- `npm run typecheck`
- `node --test --import tsx tests/uicore-view-specs.test.ts tests/prism-view.test.ts tests/script-runner.test.ts tests/query.test.ts`
- `npm test`
- `npm run audit:bundle-budget`
- `npm run audit:ui-screenshots -- --strict`

版本策略：

- 纯内部拆分、行为不变：不 bump runtime。
- 如果拆分过程中改变用户可见 UI 行为：bump runtime。

完成标准：

- `src/view/uicore.ts` 行数明显下降。
- Public imports 不变。
- app/query/script/Prism 渲染测试全绿。
- Browser smoke 和 screenshot audit 均通过。

## 5. R3 Extension API 与 External Package Schema

优先级：P1

目标：让第三方 app package 和 extension API 有可维护契约。

当前状态：

- External loader 已经有本地校验和测试。
- App package manifest 能加载 docs、actions、scripts declarations、Prism presets。
- 但没有正式 JSON Schema artifact。
- Extension API 没有 stable/experimental/readonly/admin 分级。

建议交付物：

- 新增 `docs/extension-api.md` 或类似文档。
- 新增 external app package JSON Schema，例如 `schemas/atom-app-package.schema.json`。
- 新增 schema validation test，确保示例 manifest 可通过，非法 manifest 会失败。
- 标注 API capability：
  - stable readonly query APIs
  - stable app package metadata APIs
  - experimental registration APIs
  - admin/rebuild APIs

验收命令建议：

- `npm run typecheck`
- `node --test --import tsx tests/external-app-loader.test.ts tests/app-packages.test.ts tests/application-contracts.test.ts`
- `npm test`

版本策略：

- 文档/schema artifact/test-only：不 bump runtime。
- 如果改变 loader 行为或 manifest 兼容性：评估 runtime bump。

完成标准：

- 外部 package author 不需要读源码也能知道 manifest 字段。
- API 稳定性和危险能力有明确标签。
- JSON Schema 与现有 loader 规则不矛盾。

## 6. R4 Script Security And Trust Model

优先级：P2

目标：明确 `atom-script` 是 trusted-local convenience，不是 hard sandbox。

当前状态：

- `atom-script` 有 precheck、timeout、长度限制。
- 阻断 import/require/eval/Function/fetch/XMLHttpRequest/sendBeacon。
- 不暴露 raw Obsidian app 或 low-level ViewKit。
- 但文档表达还不够强，blocked capability tests 可以更系统。

建议交付物：

- 新增或更新 script 安全文档。
- 明确写出：
  - 这是 trusted-local scripting。
  - Regex precheck 不是强沙盒。
  - 不承诺抵抗恶意代码。
  - 不开放网络、文件写、插件访问。
- 增加 blocked capability tests：
  - `import(...)`
  - `require(...)`
  - `eval(...)`
  - `Function(...)`
  - `fetch(...)`
  - `XMLHttpRequest`
  - `navigator.sendBeacon(...)`
  - raw `app` access

验收命令建议：

- `node --test --import tsx tests/script-runner.test.ts`
- `npm test`

版本策略：

- 文档/test-only：不 bump runtime。
- 如果改变 script runner 行为：评估 runtime bump。

完成标准：

- 用户不会误解为安全沙盒。
- blocked capability 测试覆盖清单完整。
- 未来新增 script capability 必须先过 capability review。

## 7. R5 Release And Evidence Hygiene

优先级：P2

目标：让后续审计者能快速确认当前线状态，不需要翻多个历史目录。

当前状态：

- release/export/parity/screenshot/bundle budget 工具齐全。
- 证据分散在：
  - repo `reports/`
  - workspace-level `../reports/`
  - `docs/goals/**`
  - `dist/`
  - acceptance vault
- 历史 artifact 容易和当前 release line 混淆。

建议交付物：

- 新增 `reports/current-line-evidence-index.md` 或 `docs/release/current-line-evidence.md`。
- 记录当前 active line：
  - current runtime version
  - parser/index versions
  - latest release zip
  - latest parity report
  - latest screenshot audit
  - latest bundle budget
  - acceptance vault hash status
- 标注 historical artifacts：
  - legacy runtime artifacts
  - older alpha/beta evidence

验收命令建议：

- `npm run audit:bundle-budget`
- `npm run export:app`
- `npm run parity:check`
- `npm run audit:ui-screenshots -- --strict`

版本策略：

- 文档-only：不 bump runtime。
- 若同步 dist/vault 或发布 artifact：按 release 规则处理。

完成标准：

- 后续审计者打开一个文件就能知道当前证据在哪里。
- historical artifact 不再被误认为当前 release candidate。

## 8. 不建议立即做的事

| 不建议事项 | 原因 |
| --- | --- |
| 立即大拆 `src/view/uicore.ts` | 真实交互防回归不足，容易把 UI 行为问题带入拆分。 |
| 立即大拆 `AtomRuntime` | 当前 runtime 没有单一大 bug 指向全面拆解，广泛移动会增加生命周期风险。 |
| 继续扩展 Prism Builder 功能 | Builder 已是 dense modal，应先补 smoke 防回归。 |
| 增加 script 网络/文件/插件能力 | trust model 尚未文档化，安全能力模型不足。 |
| 把 `1.3.0-beta.8` 当 final | `v1.0.0` final 仍需要独立人工签发，不应从 beta 线推断。 |

## 9. 建议排期

短期，1-2 个切片：

1. R1 Prism Builder + Workflow Shell smoke。
2. R1 Settings + app graph + finance smoke。

中期，2-4 个切片：

3. R2 calendar heatmap UICore split。
4. R2 chart/list 后续拆分评估。
5. R5 current-line evidence index。

后续：

6. R3 external package JSON Schema。
7. R3 Extension API stability docs。
8. R4 script trust model and blocked capability tests。

## 10. 下一切片建议

建议下一步先开 R1 的最小切片：

名称：M18.4 Prism Builder And Workflow Shell Browser Smoke

范围：

- Prism Builder：
  - 打开 fixture。
  - 滚动到聚合与呈现区域。
  - 修改 `聚合维度`。
  - 断言配置 pane scrollTop 仍在原位置附近。
  - 断言 preview 和 footer actions 仍存在。
- Workflow Shell：
  - desktop selection/work pane 同屏。
  - mobile pane switch 正常。
  - 无横向溢出。

不包含：

- 不拆 UICore。
- 不改 Prism Builder 行为。
- 不改 CSS 视觉。
- 不 bump runtime。

验收：

- 新 smoke 命令通过。
- `npm test` 通过。
- `npm run audit:ui-screenshots -- --strict` 通过。
- 报告写入 `../reports/`。

## 11. 结论

后续改进的关键不是马上继续写功能，而是把当前高风险 UI 交互纳入自动化防回归。R1 完成后，再做 R2 UICore 拆分才更稳。

推荐执行顺序：

1. M18.4 browser smoke。
2. M18.3 UICore source split。
3. M18.7 evidence index。
4. M18.5 extension/schema。
5. M18.6 script trust。

这条路线能最大限度利用当前已经完成的 `1.3.0-beta.8` 基线，同时降低后续重构引入回归的概率。
