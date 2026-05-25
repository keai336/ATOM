# 📘 Atom 上层应用与契约自定义开发规范指南

本指南详细阐述了 **Atom 运行时系统** 的上层应用架构设计、契约开发规范，以及如何自定义原子、契约、应用并进行代码组织，是上层业务生态开发的权威参考。

---

## 🌟 1. 核心设计哲学与边界模型 (The Boundary Model)

Atom 系统采用 **“小核心，大生态”** 的物理隔离架构。Core 引擎只负责底层的 **高性能索引、数据解析、IndexedDB 存储与公共 UI 视图挂载**；所有的业务语义（例如账单、人物画像、项目进度）全部由上层的 **App Package (应用包)** 来进行自定义和解释。

共享原子事实与身份对象是全局基础设施，应用包作为消费层对其进行引用和封装：

```mermaid
flowchart TD
  Atom["⚙️ 共享原子事实 (Shared Atom) <br> [例如: bill, event]"]
  Object["👤 共享身份对象 (Shared Object) <br> [例如: wallet, person, project]"]
  
  subgraph AppPackage["📦 App Package (上层应用包)"]
    Contract["📜 契约 (Contract) <br> [属性定义、Markdown 语法、模板 specs]"]
    Resource["💾 资源投影 (Resource / Projection) <br> [数据加工、SQL/脚本逻辑]"]
    View["📊 视图看板 (View) <br> [atom-view 渲染、前端组件]"]
    Template["📝 插入模板 (Template) <br> [向导卡片、默认 YAML 插值]"]
  end

  Atom --> Contract
  Object --> Contract
  Contract --> Resource
  Resource --> View
  Template --> Atom
  Template --> Object
  Template --> View
```

---

## 🛠 2. 如何自定义原子事实 (Atom) 及其解析器

**原子事实 (Atom)** 是系统的最小事实单位，具有时序性和不可变性。很多开发者常误以为原子只是纯文本匹配，但实际上它拥有**极高的自定义解析与提取能力**。
在底层的 `src/parser/registries.ts` 中，`AtomTypeDefinition` 提供了两个极其核心的 **自定义解析与匹配方法**：

```typescript
export interface AtomTypeDefinition {
  type: string; // 原子的唯一标识 (如 "bill" 或 "book_reading")
  
  /**
   * 1. 🔍 自定义匹配方法：动态决定 Markdown 中的某一行文本是否能被解析为该原子
   */
  matches(text: string): boolean;
  
  /**
   * 2. ⚡ 自定义解析方法：传入该行纯文本，动态抽取出任意结构化的 key-value 属性，供 IndexedDB 索引及后续 Projection 消费
   */
  parseValue(text: string): Record<string, number | string | boolean | null>;
}
```

### 💡 核心示例：内置 `bill` (账单原子) 自定义解析器
在 `src/parser/registries.ts` 中，系统是这样为 `bill` 原子定义它的高灵活性匹配与提取机制的：
```typescript
registry.register({
  type: "bill",
  // matches(): 只要行内包含 BILL 关键字，或者带有金额数值（例如 100元、-50CNY），即判定为账单原子
  matches: (text) => /\bBILL\s*:/i.test(text) || /[+-]?\d+(?:\.\d+)?\s*(?:元|CNY|RMB)?/i.test(text),
  
  // parseValue(): 传入该行文本，用正则智能提取金额 amount 和特定账单关联日期 billDate
  parseValue: (text) => {
    const amountMatch = text.match(/([+-]?\d+(?:\.\d+)?)\s*(?:元|CNY|RMB)?/i);
    const billMatch = text.match(/\bBILL\s*:\s*([\d-]{8,10})/i);
    return {
      amount: amountMatch ? Number(amountMatch[1]) : null,
      billDate: billMatch?.[1] ?? null
    };
  }
});
```

