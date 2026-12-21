import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserConfig } from "@/hooks/use-user-config";
import { api, call } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

/** What an avatar shows: a photo, an emoji on its disc, else initials. */
export type AvatarLook =
  | { kind: "photo"; src: string }
  | { kind: "emoji"; emoji: string; bg: string | null }
  | { kind: "initials" };

/** What the avatar editor will save: nothing changes until Save. */
export type AvatarDraft = {
  kind: AvatarLook["kind"];
  emoji: string | null;
  /** The emoji's disc colour. */
  bg: string;
  /** A new square photo, uploaded on save. */
  newPhoto: Blob | null;
  /** The uploaded photo is to be removed on save. */
  dropPhoto: boolean;
};

/** The saved photo (`GET /api/profile/avatar`, the id busts the cache). */
const photoSrc = (photo: string) => `/api/profile/avatar?v=${photo}`;

/** The signed-in user's own avatar (`USER_CONFIG.AVATAR`). */
export function useMyAvatar() {
  const a = useUserConfig().data?.AVATAR;
  const look: AvatarLook =
    a?.KIND === "photo" && a.PHOTO
      ? { kind: "photo", src: photoSrc(a.PHOTO) }
      : a?.KIND === "emoji" && a.EMOJI
        ? { kind: "emoji", emoji: a.EMOJI, bg: a.BG || null }
        : { kind: "initials" };
  return {
    look,
    /** The uploaded photo, whichever kind shows now. */
    photo: a?.PHOTO ? photoSrc(a.PHOTO) : null,
    /** The saved emoji (kept while a photo or initials show). */
    emoji: a?.EMOJI || null,
    /** The emoji's disc colour as saved ("" = none picked yet). */
    bg: a?.BG ?? "",
  };
}

/** Applies the editor's draft: drops the old photo, uploads the new one or
 * switches what shows. */
export function useSaveAvatar(opts: { onSuccess?: () => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (d: AvatarDraft) => {
      if (d.dropPhoto) await call(api.profile.avatar.delete());
      if (d.kind === "photo" && d.newPhoto)
        await call(
          api.profile.avatar.post({
            file: new File([d.newPhoto], "avatar.jpg", { type: "image/jpeg" }),
          }),
        );
      else
        await call(
          api.profile.config.patch({
            AVATAR:
              d.kind === "photo"
                ? { KIND: "photo" }
                : d.kind === "emoji" && d.emoji
                  ? { KIND: "emoji", EMOJI: d.emoji, BG: d.bg }
                  : { KIND: "initials", EMOJI: "" },
          }),
        );
      return qc.fetchQuery({
        queryKey: qk.profile.config,
        queryFn: () => call(api.profile.config.get()),
        staleTime: 0,
      });
    },
    onSuccess: () => {
      haptic("success");
      toast.success("Avatar saved");
      opts.onSuccess?.();
    },
    onError,
  });
}
