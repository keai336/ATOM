import { appField, appTemplate } from "../../../../app-contract-helpers";

export const livingCostAtomTemplate = appTemplate(
  "living-cost.atom",
  "Living-cost bill",
  "Insert a bill with LIFE allocation.",
  "atom",
  "- [[{{wallet}}]] 订阅服务 #生活成本\n  - {{amount}}\n  - BILL:{{date}}; LIFE:{{days}}\n",
  [
    appField("date", "Date", "date", true, "{{today}}"),
    appField("amount", "Amount", "number", true, -30),
    appField("wallet", "Wallet", "string", true, "样例现金"),
    appField("days", "Days", "number", true, 1)
  ],
  "editor",
  { actionId: "living-cost.record", mode: "simple", category: "record" }
);
