# Phrase 03：模块划分与职责边界

| 模块 | 状态 | 评价 |
| --- | --- | --- |
| `src/main.ts` | 清晰 | Obsidian 插件入口职责明确，但 template/action 插入逻辑也在此处，可后续下沉到 command service。 |
| `src/core` | 边界改善中 | runtime 子模块拆分方向正确；`AtomRuntime` 仍承担装配、生命周期、重建、dirty flush、projection maintenance、diagnostics 入口。 |
| `src/source` | 清晰 | SourceAdapter 抽象有效，测试可替换源，Obsidian 私有路径过滤合理。 |
| `src/index` | 较好 | Store 接口清楚，IndexedDB/memory/cached 分层合理；仍有 dead private helpers。 |
| `src/parser` | 高风险热点 | Parser 语义集中、正则密集、中文/英文协议混合，测试强但维护成本高。 |
| `src/contracts` | 成熟但大 | application contract metadata 功能完整，文件较大，适合作为后续 registry/validation/template renderer 拆分候选。 |
| `src/projection` | 方向正确 | payload V2 + legacy compatibility 策略清楚，剩余风险集中在 legacy mirror 退出。 |
| `src/apps` | 规模最大 | app package 方向正确，但 view 文件机械复制和 shared destructuring 残留严重。 |
| `src/view` | 功能强但沉重 | UICore/ViewKit 形成可复用层，但 CSS 和 helper 仍需继续收敛。 |
| `website` | 独立方向正确 | 应作为官网源码独立提交；当前与 rc19 release line 不一致。 |

## 主要边界

- Core 不应吸收 wallet/project/person/task 等 app-specific 业务语义。
- Parser 应保持低层事实识别，业务解释应由 contract/app/projection 承担。
- Projection payload V2 方向正确，但 `legacy` mirror 仍是兼容债，不能直接删除。
- UICore 应保持业务无关，只提供展示 primitive。
- Website 应作为独立发布面维护，不应混淆当前插件 runtime release line。

## 维护压力最大的文件

- `src/plugin/prism-builder-modal.ts`
- `src/contracts/application-contracts.ts`
- `src/view/uicore.ts`
- `src/view/view-kit.ts`
- `src/consumer/consumer-utils.ts`
- `src/core/AtomRuntime.ts`
- `src/parser/markdown-parser.ts`
- `styles.css`

这些文件不一定要一次性重构，但应作为后续小切片拆分的优先候选。
