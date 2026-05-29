# Phrase 07：清理工作区方案

## Phase 0：备份与冻结

1. 保留当前分支 `codex/comprehensive-plugin-audit`。
2. 生成备份 patch：`git diff > ..\lifeos-plugin-2026-05-29-tracked.patch`。
3. 生成未跟踪清单：`git status --porcelain=v1 -uall > ..\lifeos-plugin-2026-05-29-status.txt`。
4. 对未跟踪但重要的 `website/`、`reports/` 可先复制到 repo 外临时归档目录。
5. 所有删除动作先执行 `git clean -ndX` / `git clean -nd` 预演，不直接清理。

## Phase 1：提交拆分建议

| Commit | 内容 |
| --- | --- |
| 已提交 `ui: remove dead view code and unused leftovers` | `8efe166`：app graph overview 残留、strict-unused、部分 dead helpers |
| 已提交 `parser: surface non-persistent syntax warnings` | `f432ac7`：parser warnings、SourceIndexer warnings、相关 tests |
| 已提交 `index: harden cached and IndexedDB stores` | `ab9e1a6`：runtime/index/cache tests |
| 已提交 `chore: ignore local codegraph cache` | `abe0414`：`.gitignore` |
| 待提交 `runtime: split diagnostics startup and projection maintenance` | `AtomRuntime` 拆分、新 runtime modules、dirty tracker/current-line tests |
| 待提交 `release: bump atom to 1.3.0-rc.19 and refresh evidence` | version files、main.js、CHANGELOG、rc19 reports、current-line evidence |
| 待提交 `website: add official site source` | website source/assets/scripts/tests/docs；当前 `website:check` 已通过 |
| 待提交 `docs: add current audit report phrases` | 本报告和 phrase 拆分目录 |

## Phase 2：删除/归档顺序

安全可删：

- `.codegraph/` 本机 cache 已被 ignore，可按需删除本地目录
- `website/dist/`，因为可重建且已 ignored

谨慎归档：

- ignored `dist/atom-*.zip` 历史包：移动到 repo 外 release archive，只保留当前 rc19 和少量必要历史包在本地。
- `reports/website-official-home-*.png`：确认是否要作为官网 smoke evidence 入库。
- rc14-rc18 repeated evidence：确认 release chain 需求后再删。

不建议删除：

- rc19 install/performance/acceptance evidence。
- M24 runtime split reports。
- 新 runtime modules 和对应 tests。

## Phase 3：回滚方案

- 回滚单个文件：`git restore -- <path>`，仅对明确属于本轮变更的 tracked 文件使用。
- 回滚未跟踪文件：先从备份目录恢复；未备份前不要 `git clean -fd`。
- 回滚整个审计分支：切回原分支 `codex/m24-official-website` 或 `codex/m23-product-readiness`，当前分支保留作参考。
- 回滚 release artifact：用 `dist/atom-1.3.0-rc.18.zip` 或已记录前一版本作为安装回退源，acceptance 报告显示 rc19 是从 rc18 升级。
