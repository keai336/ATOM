# Phrase 08：性能与发布风险

## 当前 rc19 性能证据

当前 rc19 evidence 显示性能裕度足够：

- 240 sample files synthetic parse/index：163.3ms / 1800ms。
- Projection rebuild：20.7ms / 1200ms。
- Common consumer queries：10.5ms / 1200ms。
- Prism tag/day aggregation：73.3ms / 900ms。
- UICore large list/rank render：10.2ms / 700ms。

## 发布体积

- `main.js`：817015 bytes。
- `styles.css`：110019 bytes。
- `dist/atom-1.3.0-rc.19.zip`：409461 bytes。

## 风险判断

- Runtime performance 当前不是瓶颈。
- CSS 和 UI 单文件规模是未来维护瓶颈。
- 官网 rc mismatch 已在当前工作区修复，但仍应在 website/docs 独立提交落地后再对外发布官网。
- Projection legacy mirror 是已登记兼容债，不能在没有 consumer audit / migration / rollback 证据前删除。

## 发布前最低建议

1. 将已通过 `website:check` 的官网 rc19 对齐变更拆成独立 website/docs 提交。
2. 确认 rc19 release evidence 是否全部入库，尤其 install/performance/acceptance 结果。
3. 清理 `.codegraph` 和 generated website dist，避免本地状态混入审查。
4. 对官网 smoke 生成的 PNG/JSON/MD 建立明确保留策略。
5. 不要把 line-ending 统一、官网、runtime hardening、release evidence 混成一个提交。
