import { appField, appTemplate } from "../../app-contract-helpers";

export const walletObjectTemplate = appTemplate(
  "wallet.object",
  "Wallet page",
  "Create a wallet object page skeleton.",
  "object",
  "---\ntags: [钱包]\ntype: cash\ninitialBalance: 0\n---\n# {{name}}\n",
  [appField("name", "Name", "string", true, "新钱包")],
  "new-note"
);