### 🚀 实战：如何自定义您的第三方原子与解析逻辑
如果您希望增加一个 **“图书阅读打卡事实 (book_reading)”** 原子，用户在日记里写下：
`📖 读完《三体》第 142 页`
您可以像这样注册原子的匹配与结构化解析方法：
```typescript
const atom = plugin.getAPI();
const unregister = atom.registerAtomType({
  type: "book_reading",
  matches: (text) => text.trim().startsWith("📖") && text.includes("页"),
  parseValue: (text) => {
    const bookName = text.match(/《([^》]+)》/)?.[1] ?? "未知图书";
    const readPage = Number(text.match(/第\s*(\d+)\s*页/)?.[1] ?? 0);
    return { bookName, readPage };
  }
});

// 在外部插件卸载时调用 unregister()。
```
后续可通过只读 store 或 `atom-script` 的 `query.atoms({ where: { atomType: "book_reading" } })` 读取该结构化数据集。

---

## 📐 2.5 核心物理契约模板与向导合并规范 (v9 终极规范)

为防范上层应用与底层解析器行为失配，向导渲染与物理模板的格式必须严格遵守以下系统边界，坚决避免编写无前缀单行、或多数值子行等导致数据丢失的非法格式：

### 1. 财务账单向导格式 (`wallet.bill` / `living-cost.record`)
* **树形多行标准**：必须为带 `- ` 前缀的父子嵌套结构，单行不带 `- ` 将导致整个原子被过滤丢弃。
* **第二子项分号聚合**：原子的关联协议（如 `BILL:`、`LIFE:`、`SOURCE:`）**必须全部写在原子的第二个子行（配置子项）中**，并使用分号 `;` 合并。
  * **合规示例**：
    ```markdown
    - [[我的钱包]] 购买咖啡 #记账
      - -20
      - BILL:2026-05-20; SOURCE:[[交易凭证]]
    ```

### 2. 事件录入向导格式 (`activity.event`)
* **唯一数值子行**：底层事件解析器 `parseEventValue` 只会读取唯一的一个数值子项（如将专注时间和心情拆分到两个子项，第二个子项心情值将被彻底丢弃！）。
* **内联合并语法**：专注时间与心情值必须在一行内输出，其开发规范为：
  * 同时有专注与心情：`  - 专注, 心情` (例如 `  - 30, 5`)。
  * 仅有专注时间：`  - 专注` (例如 `  - 30`)。
  * 仅有心情值：采用 0 占位：`  - 0, 心情` (例如 `  - 0, 5`)。
  * **合规示例**：
    ```markdown
    - 21:00 会议复盘 [[项目A]] #工作
      - 45, 5
    ```

---

## 📜 3. 如何自定义契约 (Contract)

**契约 (Contract)** 是对 Markdown 文件的 YAML Frontmatter 及正文语法的约束声明。它定义了用户在向导中新建或插入内容时的 **属性 Schema** 以及 **正文模版**。

### 契约数据结构定义 (`LifeOSApplicationContractDefinition`)

```typescript
export interface LifeOSApplicationContractDefinition {
  id: string;
  label: string;
  version: string;
  namespace: string;
  description: string;
  bindings: ContractBindingSpec;
  resources: ContractResourceSpec;
  templates: ContractTemplateSpec[];
  views: ContractViewSpec[];
  docs: ContractDocsSpec;
  diagnostics?: ContractDiagnosticsSpec;
  invalidation?: ContractInvalidationSpec;
}
```

> [!IMPORTANT]
> **强对齐原则**：契约中 `fields` 定义的每一个字段，必须与底层 `Runtime` 中解析该属性的代码 **精确一一对应（名称、类型、必填性完全一致）**，否则系统诊断大盘将抛出契约不匹配警告。

---

## 📦 4. 如何定义与组织应用包 (App Package)

应用包是一个物理上的独立目录，通过声明式的 `manifest` 进行管理。

