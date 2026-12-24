import { Stack } from "expo-router";
import { FlatList, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { BalanceStrip } from "@/components/chat/balance-strip";
import { Composer } from "@/components/chat/composer";
import { RoomToolbars } from "@/components/chat/room-toolbars";
import { useRoomScreen } from "@/components/chat/use-room-screen";
import { styles } from "@/components/chat/use-room-screen.styles";
import { NativeButton } from "@/components/native/button";
import { fetchOlder } from "@/lib/chat";
import { IOS } from "@/lib/platform";

export default function ChatRoomScreen() {
  const {
    c,
    key,
    q,
    reply,
    setReply,
    picked,
    selecting,
    open,
    setOpen,
    dock,
    setDock,
    lift,
    d,
    items,
    startReply,
    chosen,
    done,
    removeChosen,
    settle,
    openPerson,
    addBill,
    typing,
    title,
    render,
  } = useRoomScreen();

  return (
    <>
      <RoomToolbars
        d={d}
        messages={q.messages}
        picked={picked}
        chosen={chosen}
        onReply={startReply}
        onDelete={removeChosen}
        done={done}
        onPerson={() => void openPerson()}
      />
      <Stack.Screen
        options={{
          title: IOS ? "" : (d?.room.title ?? ""),
          headerBackVisible: !selecting,
          gestureEnabled: !selecting,
          unstable_headerLeftItems: () => [
            selecting
              ? {
                  type: "custom",
                  element: (
                    <NativeButton
                      variant="plain"
                      label="Cancel"
                      onPress={done}
                    />
                  ),
                }
              : {
                  type: "custom",
                  element: title,
                },
          ],
          headerLeft:
            selecting && !IOS
              ? () => (
                  <NativeButton variant="plain" label="Cancel" onPress={done} />
                )
              : undefined,
          headerTitle: selecting
            ? () => (
                <Text
                  style={{
                    color: c.foreground,
                    fontSize: 17,
                    fontWeight: "600",
                  }}
                >
                  {picked.length} selected
                </Text>
              )
            : IOS
              ? ""
              : () => title,
        }}
      />
      <Animated.View style={[{ flex: 1, backgroundColor: c.background }, lift]}>
        <View style={{ flex: 1 }}>
          {d ? (
            <BalanceStrip
              d={d}
              open={open}
              setOpen={setOpen}
              onAddBill={() => void addBill()}
              onSettle={(pid) => void settle(pid)}
            />
          ) : null}
          <FlatList
            inverted
            data={items}
            keyExtractor={(m) => String(m.id)}
            extraData={picked}
            renderItem={render}
            contentContainerStyle={{
              padding: 12,
              paddingTop: dock + 8 + (typing.length ? 22 : 0),
              gap: 6,
            }}
            scrollIndicatorInsets={{ top: dock }}
            onEndReached={() => void fetchOlder(key).catch(() => {})}
            onEndReachedThreshold={0.3}
            ListEmptyComponent={
              <Text style={[styles.system, { color: c.muted }]}>
                {q.isPending ? "Loading…" : (q.error?.message ?? "Say hi 👋")}
              </Text>
            }
            keyboardDismissMode="interactive"
          />
          {typing.length ? (
            <Text
              style={{
                position: "absolute",
                bottom: dock + 2,
                color: c.muted,
                fontSize: 13,
                paddingHorizontal: 16,
              }}
            >
              {typing.map((n) => n.split(" ")[0]).join(", ")} typing…
            </Text>
          ) : null}
          <Composer
            roomKey={key}
            reply={reply}
            onClearReply={() => setReply(null)}
            onHeight={setDock}
          />
        </View>
      </Animated.View>
    </>
  );
}
