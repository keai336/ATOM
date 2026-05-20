import { appField, appTemplate } from "../../../../app-contract-helpers";

export const walletBillExampleTemplate = appTemplate(
  "wallet.bill.example",
  "Bill with source",
  "Insert a richer bill with source evidence.",
  "example",
  "- [[{{wallet}}]] 日常支出 #记账\n  - {{amount}}\n  - BILL:{{date}}; SOURCE:[[{{source}}]]\n",
  [
    appField("date", "Date", "date", true, "{{today}}"),
    appField("amount", "Amount", "number", true, -36),
    appField("wallet", "Wallet", "string", true, "样例现金"),
    appField("source", "Source note", "string", false, "发票或订单")
  ]
);
