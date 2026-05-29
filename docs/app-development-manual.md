# 📘 atom 上层应用与契约开发手册 (M12 收口版)

本手册是 **atom 运行时系统** 下，上层应用包 (App Package) 与业务契约 (Contract) 自定义开发的参考手册。对外说明统一使用 `atom`。

---

## 📌 1. 应用包目录组织与必要元素 (Required Elements)

atom 采用 **“小内核，大生态”** 的物理隔离架构。所有的业务语义（例如账单、人物、项目、任务）全部由上层的 **App Package (应用包)** 来进行自定义和解释，Core 引擎只负责公共索引、 IndexedDB 缓存以及看板容器渲染。

每个标准的外部应用包（App Package）必须放置于 `<plugin-dir>/apps/` 下的对应位置。`src/apps/` 仅用于插件内置应用源码，不是外部包安装目录。

```text
your-app/                        # 应用根目录
  ├── manifest.json              # [必要] 应用清单，声明原子/对象引用关系、视图、模板
  ├── contract.ts                # [必要] 导出契约定义 (LifeOSApplicationContractDefinition)
  ├── docs/                      # [必要] 应用说明文档目录
  │   ├── README.md              # 针对普通用户的应用使用指南
  │   └── contract.md            # 针对开发者的契约及 YAML 字段消费说明
  ├── views/                     # [可选] 渲染看板视图
  │   ├── main.ts                # 看板组件逻辑，通过 atom-view 挂载
  │   └── README.md              # 视图参数与挂载说明书
  └── templates/                 # [可选] 预置的 Markdown 插入模板目录
      ├── atom.ts / object.ts    # 物理模板源文件 (提供向导和命令行直接插入的内容)
      └── README.md              # 模板 ID 字段、占位符插值及合规范例说明书
```

### 📋 必要文件一：清单规范 (`manifest.json`)
声明应用所拥有的原子、对象引用、所挂载的看板类型以及外部文档：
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
  "relationGraph": "book_reading -> book-tracker -> reading-tags"
}
```

`prismPresets` 为可选的声明式观察入口。它只能消费已索引事实，并应使用 `tag` 或 direct `link` 表达筛选/聚合关系；应用特有默认值留在 preset 中。外部可信脚本可配合 `registerAppActions()` 发布对应的插入动作，Core 不接管其业务语义。

---

## ⚛️ 2. 原子 (Atom) 自定义与解析器 (Custom Parser Methods)

**原子事实 (Atom)** 是系统的最小事实单位，具有时序性和不可变性。
很多同学误以为原子只是纯文本匹配，但在 Atom 引擎中，原子具有高度的 **自定义解析与动态提取能力**。

您可以在底层 `src/parser/registries.ts` 中，为自定义的 `AtomTypeDefinition` 注册两个核心的动态 matching 与 parsing 方法：

```typescript
export interface AtomTypeDefinition {
  type: string; // 原子的唯一标识 (如 "bill" 或 "book_reading")

  /**
   * 1. 🔍 自定义匹配方法：动态决定 Markdown 中的某一行文本是否能被解析为该原子
   */
  matches(text: string): boolean;

  /**
   * 2. ⚡ 自定义解析方法：传入该行纯文本，动态抽取出结构化的 key-value 字段
   *    该方法返回的 Record 将被自动写入 IndexedDB 作为事实索引，可供 SQL 或 Projection 直接消费
   */
  parseValue(text: string): Record<string, number | string | boolean | null>;
}
```

### 🚀 实战：手把手注册一个“图书阅读打卡”原子
用户在 Markdown 日记里记下一行：
`📖 读完《三体》第 142 页`
在 Atom 引擎中，您可以这样无缝注册它的匹配和抽取逻辑：
```typescript
import { registry } from "../parser/registries";

