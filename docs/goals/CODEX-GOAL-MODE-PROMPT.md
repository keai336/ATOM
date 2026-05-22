# Codex Goal Mode Prompt

```text
请按 lifeos-plugin/docs/goals/CODEX-PROMPT.md 执行 LifeOS Plugin 当前 Goal 流程，注意版本管理。

当前策略：
1. 先读取 lifeos-plugin/docs/goals/v1.0-master.md，确认当前版本线、依赖图和执行顺序。
2. 当前工作树版本是 1.1.0-alpha.42；PARSER_VERSION 是 1.0.2。
3. v1.0.0-rc.1 已 ready，但 final v1.0.0 仍 pending signoff，不要在未授权时打 tag 或切 final。
4. 当前优先目标是 M14.2 后续验收与 M14 runtime boundary 收口，路径是：
   - 补 M14.2 Obsidian 手工截图验收证据；
   - 继续 Runtime 边界治理；
   - 收口 LifeOS 兼容命名矩阵；
   - 保持 app action workflow metadata、图谱和模板向导一致。
5. 每个 Goal 必须按对应 Goal 文件的 Step 顺序执行，不要只做部分实现。
6. 涉及运行时代码变更时，必须：
   - 保持 package.json / package-lock.json / manifest.json / src/core/version.ts 一致；
   - 只有解析语义变化才更新 src/constants.ts 的 PARSER_VERSION；
   - npm run typecheck；
   - npm test；
   - npm run release:prepare；
   - 同步 dist/atom/main.js、manifest.json、styles.css 到 Plugin-Acceptance-Vault/.obsidian/plugins/atom/；
   - 跑必要的 export/parity/验收脚本；
   - 写 reports/ 下的进度报告；
   - 更新对应 Goal 文件状态与 checklist；
   - 最后做 completion audit，逐条映射 Goal 要求到真实证据。
7. 文档清理、Goal 状态修复、报告补写不主动提升运行时版本。
8. 不要把通过测试当成完成；必须确认每条 Goal 验收项都有证据。
9. 不要回滚无关 dirty changes。只处理当前 Goal 相关文件。
10. 不要用可能破坏中文编码的批量重写脚本；中文 Markdown 必须保持 UTF-8 可读。

当前状态提醒：
- 当前版本：1.1.0-alpha.42，测试通过。
- v1.0.0-rc.1 发布候选证据完整；final v1.0.0 尚未签发。
- M6.1 已实现为 1.1.0-alpha.1。
- M6.2 为 alpha 稳定化，M13/M14.2 进入手工验收收口。
- 下一步 Goal：docs/goals/M14-architecture-governance/M14.2-graph-template-workflow-polish.md。
- 安全模型：AsyncFunction 隔离 + 预检查禁用词 + 超时保护 + 只读 API。
```
