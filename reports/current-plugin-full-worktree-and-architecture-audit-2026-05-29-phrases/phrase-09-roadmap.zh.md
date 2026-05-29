# Phrase 09：下一步优化路线图

## P0：先让工作区可提交、可发布

1. 将已通过 `website:check` 的官网 rc19 对齐变更拆成独立 website/docs 提交。
2. 保持 `.codegraph/` ignore 提交独立，不再让本机 cache 进入工作区噪音。
3. 明确 `reports/*.png` 和 rc14-rc18 evidence 的保留策略。
4. 继续拆分 runtime split、release evidence、官网、审计报告四类提交。

## P1：降低源码维护成本

1. 把 strict-unused 从一次性清理结果转为回归门禁。
2. 删除或复用 `IndexSnapshotManager.runtimeNotStartedDiagnostics()`。
3. 收敛 `AtomRuntime` 剩余 dirty flush / snapshot / projection orchestration 到 runtime 子模块。
4. 将 parser warnings / protocol / display/link extraction 拆成纯函数模块。
5. 为 telemetry keys 建常量或 typed event helper。

## P2：UI/UX 与官网建设

1. `PrismBuilderModal` 拆为 state、condition editor、facet inputs、preview renderer、persistence/update modules。
2. `styles.css` 按 ownership 拆成源文件并 build 到单个 Obsidian stylesheet。
3. 官网以当前 release line 动态读取版本/报告，减少手写 rc 字符串。
4. 官网 smoke 截图归档策略明确：要么 evidence 入库，要么生成后放 ignored artifact。

## P3：长期扩展能力

1. Internal `LifeOS*` symbol rename 规划成 SDK/API 迁移任务，而不是零散替换。
2. External app package contract 增加版本兼容矩阵和 examples。
3. Projection payload legacy mirror 退出按既有 policy 执行：consumer audit、runtime adapter/deprecation window、version/rebuild、fresh/upgrade/rollback、release signoff。
4. 增加 focused architecture checks：禁止 Core 引入 app-specific 业务词，禁止 UICore 引入 wallet/project/person/task 语义。

## 最终判断

项目的核心架构方向是正确的，测试与发布证据体系强，rc19 runtime 本身没有在本轮审计中暴露功能失败。当前分支已经处理了 app graph 残留、strict-unused、parser warning 暴露、CachedIndexStore/IndexedDB hardening 和 `.codegraph/` ignore；剩余重点是把 runtime split、website、release evidence、审计报告继续拆成可审阅、可回滚的提交，再推进 parser/UI/runtime 的小切片优化。
