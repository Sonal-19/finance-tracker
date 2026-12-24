import { useSelector } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import {
  systemConfigValuesOf,
  toSystemConfigPayload,
} from "@/_definitions/system-config.z";
import { RequirePermission } from "@/components/admin/permissions";
import { SCENE_CARDS, SceneSection } from "@/components/admin/scene-sections";
import {
  CurrencySection,
  NoticeSection,
  ScanSection,
  ShortcutsSection,
  SignInSection,
  systemConfigOptions,
  ThemeSection,
} from "@/components/admin/system-config-sections";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, PageLoader } from "@/components/common/states";
import { useAppForm } from "@/components/forms/app-form";
import {
  type SystemConfigData,
  useSaveSystemConfig,
  useSystemConfig,
} from "@/hooks/use-passkeys";
import { useThemePreview } from "@/stores/theme-store";

export const Route = createFileRoute("/_admin/system-config")({
  component: SystemConfigPage,
});

function SystemConfigPage() {
  return (
    <RequirePermission permission="system_config.edit">
      <SystemConfigScreen />
    </RequirePermission>
  );
}

function SystemConfigScreen() {
  const { data, isLoading, error } = useSystemConfig();

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="System config"
        description="App-wide switches and limits. Changes apply to everyone immediately."
      />
      {isLoading ? (
        <PageLoader />
      ) : error || !data ? (
        <ErrorState error={error} />
      ) : (
        <SystemConfigForm key={JSON.stringify(data)} config={data} />
      )}
    </div>
  );
}

function SystemConfigForm({ config }: { config: SystemConfigData }) {
  const save = useSaveSystemConfig();
  const form = useAppForm({
    ...systemConfigOptions,
    defaultValues: systemConfigValuesOf(config),
    onSubmit: async ({ value }) => {
      try {
        await save.mutateAsync(toSystemConfigPayload(value));
      } catch {
        // the mutation's onError already told the user
      }
    },
  });
  const dirty = useSelector(
    form.store,
    (s) =>
      JSON.stringify(toSystemConfigPayload(s.values)) !==
      JSON.stringify(config),
  );
  const theme = useSelector(form.store, (s) => s.values.config.THEME);
  const themeDirty = JSON.stringify(theme) !== JSON.stringify(config.THEME);

  const setPreview = useThemePreview((s) => s.setPreview);
  useEffect(() => {
    setPreview(themeDirty ? { admin: theme } : null);
  }, [themeDirty, theme, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <SignInSection form={form} />
      <NoticeSection form={form} />
      {SCENE_CARDS.map((scene) => (
        <SceneSection key={scene} form={form} scene={scene} />
      ))}
      <CurrencySection form={form} />
      <ScanSection form={form} />
      <ShortcutsSection form={form} />
      <ThemeSection form={form} />
      <form.AppForm>
        <form.SubmitButton disabled={!dirty} pending="Saving…">
          Save changes
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
