import { appField, appTemplate } from "../../app-contract-helpers";

export const projectObjectTemplate = appTemplate(
  "project.object",
  "Project page",
  "Create a project object page skeleton.",
  "object",
  `---
tags: [{{supertag}}]
status: {{status}}
项目标签: {{projectTag}}
期望努力值: {{expectedEffort}}
期望投入值: {{expectedCost}}
goal: {{goal}}
---

# {{name}}

## 字段说明与使用场景

- \`tags\`: 系统标签。值为 \`[项目]\`。标志该文件为项目实体，用于大盘视图中进行汇总，由底层核心引擎进行统一检索。
- \`status\`: 项目状态。标志是否为归档状态。可选值为 \`active\`（活跃/其他）、\`归档\`（已归档）。状态为“归档”时，项目会被收纳入罗盘的已归档分组中。
- \`项目标签\`: 项目的自定义分组/分类标签（例如：健康、学习、工作）。将在罗盘视图的下拉框中自动抽取，提供极其流畅的精细过滤功能。
- \`期望努力值\`: 期望投入的精力时间（小时）。可填入期望的课时数或努力指数，与项目关联的互动时间进行对比，动态得出“时间投入比”。
- \`期望投入值\`: 项目金钱投入的上限预算。将结合项目相关的交易数据，实时算出并展示“金钱投入比”，并在投入超标时提供警告指示。
- \`goal\`: 项目目标。以简短的话描述项目愿景。
`,
  [
    appField("name", "Name", "string", true, "新项目"),
    appField("supertag", "Supertag", "string", true, "项目"),
    appField("status", "Status", "select", true, "active", ["active", "归档"]),
    appField("projectTag", "Project Tag", "string", false, "健康"),
    appField("expectedEffort", "Expected Effort", "number", false, 100),
    appField("expectedCost", "Expected Cost", "number", false, 5000),
    appField("goal", "Goal", "string", false, "")
  ],
  "new-note"
);

