# Phrase 05：P1/P2 重点发现

## P1-1 视图文件存在大规模机械残留

当前状态：

- 审计初始 strict-unused 为 653 条；当前已由 `8efe166` 清理到 0 条。
- 后续重点是防回归，而不是继续追查这批已删除的机械残留。

审计初始 strict-unused 共 653 条诊断。最高集中点：

| 文件 | unused diagnostics |
| --- | ---: |
| `src/view/views/diagnostics.ts` | 54 |
| `src/apps/project/views/project-compass.ts` | 51 |
| `src/view/views/event-stream.ts` | 50 |
| `src/apps/person/views/person-profile.ts` | 49 |
| `src/apps/project/views/project-profile.ts` | 49 |
| `src/apps/task/views/task-compass.ts` | 47 |
| `src/apps/task/views/task-profile.ts` | 47 |
| `src/apps/collections/finance/finance/views/finance-analysis.ts` | 46 |
| `src/apps/collections/finance/living-cost/views/living-cost.ts` | 46 |
| `src/view/views/object-profile.ts` | 46 |

根因模式：

- 多个 app view 文件从 `Shared` 解构几十个 helper/type，只实际使用少数几个。
- 这是历史视图拆分/迁移后的机械复制，不是业务需求。

影响：

- 新人难以判断真正依赖。
- tree shaking 对静态分析有帮助，但源码可读性和 review 成本显著变差。
- 容易掩盖真正的未用逻辑和死函数。

建议：

- 把 strict-unused 命令保留为维护门禁，至少在大规模 UI/view 变更后运行。
- 后续继续按 app 逐个收敛 shared import，只引入实际使用的 helper/type。
- 对 `src/view/views/shared.ts` 进一步按功能拆成 `profile`, `filters`, `charts`, `exports` 等小模块。

## P1-2 明确 dead code / 可疑依赖

当前状态：

- IndexedDB dead private helpers 已由 `8efe166` 删除。
- `runtimeNotStartedDiagnostics()` 仍存在且未接入，需要后续决定删除还是复用。
- `chartjs-plugin-annotation` 仍是有历史说明但未直接导入的依赖，需要产品/发布体积取舍。

审计初始证据：

- `src/index/indexeddb-index-store.ts` 中 `deleteByIndexValue()`、`deleteFromStore()`、`matchIndexedRecord()` 未被任何调用方使用。
- `src/core/runtime/IndexSnapshotManager.ts:106` 的 `runtimeNotStartedDiagnostics()` 未被使用；`AtomRuntime.indexSnapshotDiagnostics()` 自己构造了 runtime-not-started 对象。
- `package.json` 中 `chartjs-plugin-annotation` 未在源码/脚本中导入。历史文档说明它“已安装但未直接导入”，因为直接导入会超过 bundle gate。

建议：

- 删除 `runtimeNotStartedDiagnostics()` 或改为 `AtomRuntime` 调用它。
- `chartjs-plugin-annotation` 二选一：如果未来不用，移除依赖和 lock；如果保留为有意不用，移到明确文档/注释中并避免被当作无用依赖。

## P1-3 Parser 单文件复杂度仍高

证据：

- `src/parser/markdown-parser.ts` 约 691 行。
- 文件同时处理 frontmatter、list tree、bill/event 判定、value line、protocol token、display text、links/tags、warnings。
- 测试覆盖强，但变更影响面大。

建议：

- 不急于重写 parser。
- 优先拆纯函数文件：frontmatter、value/protocol classification、display/link extraction、syntax warnings。
- 每拆一块保持 `PARSER_VERSION = 1.0.2` 不变，除非输出事实层变化。

## P1-4 版本与证据体系强，但报告目录正在膨胀

证据：

- 已跟踪 `reports/` 204 个文件。
- 未跟踪又新增 rc14-rc19 performance/install/acceptance JSON+MD、多份 M24 报告、官网 smoke PNG/JSON/MD。
- `dist/` ignored 中有大量历史 zip 和 legacy `lifeos-indexeddb-runtime*` 本地包。

影响：

- release evidence 可追溯性强，但工作区持续膨胀。
- 人工选择 release artifact 时容易误选旧 zip。
- 当前 `.gitignore` 只有 `node_modules/ dist/ coverage/ *.log .DS_Store`，没有覆盖 `.codegraph/`、官网 smoke screenshot、临时浏览器产物等。

建议：

- 明确 reports 保留策略：当前 release line 必需证据保留，旧重复 JSON 可归档或只保留最新 major gate。
- ignored `dist/` 保持不入库，但本地可移动到 repo 外归档。
- `.codegraph/` 应加入 `.gitignore` 或保留本地 `.git/info/exclude`。

## P2-1 命名债仍存在

证据：

- `LifeOSConsumers`、`LifeOSUICore`、`LifeOSDataset`、`LifeOSApplicationContractDefinition` 等内部类型仍保留。
- 文档中对历史 `lifeos-*` 的说明很多，其中大部分是迁移记录或历史证据。

判断：

- 当前用户面已经以 `atom` 为主，不是阻塞。
- 内部 API 若要对外 SDK 化，应先确认当前 no-alias 边界；`Atom*` compatibility alias 当前不做，未来若改名只能走 breaking rename proposal、consumer audit、migration/rollback plan、release note 与 release signoff。