registry.register({
  type: "book_reading",
  // 1. 匹配：以书本表情开头，且带有页字结尾的行
  matches: (text) => text.trim().startsWith("📖") && text.includes("页"),

  // 2. 动态抽取：正则智能剥离出书名和所读到的页码数
  parseValue: (text) => {
    const bookName = text.match(/《([^》]+)》/)?.[1] ?? "未知图书";
    const readPage = Number(text.match(/第\s*(\d+)\s*页/)?.[1] ?? 0);
    return {
      bookName,
      readPage,
      loggedAt: Date.now()
    };
  }
});
```
后续数据层只需直接调用 `query.atoms("book_reading")` 即可瞬间拉取整张结构化的阅读记录表！

---

## 📜 3. 契约 (Contract) 声明与强对齐一致性

**契约 (Contract)** 是对 Markdown 文件的 YAML Frontmatter 及正文语法的约束声明。它定义了用户在向导中新建或插入内容时的 **属性 Schema** 以及 **正文模板**。

### 🚨 绝对的一致性：强对齐原则 (Alignment Rule)
> [!IMPORTANT]
> **强对齐原则**：契约中 `templates.fields` 定义的每一个字段，其 **名称 (name)**、**数据类型 (type)** 和 **必填性 (required)**，必须与底层 `Runtime` 中解析该属性的代码 **精确一一对应**。
> 如果出现字段不一致，系统在 `📊 诊断中心` 会立刻抛出红色的 **契约不匹配警告 (Mismatch Telemetry Warning)**，这将严重影响应用的健康评分。

契约数据结构范例：
```typescript
export interface LifeOSApplicationContractDefinition {
  id: string;        // 唯一标识 (如 "person.object" 或 "wallet.bill")
  label: string;     // 显示的中文名称
  type: "atom" | "object";
  templates: {
    id: string;      // 模板ID (如 "create")
    label: string;
    description: string;
    kind: "atom" | "object" | "view";
    target: "page" | "block";
    fields: {         // 强对齐 Runtime 解析器的字段约束
      name: string;
      label: string;
      type: "string" | "number" | "date" | "select" | "boolean";
      required: boolean;
      default?: any;
      options?: string[];
    }[];
  }[];
}
```

---

## 📐 4. 物理模板与录入向导一致性 (v9 物理规范)

为了防范上层向导插入的代码无法被底层原子解析器所解析，所有物理模板文件（如 `templates/atom.ts`）与动作向导渲染函数（如 `app-actions.ts` 里的 `render`）的输出格式，必须严格遵守以下系统物理边界，**严禁使用任何容易产生歧义的裸露单行或多子行结构**：

### 1. 财务账单向导格式规范 (`wallet.bill` / `living-cost.record`)
* **树形多行物理标准**：必须产生标准的父子嵌套结构，父行携带钱包链接与描述，子行带有 `- ` 前缀并缩进：
  * **单行不带 `- ` 将直接导致账单解析器（`parseBill`）无法定位子级，被系统直接当做杂质过滤丢弃！**
* **第二子项分号聚合规范**：关联的所有协议参数（如日期 `BILL:`、预期天数 `LIFE:`、关联凭证 `SOURCE:`）**必须全部写在原子的第二个子行（配置子项）中，并以分号 `;` 合并分隔**。
* **物理模范标准样式**：
  ```markdown
  - [[样例现金]] 日常支出 #记账
    - -10
    - BILL:2026-05-20; SOURCE:[[交易发票]]; LIFE:30
  ```

### 2. 事件录入向导格式规范 (`activity.event`)
* **唯一数值子行隐患**：底层事件解析器 `parseEventValue` 只会接收 **唯一的一个数值子项 `valueChild`** 作为输入，用来分别映射专注时间（第一项）与心情值（第二项）。如果为了排版把它们拆分成两个子行：
  ```markdown
  - 错误示例 (心情值数据将被直接过滤丢弃！)
    - 30
    - 心情:5
  ```
  因为第二行不满足纯数字的 `isValueLine` 正则，将直接被解析器忽略，导致心情数据永久丢失！
* **内联合并语法标准**：专注时间与心情值必须紧密组织在 **同一个数值子行** 之中，并在动作中依据输入智能合成：
  * 同时包含专注与心情：`  - 专注, 心情` (例如 `  - 30, 5`)。
  * 仅包含专注时间：`  - 专注` (例如 `  - 30`)。
  * 仅包含心情值：采用 0 占位：`  - 0, 心情` (例如 `  - 0, 5`)。
* **物理模范标准样式**：
  ```markdown
  - 22:00 完成方案修改 [[项目A]] #协作
    - 45, 5
  ```

---

## 🧪 5. 极客级质量保障与测试规范 (Verify & Test)

为维护 Atom 生态的极高稳定性，每一个自定义应用包在提交、合并或发布前，必须在本地通过三道严苛的自动化流水线关卡：

```mermaid
flowchart LR
  typecheck["1. 静态类型校验 <br> (npm run typecheck)"]
  test["2. 单元测试回归 <br> (npm test)"]
  prepare["3. 离线发布打包 <br> (npm run release:prepare)"]

  typecheck --> test
  test --> prepare
```

### 1. 静态类型校验 (Static Compilation)
* **运行指令**：`npm run typecheck`
* **底层机制**：调用 `tsc --noEmit`。
* **达标线**：**全量 0 Errors。** 只要存在任何类型报错，后面的物理构建流水线将强制中断。

### 2. 单元测试回归 (Unit Testing)
* **运行指令**：`npm test`
* **测试目录**：`tests/` 目录下的所有 `*.test.ts` 文件。
* **规范要求**：
  * 当你修改了某一个应用的模板或契约格式时，你必须同步修改/补充 `tests/app-actions.test.ts` 或 `tests/application-contracts.test.ts` 中的断言。
  * 必须编写针对**向导多状态渲染**的断言，确保全量测试 100% 变绿。当前主线基线以 `npm test` 的实际输出为准；`1.3.0-rc.13` 评估报告记录为 362 tests / 71 suites，后续 RC 以本地门禁输出刷新。

---

## 📦 6. 物理交付构建与打包方式 (Release Package)

当你完成了开发与测试，需要将最新的应用包与契约物理分发给 Obsidian 插件用户或真机部署时，必须执行统一的打包发布流程。

### ⚡ 物理打包 Pipeline 详解
* **运行指令**：`npm run release:prepare`
* **底层运行脚本**：`node scripts/release-prepare.mjs`
* **打包全自动工序**：
  1. **构建前端产物**：脚本会首先唤起 `npm run build`，利用 `esbuild.config.mjs` 进行全项目混淆、压缩和依赖打包，在 `dist/` 下输出主逻辑 `main.js` 和样式 `styles.css`。
  2. **抽取应用静态资产**：自动抓取 `src/apps/` 下钱包、生活成本、事件、人物、项目等所有应用包的 `manifest.json`、`contract.ts`、物理模板和说明文档。
  3. **压入离线交付物**：将前端主产物与所有上层应用包目录统一复制到物理交付根目录 `dist/atom` 下，并一键压缩归档生成带版本号的物理 zip 文件：
     `dist/atom-<version>.zip`

### 💾 离线部署验证
你只需将最新的 `dist/atom-<version>.zip` 解压并物理覆盖到 Obsidian 库的插件目录下：
```text
.obsidian/plugins/atom/
```
即可实现真机的无痛热部署与 100% 物理一致性验证！
