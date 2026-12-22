import { mdFor } from "@/lib/md-symbols";
import codes from "@/lib/symbol-codes.json";

const table = codes as Record<string, number>;

/** An SF Symbol (or a Material name) as a character of the Android icon
 * fonts (scripts/make-symbols.ts); null when the font doesn't have it. */
export function glyphFor(sf: string, md: string = mdFor(sf)) {
  const code = table[md];
  if (!code) return null;
  return { char: String.fromCharCode(code), filled: sf.includes(".fill") };
}
