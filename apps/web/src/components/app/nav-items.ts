import type { ShortcutAction } from "$/lib/utils/shortcuts";
import {
  ArrowLeftRight,
  BellRing,
  BookOpen,
  Bot,
  Landmark,
  LayoutDashboard,
  MessagesSquare,
  PartyPopper,
  PieChart,
  Repeat,
  Settings,
  ShieldCheck,
  Tags,
  Target,
  Users,
  Wallet,
} from "lucide-react";

export const NAV = [
  {
    to: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    shortcut: "goDashboard",
  },
  {
    to: "/transactions",
    label: "Transactions",
    icon: ArrowLeftRight,
    shortcut: "goTransactions",
  },
  {
    to: "/accounts",
    label: "Payment methods",
    icon: Landmark,
    shortcut: "goAccounts",
  },
  { to: "/books", label: "Books", icon: BookOpen, shortcut: "goBooks" },
  { to: "/reports", label: "Reports", icon: PieChart, shortcut: "goReports" },
  { to: "/events", label: "Events", icon: PartyPopper, shortcut: "goEvents" },
  { to: "/split", label: "Split & share", icon: Users, shortcut: "goSplit" },
  { to: "/chat", label: "Chats", icon: MessagesSquare },
  { to: "/budgets", label: "Budgets", icon: Wallet, shortcut: "goBudgets" },
  { to: "/goals", label: "Savings goals", icon: Target, shortcut: "goGoals" },
  {
    to: "/recurring",
    label: "Recurring",
    icon: Repeat,
    shortcut: "goRecurring",
  },
  { to: "/reminders", label: "Reminders", icon: BellRing },
  {
    to: "/categories",
    label: "Categories",
    icon: Tags,
    shortcut: "goCategories",
  },
  { to: "/agents", label: "Agents", icon: Bot },
  {
    to: "/settings",
    label: "Settings",
    icon: Settings,
    shortcut: "goSettings",
  },
] as const;

const ADMIN_HOME = {
  to: "/admin",
  label: "Admin console",
  icon: ShieldCheck,
} as const;

type NavUser = { role?: string } | null | undefined;

export const homeFor = (user: NavUser) =>
  user?.role === "admin" ? ADMIN_HOME.to : "/dashboard";

export type NavItem = {
  to: (typeof NAV)[number]["to"] | typeof ADMIN_HOME.to;
  label: string;
  icon: (typeof NAV)[number]["icon"] | typeof ADMIN_HOME.icon;
  shortcut?: ShortcutAction;
};

export const navFor = (user: NavUser): NavItem[] =>
  user?.role === "admin" ? [...NAV, ADMIN_HOME] : [...NAV];
