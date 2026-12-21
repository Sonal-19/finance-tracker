import { AVATAR_EMOJIS, isAvatarBg, lastEmoji } from "$/lib/utils/avatar";
import { Check, ImagePlus, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/app/section-card";
import { FaceView } from "@/components/avatar/me-avatar";
import { COLORS } from "@/components/common/category-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import {
  type AvatarDraft,
  type AvatarLook,
  useMyAvatar,
  useSaveAvatar,
} from "@/hooks/use-avatar";
import { useUserConfig } from "@/hooks/use-user-config";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/** Longest side sent; the server keeps 512. */
const SIDE = 1024;

/** The middle square of a picked photo, as a JPEG. */
async function squarePhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(side, SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = out;
  canvas
    .getContext("2d")!
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      out,
      out,
    );
  bitmap.close();
  return new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
}

/** The theme's accent when it's a plain hex, else the first swatch. */
function themeColour() {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue("--primary")
    .trim();
  return isAvatarBg(v) ? v : COLORS[0]!;
}

/**
 * The avatar beside the user's name (here, and what the people they split
 * and chat with see): a photo (its middle square), an emoji on a colour, or
 * their initials. Choices only change the preview until Save.
 */
export function AvatarCard() {
  const a = useUserConfig().data?.AVATAR;
  // A fresh draft whenever the saved avatar changes (after a save, or on
  // another device).
  return <AvatarEditor key={JSON.stringify(a ?? null)} />;
}

function AvatarEditor() {
  const { user } = useAuth();
  const saved = useMyAvatar();
  const fileRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [theme] = useState(themeColour);
  const colors = [theme, ...COLORS.filter((x) => x !== theme)];
  const [initial] = useState<AvatarDraft>(() => ({
    kind: saved.look.kind,
    emoji: saved.emoji,
    bg: saved.bg || theme,
    newPhoto: null,
    dropPhoto: false,
  }));
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState<string | null>(null);
  const save = useSaveAvatar();

  const edit = (patch: Partial<AvatarDraft>) => {
    haptic("selection");
    setDraft((d) => ({ ...d, ...patch }));
  };
  const photo = draft.newPhoto ? preview : draft.dropPhoto ? null : saved.photo;
  const look: AvatarLook =
    draft.kind === "photo" && photo
      ? { kind: "photo", src: photo }
      : draft.kind === "emoji" && draft.emoji
        ? { kind: "emoji", emoji: draft.emoji, bg: draft.bg }
        : { kind: "initials" };
  const current = draft.kind === "emoji" ? draft.emoji : null;
  const dirty =
    draft.kind !== initial.kind ||
    !!draft.newPhoto ||
    draft.dropPhoto ||
    (draft.kind === "emoji" &&
      (draft.emoji !== initial.emoji || draft.bg !== initial.bg));

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    const blob = await squarePhoto(file).catch(() => null);
    if (!blob) return void toast.error("That photo couldn't be read.");
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(blob));
    edit({ kind: "photo", newPhoto: blob, dropPhoto: false });
  };
  const removePhoto = () =>
    edit({
      newPhoto: null,
      dropPhoto: !!saved.photo,
      kind:
        draft.kind !== "photo"
          ? draft.kind
          : draft.emoji
            ? "emoji"
            : "initials",
    });

  return (
    <SectionCard
      title="Avatar"
      action={
        <div className="flex gap-2">
          {dirty && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDraft(initial)}
              disabled={save.isPending}
            >
              <RotateCcw /> Reset
            </Button>
          )}
          <Button
            size="sm"
            disabled={!dirty || save.isPending}
            onClick={() => save.mutate(draft)}
          >
            <Check /> {save.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-4">
        <FaceView
          look={look}
          name={user?.name ?? ""}
          className="size-20 text-2xl"
        />
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              void pickPhoto(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <ImagePlus /> {photo ? "New photo" : "Choose photo"}
          </Button>
          {photo && draft.kind !== "photo" && (
            <Button variant="outline" onClick={() => edit({ kind: "photo" })}>
              Use my photo
            </Button>
          )}
          {draft.kind !== "initials" && (
            <Button
              variant="ghost"
              onClick={() => edit({ kind: "initials", emoji: null })}
            >
              Use initials
            </Button>
          )}
          {photo && (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={removePhoto}
            >
              Remove photo
            </Button>
          )}
        </div>
      </div>

      <p className="mt-5 mb-2 text-xs font-medium text-muted-foreground">
        Emoji
      </p>
      <div className="grid grid-cols-8 gap-1">
        {AVATAR_EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            aria-label={`Use ${e}`}
            aria-pressed={current === e}
            onClick={() => edit({ kind: "emoji", emoji: e })}
            className="grid aspect-square place-items-center rounded-xl text-2xl hover:bg-muted"
            style={current === e ? { backgroundColor: draft.bg } : undefined}
          >
            {e}
          </button>
        ))}
      </div>
      <Input
        className="mt-2"
        value={typed}
        placeholder="Or type any emoji"
        aria-label="Type an emoji"
        onChange={(ev) => {
          const e = lastEmoji(ev.target.value);
          setTyped(e ?? "");
          if (e) edit({ kind: "emoji", emoji: e });
        }}
      />

      <p className="mt-5 mb-2 text-xs font-medium text-muted-foreground">
        Emoji background
      </p>
      <div className="flex flex-wrap gap-2">
        {colors.map((col) => {
          const on = col.toLowerCase() === draft.bg.toLowerCase();
          return (
            <button
              key={col}
              type="button"
              aria-label={col === theme ? "Theme colour" : col}
              aria-pressed={on}
              onClick={() =>
                edit(draft.emoji ? { bg: col, kind: "emoji" } : { bg: col })
              }
              className={cn(
                "grid size-9 place-items-center rounded-full border-[2.5px] text-base",
                on ? "border-foreground" : "border-transparent",
              )}
              style={{ backgroundColor: col }}
            >
              {on && current}
            </button>
          );
        })}
      </div>
    </SectionCard>
  );
}
