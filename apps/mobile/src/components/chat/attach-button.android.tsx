import { NativeButton } from "@/components/native/button";
import { showActionSheet } from "@/lib/action-sheet";
import {
  ATTACH_SOURCES,
  type AttachSource,
  attachSources,
} from "@/lib/attachments";

/** Android: a tonal "+" circle that opens the Material sheet of sources. */
export function ChatAttachButton(p: { onPick: (s: AttachSource) => void }) {
  const sources = attachSources();
  if (!sources.length) return null;
  return (
    <NativeButton
      label="Attach"
      symbol="plus"
      iconOnly
      variant="glass"
      onPress={() => {
        const options = [
          ...sources.map((s) => ATTACH_SOURCES[s].label),
          "Cancel",
        ];
        showActionSheet(
          {
            title: "Send a photo or file",
            options,
            cancelButtonIndex: options.length - 1,
          },
          (i) => {
            const s = sources[i];
            if (s) p.onPick(s);
          },
        );
      }}
    />
  );
}
