import {
  QR_STYLE_LABEL,
  sendsPhoto,
  SHARE_FIELD_LABEL,
  SHARE_FIELDS,
  SHARE_QR_STYLES,
  type ShareFormat,
  type ShareTemplate,
} from "$/lib/utils/share";

import { SectionCard } from "@/components/app/section-card";
import { Segmented } from "@/components/common/segmented";
import { useSaveUserConfig, useUserConfig } from "@/hooks/use-user-config";

const FORMATS: { value: ShareFormat; label: string }[] = [
  { value: "photo", label: "Picture" },
  { value: "text", label: "Text" },
  { value: "both", label: "Both" },
];
const TEMPLATES: { value: ShareTemplate; label: string }[] = [
  { value: "theme", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "amoled", label: "AMOLED" },
];
const QR_STYLES = SHARE_QR_STYLES.map((value) => ({
  value,
  label: QR_STYLE_LABEL[value],
}));
const SHOWN = [
  { value: "shown" as const, label: "Show" },
  { value: "hidden" as const, label: "Hide" },
];

/** What Share on a transaction or balance sends from the phone apps, so it
 * is one tap there (`USER_CONFIG.SHARE`). Each share can still change it. */
export function SharingCard() {
  const config = useUserConfig().data;
  const save = useSaveUserConfig({ quiet: true });
  if (!config) return null;
  const s = config.SHARE;
  return (
    <SectionCard title="Sharing">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Used when you share a transaction or a balance from the SpentOwl app.
        </p>
        <Choice
          title="Send as"
          sub="A picture, a text message, or both together."
        >
          <Segmented
            size="sm"
            value={s.FORMAT}
            onChange={(v) => save.mutate({ SHARE: { FORMAT: v } })}
            options={FORMATS}
          />
        </Choice>
        {sendsPhoto(s.FORMAT) ? (
          <Choice
            title="Picture look"
            sub="Auto follows the app's light or dark mode."
          >
            <Segmented
              size="sm"
              value={s.TEMPLATE}
              onChange={(v) => save.mutate({ SHARE: { TEMPLATE: v } })}
              options={TEMPLATES}
            />
          </Choice>
        ) : null}
        {sendsPhoto(s.FORMAT) ? (
          <Choice
            title="QR code style"
            sub="How QR codes on the picture are drawn, with the owl in the middle."
          >
            <Segmented
              size="sm"
              value={s.QR ?? "dots"}
              onChange={(v) => save.mutate({ SHARE: { QR: v } })}
              options={QR_STYLES}
            />
          </Choice>
        ) : null}
        {SHARE_FIELDS.map((f) => (
          <Choice key={f} title={SHARE_FIELD_LABEL[f]}>
            <Segmented
              size="sm"
              value={s[f]}
              onChange={(v) => save.mutate({ SHARE: { [f]: v } })}
              options={SHOWN}
            />
          </Choice>
        ))}
      </div>
    </SectionCard>
  );
}

function Choice(props: {
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">{props.title}</span>
        {props.sub ? (
          <span className="block text-muted-foreground">{props.sub}</span>
        ) : null}
      </span>
      {props.children}
    </div>
  );
}
