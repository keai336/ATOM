import { appField, appTemplate } from "../../app-contract-helpers";

export const projectObjectTemplate = appTemplate(
  "project.object",
  "Project page",
  "Create a project object page skeleton.",
  "object",
  "---\ntags: [{{supertag}}]\nstatus: active\n---\n# {{name}}\n",
  [
    appField("name", "Name", "string", true, "新项目"),
    appField("supertag", "Supertag", "string", true, "项目")
  ],
  "new-note"
);
