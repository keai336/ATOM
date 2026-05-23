import { endpoint, field, formatNumber, numberValue, objectAction, selectField, textValue, viewAction, type AppActionTemplate } from "../app-action-helpers";

export const personActions: AppActionTemplate[] = [
  objectAction("person.create", "person", "新建人物", "创建人物对象页，用于人物画像、生日提醒和社交活动聚合。", "人物", [
    field("birthday", "生日", "date", false, ""),
    selectField("birthdayType", "生日类型", [["公历", "公历"], ["农历", "农历"]], "公历"),
    selectField("relation", "关系", [["朋友", "朋友"], ["家人", "家人"], ["同事", "同事"], ["重要联系人", "重要联系人"], ["其他", "其他"]], "朋友"),
    field("importance", "重要度", "number", false, 3)
  ], (values) => [
    "---",
    "tags: [人物]",
    "status: active",
    `birthday: ${textValue(values.birthday, "")}`,
    `birthdayType: ${textValue(values.birthdayType, "公历")}`,
    `relation: ${textValue(values.relation, "朋友")}`,
    `importance: ${formatNumber(numberValue(values.importance, 3))}`,
    "---",
    "",
    `# ${textValue(values.name, "新人物")}`,
    ""
  ].join("\n"), ["person object", "personSummary", "person-profile", "person-compass"], "person:person.object", {
    inputs: [endpoint("object", "person", "人物对象")],
    outputs: [
      endpoint("object", "person", "人物对象页"),
      endpoint("resource", "personSummary", "人物汇总"),
      endpoint("template", "person:person.object", "人物对象模板"),
      endpoint("view", "person.profile", "人物画像")
    ]
  }),
  viewAction("person.profile", "person", "插入人物画像", "插入人物画像视图。", "person-profile", "person:person.profile-view", ["person object", "personSummary", "person-profile"], {
    inputs: [
      endpoint("object", "person", "人物对象"),
      endpoint("resource", "personSummary", "人物汇总")
    ],
    outputs: [
      endpoint("template", "person:person.profile-view", "人物画像模板"),
      endpoint("view", "person.profile", "人物画像")
    ]
  }),
  viewAction("person.collection", "person", "插入人物罗盘", "插入人物集合视图。", "person-compass", "person:person.collection-view", ["personSummary", "person-compass"], {
    inputs: [endpoint("resource", "personSummary", "人物汇总")],
    outputs: [
      endpoint("template", "person:person.collection-view", "人物集合模板"),
      endpoint("view", "person.collection", "人物罗盘")
    ]
  })
];
