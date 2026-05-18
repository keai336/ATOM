import type { AppPackageRegistry } from "../../app-registry";
import { eventsAppPackage } from "../manifest";

export function registerEventsAppPackage(registry: AppPackageRegistry): () => void {
  return registry.registerPackage(eventsAppPackage);
}
