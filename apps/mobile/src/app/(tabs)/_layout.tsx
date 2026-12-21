import { NativeTabs } from "expo-router/native-tabs";

import { useChatUnread } from "@/lib/chat";
import { useColors } from "@/lib/theme";

/** Native UITabBar: Liquid Glass on iOS 26, Material on Android. */
const android = process.env.EXPO_OS === "android";

export default function TabsLayout() {
  const unread = useChatUnread().data?.total ?? 0;
  const c = useColors();
  return (
    <NativeTabs
      tintColor={android ? c.accentText : c.primary}
      badgeBackgroundColor={c.destructive}
      // Android: a Material 3 navigation bar in the app's (or the
      // wallpaper's, Material You) colours, labels always shown.
      backgroundColor={android ? c.navBar : undefined}
      indicatorColor={android ? c.accent : undefined}
      iconColor={android ? c.muted : undefined}
      rippleColor={android ? c.accent : undefined}
      labelVisibilityMode={android ? "labeled" : undefined}
      // iOS 26: the bar tucks in while a list scrolls down, back on
      // scrolling up.
      minimizeBehavior="onScrollDown"
    >
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="transactions">
        <NativeTabs.Trigger.Label>Transactions</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="list.bullet.rectangle.portrait"
          md="receipt_long"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="split">
        <NativeTabs.Trigger.Label>Split</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.2.fill" md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="chats">
        <NativeTabs.Trigger.Label>Chats</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="bubble.left.and.bubble.right.fill"
          md="forum"
        />
        {unread ? (
          <NativeTabs.Trigger.Badge>{String(unread)}</NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
