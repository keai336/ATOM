import type { AppPackageManifest } from "../../../app-registry";

export const walletAppPackage: AppPackageManifest = {
  id: "wallet",
  title: "钱包",
  version: "1",
  description: "钱包对象消费链接到自身的账单原子，产出余额、贷款、可用额度和账单资源。",
  atomRefs: ["bill"],
  objectRefs: ["wallet"],
  contracts: ["wallet"],
  consumes: [
    {
      atomRef: "bill",
      extensionRef: "wallet",
      relation: "linkedToSelf",
      description: "钱包对象只消费链接到自己的账单原子。"
    },
    {
      objectRef: "wallet",
      resourceRef: "walletSummary",
      relation: "resourceOfObject",
      description: "钱包资源归属于钱包对象。"
    }
  ],
  resources: ["walletSummary", "walletLedger"],
  views: ["wallet.profile", "wallet.collection"],
  templates: ["wallet.bill.minimal", "wallet.object", "wallet.object.content", "wallet.view"],
  actions: ["wallet.create", "wallet.bill", "wallet.view"],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the wallet app package with core." },
    { id: "actions", path: "actions.ts", kind: "utility", description: "Declares wallet-owned user actions." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns wallet application contract metadata and template bindings." },
    { id: "runtime-contract", path: "contracts/runtime.ts", kind: "runtime-contract", description: "Parses wallet bill and wallet object config extensions." },
    { id: "domain", path: "domain/index.ts", kind: "utility", description: "Owns wallet summary, liability, repayment, and ledger interpretation." },
    { id: "view", path: "views.ts", kind: "view", description: "Registers wallet profile and collection views." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "bill atom -> wallet object -> walletSummary -> wallet profile / wallet collection"
};
