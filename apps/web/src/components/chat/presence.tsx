import { format, isToday, isYesterday } from "date-fns";

import { cn } from "@/lib/utils";

/** "online", "last seen today at 4:05 pm", "last seen 3 Dec at 9:10 am". */
export function presenceLabel(p: {
  online: boolean;
  lastSeenAt: string | Date | null;
}) {
  if (p.online) return "online";
  if (!p.lastSeenAt) return null;
  const d = new Date(p.lastSeenAt);
  const t = format(d, "h:mm a").toLowerCase();
  if (isToday(d)) return `last seen today at ${t}`;
  if (isYesterday(d)) return `last seen yesterday at ${t}`;
  return `last seen ${format(d, "d MMM")} at ${t}`;
}

/** Wraps an avatar with the "online" dot in its corner. */
export function OnlineDot({
  online,
  children,
  className,
}: {
  online: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      {children}
      {online && (
        <span
          className="absolute right-0 bottom-0 size-3 rounded-full bg-income ring-2 ring-card"
          role="img"
          aria-label="Online"
        />
      )}
    </span>
  );
}
