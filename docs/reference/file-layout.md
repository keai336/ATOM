# 文件布局

最后更新：2026-05-17

## 当前布局

- `docs/index.md` 是总入口。
- `docs/maintenance/` 是维护。
- `docs/guide/` 是使用说明。
- `docs/architecture/` 是架构。
- `docs/apps/` 是应用。
- `docs/features/` 是特性。
- `docs/concepts/` 是概念。
- `docs/migration/` 是迁移。
- `docs/reference/` 是速查。

## 插件私有维护资产

- 外部应用包默认在 `<plugin-dir>/apps`。
- 普通 vault 中通常是 `.obsidian/plugins/lifeos-indexeddb-runtime/apps`。
- app 集合可以放在 `<plugin-dir>/apps/collections/<collection-id>/`。
- vault 根目录不应再新建 `lifeos-apps/` 作为默认维护目录。
