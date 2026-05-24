# 契约

最后更新：2026-05-24

契约定义 app 的语义边界、模板、视图和资源约定。

## 关注点

- 应用拥有的语义。
- 应用消费的语义。
- 模板和视图的入口。

## 事件契约边界

当前 `1.1.0-beta.9` 中，事件与日记已经是内置 `events` app package。它不定义私有 `event` atom，而是消费共享 `event` / `bill` atom，并通过基础设施 contract 和对象 app 协同：

- `activity` 绑定 `event-stream` 和 `diary-profile`。
- `calendar-heatmap` 绑定日历热力视图。
- `emotion-chart` 绑定情绪趋势视图。
- `person`、`project`、`task` app 通过对象链接消费事件，但不拥有 `event` atom。

应用契约应该声明自己如何消费事件，而不是重新定义事件原子。详见 [事件契约](../apps/events/contract.md)。
