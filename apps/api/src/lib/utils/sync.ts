import { t } from "elysia";

export const tClientId = t.Optional(t.String({ format: "uuid" }));

export const tSyncMeta = {
  baseUpdatedAt: t.Optional(t.String({ format: "date-time" })),
  editedAt: t.Optional(t.String({ format: "date-time" })),
};

export type EditVerdict = "apply" | "overwrite" | "stale";

export function editVerdict(
  current: Date | string,
  meta: { baseUpdatedAt?: string; editedAt?: string },
): EditVerdict {
  if (!meta.baseUpdatedAt) return "apply";
  const now = new Date(current).getTime();
  if (now <= new Date(meta.baseUpdatedAt).getTime()) return "apply";
  const editedAt = meta.editedAt ? new Date(meta.editedAt).getTime() : 0;
  return editedAt >= now ? "overwrite" : "stale";
}

export function staleEdit<T>(current: T) {
  return {
    success: false as const,
    message: "This was changed on another device after your edit",
    data: current,
  };
}
