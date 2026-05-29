# 审计报告 Phrase 索引

来源总报告：`reports/current-plugin-full-worktree-and-architecture-audit-2026-05-29.zh.md`
拆分日期：2026-05-29
分支：`codex/comprehensive-plugin-audit`

## 文件列表

1. `phrase-01-summary.zh.md`
   结论摘要、验证结果、最高优先级问题。

2. `phrase-02-architecture.zh.md`
   核心理念、入口生命周期、数据流、状态管理、UI 交互。

3. `phrase-03-module-boundaries.zh.md`
   模块划分评估和职责边界。

4. `phrase-04-findings-p0.zh.md`
   P0 发现与当前状态：官网 rc13/rc19 冲突、app graph overview 残留。

5. `phrase-05-findings-p1-p2.zh.md`
   P1/P2 发现与当前状态：unused 残留、dead code、parser 热点、报告膨胀、命名债。

6. `phrase-06-git-worktree-classification.zh.md`
   Git 工作区分类：已跟踪修改、未跟踪应保留、应清理、需确认。

7. `phrase-07-cleanup-plan.zh.md`
   清理方案：备份、提交拆分、删除/归档顺序、回滚方案。

8. `phrase-08-performance-release-risk.zh.md`
   性能、发布体积、发布风险判断。

9. `phrase-09-roadmap.zh.md`
   P0-P3 后续优化路线图和最终判断。

## 使用建议

- 做代码修复时先读 `phrase-04` 和 `phrase-05`。
- 做工作区清理时先读 `phrase-06` 和 `phrase-07`。
- 做官网或发布前检查时先读 `phrase-08` 和 `phrase-09`。
- 原始完整报告保留不动，本目录只作为更小颗粒度的阅读和执行入口。
