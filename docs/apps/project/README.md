# 项目

最后更新：2026-05-24

## 定位

项目应用负责项目对象、项目资料页和项目集合视图。

## 代码入口

- `src/apps/project/contract.ts`
- `src/apps/project/views.ts`
- `src/apps/project/templates/`
- `src/apps/project/contracts/runtime.ts`

## 当前契约

- `projectConfig@2` 由项目对象 frontmatter 生成，包含 `status`、`goal`、`budget`、`progress`、`projectTag`、`expectedEffort`、`expectedCost`。
- `projectSummary@12` 汇总项目关联原子，将项目字段持久写入 `projection-payload@2` 的 `app.project` 层，并把 `项目标签` / `projectTag` 等显式字段作为项目业务标签。
- `tags` / `标签` 中的 `项目` 只作为身份标签；若要在标签数组里表达业务标签，应写成 `标签: [项目, 健康]`，投影会跳过身份标签取 `健康`。
- `类型` / `type` 只用于 facet，不作为项目业务标签。

## 视图边界

项目罗盘的固定高度、滚动渐进加载和空状态由 `LifeOSUICore.renderCompassList()` 提供；项目应用只负责筛选、排序和项目行内容。
