# 应用包迁移

最后更新：2026-05-17

## 说明

- 记录 app 目录、集合目录和外部包目录的迁移。
- 记录命令面板、模板、视图入口变化。
- 记录测试库组织方式变化。

## 当前迁移规则

- 默认外部 app 包路径从 `lifeos-apps` 迁到 `<plugin-dir>/apps`。
- 旧设置值正好等于 `lifeos-apps` 时，运行时会归一化为新默认值。
- 测试库应把财务集合放到 `.obsidian/plugins/lifeos-indexeddb-runtime/apps/collections/finance/`。
- 外部包加载器递归扫描 app 包根，支持集合目录，但不会把 `scripts/`、`templates/` 这种内部目录误当成包根。
