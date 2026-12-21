import {
  contrast,
  MODE_LABEL,
  resolvePalette,
  THEME_MODES,
  THEME_PRESETS,
  THEME_TOKENS,
  type ThemeColors,
  type ThemeMode,
  type ThemeProblem,
  themeProblems,
  type ThemeToken,
} from "$/lib/utils/theme";
import { AlertTriangle, Check, CircleX } from "lucide-react";
import { useState } from "react";

import { Segmented } from "@/components/common/segmented";
import { cn } from "@/lib/utils";

import { ThemePreview } from "./theme-preview";
import { TokenRow } from "./theme-token-row";

const MODE_KEY = { light: "LIGHT", dark: "DARK", amoled: "AMOLED" } as const;

export const EMPTY_THEME: ThemeColors = {
  PRESET: "",
  LIGHT: {},
  DARK: {},
  AMOLED: {},
};

/** Every problem per mode for colours at one level (`below` = the admin's
 * colours when editing a user's, null when editing the admin's). */
export function themeReport(
  value: ThemeColors,
  below: Partial<ThemeColors> | null,
) {
  return Object.fromEntries(
    THEME_MODES.map((m) => {
      const p = below
        ? resolvePalette(m, below, value)
        : resolvePalette(m, value);
      return [m, themeProblems(p, m)];
    }),
  ) as Record<ThemeMode, ThemeProblem[]>;
}

export const hasErrors = (report: Record<ThemeMode, ThemeProblem[]>) =>
  THEME_MODES.some((m) => report[m].some((p) => p.level === "error"));

/**
 * Picks a preset and changes single colours per mode, with the contrast of
 * each one worked out as you go and a live preview. Used for the admin's
 * defaults (`below` null) and for a user's own colours on top of them.
 */
export function ThemeEditor({
  value,
  onChange,
  below,
  initialMode = "light",
}: {
  value: ThemeColors;
  onChange: (next: ThemeColors) => void;
  below: Partial<ThemeColors> | null;
  initialMode?: ThemeMode;
}) {
  const [mode, setMode] = useState<ThemeMode>(initialMode);
  const resolve = (m: ThemeMode, v: Partial<ThemeColors>) =>
    below ? resolvePalette(m, below, v) : resolvePalette(m, v);
  const palette = resolve(mode, value);
  // What "reset" goes back to: the preset alone, without single changes.
  const base = resolve(mode, { PRESET: value.PRESET });
  const report = themeReport(value, below);
  const problems = report[mode];
  const own = value[MODE_KEY[mode]];

  const setToken = (token: ThemeToken, color: string | null) => {
    const key = MODE_KEY[mode];
    const { [token]: _old, ...rest } = value[key];
    onChange({
      ...value,
      [key]:
        color && color !== base[token] ? { ...rest, [token]: color } : rest,
    });
  };

  const inheritedPreset = below?.PRESET || "teal";

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-medium">Accent</p>
        <div className="flex flex-wrap gap-2">
          {below && (
            <PresetSwatch
              label="Default"
              color={resolvePalette(mode, below).primary}
              active={!value.PRESET}
              onClick={() => onChange({ ...value, PRESET: "" })}
            />
          )}
          {THEME_PRESETS.map((p) => (
            <PresetSwatch
              key={p.id}
              label={p.label}
              color={mode === "light" ? p.light : p.dark}
              active={
                value.PRESET === p.id ||
                (!below && !value.PRESET && p.id === inheritedPreset)
              }
              onClick={() => onChange({ ...value, PRESET: p.id })}
            />
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Colours for</p>
          <Segmented
            size="sm"
            value={mode}
            onChange={setMode}
            options={THEME_MODES.map((m) => {
              const errors = report[m].filter(
                (p) => p.level === "error",
              ).length;
              return {
                value: m,
                label: (
                  <span className="flex items-center gap-1.5">
                    {MODE_LABEL[m]}
                    {errors > 0 && (
                      <span className="size-1.5 rounded-full bg-destructive" />
                    )}
                  </span>
                ),
              };
            })}
          />
        </div>

        <ThemePreview palette={palette} mode={mode} />

        <div className="grid gap-2">
          {THEME_TOKENS.map((t) => (
            <TokenRow
              key={t.id}
              token={t.id}
              label={t.label}
              hint={t.hint}
              color={palette[t.id]}
              palette={palette}
              problems={problems.filter((p) => p.token === t.id)}
              changed={t.id in own}
              onChange={(c) => setToken(t.id, c)}
            />
          ))}
        </div>

        {problems.length > 0 ? (
          <ul className="space-y-1.5 rounded-xl border p-3 text-sm">
            {problems.map((p) => (
              <li key={p.message} className="flex items-start gap-2">
                {p.level === "error" ? (
                  <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" />
                ) : (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                )}
                <span>
                  {p.message}
                  {p.level === "error" && (
                    <span className="text-muted-foreground">
                      {" "}
                      · must be fixed to save
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-sm text-income">
            <Check className="size-4" /> Everything in {MODE_LABEL[mode]} is
            easy to read, and the income and expense colours stay apart for
            colour-blind eyes.
          </p>
        )}
      </div>
    </div>
  );
}

function PresetSwatch({
  label,
  color,
  active,
  onClick,
}: {
  label: string;
  color: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-accent text-accent-foreground"
          : "hover:bg-muted",
      )}
    >
      <span
        className="grid size-6 place-items-center rounded-full"
        style={{ backgroundColor: color }}
      >
        {active && (
          <Check
            className="size-3.5"
            style={{
              color: contrast(color, "#ffffff") >= 3 ? "#ffffff" : "#000000",
            }}
          />
        )}
      </span>
      {label}
    </button>
  );
}
