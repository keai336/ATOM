# 任务契约

- `objectRef: task`
- `atomRef: event`, `relation: linkedToSelf`
- `atomRef: bill`, `relation: linkedToSelf`
- `atomRef: task`, `relation: linkedToSelf`
- `resource: taskSummary`
- `view: task.profile`
- `view: task.collection`

任务应用的查询边界是“链接到当前任务对象的原子”。共享原子定义由 core 注册，任务应用只声明引用和消费关系。
