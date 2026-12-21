import { t } from "elysia";

import { tId } from "./_common";

export const UserSearchQuery = t.Object({ q: t.String({ maxLength: 254 }) });
export const UserAvatarParams = t.Object({
  id: tId,
  photo: t.String({ format: "uuid" }),
});
