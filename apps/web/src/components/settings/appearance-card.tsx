import type { GlassStyle, ThemeChoice, ThemeColors } from "$/lib/utils/theme";
import { useSelector } from "@tanstack/react-form";
import { Monitor, Moon, MoonStar, Sun } from "lucide-react";
import { useEffect } from "react";

import { SectionCard } from "@/components/app/section-card";
import {
  EMPTY_THEME,
  hasErrors,
  ThemeEditor,
  themeReport,
} from "@/components/app/theme-editor";
import { Segmented } from "@/components/common/segmented";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { usePublicConfig } from "@/hooks/use-passkeys";
import {
  useSaveUserConfig,
  useThemeChoice,
  useUserConfig,
} from "@/hooks/use-user-config";
import { glassOf, modeOf, useThemePreview } from "@/stores/theme-store";

const MODES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "amoled", label: "AMOLED", icon: MoonStar },
  { value: "system", label: "System", icon: Monitor },
];

const GLASS: { value: GlassStyle; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "frosted", label: "Frosted" },
  { value: "liquid", label: "Liquid" },
];

/** Why this device shows less glass than was picked, if it does. */
function glassNote(glass: GlassStyle) {
  const shown = glassOf(glass);
  if (glass === shown) return null;
  if (shown === "off")
    return "Off on this device: your system asks for reduced transparency.";
  return "Shown frosted here: bending needs Chrome, Edge or Android, and no reduced motion.";
}

const same = (a: ThemeColors, b: ThemeColors) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Light / dark / AMOLED and glass (saved as you pick), and the user's own
 * colours over the admin's (a form: edit, then save or cancel). */
export function AppearanceCard() {
  const { theme, systemDark, setTheme, setSystemDark, glass, setGlass } =
    useThemeChoice();
  const admin = usePublicConfig().data?.theme ?? {};
  const config = useUserConfig().data;
  const save = useSaveUserConfig();
  const setPreview = useThemePreview((s) => s.setPreview);
  const saved: ThemeColors = config
    ? {
        PRESET: config.THEME.PRESET,
        LIGHT: config.THEME.LIGHT,
        DARK: config.THEME.DARK,
        AMOLED: config.THEME.AMOLED,
      }
    : EMPTY_THEME;

  // `saved` is the default: until the user edits, a newer saved theme
  // (another device, "Use defaults") shows as it arrives.
  const form = useAppForm({
    defaultValues: { colors: saved },
    onSubmit: async ({ value, formApi }) => {
      try {
        await save.mutateAsync({ THEME: value.colors });
      } catch {
        return; // the mutation's onError already told the user
      }
      formApi.reset(value); // untouched again: follows the saved theme
    },
  });
  const colors = useSelector(form.store, (s) => s.values.colors);
  const dirty = !same(colors, saved);
  const custom =
    !!colors.PRESET ||
    [colors.LIGHT, colors.DARK, colors.AMOLED].some(
      (p) => Object.keys(p).length,
    );

  // The colours being edited show across the whole app until saved.
  useEffect(() => {
    setPreview(dirty ? { user: colors } : null);
  }, [dirty, colors, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  return (
    <SectionCard title="Appearance">
      <div className="space-y-5">
        <div className="space-y-3">
          <Segmented
            className="w-full"
            value={theme}
            onChange={setTheme}
            options={MODES.map((m) => ({
              value: m.value,
              label: (
                <span className="flex items-center justify-center gap-1.5">
                  <m.icon className="size-4" /> {m.label}
                </span>
              ),
            }))}
          />
          <p className="text-xs text-muted-foreground">
            AMOLED is true black: the most contrast, and unlit pixels save
            battery on OLED screens.
          </p>
          {theme === "system" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">When the system is dark, use</span>
              <Segmented
                size="sm"
                value={systemDark}
                onChange={setSystemDark}
                options={[
                  { value: "dark", label: "Dark" },
                  { value: "amoled", label: "AMOLED" },
                ]}
              />
            </div>
          )}
        </div>
        <div className="space-y-2 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              <span className="block font-medium">Glass</span>
              <span className="block text-muted-foreground">
                See-through header, tab bar, sheets and menus.
              </span>
            </span>
            <Segmented
              size="sm"
              value={glass}
              onChange={setGlass}
              options={GLASS}
            />
          </div>
          {glassNote(glass) && (
            <p className="text-xs text-muted-foreground">{glassNote(glass)}</p>
          )}
        </div>
        <form
          noValidate
          className="space-y-5 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
        >
          <form.Field
            name="colors"
            validators={{
              onChange: ({ value }) =>
                hasErrors(themeReport(value, admin))
                  ? "Fix the colours marked in red to save."
                  : undefined,
            }}
          >
            {(f) => (
              <ThemeEditor
                value={f.state.value}
                onChange={f.handleChange}
                below={admin}
                initialMode={modeOf(theme, systemDark)}
              />
            )}
          </form.Field>
          <div className="flex flex-wrap justify-end gap-2">
            {custom && (
              <Button
                type="button"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => {
                  form.setFieldValue("colors", EMPTY_THEME);
                  form.handleSubmit();
                }}
              >
                Use defaults
              </Button>
            )}
            {dirty && (
              <Button
                type="button"
                variant="outline"
                onClick={() => form.reset({ colors: saved })}
              >
                Cancel
              </Button>
            )}
            <form.AppForm>
              <form.SubmitButton disabled={!dirty} pending="Saving…">
                Save colours
              </form.SubmitButton>
            </form.AppForm>
          </div>
        </form>
      </div>
    </SectionCard>
  );
}
