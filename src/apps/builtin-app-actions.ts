import type { AppActionTemplate } from "./app-action-helpers";
import { financeActions } from "./collections/finance/finance/actions";
import { livingCostActions } from "./collections/finance/living-cost/actions";
import { walletActions } from "./collections/finance/wallet/actions";
import { eventsActions } from "./events/actions";
import { personActions } from "./person/actions";
import { projectActions } from "./project/actions";
import { taskActions } from "./task/actions";

export interface BuiltInAppActionGroup {
  appId: string;
  actions: AppActionTemplate[];
}

export function builtInAppActionGroups(): BuiltInAppActionGroup[] {
  return [
    { appId: "wallet", actions: walletActions },
    { appId: "living-cost", actions: livingCostActions },
    { appId: "events", actions: eventsActions },
    { appId: "person", actions: personActions },
    { appId: "project", actions: projectActions },
    { appId: "task", actions: taskActions },
    { appId: "finance", actions: financeActions }
  ];
}

export function builtInAppActions(): AppActionTemplate[] {
  return builtInAppActionGroups().flatMap((group) => group.actions);
}
