# 应用包

最后更新：2026-05-17

## 关注点

- app package manifest。
- scripts。
- templates。
- views。
- docs。
- relation graph。

## 目录组织

- 逻辑身份保持稳定。
- 物理目录可以按集合组织。
- 外部包加载要支持集合嵌套。
- 外部应用包默认维护在插件私有目录 `<plugin-dir>/apps`，不要放在 vault 根目录污染笔记仓库。
- 普通 Obsidian vault 中 `<plugin-dir>/apps` 通常解析为 `.obsidian/plugins/lifeos-indexeddb-runtime/apps`。
