import { type AgentEntry, agentPrompt } from "$/lib/utils/agents";
import { Share, StyleSheet, Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { copyLink, LINK_BASE } from "@/lib/links";
import { useColors } from "@/lib/theme";

export function AgentPrompt({ entry }: { entry: AgentEntry }) {
  const c = useColors();
  const text = agentPrompt(LINK_BASE, entry);
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      <Text style={[styles.text, { color: c.foreground }]} selectable>
        {text}
      </Text>
      <NativeButton
        wide
        symbol="doc.on.doc"
        label="Copy prompt"
        onPress={() => copyLink(text)}
      />
      <NativeButton
        wide
        variant="glass"
        size="regular"
        color={c.foreground}
        symbol="square.and.arrow.up"
        label="Share"
        onPress={() => void Share.share({ message: text })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, gap: 14 },
  text: { fontSize: 14, lineHeight: 20 },
});
