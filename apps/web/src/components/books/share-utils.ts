import { toast } from "sonner";

import { shareUrl } from "@/hooks/use-shares";
import { shortDate } from "@/lib/format";

/** "1 Sep 2026 – 30 Sep 2026", "from 1 Sep 2026", "until 30 Sep 2026". */
export function periodLabel(from: string | null, to: string | null) {
  if (from && to) return `${shortDate(from)} – ${shortDate(to)}`;
  if (from) return `from ${shortDate(from)}`;
  if (to) return `until ${shortDate(to)}`;
  return null;
}

export async function copyLink(token: string) {
  try {
    await navigator.clipboard.writeText(shareUrl(token));
    toast.success("Link copied");
  } catch {
    toast.error(
      "Couldn't copy. Open the link and copy it from the address bar.",
    );
  }
}