### 📂 推荐应用包目录组织规范
```text
your-app/                    # 应用根目录
  ├── manifest.json          # 应用清单，声明所有引用关系、视图、模板
  ├── contract.ts            # 导出契约定义 (LifeOSApplicationContractDefinition)
  ├── docs/                  # 文档目录
  │   ├── README.md          # 针对普通用户的应用使用指南
  │   ├── contract.md        # 针对开发者的契约及 YAML 字段消费说明
  │   └── relation.mmd       # 用 Mermaid 编写的应用内部关系图
  ├── views/                 # 渲染看板视图
  │   └── main.ts            # 看板组件逻辑，通过 atom-view 挂载
  └── templates/             # 预置的 Markdown 插入模板
      └── object-template.md # 预置新建页面时填充的 Markdown 模板文件
```

### 📄 清单文件规范 (`manifest.json`)
```json
{
  "id": "book-tracker",
  "title": "📚 图书阅读管理",
  "version": "1.0.0",
  "description": "提供图书身份卡片建档、每日阅读事实打卡与进度动态汇总看板。",
  "atomRefs": ["book_reading"],
  "objectRefs": ["book"],
  "contracts": ["book.object", "book.record"],
  "consumes": [
    {
      "atomRef": "book_reading",
      "objectRef": "book",
      "relation": "resourceOfObject",
      "description": "阅读打卡事实通过书名链接，聚合到对应的图书身份对象中。"
    }
  ],
  "resources": ["bookSummary"],
  "views": ["book-progress-view"],
  "templates": ["book.object:create", "book.record:insert"],
  "prismPresets": [
    {
      "schema": "prism-preset@1",
      "id": "book-tracker.reading-tags",
      "appId": "book-tracker",
      "label": "阅读标签排行",
      "description": "按阅读事实标签聚合。",
      "spec": {
        "schema": "prism@1",
        "source": { "kind": "atoms", "atomType": "book_reading" },
        "transform": { "kind": "group", "groupBy": "tag" },
        "measure": { "kind": "count" },
        "visual": { "kind": "rank", "title": "阅读标签排行" }
      }
    }
  ],
  "docs": ["README.md", "contract.md"],
  "relationGraph": "relation.mmd"
}
```

`prismPresets` 是可选、版本化的只读观察入口。应用包拥有其中的业务默认值；Core 仅执行 `PrismSpecV1`。为让普通插入流程可发现预设，应用还应注册一个输出端点为 `preset:<id>` 的 app-owned view action。

---

## 🗂 5. 应用集 (App Suites) 的高级组织规范

应用集是 App Package 的组织层，不是把子应用契约吞进去的大契约。一个应用集可以维护入口视图、关系图、说明文档和外部包范式，同时引用多个子应用的公共资源。

`finance-suite` 是当前内置范例：
*   **套件拥有**：`financeSuiteIndex`、`finance-suite.view`、`finance-suite.overview`、套件说明文档、关系图。
*   **子应用拥有**：`walletSummary`、`financeDailySummary`、`financeCategorySummary`、`livingCostSummary`。
*   **子应用维护**：钱包、财务分析、账单热力图、生活成本的脚本、模板和契约说明。

外部应用集推荐目录：
```text
finance-suite/
  manifest.json
  contract.ts
  scripts/register.ts
  docs/
    README.md
    contract.md
    relation.mmd
  views/
    main.ts
    README.md
  templates/
    index.ts
    README.md
  resources/
    README.md
```

---

## 📝 6. 应用文档编写规范 (Documentation Rules)

为了保证用户体验，每个应用必须在其 `docs/` 下维护规范的文档：
*   **边界说明**：必须说明应用消费了哪些共享原子、身份对象、扩展和外部资源。
*   **最小写作范例**：给出 Markdown 文档的 YAML Frontmatter 示例以及插入的 `atom-view` 视图语法块。
*   **模板文档**：必须说明模板 ID、生成内容以及支持的字段参数。
*   **视图文档**：必须说明 `type`、参数、展示内容及数据计算来源。
*   **资源文档**：说明资源字段、构建来源（Projections 表名）和是否可重建。
*   **契约文档**：说明查询边界（例如 `linkedToSelf`、`extensionOfAtom` 或自定义过滤）。

