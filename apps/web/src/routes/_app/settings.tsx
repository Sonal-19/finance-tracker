import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogOut, Monitor, Moon, MoonStar, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { InstallButton } from "@/components/app/install-app";
import { PasskeysCard } from "@/components/app/passkeys-card";
import { SectionCard } from "@/components/app/section-card";
import { ShortcutEditor } from "@/components/app/shortcuts";
import {
  EMPTY_THEME,
  hasErrors,
  ThemeEditor,
  themeReport,
} from "@/components/app/theme-editor";
import { useSignOut } from "@/components/app/user-menu";
import { Field } from "@/components/common/field";
import { PageHeader } from "@/components/common/page-header";
import { PasswordInput } from "@/components/common/password-input";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Segmented } from "@/components/common/segmented";
import { UsernameField } from "@/components/common/username-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { useUpdateProfile } from "@/hooks/use-finance";
import { usePublicConfig } from "@/hooks/use-passkeys";
import { useAdminShortcuts, useShortcutMap } from "@/hooks/use-shortcuts";
import {
  useSaveUserConfig,
  useThemeChoice,
  useUserConfig,
} from "@/hooks/use-user-config";
import { api, call, callMsg } from "@/lib/api";
import { haptic, setHapticsEnabled } from "@/lib/haptics";
import { canOfferInstall, isStandalone, usePwa } from "@/lib/pwa";
import { useAuthStore } from "@/stores/auth-store";
import { glassOf, modeOf, useThemePreview } from "@/stores/theme-store";
import { useUiStore } from "@/stores/ui-store";
import { type ShortcutMap, shortcutProblems } from "$/lib/utils/shortcuts";
import type { GlassStyle, ThemeChoice, ThemeColors } from "$/lib/utils/theme";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const signOut = useSignOut();
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [deleteOpen, setDeleteOpen] = useState(false);

  const changePw = useMutation({
    mutationFn: () =>
      callMsg(
        api.profile["change-password"].post({
          currentPassword: pw.current,
          newPassword: pw.next,
        }),
      ),
    onSuccess: ({ message }) => {
      toast.success(message);
      setPw({ current: "", next: "", confirm: "" });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Settings"
        description="Your profile, security and preferences."
      />

      <SectionCard title="Profile">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate({ name });
          }}
        >
          <Field label="Name" htmlFor="set-name">
            <Input
              id="set-name"
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field
            label="Email"
            htmlFor="set-email"
            hint="Email is verified and can't be changed."
          >
            <Input id="set-email" value={user?.email ?? ""} disabled />
          </Field>
          <Button
            type="submit"
            disabled={update.isPending || name.trim() === user?.name}
          >
            Save profile
          </Button>
        </form>
      </SectionCard>

      <SectionCard title="Username & tagging">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate({ username });
          }}
        >
          <UsernameField
            id="set-username"
            value={username}
            onChange={setUsername}
            current={user?.username}
          />
          <p className="text-xs text-muted-foreground">
            You can change it once every 30 days; your old username is released.
          </p>
          <Button
            type="submit"
            disabled={update.isPending || username === user?.username}
          >
            Save username
          </Button>
        </form>
        <label className="mt-5 flex items-start justify-between gap-4 border-t pt-4">
          <span className="text-sm">
            <span className="font-medium">
              Add tagged expenses automatically
            </span>
            <span className="block text-muted-foreground">
              When someone tags you on a split, add your share to your expenses.
              Off: it only appears under Split &amp; share → Shared with me.
            </span>
          </span>
          <Switch
            checked={user?.taggedExpenses === "auto"}
            disabled={update.isPending}
            onCheckedChange={(on) =>
              update.mutate({ taggedExpenses: on ? "auto" : "manual" })
            }
          />
        </label>
        <BlockedUsers />
      </SectionCard>

      <UpiCard />

      <ChatPrivacyCard />

      <AppearanceCard />

      <DashboardCard />

      <GesturesCard />

      <ShortcutsCard />

      <AppCard />

      <PasskeysCard />

      <SectionCard title="Change password">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (pw.next !== pw.confirm)
              return toast.error("New passwords don't match");
            changePw.mutate();
          }}
        >
          <Field label="Current password" htmlFor="pw-current">
            <PasswordInput
              id="pw-current"
              autoComplete="current-password"
              required
              value={pw.current}
              onChange={(e) => setPw({ ...pw, current: e.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="New password"
              htmlFor="pw-next"
              hint="At least 8 characters."
            >
              <PasswordInput
                id="pw-next"
                autoComplete="new-password"
                required
                minLength={8}
                value={pw.next}
                onChange={(e) => setPw({ ...pw, next: e.target.value })}
              />
            </Field>
            <Field label="Confirm new password" htmlFor="pw-confirm">
              <PasswordInput
                id="pw-confirm"
                autoComplete="new-password"
                required
                value={pw.confirm}
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Other devices will be logged out.
          </p>
          <Button
            type="submit"
            disabled={changePw.isPending || pw.next.length < 8}
          >
            Update password
          </Button>
        </form>
      </SectionCard>

      <SectionCard title="Session">
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          onClick={signOut}
        >
          <LogOut /> Log out
        </Button>
      </SectionCard>

      <SectionCard title="Danger zone" className="border-destructive/30">
        <p className="mb-3 text-sm text-muted-foreground">
          Delete your account and all its transactions, budgets and goals
          permanently.
        </p>
        <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
          Delete account
        </Button>
      </SectionCard>
      <DeleteAccountSheet open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  );
}

function DeleteAccountSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [password, setPassword] = useState("");
  const qc = useQueryClient();
  const clearUser = useAuthStore((s) => s.clearUser);
  const navigate = useNavigate();
  const del = useMutation({
    mutationFn: () => callMsg(api.profile.delete({ password })),
    onSuccess: ({ message }) => {
      toast.success(message);
      clearUser();
      qc.clear();
      navigate({ to: "/", replace: true });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Delete account permanently?"
      description="All your data will be erased. This cannot be undone."
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          del.mutate();
        }}
      >
        <Field label="Confirm with your password" htmlFor="del-pw">
          <PasswordInput
            id="del-pw"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Button
          type="submit"
          variant="destructive"
          className="w-full"
          disabled={!password || del.isPending}
        >
          Delete my account
        </Button>
      </form>
    </ResponsiveSheet>
  );
}

