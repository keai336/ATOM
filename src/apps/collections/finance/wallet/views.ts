import type { ViewRegistry } from "../../../../view/view-registry";
import { registerWalletCollectionView } from "./views/wallet-collection";
import { registerWalletProfileView } from "./views/wallet-profile";

export function registerWalletAppViews(registry: ViewRegistry): void {
  registerWalletCollectionView(registry);
  registerWalletProfileView(registry);
}