---

## 📚 7. 实战演练：快速开发一个“图书打卡”App

### 1. 契约定义：`src/apps/book/contract.ts`
```typescript
import type { LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";

export const bookContract: LifeOSApplicationContractDefinition = {
  id: "book.object",
  label: "图书对象",
  version: "book@1",
  namespace: "book",
  description: "图书页面、阅读事实与进度视图的应用契约。",
  bindings: {
    atoms: [{ type: "book_reading", atomRef: "book_reading", description: "阅读事实。" }],
    objects: [{ objectType: "book", objectRef: "book", supertags: ["图书"], description: "图书对象。" }]
  },
  resources: {},
  templates: [
    {
      id: "create",
      label: "创建新书",
      description: "在 Vault 中为一本新书建立身份卡片，支持进度跟踪与分类。",
      kind: "object",
      target: "new-note",
      fields: [
        { name: "title", label: "书名", type: "string", required: true, default: "新书" },
        { name: "supertag", label: "系统标签", type: "string", required: true, default: "图书" },
        { name: "author", label: "作者", type: "string", required: false, default: "" },
        { name: "category", label: "分类", type: "select", required: true, default: "虚构", options: ["虚构", "非虚构", "技术", "商业", "传记", "其他"] },
        { name: "totalPages", label: "总页数", type: "number", required: true, default: 300 },
        { name: "status", label: "阅读状态", type: "select", required: true, default: "想读", options: ["想读", "在读", "已读", "搁置"] }
      ],
      render: (params) => `---\ntags: [图书]\nstatus: ${String(params.status ?? "想读")}\n---\n`
    }
  ],
  views: [],
  docs: {
    summary: "图书对象示例。",
    mentalModel: "阅读事实关联到图书对象后形成进度视图。",
    syntax: "使用 app-owned template 写入 Markdown。",
    fields: [],
    semantics: [],
    examples: [],
    pitfalls: []
  }
};
```

### 2. 插入的 Markdown 模板文件：`src/apps/book/templates/object-template.md`
```markdown
---
tags: [图书]
status: {{status}}
author: "{{author}}"
category: {{category}}
totalPages: {{totalPages}}
---

# 📚 《{{title}}》

## 📖 图书简介
*   **作者**: [[{{author}}]]
*   **分类**: #图书/{{category}}
*   **总页数**: {{totalPages}} 页

---

## 🧭 阅读进度与打卡记录
> [!NOTE] 消费点说明
> *   **阅读状态** (`status`): 用于驱动图书大盘的看板分区（想读/在读/已读）。
> *   **总页数** (`totalPages`): 结合每日阅读打卡原子的 `readPages`，在侧边栏渲染出精准的环形进度条和预计读完时间。

### 📈 动态汇总
```atom-view
type: book-progress-view
bookName: "{{title}}"
```
```

---

## ⚖️ 8. 校验与验证指标

为保证 Core 引擎与业务生态的健壮性，自定义 App 提交前必须通过以下校验：

*   **静态类型校验**：运行 `npm run typecheck` 保证 TypeScript 编译 **100% 零错误**。
*   **单元测试回归**：运行 `npm test` 保证全量 72+ 单元测试 **100% 绿色全通**。
*   **诊断面板验证**：装载应用后，进入系统 `📊 诊断中心`，确认无任何契约对齐警告。

---

## 💎 当前系统内置的应用包 (Built-in Apps)

*   `wallet`: 钱包对象、钱包账单契约、余额/贷款/账单视图。
*   `finance`: 财务汇总、参数化活动热力图和支出标签 Prism 预设。
*   `living-cost`: `LIFE` 账单扩展和生活成本摊销。
*   `person`: 人物对象、人物画像和人物罗盘。
*   `project`: 项目对象、项目画像、项目罗盘和当前项目活动标签 Prism 预设。
*   `task`: 任务对象、任务画像和任务罗盘。
*   `events`: 事件、日记画像、活动视图和活动关联页面 Prism 预设。
