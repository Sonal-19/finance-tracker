import { AlertTriangle, PiggyBank, SmartphoneNfc, Users } from "lucide-react";

// Demo data for the landing page's payment slip simulator.

export type SlipType = "upi" | "budget" | "split" | "goal";

export interface UpiOption {
  id: string;
  name: string;
  account: string;
  badgeBg: string;
  badgeText: string;
  ref: string;
  note: string;
}

export const UPI_OPTIONS: UpiOption[] = [
  {
    id: "gpay",
    name: "Google Pay",
    account: "HDFC Salary Bank (**3210)",
    badgeBg:
      "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    badgeText: "UPI · Google Pay",
    ref: "FT-UPI-8942001",
    note: "Instant QR scan payment. Auto-allocated to Grocery cap.",
  },
  {
    id: "phonepe",
    name: "PhonePe",
    account: "ICICI Savings A/c (**7418)",
    badgeBg:
      "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/25",
    badgeText: "UPI · PhonePe",
    ref: "FT-UPI-7712390",
    note: "Merchant VPA payment verified. Zero OTP wait time.",
  },
  {
    id: "paytm",
    name: "Paytm UPI",
    account: "Paytm Payments Bank / Wallet",
    badgeBg: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/25",
    badgeText: "UPI · Paytm",
    ref: "FT-UPI-5521908",
    note: "Soundbox verified. Wallet & bank balance linked.",
  },
  {
    id: "cash",
    name: "Cash in Wallet",
    account: "Physical Pocket Cash",
    badgeBg:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25",
    badgeText: "Physical Cash",
    ref: "FT-CASH-00142",
    note: "Cash withdrawn from ATM auto-synced to pocket balance.",
  },
];

export const SLIP_TABS: {
  id: SlipType;
  label: string;
  icon: typeof SmartphoneNfc;
  badge: string;
}[] = [
  {
    id: "upi",
    label: "UPI & Cash Slip",
    icon: SmartphoneNfc,
    badge: "Instant Tags",
  },
  {
    id: "budget",
    label: "Smart Budget Alert",
    icon: AlertTriangle,
    badge: "Pacing Warning",
  },
  {
    id: "split",
    label: "Group Trip Split",
    icon: Users,
    badge: "Zero IOU Stress",
  },
  {
    id: "goal",
    label: "Savings Milestone",
    icon: PiggyBank,
    badge: "Target Compounding",
  },
];

export const UPI_AMOUNT = 1450;
export const BUDGET_CAP = 8000;
export const TOTAL_BILL = 14000;
export const YOUR_SHARE = 3500;
export const GOAL_SAVED = 225000;
export const GOAL_TARGET = 300000;

export const MEMBERS = [
  { id: "rahul", name: "Rahul Verma", share: 3500, phone: "+91 98210 ••••4" },
  { id: "priya", name: "Priya Sharma", share: 3500, phone: "+91 97120 ••••8" },
  { id: "amit", name: "Amit Patel", share: 3500, phone: "+91 99340 ••••1" },
];

export type Settled = Record<string, boolean>;

export const budgetPctOf = (spend: number) =>
  Math.round((spend / BUDGET_CAP) * 100);
export const goalSavedOf = (extra: number) =>
  Math.min(GOAL_TARGET, GOAL_SAVED + extra);
