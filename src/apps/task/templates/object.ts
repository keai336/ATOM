import { appField, appTemplate } from "../../app-contract-helpers";

export const taskObjectTemplate = appTemplate(
  "task.object",
  "Task page",
  "Create a task object page skeleton.",
  "object",
  "---\ntags: [{{supertag}}]\nstatus: active\n---\n# {{name}}\n",
  [
    appField("name", "Name", "string", true, "新任务"),
    appField("supertag", "Supertag", "string", true, "任务")
  ],
  "new-note"
);
