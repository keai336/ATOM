# Phrase 06：Git 工作区分类

当前分支：`codex/comprehensive-plugin-audit`

## 已在本分支拆分提交

- `8efe166 Remove dead view code and unused leftovers`：清理 app graph overview 残留、strict-unused 机械残留、部分 dead helpers。
- `abe0414 Ignore local codegraph cache`：根 `.gitignore` 加 `.codegraph/`。
- `f432ac7 Surface parser syntax warnings in diagnostics`：parser 非持久 warning 与 SourceIndexer diagnostics。
- `ab9e1a6 Harden index store caching and batch writes`：CachedIndexStore 深拷贝、IndexedDB 同源 batch coalescing 与测试。

## 仍未提交的已跟踪修改

应继续保留并拆分提交：

- 版本与发布产物：`package.json`、`package-lock.json`、`manifest.json`、`src/core/version.ts`、`main.js`。
- runtime/settings 变更：`src/core/AtomRuntime.ts`、`src/core/runtime/DirtySourceTracker.ts`、`src/settings/SettingsTab.ts`。
- 文档与 evidence 更新：`README.md`、`CHANGELOG.md`、`docs/*`、`reports/current-line-evidence-index-2026-05-26.zh.md`。
- 对应测试更新：`tests/current-line-evidence-index.test.ts`、`tests/dirty-source-tracker.test.ts`。

注意：Git diff 多次提示 LF 将被 CRLF 替换，`core.autocrlf=true` 且缺少 `.gitattributes`。建议后续单独加 line-ending 策略，不要混进功能提交。

## 未跟踪但应保留候选

运行时拆分源码和测试：

- `src/core/runtime/ProjectionMaintenance.ts`
- `src/core/runtime/RuntimeDiagnostics.ts`
- `src/core/runtime/StartupReconciliation.ts`
- `tests/projection-maintenance.test.ts`
- `tests/runtime-diagnostics.test.ts`
- `tests/startup-reconciliation.test.ts`

这些文件已被 `npm test` 覆盖，建议进入 runtime hardening 提交。

M24 官网源码候选：

- `website/src/site-content.mjs`
- `website/src/site.css`
- `website/scripts/*.mjs`
- `website/public/assets/*`
- `tests/website-official.test.ts`
- `docs/goals/M24-official-website/*`

这些应单独提交；当前 `website:check` 已通过，提交时仍需保持官网与 runtime version discipline 分离。

发布/验收 evidence 候选：

- `reports/m24.*.zh.md`
- `reports/plugin-*-1.3.0-rc.19.*`
- 视需要保留 rc14-rc18 的连续证据。

## 应清理或忽略

- `.codegraph/`：已被根 `.gitignore` 覆盖，本机 cache 不应提交。
- `website/dist/`：已被 `dist/` ignore，不应提交；可由 `npm run website:build` 重建。
- `dist/` 下历史 zip 和 legacy source 包：ignored，本地可归档到 repo 外，避免人工误选。

## 需要确认

- `reports/website-official-home-*.png`：如果官网 smoke evidence 要可追溯，可以保留；否则应视为生成截图，放到 ignored artifacts 或外部归档。
- rc14-rc18 的 install/performance/acceptance JSON+MD：如果需要完整 release chain，保留；如果只需要 latest line，归档旧版本。
- `chartjs-plugin-annotation`：历史上有意安装但不导入。是否继续保留取决于后续是否计划恢复 annotation 插件。
