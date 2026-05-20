import { appField, appTemplate } from "../../app-contract-helpers";

export const personObjectTemplate = appTemplate(
  "person.object",
  "Person page",
  "Create a person object page skeleton.",
  "object",
  `---
tags: [{{supertag}}]
status: active
birthday: {{birthday}}
birthdayType: {{birthdayType}}
relation: {{relation}}
importance: {{importance}}
---

# {{name}}

## 字段说明

- \`tags\`: 系统标签。值为 \`[人物]\`。这是人物识别的核心标识，用于将此页面归入系统的人物实体集合，由底层核心引擎进行统一检索和级联依赖管理。
- \`status\`: 人物状态。默认为 \`active\`。用于标识该人物当前是否在您的社交焦点中。
- \`birthday\`: 生日日期。格式为 \`YYYY-MM-DD\` 的日期。用于在“人物画像”和“日记系统”中进行生日提醒。
- \`birthdayType\`: 生日类型。选择“公历”或“农历”。底层算法会自动在公历/农历之间进行高精度换算，从而在当天的日记中精准显示生日岁数及祝福。
- \`relation\`: 关系类型。标识您与该人物的关系。它将在“人物画像”的关系网络拓扑和“社交大盘视图”中被消费，用来计算社交亲密度和联系频次。
- \`importance\`: 重要度分值（1~5）。用于为该人物分配社交权重，权重越高的人，在其生日或重要纪念日临近时，系统会在日记或看板中以更高的优先级和醒目的高亮状态进行强提示。
`,
  [
    appField("name", "Name", "string", true, "新人物"),
    appField("supertag", "Supertag", "string", true, "人物"),
    appField("birthday", "Birthday", "date", false, ""),
    appField("birthdayType", "Birthday Type", "select", true, "公历", ["公历", "农历"]),
    appField("relation", "Relation", "select", false, "朋友", ["朋友", "家人", "同事", "重要联系人", "其他"]),
    appField("importance", "Importance", "number", false, 3)
  ],
  "new-note"
);

