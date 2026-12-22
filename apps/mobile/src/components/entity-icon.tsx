import { Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { hasSymbol, symbolFor } from "@/lib/icons";
import { useColors } from "@/lib/theme";

/**
 * A category / account / book icon on its colour, like the web's. With no
 * known icon and a `name`, its first letter instead of a plain dot.
 */
export function EntityIcon(props: {
  icon?: string | null;
  color?: string | null;
  size?: number;
  name?: string;
}) {
  const c = useColors();
  const size = props.size ?? 36;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: props.color ?? c.border,
      }}
    >
      {!hasSymbol(props.icon) && props.name?.trim() ? (
        <Text
          style={{ color: "#fff", fontWeight: "700", fontSize: size * 0.42 }}
        >
          {props.name.trim().slice(0, 1).toUpperCase()}
        </Text>
      ) : (
        <SymbolView
          name={symbolFor(props.icon)}
          size={size * 0.5}
          tintColor="#fff"
        />
      )}
    </View>
  );
}