function BlockedUsers() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const { data: blocked = [] } = useQuery({
    queryKey: ["profile", "blocks"],
    queryFn: () => call(api.profile.blocks.get()),
  });
  const refresh = () =>
    qc.invalidateQueries({ queryKey: ["profile", "blocks"] });
  const block = useMutation({
    mutationFn: () =>
      callMsg(
        api.profile.blocks.post({
          username: name.trim().replace(/^@/, "").toLowerCase(),
        }),
      ),
    onSuccess: ({ message }) => {
      toast.success(message);
      setName("");
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const unblock = useMutation({
    mutationFn: (username: string) =>
      callMsg(api.profile.blocks({ username }).delete()),
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="mt-5 space-y-3 border-t pt-4">
      <p className="text-sm font-medium">Blocked from tagging you</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          block.mutate();
        }}
      >
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="@username"
          autoCapitalize="none"
          maxLength={21}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={!name.trim() || block.isPending}
        >
          Block
        </Button>
      </form>
      {blocked.map((b) => (
        <div
          key={b.username}
          className="flex items-center justify-between text-sm"
        >
          <span>
            @{b.username}{" "}
            <span className="text-muted-foreground">· {b.name}</span>
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => unblock.mutate(b.username)}
          >
            Unblock
          </Button>
        </div>
      ))}
    </div>
  );
}

