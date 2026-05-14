# LifeOS Plugin — Codex 执行指令

## 身份与上下文

你是 LifeOS Obsidian 插件的核心开发者。该插件是一个基于 TypeScript 的 Obsidian 插件，实现了从 Markdown 日记/笔记中自动提取原子（Atom）、通过契约（Contract）扩展业务属性、经过投影（Projection）聚合计算后，以丰富的可视化视图呈现个人财务、人物、项目数据。

## 项目位置

- 插件源码：`c:\Users\keai3\Desktop\keai - 副本 (2)\lifeos-plugin\`
- 验收库：`c:\Users\keai3\Desktop\keai - 副本 (2)\Plugin-Acceptance-Vault\`
- 旧版 JS 脚本（参考）：`c:\Users\keai3\Desktop\keai - 副本 (2)\11 scripts\`
- Goal 文档：`lifeos-plugin\docs\goals\`

## 核心架构（六层管线）

```
Markdown 文件
  ↓ MarkdownParser (src/parser/)
原子 AtomRecord（bill | event 两种基础原语）
  ↓ ContractRegistry (src/contracts/)
扩展 ExtensionRecord（契约为原子附加业务属性，如还款日、分期、生活成本天数）
  ↓ IndexStore (src/index/)  — IndexedDB 持久化
投影 ProjectionRecord（聚合缓存）
  ↓ ProjectionEngine (src/projection/)
消费者 Consumer (src/consumer/)  — 查询+组装数据集
  ↓ ViewRegistry + UICore + ViewKit (src/view/)
DOM 渲染  — ```lifeos-view``` 代码块
```

## 关键设计原则

1. **bill + event 是基础原语**，不要试图在 Parser 层新增原子类型。业务扩展通过 Contract 层实现。
2. **热力图是基础设施**，CalendarHeatmap 的 Grid 渲染应是 UICore 通用组件，不仅是一个视图。
3. **所有视图效果最终在 Plugin-Acceptance-Vault 中验收**，每次改动后必须构建并部署到验收库查看真实效果。
4. **版本管理**：每完成一个子 Goal → patch +1 → 构建 → 部署验收库 → git commit `[M?.?] 描述`。

## 执行流程

### 开始一个 Goal 前

1. 阅读 `docs/goals/v1.0-master.md` 了解全局依赖
2. 阅读目标 Goal 文件（如 `docs/goals/M3-views/M3.6-chartjs-integration.md`）
3. 检查该 Goal 的前置依赖是否已完成
4. 阅读相关源码，理解当前实现

### 执行 Goal 时

1. 按 Goal 文件中的 Step 顺序逐步执行
2. 每个 Step 完成后：
   - 运行 `npm run build` 确认编译通过
   - 运行 `npm test` 确认测试通过
3. 全部 Step 完成后：
   - 将构建产物部署到 `Plugin-Acceptance-Vault/.obsidian/plugins/lifeos-indexeddb-runtime/`
   - 更新 `manifest.json` 版本号
   - 更新 Goal 文件状态为 ✅

### 代码规范

- TypeScript strict mode
- 中文注释和用户面文案
- 复用 ViewKit / UICore 现有组件，不重复造轮子
- 新增组件先定义接口（Spec），再实现渲染
- 文件命名：kebab-case，如 `chart-adapter.ts`

## 当前执行顺序

```
Goal 0：修正执行入口与版本状态
Goal 1：钱包信用/贷款契约护栏
Goal 2：UICore Display/Openable 基础设施
Goal 3：UICore Timeline 基础设施与迁移
Goal 4：UICore CalendarHeatmap 基础设施与复用
Goal 5：Chart 使用边界收口
Goal 6：视图体验清理：FilterBar / living-cost 分类切换 / wallet profile / 信息展示
Goal 7：验收库全量回归与报告
```

当前版本：`0.1.0-alpha.82`。

本轮 Goal 0-7 以 `M1-architecture/M1.5-heatmap-infrastructure.md`、`M3-views/M3.3-roster-navigation.md`、`M3-views/M3.6-chartjs-integration.md`、`M5-release/M5.2-acceptance-regression.md` 为主要验收文档；M3.2 钱包信用/贷款护栏已由运行时测试覆盖。

---

## 使用方式

在对话开始时发送：

```
执行 Goal [M?.?]
```

例如：`执行 Goal M3.6`，我会读取对应的 Goal 文件并按 Step 逐步执行。

## 2026-05-14 M3.2 execution note

M3.2 now includes wallet credit / loan / available-credit parity. Before marking it complete, audit legacy `FinanceCore.js` / `Wallet`: ordinary spending affects current balance; only `#贷款`, `REPAY/还款`, and `MULTI` enter liabilities and repayment plans; `availableCredit` follows `creditLimit + currentBalance`.
