// The share extension's link only brings the app forward; `useSharedReceipt` then opens the right screen.
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) {
  if (/(^|\/\/|\/)(shared-receipt|social-auth)\b/.test(path))
    return initial ? "/" : null;
  return path;
}
