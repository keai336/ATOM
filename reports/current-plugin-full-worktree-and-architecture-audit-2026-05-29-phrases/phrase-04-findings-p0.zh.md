# Phrase 04：P0 重点发现

## P0-1 官网 rc13 基线与 rc19 项目状态冲突

当前状态：

- 审计初始发现成立；当前工作区已对齐 `1.3.0-rc.19`，`npm run website:check` 已通过。
- 官网源码、截图、测试和 M24 goal 文件仍需作为独立 website/docs 提交。

审计初始证据：

- `package.json`、`manifest.json`、`src/core/version.ts` 已是 `1.3.0-rc.19`。
- `reports/current-line-evidence-index-2026-05-26.zh.md` 记录 latest packaged runtime 为 `dist/atom-1.3.0-rc.19.zip`。
- 审计初始快照中，`website/scripts/check.mjs:20` 强制 `version === "1.3.0-rc.13"`。
- 审计初始快照中，`website/src/site-content.mjs` 多处文案仍写 rc13。
- 审计初始运行 `npm run website:check` 失败：`website goal must not bump plugin runtime during M24.1; got 1.3.0-rc.19`。

影响：

- 官网发布面无法作为当前 rc19 的可信入口。
- `website:smoke` 也硬编码 rc13 文本和安装包路径，后续运行大概率失败或生成误导报告。
- 当前用户面对 README/user guide 看到 rc19，但官网看到 rc13，会削弱 release trust。

建议：

- 采用“官网跟随当前插件 release line”的口径，把当前 website 变更单独提交。
- 后续减少手写版本字符串，尽量从插件 metadata 或生成输入中读取当前版本。

## P0-2 App graph overview 删除后遗留 CSS 和测试

当前状态：

- 已由 `8efe166 Remove dead view code and unused leftovers` 删除死 CSS、过时静态测试和未用 import。
- 当前 `npm test`、`npm run typecheck`、strict-unused 均通过。

审计初始证据：

- `src/apps/app-graph-renderer.ts` 已删除 `renderAppGraphOverview()`。
- 审计初始快照中，`styles.css` 仍有 `.atom-app-overview-*` 选择器，集中在 3089-3319、3939、3968、3974、4000、4004。
- 审计初始快照中，`tests/settings-mobile-ui.test.ts` 仍静态断言 `.atom-settings-app-surface .atom-app-overview-toolbar input[type="search"]`。
- 审计初始快照中，`src/apps/app-graph-renderer.ts:15` 仍导入 `appGraphSearchText`，但不再使用。

影响：

- 样式表有明确死 CSS。
- 测试在保护已经不存在的 UI。
- CSS budget 虽然通过，但真实维护面被历史选择器污染。

建议：

- 保留 `8efe166` 作为独立清理提交。
- 后续删除 UI surface 时同步搜索 CSS、静态测试和文档引用。
