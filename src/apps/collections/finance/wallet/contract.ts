import { CONTRACT_VERSIONS } from "../../../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../../../app-contract-helpers";
import { walletBillExampleTemplate, walletBillMinimalTemplate, walletObjectContentTemplate, walletObjectTemplate, walletViewTemplate } from "./templates";

export function createWalletApplicationContract(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "wallet",
    label: "Wallet",
    namespace: "wallet",
    version: CONTRACT_VERSIONS.wallet,
    description: "Money movement atoms, wallet object pages, wallet summaries, and wallet views.",
    bindings: {
      atoms: [{ type: "bill", atomRef: "bill", required: true, description: "BILL-style transaction or numeric money line." }],
      objects: [{ objectType: "wallet", objectRef: "wallet", supertags: ["钱包"], description: "Wallet profile page." }],
      extensions: [
        { namespace: "wallet", ownerType: "atom", required: true, description: "Parsed wallet transaction extension." },
        { namespace: "walletConfig", ownerType: "object", description: "Wallet frontmatter configuration." }
      ],
      tags: [{ tag: "贷款", role: "liability", description: "Marks a bill as loan/liability movement." }]
    },
    resources: {
      projections: [appProjection("walletSummary", "object", "Per-wallet balance, liability, activity, and future bill summary.", input)],
      metrics: [{ key: "wallet.hitCount", unit: "count", description: "Wallet contract extension count." }]
    },
    templates: [walletBillMinimalTemplate, walletBillExampleTemplate, walletObjectTemplate, walletObjectContentTemplate, walletViewTemplate],
    views: [
      appView("wallet.collection", "Wallet collection", "wallet-collection", "projection", ["wallet.view"]),
      appView("wallet.profile", "Wallet profile", "wallet-profile", "mixed", ["wallet.view"])
    ],
    docs: appDocs("Wallet", "Use bill atoms as source facts and wallet pages as object identities.", "BILL: 2026-05-15 -20 [[样例现金]] #记账", [
      appDocField("amount", "number", true, "Transaction amount. Negative means expense."),
      appDocField("wallet", "link", true, "Wallet target link.")
    ], ["Wallet projections are rebuildable from Markdown atoms and wallet object pages."])
  };
}
