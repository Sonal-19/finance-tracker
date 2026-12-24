import { mdFor } from "@/lib/md-symbols";
import codes from "@/lib/symbol-codes.json";

const table = codes as Record<string, number>;

export function glyphFor(sf: string, md: string = mdFor(sf)) {
  const code = table[md];
  if (!code) return null;
  return { char: String.fromCharCode(code), filled: sf.includes(".fill") };
}
