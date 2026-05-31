# atom 文档总索引

最后更新：2026-05-26

这里是文档入口，不是实现细节堆放处。

## 分层

- [维护文档](./maintenance/README.md)
- [使用说明](./guide/README.md)
- [架构文档](./architecture/README.md)
- [应用文档](./apps/README.md)
- [特性文档](./features/README.md)
- [概念文档](./concepts/README.md)
- [迁移文档](./migration/README.md)
- [参考文档](./reference/README.md)

## 当前已有的主文档

- [用户指南](./user-guide.md)
- [开发者指南](./developer-guide.md)
- [迁移指南](./migration-guide.md)
- [查询 DSL 规范](./query-dsl-spec.md)
- [发布检查清单](./release-checklist.md)
- [Bundle Ownership Profile](./bundle-ownership-profile.md)
- [Chart.js Bundle Boundary](./chartjs-bundle-boundary.md)
- [新增应用 PR 模板](../.github/PULL_REQUEST_TEMPLATE/new-app.md)
- [任务审计](./05-task-audit.md)
- [新增原子契约 RFC 模板](./templates/atom-contract-rfc.md)
- [Prism 观察视图规格](./concepts/prism.md)

## 维护原则

- 先更新索引，再更新正文。
- 同一概念只保留一个主定义。
- 变更涉及用户行为时，说明文档和架构文档都要同步。
- 变更涉及 app、模板、命令或视图时，应用文档必须同步。
- 变更涉及数据迁移、索引或缓存时，迁移文档必须同步。
- 外部应用维护资产默认放在 `<plugin-dir>/apps`，不要放回旧的 vault 根目录 `lifeos-apps/`。
