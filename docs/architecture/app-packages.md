# 应用包

最后更新：2026-05-24

## 关注点

- app package manifest。
- scripts。
- templates。
- views。
- docs。
- relation graph。
- shortcut recipe catalog。
- workflow graph。

## 目录组织

- 逻辑身份保持稳定。
- 物理目录可以按集合组织。
- 外部包加载要支持集合嵌套。
- 外部应用包默认维护在插件私有目录 `<plugin-dir>/apps`，不要放在 vault 根目录污染笔记仓库。
- 普通 Obsidian vault 中 `<plugin-dir>/apps` 通常解析为 `.obsidian/plugins/atom/apps`。

## 应用工作台

应用工作台由 app package manifest、application contract、`AppActionTemplate` 和图谱渲染器共同驱动。

- 普通模式展示 workflow：来源事实/对象 -> 应用 -> 快捷指令 -> 输出视图/资源。
- 开发者模式展示原始 app package graph，包括 contract、resource、template、script 和 doc。
- 高频用户操作应先落到 `src/apps/app-actions.ts`，再由图谱和插入向导共同消费。
- `AppActionTemplate.templateId` 指向真实 app/contract template，用于保持快捷指令、模板和文档的追踪关系。
- `AppActionTemplate.impactPath` 描述快捷指令影响路径，用于 inspector 和插入弹窗说明。
