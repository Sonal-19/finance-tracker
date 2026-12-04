/**
 * What a new user starts with: categories, payment methods and one book.
 * Pure data, imported by the API's seeds and by the iOS app, which seeds an
 * account-free (on-device) user with exactly the same set.
 */

type Def = { name: string; icon: string; color: string };

export const DEFAULT_CATEGORIES: Record<"credit" | "debit", Def[]> = {
  credit: [
    { name: "Salary", icon: "briefcase", color: "#16a34a" },
    { name: "Freelance", icon: "laptop", color: "#0d9488" },
    { name: "Business", icon: "store", color: "#0891b2" },
    { name: "Interest", icon: "percent", color: "#2563eb" },
    { name: "Investment returns", icon: "trending-up", color: "#7c3aed" },
    { name: "Gift", icon: "gift", color: "#db2777" },
    { name: "Refund", icon: "rotate-ccw", color: "#ea580c" },
    { name: "Other income", icon: "plus-circle", color: "#64748b" },
  ],
  debit: [
    { name: "Room rent", icon: "home", color: "#dc2626" },
    { name: "Grocery", icon: "shopping-basket", color: "#16a34a" },
    { name: "Food & dining", icon: "utensils", color: "#f97316" },
    { name: "Medical", icon: "heart-pulse", color: "#e11d48" },
    { name: "Travel", icon: "plane", color: "#0ea5e9" },
    { name: "Shopping", icon: "shopping-bag", color: "#a855f7" },
    { name: "Bills & utilities", icon: "receipt", color: "#eab308" },
    { name: "Fuel", icon: "fuel", color: "#78716c" },
    { name: "Education", icon: "graduation-cap", color: "#4f46e5" },
    { name: "Entertainment", icon: "clapperboard", color: "#ec4899" },
    { name: "EMI / Loan", icon: "landmark", color: "#b91c1c" },
    { name: "Insurance", icon: "shield", color: "#0f766e" },
    { name: "Personal care", icon: "sparkles", color: "#d946ef" },
    { name: "Other expense", icon: "circle-ellipsis", color: "#64748b" },
  ],
};

export const DEFAULT_ACCOUNTS = [
  {
    name: "Bank account",
    type: "bank",
    icon: "landmark",
    color: "#2563eb",
    isDefault: true,
  },
  {
    name: "Cash",
    type: "cash",
    icon: "banknote",
    color: "#16a34a",
    isDefault: false,
  },
] as const;

export const DEFAULT_BOOK = {
  name: "Personal",
  icon: "book-open",
  color: "#2563eb",
} as const;
