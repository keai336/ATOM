# Phrase 02：架构理解

## 核心理念

- Markdown 是唯一长期事实源。
- IndexedDB / memory store 是本地可重建缓存。
- Parser 只产出基础事实：source file、object、atom、link、tag。
- Contract 读取 atom/object 并生成 extension。
- Projection 负责跨文件聚合和可缓存业务视图。
- Consumer / Prism / Query / Script 只读 store 和 projection。
- App package/application contract 拥有业务语义、模板、资源、视图、动作和文档。
- UICore/ViewKit 提供通用 UI primitives，业务语义应留在 app 层。

## 入口与生命周期

主入口在 `src/main.ts`：

- `onload()` 读取设置、构造 `AtomRuntime`、注册 Obsidian workspace views、commands、Markdown code block processors、status bar，并在 layout ready 后启动 runtime。
- `onunload()` 停止 status bar 和 runtime。
- `insertRenderedAppAction()` / `insertRenderedContractTemplate()` 把 app action 或 contract template 渲染到 editor/new note/clipboard。
- `getAPI()` 暴露 extension API。

运行时核心在 `src/core/AtomRuntime.ts`：

- `startOnce()` 创建 store、snapshot manager、vault event controller、consumers、projection engine、source indexer、default views，并决定 startup rebuild / recovery。
- `rebuildAll()` 全量重建 source index 和 projection。
- `ensureFresh()` 刷新 dirty source，保证 query/view/script 前读到较新结果。
- `registerAtomType()` / `registerObjectType()` / `registerProjection()` / `registerContract()` / `registerApplicationContract()` 形成扩展面。
- 新拆出的 `src/core/runtime/RuntimeDiagnostics.ts`、`StartupReconciliation.ts`、`ProjectionMaintenance.ts` 降低了 `AtomRuntime` 的装配复杂度，但 `AtomRuntime` 仍是 700+ 行的全局编排中心。

## 数据流

```mermaid
flowchart LR
  A["Obsidian Markdown vault"] --> B["SourceAdapter"]
  B --> C["SourceIndexer"]
  C --> D["MarkdownParserRuntime"]
  D --> E["Atom/Object/Link/Tag records"]
  E --> F["ContractRegistry.apply()"]
  F --> G["Extension records"]
  E --> H["IndexStore: IndexedDB or memory"]
  G --> H
  H --> I["ProjectionEngine"]
  I --> J["Projection records"]
  H --> K["Consumers / Query / Prism / Script"]
  J --> K
  K --> L["ViewRegistry + UICore / app views"]
```

关键行为：

- `ObsidianSourceAdapter` 排除 `.obsidian/` 私有路径，避免 app package README/template 被业务索引。
- `SourceIndexer` 使用 debounce、batch queue、content hash、schema/parser/contract fingerprint 判断是否跳过解析。
- `IndexedDbIndexStore` 已有按 sourcePath 批写合并，降低 burst 写入成本。
- `CachedIndexStore` 用 generation 缓存读查询，并深拷贝返回值，避免调用方污染缓存。
- `DirtySourceTracker` 将 vault create/modify/rename/delete 转为 dirty source，并支持前台按 scope 刷新。

## 状态管理

| 状态 | 所在模块 | 作用 |
| --- | --- | --- |
| plugin settings | `src/settings/*` | batch size、background index、debug、external app package path、user prism presets |
| runtime lifecycle | `AtomRuntime` | started、startTask、queryGeneration、telemetry、trace、pending tasks |
| indexing queue | `SourceIndexer` / `IndexQueue` | pending/running/completed/failed/errors/warnings |
| persisted cache | `IndexStore` | source files、atoms、objects、extensions、projections、meta |

状态管理整体可控，尤其是 `startTask` coalescing、status notifier throttle、snapshot delayed write、dirty foreground refresh 都有测试。主要风险是全局 `telemetry` 是松散 string-key map，长期会变成隐式 API；建议给核心 telemetry key 建轻量类型或集中常量。

## UI 交互

UI 面由四层组成：

- Obsidian commands：创建页面、插入内容、插入 Prism、打开 app map、诊断、重建索引、系统维护。
- Markdown code block processors：`atom-view`、`atom-query`、`atom-script`。
- Workspace views：diagnostics 和 contract explorer。
- Settings tab/status bar：普通/高级/开发者模式、应用能力地图、运行状态。

优点：

- 普通路径和开发者路径已分层。
- `atom-script` 不暴露 raw app，文档承认 trusted-local 边界。
- `PrismBuilderModal` 功能完整，支持条件、预览、现有 block 编辑。
- UICore 已覆盖 list/timeline/heatmap/rank/chart，移动端有测试。

风险：

- `src/plugin/prism-builder-modal.ts` 1816 行，是当前最大 UI 单文件。
- `src/view/view-kit.ts` 917 行、`src/view/uicore.ts` 999 行，仍是通用 UI helper 和 facade 热点。
- `styles.css` 4643 行 / 110019 bytes，仍有历史选择器残留。
