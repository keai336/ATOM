import type { ViewRegistry } from "../../view/view-registry";
import { registerTaskCompassView } from "./views/task-compass";
import { registerTaskProfileView } from "./views/task-profile";

export function registerTaskAppViews(registry: ViewRegistry): void {
  registerTaskCompassView(registry);
  registerTaskProfileView(registry);
}
