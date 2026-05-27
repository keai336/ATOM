# RC2 Prism Builder 原生筛选体验收口报告

日期：2026-05-27

版本：`1.3.0-rc.2`

## 目标

本切片只收口 Prism Core 与 Prism Builder 的通用能力，不把钱包、项目等上层应用的复杂业务口径写进 Core。对象标签范围的语义保持为：筛选那些直接链接到指定 supertag/objectType 对象的原子。

## 交付内容

| 方向 | 结果 |
| --- | --- |
| 当前条件固定 | Builder 的当前条件区改为 `.atom-prism-builder-condition-bar`，在配置 pane 内 sticky，不随滚动离开视野。 |
| 字段类型感知 | 新增 `src/prism/prism-field-catalog.ts`，识别 number/date/text/enum/path/boolean，日期字段不再展示文本 `contains`。 |
| 日期执行语义 | `occurredAt`/`createdAt`/`updatedAt` 的 `=` / `!=` 按日比较，避免当天记录因非零点时间戳被漏掉。 |
| 标签输入 | 新增 token helper，支持 `#餐饮 #会议 !#转账`，并序列化回稳定的 include/exclude 参数。 |
| 链接输入 | 支持 `[[中国银行]]`、`[[04 项目/FSWB|FSWB]]`，保存时去掉 alias，保留稳定 target。 |
| 对象标签范围 | Builder 增加 `linked-to-supertag` 的对象标签候选，`target: 钱包` 对应链接到钱包对象，而不是项目口径记账。 |
| linkRole 显示 | 仅在 direct-link scope、link facet 或 link 聚合相关场景显示，降低独立误用。 |
| UI smoke | Browser fixture 扩展 sticky condition bar、token box、date input 断言。 |

## 版本决策

- Runtime：`1.3.0-rc.1` -> `1.3.0-rc.2`。
- 已同步：`package.json`、`package-lock.json`、`manifest.json`、`src/core/version.ts`、`CHANGELOG.md`。
- Parser：保持 `PARSER_VERSION = 1.0.2`。
- Index schema：保持 `INDEX_SCHEMA_VERSION = 4`。
- 原因：这是 Prism 执行语义与 Builder 用户可见交互变化，但不改变 Markdown parser 输出、atom id 或 index schema。

## 验证结果

| Gate | 结果 | 证据 |
| --- | --- | --- |
| TypeScript | PASS | `npm run typecheck` |
| Unit/contract tests | PASS，246/246 | `npm test` |
| Build | PASS | `npm run build` |
| Browser smoke | PASS，9/9 | `reports/plugin-ui-browser-smoke-2026-05-27.md` |
| Release package | PASS | `npm run release:prepare` -> `dist/atom-1.3.0-rc.2.zip` |
| Release audit | PASS，13/13 | `../reports/plugin-release-package-1.3.0-rc.2.md` |
| Bundle budget | PASS，3/3 | `../reports/plugin-bundle-budget-1.3.0-rc.2.md` |
| Performance budget | PASS，5/5 | `reports/plugin-performance-budget-1.3.0-rc.2.md` |
| Install simulation | PASS，19/19 | `reports/plugin-install-simulation-1.3.0-rc.2.md` |
| Acceptance vault install | PASS，12/12 | `reports/plugin-acceptance-vault-install-1.3.0-rc.2.md` |
| Screenshot audit | Script completed; audit label remains INCOMPLETE | `../reports/plugin-ui-parity-screenshot-audit-2026-05-27.md` |

## 剩余路线

- PrismSpec V1 仍保持现有 operator set；`between`、`in/not in`、`is empty` 这类更高阶 UI 条件应作为后续 schema/condition-builder 切片处理。
- Obsidian 原生 suggest 的完整键盘行为、heading/block link 目标、最近使用候选可继续增强；RC2 先覆盖 Builder 必需的 token 化输入和稳定序列化。
