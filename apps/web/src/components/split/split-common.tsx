import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

const AVATAR_COLORS = [
  "#0d9488",
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#16a34a",
  "#0891b2",
  "#b45309",
];

/** Someone's avatar as the API sends it (people, chat rooms, members). */
export type Face = {
  kind: "initials" | "emoji" | "photo";
  emoji: string | null;
  bg: string | null;
  photo: string | null;
};

/**
 * A person's avatar: their own photo or emoji (`face`) when they're on
 * SpentOwl and set one (the photo needs their `userId`), else initials on a
 * colour picked by `id`.
 */
export function PersonAvatar({
  name,
  id,
  face,
  userId,
  className,
}: {
  name: string;
  id?: number | null;
  face?: Face | null;
  userId?: number | null;
  className?: string;
}) {
  const box = cn(
    "grid size-10 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-semibold text-white",
    className,
  );
  if (face?.kind === "photo" && face.photo && userId)
    return (
      <span className={box}>
        <img
          src={`/api/users/${userId}/avatar/${face.photo}`}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      </span>
    );
  if (face?.kind === "emoji" && face.emoji)
    return (
      <span
        className={cn(box, "bg-primary [container-type:size]")}
        style={face.bg ? { backgroundColor: face.bg } : undefined}
      >
        <span className="text-[56cqw] leading-none" aria-hidden>
          {face.emoji}
        </span>
      </span>
    );
  const initials = name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  const color = id ? AVATAR_COLORS[id % AVATAR_COLORS.length] : "#64748b";
  return (
    <span className={box} style={{ backgroundColor: color }}>
      {initials || "?"}
    </span>
  );
}

/** A bill's state next to its name: disputed, or waiting for an answer. */
export function BillPill({
  tone = "warn",
  title,
  children,
}: {
  tone?: "warn" | "quiet";
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={title}
      className={cn(
        "shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold",
        tone === "warn" ? "bg-warning/15" : "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/** "owes you ₹500" / "you owe ₹200" / "settled up" for a person's net balance. */
export function BalanceLabel({
  net,
  className,
  align = "right",
}: {
  net: number;
  className?: string;
  align?: "left" | "right";
}) {
  const settled = Math.abs(net) < 0.005;
  return (
    <div
      className={cn(align === "right" ? "text-right" : "text-left", className)}
    >
      <p className="text-[11px] text-muted-foreground">
        {settled ? "settled up" : net > 0 ? "owes you" : "you owe"}
      </p>
      {!settled && (
        <p
          className={cn(
            "tabular font-semibold",
            net > 0 ? "text-income" : "text-expense",
          )}
        >
          {formatAmount(Math.abs(net))}
        </p>
      )}
    </div>
  );
}
