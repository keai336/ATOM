# App Package Documentation Standard

## App Suites

应用集是 app package 的组织层，不是把子应用契约吞进去的大契约。一个应用集可以维护入口视图、关系图、说明文档和外部包范式，同时引用多个子应用的公共资源。

`finance-suite` 是当前范例：

- 套件拥有：`financeSuiteIndex`、`finance-suite.view`、`finance-suite.overview`、套件说明文档、关系图。
- 子应用仍拥有：`walletSummary`、`financeDailySummary`、`financeCategorySummary`、`livingCostSummary`。
- 子应用仍维护：钱包、财务分析、账单热力图、生活成本的脚本、模板和契约说明。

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

当前外部加载器会读取配置根目录下的 `manifest.json` 和一级子目录的 `manifest.json`。如果应用集下面还要带多个可插拔子应用，应让每个子应用也作为独立 app package 注册，而不是把脚本塞回 core。

每个内置应用包都要维护自己的契约、资源、模板、视图和说明文档。Core 只负责注册、索引、查询、基础 UI 和扩展点；应用包负责解释自己的业务语义。

## Required Folders

每个应用目录应包含：

- `manifest.ts`: 应用包清单，声明引用的 atom/object、资源、视图、模板、脚本和关系图。
- `contract.ts`: 应用级契约元数据，供设置页、诊断页和模板目录读取。
- `contracts/`: 运行时契约或契约适配器说明。
- `resources/`: 应用拥有的资源和投影说明。
- `templates/`: 应用拥有的插入模板。
- `views/`: 应用拥有的视图实现和视图说明。
- `docs/README.md`: 面向使用者的入口说明。
- `docs/contract.md`: 面向开发者和设置页的契约说明。
- `docs/relation.mmd`: 应用关系图。

## Documentation Rules

- 应用文档必须说明边界：消费哪些共享原子、对象、扩展和资源。
- 应用文档必须给出最小可用写法和视图块写法。
- 模板文档必须说明模板 ID、生成内容和参数。
- 视图文档必须说明 `type`、参数、展示内容和数据来源。
- 资源文档必须说明资源字段、构建来源和是否可重建。
- 契约文档必须说明查询边界，例如 `linkedToSelf`、`extensionOfAtom` 或应用自定义过滤。

## Boundary Model

共享 atom/object 是基础设施，不应该在每个应用内重复定义。应用契约通过引用共享定义形成自己的消费层：

```mermaid
flowchart LR
  Atom["shared atom"]
  Object["shared object"]
  Contract["app contract"]
  Resource["app resource"]
  View["app view"]
  Template["app template"]

  Atom --> Contract
  Object --> Contract
  Contract --> Resource
  Resource --> View
  Template --> Atom
  Template --> Object
  Template --> View
```

如果一个应用需要特殊展示逻辑，优先通过应用层参数、hook 或 app-owned view 实现；只有可复用的 UI 能力才下沉到 ViewCore/UICore。

## Current Built-in Apps

- `wallet`: 钱包对象、钱包账单契约、余额/贷款/账单视图。
- `finance`: 财务汇总和参数化活动热力图。
- `living-cost`: `LIFE` 账单扩展和生活成本摊销。
- `person`: 人物对象、人物画像和人物罗盘。
- `project`: 项目对象、项目画像和项目罗盘。
- `task`: 任务对象、任务画像和任务罗盘。
