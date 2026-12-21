import {
  contrast,
  normalizeHex,
  type Palette,
  type ThemeProblem,
  type ThemeToken,
} from "$/lib/utils/theme";
import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** The number shown beside a colour: its contrast where it's used. */
function measure(token: ThemeToken, p: Palette) {
  switch (token) {
    case "background":
    case "card":
      return contrast(p.foreground, p[token]);
    case "border":
    case "chartIncome":
    case "chartExpense":
      return contrast(p[token], p.card);
    default:
      return Math.min(
        contrast(p[token], p.card),
        contrast(p[token], p.background),
      );
  }
}

export function TokenRow({
  token,
  label,
  hint,
  color,
  palette,
  problems,
  changed,
  onChange,
}: {
  token: ThemeToken;
  label: string;
  hint: string;
  color: string;
  palette: Palette;
  problems: ThemeProblem[];
  changed: boolean;
  onChange: (color: string | null) => void;
}) {
  const [text, setText] = useState(color);
  useEffect(() => setText(color), [color]);
  const level = problems.some((p) => p.level === "error")
    ? "error"
    : problems.length
      ? "warn"
      : "ok";
  const ratio = measure(token, palette);
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2.5 rounded-xl border p-2",
        level === "error" && "border-destructive/50",
      )}
      title={problems.map((p) => p.message).join("\n") || undefined}
    >
      <label
        className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border"
        style={{ backgroundColor: color }}
      >
        <span className="sr-only">Pick {label}</span>
        <input
          type="color"
          value={color}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      {/* Narrow screens: the label keeps its line and the controls wrap
          under it, right-aligned. */}
      <div className="min-w-0 flex-1 basis-36">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="truncate text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2.5">
        <Input
          aria-label={`${label} hex`}
          value={text}
          maxLength={7}
          spellCheck={false}
          className="h-8 w-22 shrink-0 px-2 font-mono text-xs md:h-8"
          aria-invalid={!normalizeHex(text)}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex && e.target.value.replace("#", "").length === 6)
              onChange(hex);
          }}
          onBlur={() => {
            const hex = normalizeHex(text);
            if (hex) onChange(hex);
            else setText(color);
          }}
        />
        <span
          className={cn(
            "tabular w-12 shrink-0 text-right text-xs font-semibold",
            level === "ok" && "text-income",
            level === "warn" && "text-warning",
            level === "error" && "text-destructive",
          )}
        >
          {ratio.toFixed(1)}:1
        </span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className={cn("size-7 shrink-0", !changed && "invisible")}
          aria-label={`Reset ${label}`}
          onClick={() => onChange(null)}
        >
          <RotateCcw className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
