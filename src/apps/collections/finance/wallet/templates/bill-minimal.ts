import { appField, appTemplate } from "../../../../app-contract-helpers";

export const walletBillMinimalTemplate = appTemplate(
  "wallet.bill.minimal",
  "Minimal bill",
  "Insert a minimal wallet bill atom.",
  "atom",
  "- [[{{wallet}}]] 日常支出 #记账\n  - {{amount}}\n  - BILL:{{date}}",
  [
    appField("date", "Date", "date", true, "{{today}}"),
    appField("amount", "Amount", "number", true, -10),
    appField("wallet", "Wallet", "string", true, "样例现金")
  ],
  "editor",
  { actionId: "wallet.bill", mode: "simple", category: "record" }
);
