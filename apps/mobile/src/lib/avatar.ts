import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Directory, File, Paths } from "expo-file-system";
import { Alert } from "react-native";

import { FtUpload } from "../../modules/ft-native";
import { api, APP_HEADERS, call } from "./api";
import { authHeaders } from "./attachments";
import { API_URL } from "./config";
import { haptic } from "./haptics";
import { type Prefs, usePrefs } from "./prefs";
import { useMe } from "./queries";
import { currentToken, useIsGuest } from "./session";
import { CONFIG_KEY } from "./theme-sync";

const fetchConfig = () => call(api.profile.config.get());

export type AvatarLook =
  | {
      kind: "photo";
      source: {
        uri: string;
        headers?: Record<string, string>;
        cacheKey?: string;
      };
    }
  | { kind: "emoji"; emoji: string; bg?: string | null }
  | { kind: "initials"; initials: string };

export type Face = {
  kind: "initials" | "emoji" | "photo";
  emoji: string | null;
  bg: string | null;
  photo: string | null;
};

export function faceLook(
  face: Face | null | undefined,
  userId: number | null | undefined,
  name: string,
): AvatarLook {
  if (face?.kind === "photo" && face.photo && userId)
    return {
      kind: "photo",
      source: {
        uri: `${API_URL}/api/users/${userId}/avatar/${face.photo}`,
        headers: authHeaders(),
        cacheKey: `avatar-${face.photo}`,
      },
    };
  if (face?.kind === "emoji" && face.emoji)
    return { kind: "emoji", emoji: face.emoji, bg: face.bg };
  return { kind: "initials", initials: initialsOf(name) };
}

