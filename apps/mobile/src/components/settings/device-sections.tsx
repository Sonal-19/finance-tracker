import { Alert, Linking } from "react-native";

import { NativeSwitch } from "@/components/native/switch";
import { haptic } from "@/lib/haptics";
import { resetHints } from "@/lib/hints";
import { IOS } from "@/lib/platform";
import { usePrefs } from "@/lib/prefs";
import { liveActivitiesAvailable } from "@/lib/shared";
import { playSaved } from "@/lib/sounds";

import { FtTiles } from "../../../modules/ft-native";
import { Row, Section } from "./row";

type Toggle = "haptics" | "saveSound" | "swipe" | "liveActivity";

function useToggle() {
  const prefs = usePrefs();
  return {
    prefs,
    toggle: (key: Toggle) => (v: boolean) => {
      prefs.set({ [key]: v });
      // Turning haptics on should be felt; off stays silent.
      haptic(v ? "success" : "light");
    },
  };
}

export function GesturesSection() {
  const { prefs, toggle } = useToggle();
  return (
    <Section title="TOUCH, SOUND & GESTURES">
      <Row
        first
        symbol="iphone.radiowaves.left.and.right"
        title="Haptics"
        subtitle="A tick on taps, swipes and saves"
        right={
          <NativeSwitch value={prefs.haptics} onChange={toggle("haptics")} />
        }
      />
      <Row
        symbol="speaker.wave.2"
        title="Sounds"
        subtitle="A soft chime when income or an expense is added"
        right={
          <NativeSwitch
            value={prefs.saveSound}
            onChange={(v) => {
              toggle("saveSound")(v);
              if (v) playSaved("credit");
            }}
          />
        }
      />
      <Row
        symbol="hand.draw"
        title="Swipe actions"
        subtitle="Swipe rows for Edit, Copy and Delete"
        right={<NativeSwitch value={prefs.swipe} onChange={toggle("swipe")} />}
      />
      <Row
        symbol="hand.point.up.left.fill"
        title="Show gesture tips again"
        subtitle="Replay the swipe lessons on the next list"
        onPress={() => {
          resetHints();
          haptic("success");
        }}
      />
    </Section>
  );
}

/** Live Activities, widgets and Control Center are iPhone-only. "Today on
 * Lock Screen" used to be a card on Home; it lives here now, above App
 * Icon. */
export function LockScreenSection() {
  const { prefs, toggle } = useToggle();
  if (!IOS) return null;
  return (
    <Section title="LOCK SCREEN & WIDGETS">
      <Row
        first
        symbol="bolt.badge.clock.fill"
        title="Today on Lock Screen"
        subtitle={
          liveActivitiesAvailable()
            ? "A Live Activity with today's spending on the Lock Screen and Dynamic Island"
            : "Turn on Live Activities for SpentOwl in iOS Settings"
        }
        right={
          <NativeSwitch
            value={prefs.liveActivity}
            onChange={toggle("liveActivity")}
            disabled={!liveActivitiesAvailable()}
          />
        }
      />
      <Row
        symbol="square.grid.2x2"
        title="Widgets"
        subtitle="Spending, Quick Add and Recent: press and hold the Home Screen, tap Edit → Add Widget"
      />
      <Row
        symbol="switch.2"
        title="Control Center"
        subtitle="Add Expense / Add Income buttons: open Control Center and tap +"
      />
    </Section>
  );
}

/** Siri and Shortcuts are iPhone-only. */
export function SiriSection() {
  if (!IOS) return null;
  return (
    <Section title="SIRI & SHORTCUTS">
      <Row
        first
        symbol="mic.fill"
        title={'"Log an expense in SpentOwl"'}
        subtitle="Logs it without opening the app"
      />
      <Row
        symbol="chart.bar.fill"
        title={'"How much did I spend in SpentOwl"'}
        subtitle="This month, today and what's left of the budget"
      />
      <Row
        symbol="square.stack.3d.up.fill"
        title="Open Shortcuts"
        subtitle="Use these in automations or on the Action button"
        onPress={() => void Linking.openURL("shortcuts://")}
      />
    </Section>
  );
}

/** Asks Android to add one of the app's Quick Settings tiles. */
async function addTile(which: "add" | "scan") {
  haptic("tap");
  const res = await FtTiles?.addQuickTile?.(which).catch(() => "unsupported");
  if (res === "added") haptic("success");
  else if (res === "already")
    Alert.alert(
      "Already added",
      "Find it in Quick Settings: swipe down twice.",
    );
  else if (res === "unsupported")
    Alert.alert(
      "Add it from Quick Settings",
      "Swipe down twice, tap the pencil, and drag the SpentOwl tile in.",
    );
}

/** Android's stand-in for Control Center: Quick Settings tiles. */
export function QuickSettingsSection() {
  if (!FtTiles?.addQuickTile) return null;
  return (
    <Section title="QUICK SETTINGS">
      <Row
        first
        symbol="plus.circle.fill"
        title="Add expense tile"
        subtitle="Swipe down twice and tap to add an expense"
        onPress={() => void addTile("add")}
      />
      <Row
        symbol="doc.text.viewfinder"
        title="Scan receipt tile"
        subtitle="Opens the receipt camera from anywhere"
        onPress={() => void addTile("scan")}
      />
    </Section>
  );
}
