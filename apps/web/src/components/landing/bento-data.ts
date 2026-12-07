// Demo data for the landing page's feature bento.

export type RailId = "gpay" | "phonepe" | "paytm" | "cred" | "cash";
export type Period = "Day" | "Week" | "Month" | "Year";

export interface RailData {
  id: RailId;
  name: string;
  badge: string;
  color: string;
  activeColor: string;
  bgGlow: string;
  merchant: string;
  amount: string;
  category: string;
  timing: string;
  autoTag: string;
}

export const RAILS: RailData[] = [
  {
    id: "gpay",
    name: "Google Pay",
    badge: "UPI QR",
    color: "text-blue-500 border-blue-500/30 bg-blue-500/10",
    activeColor:
      "border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-500/25",
    bgGlow: "from-blue-500/10 to-transparent",
    merchant: "Nature Basket Provisions",
    amount: "₹1,450",
    category: "Groceries",
    timing: "Today, 10:45 AM",
    autoTag: "Google Pay UPI · QR Verified",
  },
  {
    id: "phonepe",
    name: "PhonePe",
    badge: "Auto-VPA",
    color: "text-purple-500 border-purple-500/30 bg-purple-500/10",
    activeColor:
      "border-purple-600 bg-purple-600 text-white shadow-md shadow-purple-500/25",
    bgGlow: "from-purple-500/10 to-transparent",
    merchant: "Swiggy Gourmet Feast",
    amount: "₹680",
    category: "Dining Out",
    timing: "Today, 01:15 PM",
    autoTag: "PhonePe UPI · Instant Auto-Tag",
  },
  {
    id: "paytm",
    name: "Paytm",
    badge: "Transit",
    color: "text-sky-500 border-sky-500/30 bg-sky-500/10",
    activeColor:
      "border-sky-700 bg-sky-700 text-white shadow-md shadow-sky-500/25",
    bgGlow: "from-sky-500/10 to-transparent",
    merchant: "Metro Transit Recharge",
    amount: "₹300",
    category: "Commute",
    timing: "Yesterday, 06:30 PM",
    autoTag: "Paytm Wallet · Fastag Linked",
  },
  {
    id: "cred",
    name: "CRED Pay",
    badge: "Rewards",
    color: "text-amber-500 border-amber-500/30 bg-amber-500/10",
    activeColor:
      "border-amber-700 bg-amber-700 text-white shadow-md shadow-amber-500/25",
    bgGlow: "from-amber-500/10 to-transparent",
    merchant: "Blue Tokai Coffee Reserve",
    amount: "₹360",
    category: "Work Cafe",
    timing: "Yesterday, 03:20 PM",
    autoTag: "CRED Pay · Cash-back Tracked",
  },
  {
    id: "cash",
    name: "Physical Cash",
    badge: "ATM Sync",
    color: "text-emerald-500 border-emerald-500/30 bg-emerald-500/10",
    activeColor:
      "border-emerald-700 bg-emerald-700 text-white shadow-md shadow-emerald-500/25",
    bgGlow: "from-emerald-500/10 to-transparent",
    merchant: "Local Kirana & Fruits",
    amount: "₹120",
    category: "Pocket Cash",
    timing: "Today, 08:30 AM",
    autoTag: "Bank ➔ Pocket Balance Offset",
  },
];

export const PERIOD_DATA: Record<
  Period,
  { delta: string; desc: string; bars: number[] }
> = {
  Day: {
    delta: "+₹420",
    desc: "Under daily spend target",
    bars: [35, 45, 20, 60, 25, 40, 30],
  },
  Week: {
    delta: "+12.4%",
    desc: "Surplus saved vs last week",
    bars: [50, 65, 40, 75, 45, 80, 55],
  },
  Month: {
    delta: "+18.6%",
    desc: "Retained vs previous month",
    bars: [60, 40, 85, 70, 95, 60, 80],
  },
  Year: {
    delta: "+₹1.65L",
    desc: "Cumulative net capital gain",
    bars: [40, 55, 70, 65, 85, 90, 100],
  },
};

export const BUDGET_LIMIT = 8000;
