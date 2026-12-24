import { formatDistanceToNow } from "date-fns";
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Crown,
  Search,
  ShieldCheck,
} from "lucide-react";
import type * as React from "react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const count = (n: number) => n.toLocaleString("en-IN");

export const ago = (d: string | Date | null | undefined) =>
  d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : "never";

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function useSearchText(onSettle?: () => void) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      onSettle?.();
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settle on typing only; a new onSettle each render must not restart the timer
  }, [text]);
  return { text, setText, q };
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 pl-9 md:h-9"
      />
    </div>
  );
}

export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (p: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft /> Prev
      </Button>
      <span className="text-sm text-muted-foreground">
        Page {page} of {pages}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next <ChevronRight />
      </Button>
    </div>
  );
}

export const pill =
  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function RoleBadge({
  role,
  master,
  always,
}: {
  role: "user" | "admin";
  master?: string | Date | null;
  always?: boolean;
}) {
  if (master)
    return (
      <span className={cn(pill, "bg-warning/15 text-warning")}>
        <Crown className="size-3" /> Master admin
      </span>
    );
  if (role !== "admin" && !always) return null;
  return (
    <span
      className={cn(
        pill,
        role === "admin"
          ? "bg-primary/12 text-primary"
          : "bg-muted text-muted-foreground",
      )}
    >
      {role === "admin" && <ShieldCheck className="size-3" />}
      {role === "admin" ? "Admin" : "User"}
    </span>
  );
}

export function StatusBadge({ status }: { status: "active" | "suspended" }) {
  if (status !== "suspended") return null;
  return (
    <span className={cn(pill, "bg-destructive/12 text-destructive")}>
      <Ban className="size-3" /> Suspended
    </span>
  );
}
