# 应用文档

最后更新：2026-05-18

这里按应用和集合组织上层应用说明。

## 集合

- [财务集合](./finance/README.md)

## 专题文档

- [事件文档集](./events/README.md)

## 独立应用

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

事件目前不是独立 app package，而是由 `event` atom、activity infrastructure、事件视图和对象 app 消费共同组成。写作、契约和视图规则见 [事件文档集](./events/README.md)。
