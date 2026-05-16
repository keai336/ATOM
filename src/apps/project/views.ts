import type { ViewRegistry } from "../../view/view-registry";
import { registerProjectCompassView } from "./views/project-compass";
import { registerProjectProfileView } from "./views/project-profile";

export function registerProjectAppViews(registry: ViewRegistry): void {
  registerProjectCompassView(registry);
  registerProjectProfileView(registry);
}
