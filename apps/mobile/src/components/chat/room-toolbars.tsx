import { Stack } from "expo-router";

import type { RoomData } from "@/components/chat/types";
import type { ShownMessage } from "@/lib/chat";
import { copyText } from "@/lib/clipboard";
import { haptic } from "@/lib/haptics";
import { confirmBlock, reportChat } from "@/lib/safety";
import { useToolbarIcon } from "@/lib/toolbar-icons";

/**
 * The chat header's buttons. Selecting messages: Reply (one), Copy (text
 * only), Delete (for me / for everyone on your own texts) and Report.
 * Otherwise a ••• menu with their page, Report and Block (App Review 1.2).
 */
export function RoomToolbars(props: {
  d: RoomData | undefined;
  messages: ShownMessage[];
  picked: number[];
  chosen: ShownMessage[];
  onReply: (m: ShownMessage) => void;
  onDelete: (everyone: boolean) => void;
  done: () => void;
  /** Opens the other person's page (the group owner's, in a group). */
  onPerson: () => void;
}) {
  const tb_arrowshape_turn_up_left = useToolbarIcon("arrowshape.turn.up.left");
  const tb_doc_on_doc = useToolbarIcon("doc.on.doc");
  const tb_trash = useToolbarIcon("trash");
  const tb_exclamationmark_bubble = useToolbarIcon("exclamationmark.bubble");
  const tb_ellipsis_circle = useToolbarIcon("ellipsis.circle");
  const { d, picked, chosen, done } = props;
  const q = { messages: props.messages };
  const selecting = picked.length > 0;
  const startReply = props.onReply;
  const removeChosen = props.onDelete;
  const texts = chosen.filter((m) => m.kind === "text" && !m.deleted);
  const canCopy = chosen.length > 0 && texts.length === chosen.length;
  const canUnsend =
    chosen.length > 0 &&
    chosen.every(
      (m) =>
        m.mine && (m.kind === "text" || m.kind === "attachment") && !m.deleted,
    );
  return selecting ? (
    <Stack.Toolbar placement="right">
      {picked.length === 1 ? (
        <Stack.Toolbar.Button
          icon={tb_arrowshape_turn_up_left}
          accessibilityLabel="Reply"
          onPress={() => {
            if (chosen[0]) startReply(chosen[0]);
            done();
          }}
        />
      ) : null}
      {canCopy ? (
        <Stack.Toolbar.Button
          icon={tb_doc_on_doc}
          accessibilityLabel="Copy"
          onPress={() => {
            copyText(texts.map((m) => m.body).join("\n"));
            haptic("success");
            done();
          }}
        />
      ) : null}
      <Stack.Toolbar.Menu icon={tb_trash} accessibilityLabel="Delete">
        <Stack.Toolbar.MenuAction
          icon="eye.slash"
          destructive
          onPress={() => removeChosen(false)}
        >
          Delete for me
        </Stack.Toolbar.MenuAction>
        {canUnsend ? (
          <Stack.Toolbar.MenuAction
            icon="trash"
            destructive
            onPress={() => removeChosen(true)}
          >
            Delete for everyone
          </Stack.Toolbar.MenuAction>
        ) : null}
      </Stack.Toolbar.Menu>
      {chosen.some((m) => !m.mine) ? (
        <Stack.Toolbar.Button
          icon={tb_exclamationmark_bubble}
          accessibilityLabel="Report"
          onPress={() => {
            void reportChat(
              d?.room.title ?? "",
              chosen.map((m) => ({
                who: m.mine ? "Me" : (m.sender?.name ?? "Them"),
                text:
                  m.kind === "text" ? m.body : (m.split?.description ?? m.kind),
              })),
            );
            done();
          }}
        />
      ) : null}
    </Stack.Toolbar>
  ) : d ? (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon={tb_ellipsis_circle} accessibilityLabel="More">
        {d.room.kind === "direct" || !d.room.isOwner ? (
          <Stack.Toolbar.MenuAction
            icon="person.crop.circle"
            onPress={props.onPerson}
          >
            {`${d.balance.other.name.split(" ")[0]}: bills & settings`}
          </Stack.Toolbar.MenuAction>
        ) : null}
        <Stack.Toolbar.MenuAction
          icon="exclamationmark.bubble"
          onPress={() =>
            void reportChat(
              d.room.title,
              q.messages
                .filter((m) => !m.mine && m.kind === "text" && !m.deleted)
                .slice(-5)
                .map((m) => ({
                  who: m.sender?.name ?? d.room.title,
                  text: m.body,
                })),
            )
          }
        >
          Report
        </Stack.Toolbar.MenuAction>
        {d.room.kind === "direct" && d.balance.other.username ? (
          <Stack.Toolbar.MenuAction
            icon="hand.raised"
            destructive
            onPress={() =>
              confirmBlock(d.balance.other.username ?? "", d.balance.other.name)
            }
          >
            {`Block ${d.balance.other.name.split(" ")[0]}`}
          </Stack.Toolbar.MenuAction>
        ) : null}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  ) : null;
}
