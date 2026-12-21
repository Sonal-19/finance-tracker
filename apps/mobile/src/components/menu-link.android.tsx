import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
  Text,
} from "@expo/ui/jetpack-compose";
import { Link as RouterLink } from "expo-router";
import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useState,
} from "react";
import { StyleSheet, View } from "react-native";

import { ThemedHost } from "@/components/native/themed-host";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

type Action = {
  title: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  /** First item of a submenu (drawn after a divider). */
  section?: boolean;
};

type El = ReactElement<{ children?: ReactNode } & Record<string, unknown>>;

/** Flattens fragments so conditional children are seen. */
function kids(node: ReactNode): El[] {
  const out: El[] = [];
  Children.forEach(node, (k) => {
    if (!isValidElement(k)) return;
    const el = k as El;
    if (el.type === Fragment) out.push(...kids(el.props.children));
    else out.push(el);
  });
  return out;
}

/** The menu's actions; a nested `Link.Menu` becomes a section. */
function actionsOf(menu: El, section = false): Action[] {
  const out: Action[] = [];
  for (const k of kids(menu.props.children)) {
    if (k.type === RouterLink.MenuAction) {
      const p = k.props as unknown as Action & { hidden?: boolean };
      if (p.hidden) continue;
      out.push({ ...p, section: section && out.length === 0 });
    } else if (k.type === RouterLink.Menu) {
      out.push(...actionsOf(k, true));
    }
  }
  return out;
}

/**
 * expo-router's `Link`, plus Android long-press menus: `Link.Menu`'s actions
 * open as a Material 3 dropdown under the row; `Link.Preview` is dropped.
 */
function AndroidLink(props: Parameters<typeof RouterLink>[0]) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  // The Compose host is mounted on the first long press only: one per row
  // made every list (Home's Recent, Transactions) carry a Compose view per
  // row, which made scrolling on Android stutter.
  const [used, setUsed] = useState(false);
  const all = kids(props.children);
  const menu = all.find((k) => k.type === RouterLink.Menu);
  if (!menu) return <RouterLink {...props} />;

  const trigger = all.find((k) => k.type === RouterLink.Trigger);
  const actions = actionsOf(menu);
  const pressable = trigger ? kids(trigger.props.children)[0] : all[0];
  if (!pressable) return <RouterLink {...props} />;
  const close = () => setOpen(false);
  // A nested Link.Menu becomes its own group (M3 expressive menus).
  const groups: Action[][] = [];
  for (const a of actions)
    if (a.section || !groups.length) groups.push([a]);
    else groups.at(-1)!.push(a);

  return (
    <View>
      <RouterLink {...props}>
        {cloneElement(pressable, {
          onLongPress: () => {
            haptic("tap");
            setUsed(true);
            setOpen(true);
          },
          delayLongPress: 350,
        })}
      </RouterLink>
      {used ? (
        <ThemedHost pointerEvents="none" style={styles.anchor}>
          <DropdownMenuPopup expanded={open} onDismissRequest={close}>
            {groups.map((g, gi) => (
              <DropdownMenuGroup
                key={gi}
                shapes={{ index: gi, count: groups.length }}
              >
                {g.map((a, i) => (
                  <DropdownMenuItem
                    key={`${i}${a.title}`}
                    enabled={!a.disabled}
                    elementColors={
                      a.destructive ? { textColor: c.destructive } : undefined
                    }
                    onClick={() => {
                      close();
                      a.onPress?.();
                    }}
                  >
                    <DropdownMenuItem.Text>
                      <Text>{a.title}</Text>
                    </DropdownMenuItem.Text>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuPopup>
        </ThemedHost>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Anchors the dropdown to the row's bottom-right, like Android's menus.
  anchor: { position: "absolute", right: 16, bottom: 0, width: 1, height: 1 },
});

export const Link = Object.assign(AndroidLink, {
  Trigger: RouterLink.Trigger,
  Preview: RouterLink.Preview,
  Menu: RouterLink.Menu,
  MenuAction: RouterLink.MenuAction,
  AppleZoom: RouterLink.AppleZoom,
  AppleZoomTarget: RouterLink.AppleZoomTarget,
  resolveHref: RouterLink.resolveHref,
});
