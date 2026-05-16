import { appField, appTemplate } from "../../app-contract-helpers";

export const personObjectTemplate = appTemplate(
  "person.object",
  "Person page",
  "Create a person object page skeleton.",
  "object",
  "---\ntags: [{{supertag}}]\nstatus: active\n---\n# {{name}}\n",
  [
    appField("name", "Name", "string", true, "新人物"),
    appField("supertag", "Supertag", "string", true, "人物")
  ],
  "new-note"
);
