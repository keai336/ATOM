import { appField, appTemplate } from "../../app-contract-helpers";

export const projectObjectTemplate = appTemplate(
  "project.object",
  "Project page",
  "Create a project object page skeleton.",
  "object",
  `---
tags: [{{supertag}}]
status: {{status}}
goal: {{goal}}
budget: {{budget}}
progress: {{progress}}
---

# {{name}}

## 字段说明与使用场景

- \`tags\`: 系统标签。值为 \`[项目]\`。标志该文件为项目实体，用于在系统项目雷达拓扑与大盘视图中进行汇总，由底层核心引擎进行统一检索和级联依赖管理。
- \`status\`: 项目状态。可选值为 \`active\`（进行中）、\`paused\`（暂停）、\`completed\`（已完成）、\`canceled\`（已取消）。将驱动“项目画像”与项目看板中的分类卡片流转。
- \`goal\`: 项目目标。以简短的话描述项目愿景与里程碑，会在项目看板的头部作为焦点展示。
- \`budget\`: 项目总预算。在“项目画像”和账目财务大盘中被消费，结合该项目关联的交易账单，实时计算并警示预算超支百分比。
- \`progress\`: 项目进度（0~100）。标志当前任务完成度，会以精美的环形进度条或线性进度条呈现在项目看板及项目集合视图中。
`,
  [
    appField("name", "Name", "string", true, "新项目"),
    appField("supertag", "Supertag", "string", true, "项目"),
    appField("status", "Status", "select", true, "active", ["active", "paused", "completed", "canceled"]),
    appField("goal", "Goal", "string", false, ""),
    appField("budget", "Budget", "number", false, 0),
    appField("progress", "Progress", "number", false, 0)
  ],
  "new-note"
);

