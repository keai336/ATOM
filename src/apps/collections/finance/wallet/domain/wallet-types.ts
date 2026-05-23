import type { AtomRecord } from "../../../../../types";

export interface WalletCollectionBill {
  atomId: string;
  date: string;
  value: number;
  wallet: string;
  walletPath: string;
  sourcePath: string;
  line?: number;
  displayParts: AtomRecord["displayParts"];
  description: string;
  displayText: string;
  type: string;
}

export type WalletRepaymentBillType = "manual" | "installment" | "repayment";

export interface WalletRepaymentBill {
  date: string;
  value: number;
  type: WalletRepaymentBillType;
  atomId?: string;
  sourcePath?: string;
  line?: number;
  displayParts?: AtomRecord["displayParts"];
  description?: string;
  displayText?: string;
}

export interface WalletCollectionTransaction {
  atomId: string;
  date: string;
  occurredAt?: number;
  value: number;
  wallet: string;
  walletPath: string;
  sourcePath: string;
  line?: number;
  displayText: string;
  description: string;
  type: "balance" | "loan";
  tags: string[];
  displayParts: AtomRecord["displayParts"];
}

export interface WalletLedger {
  futureBills: WalletCollectionBill[];
  recentTransactions: WalletCollectionTransaction[];
}

export interface WalletConfig {
  initialBalance?: number | null;
  creditLimit?: number | null;
  repaymentTerms?: number[] | null;
  repaymentDay?: number | null;
  billingDay?: number | null;
  [key: string]: unknown;
}

export interface WalletSummary {
  currentBalance: number;
  positiveBalance: number;
  debt: number;
  liabilities: number;
  creditLimit: number;
  availableCredit: number;
  futureInflow: number;
  futureOutflow: number;
  netWorth: number;
  initialBalance: number;
}

export type WalletProjectionPayload = WalletSummary & {
  objectId: string;
  objectType: string;
  name: string;
  sourcePath: string;
  atomCount: number;
  eventCount: number;
  transactionCount: number;
};

export interface WalletTagRecord {
  tag: string;
}
