# 动作向导与模板插入

最后更新：2026-05-18

## 说明

- 默认入口是“应用动作向导”，用户先选择要完成的动作，再填写必要字段。
- 普通模式不展示 `atom`、`contract`、`namespace`、`view type` 或原始协议预览。
- 高级模式保留原模板列表和 Markdown 预览，适合熟悉协议的用户。
- 开发者模式继续暴露 app/template/contract 等维护信息。
- 动作只负责把用户意图渲染成 Markdown，不直接写 IndexedDB。

## 目标

- 让常用记录 3 步内完成。
- 让生活成本、钱包对象、日记画像等高频写法不需要手写底层协议。
- 保持旧模板系统可访问，避免破坏已有 `lifeos-view` 和 Markdown 写法。

## 首批动作

- 新建钱包：生成钱包对象 frontmatter，可选插入 `wallet-profile` 视图。
- 记一笔账：生成标准钱包账单。
- 记录订阅/生活成本：生成带 `LIFE:<days>` 或 `LIFE:<days>@<actual>` 的账单。
- 记录事件：生成事件记录，可带关联对象、专注时间和心情值。
- 插入生活成本视图：生成 `living-cost` 视图块。
- 插入日记画像：生成当前日记或指定路径的 `diary-profile` 视图块。

## 设置页与应用中心

设置页默认展示快速操作、应用中心和状态概览。高级设置折叠保留外部应用目录、后台索引、诊断、契约表格和模板目录。

应用中心默认是能力地图：应用卡片展示主要动作，图谱节点可直接打开同一个动作向导。开发者模式仍可查看原始 app graph 和诊断关系。

## 事件模板

事件写法必须能被当前 parser 解析，不能只插入看起来像协议的文本。当前事件最佳实践基于 `lifeos-indexeddb-runtime@1.1.0-alpha.22` 和 `PARSER_VERSION = 1.0.1`。

推荐事件模板见 [事件模板说明](../apps/events/templates.md)，覆盖：

- 日记事件。
- 情绪事件。
- 独立事件页。
- link-only 文件事件。
- 事件页内嵌账单。
- `event-stream`、`diary-profile`、`calendar-heatmap`、`emotion-chart` 视图块。
