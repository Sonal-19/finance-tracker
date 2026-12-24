import type { AvatarKind } from "$/db/schema";
import { AppError } from "$/lib/errors";

import { sniffType } from "./attachment-files";
import { storageService } from "./storage-service";
import { userConfigService } from "./user-config-service";

const SIDE = 512;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 64_000_000;

const keyOf = (userId: number, photo: string) =>
  `avatars/${userId}/${photo}.webp`;

export type Face = {
  kind: AvatarKind;
  emoji: string | null;
  bg: string | null;
  photo: string | null;
};

class AvatarService {
  async put(userId: number, file: File) {
    if (file.size > MAX_BYTES)
      throw new AppError(413, "That photo is too big (10 MB at most).");
    const raw = new Uint8Array(await file.arrayBuffer());
    const type = sniffType(raw);
    if (!type?.startsWith("image/"))
      throw new AppError(400, "Pick a JPEG, PNG or WebP photo.");
    let data: Uint8Array;
    try {
      data = await new Bun.Image(raw, { maxPixels: MAX_PIXELS })
        .resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .bytes();
    } catch {
      throw new AppError(400, "That photo couldn't be read.");
    }
    const before = (await userConfigService.get(userId)).AVATAR.PHOTO;
    const photo = crypto.randomUUID();
    await storageService.put(keyOf(userId, photo), data, {
      contentType: "image/webp",
      fileName: "avatar.webp",
    });
    const config = await userConfigService.update(userId, {
      AVATAR: { KIND: "photo", PHOTO: photo },
    });
    if (before)
      await storageService.delete(keyOf(userId, before)).catch(() => {});
    return config.AVATAR;
  }

  async remove(userId: number) {
    const { AVATAR } = await userConfigService.get(userId);
    if (AVATAR.PHOTO)
      await storageService.delete(keyOf(userId, AVATAR.PHOTO)).catch(() => {});
    const config = await userConfigService.update(userId, {
      AVATAR: { KIND: AVATAR.EMOJI ? "emoji" : "initials", PHOTO: "" },
    });
    return config.AVATAR;
  }

  async face(userId: number): Promise<Face> {
    const { AVATAR: a } = await userConfigService.get(userId);
    const kind: AvatarKind =
      a.KIND === "photo" && a.PHOTO
        ? "photo"
        : a.KIND === "emoji" && a.EMOJI
          ? "emoji"
          : "initials";
    return {
      kind,
      emoji: a.EMOJI || null,
      bg: a.BG || null,
      photo: kind === "photo" ? a.PHOTO : null,
    };
  }

  async faces(userIds: (number | null | undefined)[]) {
    const ids = [...new Set(userIds.filter((x): x is number => !!x))];
    const all = await Promise.all(ids.map((id) => this.face(id)));
    return new Map(ids.map((id, i) => [id, all[i]!]));
  }

  // `photo` must be the current id, so only people who were sent it can load it.
  async bytes(userId: number, photo?: string) {
    const { AVATAR } = await userConfigService.get(userId);
    if (!AVATAR.PHOTO || (photo !== undefined && photo !== AVATAR.PHOTO))
      throw new AppError(404, "No photo");
    return new Response(
      await storageService.read(keyOf(userId, AVATAR.PHOTO)),
      {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "private, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  }

  async forget(userId: number) {
    const { AVATAR } = await userConfigService.get(userId);
    if (AVATAR.PHOTO)
      await storageService.delete(keyOf(userId, AVATAR.PHOTO)).catch(() => {});
  }
}

export const avatarService = new AvatarService();