export const initialsOf = (name?: string | null) =>
  (name ?? "")
    .split(" ")
    .map((w) => w[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();

export type AvatarDraft = {
  kind: "photo" | "emoji" | "initials";
  emoji: string | null;
  bg: string;
  newPhoto: string | null;
  dropPhoto: boolean;
};

export async function uploadAvatar(uri: string) {
  if (!FtUpload) throw new Error("Photos need the phone app");
  const token = currentToken();
  const res = await FtUpload.uploadFile(
    `${API_URL}/api/profile/avatar`,
    {
      ...APP_HEADERS,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    {},
    uri,
    "avatar.jpg",
    "image/jpeg",
  ).catch(() => {
    throw new Error("You're offline. A new photo needs a connection.");
  });
  const body = JSON.parse(res.body) as { message?: string };
  if (res.status < 200 || res.status >= 300)
    throw new Error(body.message ?? `Upload failed (${res.status})`);
}

// Only the file name is kept: the app's folder path changes with every update.
const GUEST_DIR = "avatar";
const guestDir = () => new Directory(Paths.document, GUEST_DIR);
const guestPhotoUri = (photo: string) =>
  photo.includes("/") ? photo : new File(guestDir(), photo).uri;
const dropGuestPhotos = () => {
  try {
    const dir = guestDir();
    if (dir.exists) dir.delete();
  } catch {}
};
function keepGuestPhoto(uri: string) {
  dropGuestPhotos();
  const dir = guestDir();
  dir.create({ intermediates: true });
  const name = `${Date.now()}.jpg`;
  new File(uri).move(new File(dir, name));
  return name;
}

const guestKindOf = (g: Prefs["guestAvatar"]) =>
  g.kind ?? (g.photo ? "photo" : g.emoji ? "emoji" : "initials");

export function forgetGuestAvatar() {
  dropGuestPhotos();
  usePrefs.getState().set({ guestAvatar: {} });
}

export async function carryGuestAvatar(isNew: boolean) {
  const g: Prefs["guestAvatar"] = usePrefs.getState().guestAvatar;
  if (!g.emoji && !g.photo) return;
  try {
    if (!isNew) {
      const config = await call(api.profile.config.get());
      if (config?.AVATAR.KIND !== "initials") return;
    }
    const kind = guestKindOf(g);
    if (g.emoji)
      await call(
        api.profile.config.patch({
          AVATAR: { KIND: "emoji", EMOJI: g.emoji, BG: g.bg ?? "" },
        }),
      );
    if (g.photo) await uploadAvatar(guestPhotoUri(g.photo));
    if (kind !== "photo" && (g.photo || kind === "initials"))
      await call(
        api.profile.config.patch({
          AVATAR: { KIND: kind, ...(kind === "initials" && { EMOJI: "" }) },
        }),
      );
  } catch {
    // Not worth stopping a sign-in for: they can pick it again.
  } finally {
    forgetGuestAvatar();
  }
}

export function useAvatar() {
  const guest = useIsGuest();
  const qc = useQueryClient();
  const me = useMe();
  const guestAvatar = usePrefs((s) => s.guestAvatar);
  const q = useQuery({
    queryKey: CONFIG_KEY,
    queryFn: fetchConfig,
    enabled: !guest,
  });
  const a = q.data?.AVATAR;
  const name = me.data?.name ?? "";
  const photoSource: Extract<AvatarLook, { kind: "photo" }>["source"] | null =
    guest
      ? guestAvatar.photo
        ? { uri: guestPhotoUri(guestAvatar.photo) }
        : null
      : a?.PHOTO
        ? {
            uri: `${API_URL}/api/profile/avatar?v=${a.PHOTO}`,
            headers: authHeaders(),
            cacheKey: `avatar-${a.PHOTO}`,
          }
        : null;
  const guestKind = guestKindOf(guestAvatar);
  const look: AvatarLook = guest
    ? guestKind === "photo" && photoSource
      ? { kind: "photo", source: photoSource }
      : guestKind === "emoji" && guestAvatar.emoji
        ? { kind: "emoji", emoji: guestAvatar.emoji, bg: guestAvatar.bg }
        : { kind: "initials", initials: initialsOf(name) }
    : a?.KIND === "photo" && photoSource
      ? { kind: "photo", source: photoSource }
      : a?.KIND === "emoji" && a.EMOJI
        ? { kind: "emoji", emoji: a.EMOJI, bg: a.BG || null }
        : { kind: "initials", initials: initialsOf(name) };

  const save = useMutation({
    mutationFn: async (d: AvatarDraft) => {
      if (d.dropPhoto && a?.PHOTO) await call(api.profile.avatar.delete());
      if (d.kind === "photo" && d.newPhoto) await uploadAvatar(d.newPhoto);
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
        queryKey: CONFIG_KEY,
        queryFn: fetchConfig,
        staleTime: 0,
      });
    },
    onSuccess: () => haptic("success"),
    onError: (e) => {
      haptic("error");
      Alert.alert("Couldn't save", e.message);
    },
  });

  return {
    look,
    name,
    photoSource,
    hasPhoto: !!photoSource,
    emoji: (guest ? guestAvatar.emoji : a?.EMOJI) || null,
    bg: (guest ? guestAvatar.bg : a?.BG) ?? "",
    saving: save.isPending,
    save: async (d: AvatarDraft) => {
      if (guest) {
        let photo = d.dropPhoto ? undefined : guestAvatar.photo;
        try {
          if (d.newPhoto) photo = keepGuestPhoto(d.newPhoto);
          else if (d.dropPhoto) dropGuestPhotos();
        } catch {
          haptic("error");
          Alert.alert("Couldn't save", "That photo couldn't be kept.");
          return false;
        }
        usePrefs.getState().set({
          guestAvatar: {
            kind: d.kind === "photo" && !photo ? "initials" : d.kind,
            emoji: d.emoji ?? undefined,
            bg: d.bg,
            photo,
          },
        });
        haptic("success");
        return true;
      }
      return save.mutateAsync(d).then(
        () => true,
        () => false,
      );
    },
  };
}
