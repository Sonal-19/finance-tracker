import type { SFSymbol } from "expo-symbols";

/**
 * The web stores Lucide icon names on categories, accounts and books
 * (`ICONS` in `components/common/category-icon.tsx`). This is the same list
 * drawn with SF Symbols, so both apps read and write the same names.
 */
export const ICON_SYMBOLS: Record<string, SFSymbol> = {
  users: "person.2.fill",
  "credit-card": "creditcard.fill",
  "party-popper": "party.popper.fill",
  cake: "birthday.cake.fill",
  music: "music.note",
  tent: "tent.fill",
  flame: "flame.fill",
  heart: "heart.fill",
  briefcase: "briefcase.fill",
  laptop: "laptopcomputer",
  store: "storefront.fill",
  percent: "percent",
  "trending-up": "chart.line.uptrend.xyaxis",
  gift: "gift.fill",
  "rotate-ccw": "arrow.counterclockwise",
  "plus-circle": "plus.circle.fill",
  home: "house.fill",
  "shopping-basket": "basket.fill",
  utensils: "fork.knife",
  "heart-pulse": "heart.text.square.fill",
  plane: "airplane",
  "shopping-bag": "bag.fill",
  receipt: "receipt.fill",
  fuel: "fuelpump.fill",
  "graduation-cap": "graduationcap.fill",
  clapperboard: "film.fill",
  landmark: "building.columns.fill",
  shield: "shield.fill",
  sparkles: "sparkles",
  "circle-ellipsis": "ellipsis.circle.fill",
  "shopping-cart": "cart.fill",
  coffee: "cup.and.saucer.fill",
  car: "car.fill",
  bus: "bus.fill",
  bike: "bicycle",
  smartphone: "iphone",
  wifi: "wifi",
  zap: "bolt.fill",
  tv: "tv.fill",
  shirt: "tshirt.fill",
  pill: "pills.fill",
  dumbbell: "dumbbell.fill",
  baby: "figure.and.child.holdinghands",
  "paw-print": "pawprint.fill",
  "book-open": "book.fill",
  wrench: "wrench.and.screwdriver.fill",
  wallet: "wallet.bifold.fill",
  banknote: "banknote.fill",
  "piggy-bank": "dollarsign.bank.building.fill",
  target: "target",
  circle: "circle.fill",
};

export const ICON_NAMES = Object.keys(ICON_SYMBOLS);

/** Whether the icon name has a symbol (else `symbolFor` gives a plain dot). */
export const hasSymbol = (icon?: string | null) =>
  !!icon && !!ICON_SYMBOLS[icon];

export const symbolFor = (icon?: string | null): SFSymbol =>
  (icon && ICON_SYMBOLS[icon]) || "circle.fill";

/** Same swatches as the web's colour picker. */
export const COLORS = [
  "#16a34a",
  "#0d9488",
  "#0891b2",
  "#0ea5e9",
  "#2563eb",
  "#4f46e5",
  "#7c3aed",
  "#a855f7",
  "#d946ef",
  "#db2777",
  "#e11d48",
  "#dc2626",
  "#ea580c",
  "#f97316",
  "#eab308",
  "#78716c",
  "#64748b",
  "#0f766e",
];

export type AccountType = "bank" | "cash" | "credit_card" | "wallet" | "other";

export const ACCOUNT_TYPES: {
  value: AccountType;
  label: string;
  icon: string;
  color: string;
}[] = [
  { value: "bank", label: "Bank account", icon: "landmark", color: "#2563eb" },
  { value: "cash", label: "Cash", icon: "banknote", color: "#16a34a" },
  {
    value: "credit_card",
    label: "Credit card",
    icon: "credit-card",
    color: "#7c3aed",
  },
  {
    value: "wallet",
    label: "Wallet / UPI app",
    icon: "wallet",
    color: "#0ea5e9",
  },
  { value: "other", label: "Other", icon: "piggy-bank", color: "#64748b" },
];

export const accountTypeLabel = (t: string) =>
  ACCOUNT_TYPES.find((x) => x.value === t)?.label ?? t;

export const BOOK_ICONS = [
  "book-open",
  "home",
  "briefcase",
  "users",
  "heart",
  "store",
  "laptop",
  "baby",
  "car",
  "plane",
  "graduation-cap",
  "wallet",
];

/** For events (trips, weddings, festivals); all in `ICON_SYMBOLS`. */
export const EVENT_ICONS = [
  "party-popper",
  "plane",
  "tent",
  "cake",
  "gift",
  "heart",
  "music",
  "flame",
  "sparkles",
  "home",
  "briefcase",
  "graduation-cap",
] as const;
