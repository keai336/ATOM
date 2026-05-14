# Codex Goal Mode Prompt

```text
请按 lifeos-plugin/docs/goals/CODEX-PROMPT.md 执行 LifeOS Plugin v1.0 Goal 流程，注意版本管理。

当前策略：
1. 先读取 lifeos-plugin/docs/goals/v1.0-master.md，确认依赖图和执行顺序。
2. M1.1 标为中期且 master 写明"不阻塞 v1.0"，跳过 M1.1。
3. 当前执行目标：M2.2 lifeos-script 可编程代码块。
4. 每个 Goal 必须按对应 Goal 文件的 Step 顺序执行，不要只做部分实现。
5. 每完成一个子 Goal，必须：
   - 更新版本号，patch +1，保持 package.json / package-lock.json / manifest.json / src/core/version.ts 一致；
   - npm run typecheck；
   - npm test；
   - npm run release:prepare；
   - 同步 dist/lifeos-indexeddb-runtime/main.js、manifest.json、styles.css 到 Plugin-Acceptance-Vault/.obsidian/plugins/lifeos-indexeddb-runtime/；
   - 跑必要的 export/parity/验收脚本；
   - 写 reports/ 下的进度报告；
   - 更新对应 Goal 文件状态与 checklist；
   - 最后做 completion audit，逐条映射 Goal 要求到真实证据。
6. 不要把通过测试当成完成；必须确认每条 Goal 验收项都有证据。
7. 不要回滚无关 dirty changes。只处理当前 Goal 相关文件。
8. 若需要 commit，提交信息遵循 Goal 文件要求，例如 [M2.2] lifeos-script 可编程代码块。

当前状态提醒：
- 当前版本：0.1.0-alpha.80，测试 75/75。
- M1 已完成：M1.2 (alpha.73) ✅、M1.3 (alpha.72) ✅、M1.4 (alpha.71) ✅。M1.1 中期，M1.5 待开始。
- M2 已完成：M2.1 lifeos-query (alpha.80) ✅。
- M3 已完成：M3.1 数据层 ✅、M3.2 (alpha.75) ✅、M3.3 (alpha.76) ✅、M3.4 (alpha.77) ✅、M3.5 (alpha.78) ✅、M3.6 Chart.js (alpha.74) ✅。
- M2.2 是下一个目标。依赖 M2.1 已满足。
- lifeos-script 需要复用已有的 query-executor.ts、ViewExtensionContext、LifeOSUICore、ChartAdapter。
- 安全模型：AsyncFunction 隔离 + 预检查禁用词 + 超时保护 + 只读 API。
```
