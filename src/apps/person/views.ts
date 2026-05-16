import type { ViewRegistry } from "../../view/view-registry";
import { registerPersonCompassView } from "./views/person-compass";
import { registerPersonProfileView } from "./views/person-profile";

export function registerPersonAppViews(registry: ViewRegistry): void {
  registerPersonCompassView(registry);
  registerPersonProfileView(registry);
}
