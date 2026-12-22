import type { SFSymbol } from "@/components/symbol";

export const NOTICE_ICON: Record<string, SFSymbol> = {
  recurring: "arrow.triangle.2.circlepath",
  reminder: "bell.fill",
  payment: "indianrupeesign.circle.fill",
  shared: "person.2.fill",
  chat: "bubble.left.fill",
};

/** "5 min ago", "Yesterday", "3 Dec". */
export function ago(at: unknown) {
  const d = new Date(String(at));
  const ms = Date.now() - d.getTime();
  if (ms < 60_000) return "Just now";
  if (ms < 3600_000) return `${Math.round(ms / 60_000)} min ago`;
  if (ms < 86_400_000 && d.getDate() === new Date().getDate())
    return d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  if (ms < 2 * 86_400_000) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
