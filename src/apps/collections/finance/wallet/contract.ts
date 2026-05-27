import { CONTRACT_VERSIONS } from "../../../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../../../app-contract-helpers";
import { WALLET_SUMMARY_FIELDS } from "./domain/wallet-projection-fields";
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
      projections: [appProjection("walletSummary", "object", "Per-wallet balance, liability, activity, and future bill summary.", input, WALLET_SUMMARY_FIELDS)],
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
    ], ["Wallet projections are rebuildable from Markdown atoms and wallet object pages."]),
    semanticDefinitions: {
      objectDefinitions: [{
        objectType: "wallet",
        supertags: ["钱包"],
        source: "parser-compat",
        description: "Wallet object identity currently recognized from frontmatter tags.",
        migrationTarget: "Parser should consume app-owned wallet object definitions instead of owning the default wallet supertag."
      }],
      protocolTokens: [
        {
          token: "#记账",
          aliases: ["#记账", "记账"],
          kind: "tag",
          source: "parser-compat",
          appliesToAtomTypes: ["bill"],
          description: "Journal tag signal used by wallet bill templates and parser compatibility to identify bill facts.",
          migrationTarget: "Parser should expose neutral tag/provenance while wallet/finance contracts own bill protocol tag semantics."
        },
        {
          token: "BILL",
          aliases: ["BILL"],
          kind: "directive",
          source: "parser-compat",
          appliesToAtomTypes: ["bill"],
          description: "Bill date directive attached to wallet transaction facts.",
          migrationTarget: "Parser should preserve neutral BILL protocol text while wallet contract owns date interpretation."
        },
        {
          token: "MULTI",
          aliases: ["MULTI"],
          kind: "directive",
          source: "runtime-contract",
          appliesToAtomTypes: ["bill"],
          description: "Installment directive interpreted by wallet repayment logic.",
          migrationTarget: "Wallet runtime contract owns installment semantics; parser should only preserve neutral protocol text."
        },
        {
          token: "REPAY/还款",
          aliases: ["REPAY", "还款"],
          kind: "protocol-line",
          source: "runtime-contract",
          appliesToAtomTypes: ["bill"],
          description: "Repayment schedule protocol interpreted by wallet repayment logic.",
          migrationTarget: "Wallet runtime contract owns repayment semantics; parser should only preserve neutral protocol text."
        }
      ]
    }
  };
}