/** The user's own keyboard shortcuts, on top of the admin's defaults. */
function ShortcutsCard() {
  const admin = useAdminShortcuts();
  const current = useShortcutMap();
  const update = useSaveUserConfig();
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const [draft, setDraft] = useState<ShortcutMap | null>(null);
  const value = draft ?? current;
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(current);
  const valid = !Object.keys(shortcutProblems(value)).length;
  const custom = Object.keys(value).some(
    (k) => value[k as keyof ShortcutMap] !== admin[k as keyof ShortcutMap],
  );

  const save = (next: ShortcutMap) => {
    // Only what differs from the defaults is stored, so later changes to
    // the defaults still reach every other action.
    const own = Object.fromEntries(
      Object.entries(next).filter(
        ([k, v]) => v !== admin[k as keyof ShortcutMap],
      ),
    );
    update.mutate({ SHORTCUTS: own }, { onSuccess: () => setDraft(null) });
  };

  return (
    <div id="shortcuts" className="scroll-mt-20">
      <SectionCard
        title="Keyboard shortcuts"
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShortcutsOpen(true)}
          >
            Cheat sheet
          </Button>
        }
      >
        <ShortcutEditor value={value} base={admin} onChange={setDraft} />
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {custom && (
            <Button
              variant="ghost"
              disabled={update.isPending}
              onClick={() => save(admin)}
            >
              Use defaults
            </Button>
          )}
          {dirty && (
            <Button variant="outline" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          )}
          <Button
            disabled={!dirty || !valid || update.isPending}
            onClick={() => draft && save(draft)}
          >
            Save shortcuts
          </Button>
        </div>
      </SectionCard>
    </div>
  );
}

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

