# 应用文档

最后更新：2026-05-24

这里按应用和集合组织上层应用说明。

## 集合

- [财务集合](./finance/README.md)

## 独立应用

- [事件与日记](./events/README.md)
- [人物](./person/README.md)
- [项目](./project/README.md)
- [任务](./task/README.md)

## 说明

每个 app 文档都要说明：

- 它拥有什么。
- 它消费什么。
- 它的模板是什么。
- 它的视图是什么。
- 它的入口文件在哪里。

事件与日记已经是内置 `events` app package。它不定义私有 `event` atom，而是消费共享 `event` / `bill` atom，并注册事件流、日记画像、活动热力图和情绪趋势等视图。写作、契约和视图规则见 [事件文档集](./events/README.md)。