/** Light / dark / AMOLED, and the user's own colours over the admin's. */
function AppearanceCard() {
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
  const [draft, setDraft] = useState<ThemeColors | null>(null);
  const value = draft ?? saved;
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(saved);
  const report = themeReport(value, admin);
  const custom =
    !!value.PRESET ||
    [value.LIGHT, value.DARK, value.AMOLED].some((p) => Object.keys(p).length);

  // The colours being edited show across the whole app until saved.
  useEffect(() => {
    setPreview(dirty ? { user: draft } : null);
  }, [dirty, draft, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  const saveColors = (next: ThemeColors) =>
    save.mutate({ THEME: next }, { onSuccess: () => setDraft(null) });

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
        <div className="border-t pt-4">
          <ThemeEditor
            value={value}
            onChange={setDraft}
            below={admin}
            initialMode={modeOf(theme, systemDark)}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {custom && (
            <Button
              variant="ghost"
              disabled={save.isPending}
              onClick={() => saveColors(EMPTY_THEME)}
            >
              Use defaults
            </Button>
          )}
          {dirty && (
            <Button variant="outline" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          )}
          <Button
            disabled={!dirty || hasErrors(report) || save.isPending}
            onClick={() => draft && saveColors(draft)}
          >
            Save colours
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}

/** What the dashboard leads with, and where the balances strip goes. */
function DashboardCard() {
  const config = useUserConfig().data;
  const save = useSaveUserConfig();
  if (!config) return null;
  const { HERO, ACCOUNTS } = config.DASHBOARD;
  return (
    <SectionCard title="Dashboard">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">
            <span className="block font-medium">Top card</span>
            <span className="block text-muted-foreground">
              What the dashboard opens with.
            </span>
          </span>
          <Segmented
            size="sm"
            value={HERO}
            onChange={(v) => save.mutate({ DASHBOARD: { HERO: v } })}
            options={[
              { value: "spending", label: "Spending" },
              { value: "balance", label: "Total balance" },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">
            <span className="block font-medium">Payment method balances</span>
            <span className="block text-muted-foreground">
              The row of balances per account.
            </span>
          </span>
          <Segmented
            size="sm"
            value={ACCOUNTS}
            onChange={(v) => save.mutate({ DASHBOARD: { ACCOUNTS: v } })}
            options={[
              { value: "top", label: "Top" },
              { value: "bottom", label: "Bottom" },
              { value: "hidden", label: "Hidden" },
            ]}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/** Online / last seen and read receipts in chats. Both on by default and,
 * like WhatsApp, both ways: hide yours and you don't see anyone else's. */
function ChatPrivacyCard() {
  const config = useUserConfig().data;
  const save = useSaveUserConfig();
  if (!config) return null;
  const { PRESENCE, READ_RECEIPTS } = config.CHAT;
  const options = [
    { value: "shown" as const, label: "On" },
    { value: "hidden" as const, label: "Off" },
  ];
  return (
    <SectionCard title="Chat privacy">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Online & last seen</span>
            <span className="block text-muted-foreground">
              {PRESENCE === "shown"
                ? "People you chat with see when you're online and when you were last here."
                : "Hidden. You can't see anyone else's either."}
            </span>
          </span>
          <Segmented
            size="sm"
            value={PRESENCE}
            onChange={(v) => save.mutate({ CHAT: { PRESENCE: v } })}
            options={options}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Read receipts</span>
            <span className="block text-muted-foreground">
              {READ_RECEIPTS === "shown"
                ? "Bold double ticks show who has read your messages, and others see when you've read theirs."
                : "Off. Others don't see when you read, and you don't see when they read. Delivered ticks still show."}
            </span>
          </span>
          <Segmented
            size="sm"
            value={READ_RECEIPTS}
            onChange={(v) => save.mutate({ CHAT: { READ_RECEIPTS: v } })}
            options={options}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/** Haptics and swipe actions on phones and tablets. Both on by default. */
function GesturesCard() {
  const config = useUserConfig().data;
  const save = useSaveUserConfig({ quiet: true });
  if (!config) return null;
  const { HAPTICS, SWIPE } = config.GESTURES;
  const options = [
    { value: "on" as const, label: "On" },
    { value: "off" as const, label: "Off" },
  ];
  return (
    <SectionCard title="Touch & gestures">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Haptic feedback</span>
            <span className="block text-muted-foreground">
              A light buzz on long press, swipe, save and errors. Android phones
              vibrate; on iPhone Safari allows a tick only for some taps.
            </span>
          </span>
          <Segmented
            size="sm"
            value={HAPTICS}
            onChange={(v) => {
              setHapticsEnabled(v === "on");
              if (v === "on") haptic("success");
              save.mutate({ GESTURES: { HAPTICS: v } });
            }}
            options={options}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Swipe actions</span>
            <span className="block text-muted-foreground">
              Swipe a transaction or split left to show Edit and Delete. Long
              press (or right-click) any row for every action, either way.
            </span>
          </span>
          <Segmented
            size="sm"
            value={SWIPE}
            onChange={(v) => save.mutate({ GESTURES: { SWIPE: v } })}
            options={options}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/** Install as an app (or confirm it already is). */
function AppCard() {
  const available = usePwa(canOfferInstall);
  return (
    <SectionCard title="App">
      <p className="mb-3 text-sm text-muted-foreground">
        {isStandalone()
          ? "You're using the installed app. It opens straight to your dashboard and works with no connection."
          : available
            ? "Install Finance Tracker to open it like any other app, from your home screen or dock. It keeps working offline and syncs when you're back."
            : "Works offline in this browser. To install it, use a browser that supports installing web apps (Chrome, Edge, or Safari on iPhone and Mac)."}
      </p>
      <InstallButton className="sm:w-auto" />
    </SectionCard>
  );
}

const UPI_PATTERN = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,63}$/;

/** The UPI ID people see in chats and on split cards, so they can pay the
 * user straight from a UPI app. */
function UpiCard() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const [upi, setUpi] = useState(user?.upiId ?? "");
  const value = upi.trim().toLowerCase();
  const valid = !value || UPI_PATTERN.test(value);
  return (
    <SectionCard title="UPI ID for getting paid">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) update.mutate({ upiId: value || null });
        }}
      >
        <Field
          label="UPI ID"
          htmlFor="set-upi"
          hint={
            valid
              ? "People you split with see it in your chat and can pay you with any UPI app. Leave empty to hide it."
              : "That doesn't look like a UPI ID (e.g. name@okaxis)."
          }
        >
          <Input
            id="set-upi"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder="name@okaxis"
            maxLength={100}
            aria-invalid={!valid}
            value={upi}
            onChange={(e) => setUpi(e.target.value)}
          />
        </Field>
        <Button
          type="submit"
          disabled={update.isPending || !valid || value === (user?.upiId ?? "")}
        >
          Save UPI ID
        </Button>
      </form>
    </SectionCard>
  );
}
