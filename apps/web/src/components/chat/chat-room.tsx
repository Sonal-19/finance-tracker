import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ErrorState, Spinner } from "@/components/common/states";
import {
  type Disputable,
  DisputeSheet,
} from "@/components/split/dispute-sheet";
import {
  SettleSheet,
  type SettleTarget,
} from "@/components/split/settle-sheet";
import { useAuth } from "@/hooks/use-auth";
import { useAgreeSplit, useAnswerSettlement } from "@/hooks/use-split-answers";
import { useAddSettlement } from "@/hooks/use-splits";
import { ensurePerson, useChatRoom } from "@/lib/chat/chat-api";
import {
  enqueue,
  useChatLive,
  useChatOutbox,
  useChatSocket,
} from "@/lib/chat/chat-sync";
import { useSplitSheet } from "@/stores/split-sheet-store";

import { BalanceBar, PaySheet, type PayTarget } from "./balance-bar";
import type { CardActions } from "./bill-actions";
import { Composer } from "./chat-composer";
import { type GroupMember, MemberPicker, RoomHeader } from "./chat-room-header";
import { Timeline } from "./chat-timeline";
import { useChatUi, useChatUiRoom } from "./message-actions";
import { SelectionBar } from "./message-bars";

export function ChatRoom({ chatKey }: { chatKey: string }) {
  useChatSocket();
  useChatUiRoom(chatKey);
  const selecting = useChatUi((s) => s.selected.size > 0);
  const { user } = useAuth();
  const connected = useChatLive((s) => s.connected);
  const { data, error, isLoading } = useChatRoom(chatKey, !connected);
  const allOps = useChatOutbox((s) => s.ops);
  const ops = useMemo(
    () => allOps.filter((o) => o.key === chatKey),
    [allOps, chatKey],
  );
  const openSplit = useSplitSheet((s) => s.openNew);
  const editSplit = useSplitSheet((s) => s.openEdit);
  const addSettlement = useAddSettlement();
  const agree = useAgreeSplit();
  const answer = useAnswerSettlement();

  const [disputing, setDisputing] = useState<Disputable | null>(null);
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [settle, setSettle] = useState<SettleTarget | null>(null);
  const [picking, setPicking] = useState(false);

  if (isLoading && !data)
    return (
      <Shell>
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      </Shell>
    );
  if (!data)
    return (
      <Shell>
        <div className="p-4">
          <ErrorState error={error ?? new Error("Chat not found")} />
        </div>
      </Shell>
    );

  const { room, balance } = data;
  const other = balance.other;

  /** My person for the other side (in a group: its owner), made on demand. */
  const myPerson = async () =>
    balance.myPersonId ?? (await ensurePerson(`u${other.id}`));

  const actions: CardActions = {
    dispute: (s) =>
      setDisputing({
        id: s.id,
        description: s.description,
        ownerName: s.owner.name,
      }),
    agree: (s) => agree.mutate(s.id),
    answerPayment: (id, a) => answer.mutate({ id, answer: a }),
    busy: agree.isPending || answer.isPending,
    withdraw: (s) => {
      enqueue({ kind: "withdraw", key: chatKey, splitId: s.id });
      toast.success("Dispute withdrawn");
    },
    resolve: (s, userId) =>
      enqueue({ kind: "resolve", key: chatKey, splitId: s.id, userId }),
    edit: (s) => editSplit(s.id),
    pay: (amount, note) =>
      other.upiId &&
      setPay({ upiId: other.upiId, name: other.name, amount, note }),
  };

  const addExpense = async () => {
    if (room.kind === "group") {
      if (room.isOwner && room.groupId) openSplit({ groupId: room.groupId });
      return;
    }
    try {
      openSplit({ personId: await myPerson() });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const groupOwner = room.kind === "group" && room.isOwner;
  /** A payment recorded in a group chat carries the group, so its card
   * lands here; it counts in the same overall balance either way. */
  const groupId = room.kind === "group" ? room.groupId : null;

  /** Settle up. The group's owner settles with one member at a time: the
   * one given, the only one with a balance, or picked from a list. */
  const openSettle = async (member?: GroupMember) => {
    if (groupOwner) {
      const open = balance.members.filter((m) => m.net !== 0);
      const m = member ?? (open.length === 1 ? open[0] : undefined);
      if (!m) {
        setPicking(true);
        return;
      }
      setPicking(false);
      setSettle({ personId: m.personId, name: m.name, net: m.net, groupId });
      return;
    }
    try {
      setSettle({
        personId: await myPerson(),
        name: other.name,
        net: balance.net,
        groupId,
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const recordPaid = async (amount: number) => {
    try {
      const personId = await myPerson();
      addSettlement.mutate({ personId, groupId, direction: "paid", amount });
      // The balance moves once they confirm it on the card that follows.
      setPay(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Shell>
      {selecting ? (
        <SelectionBar data={data} chatKey={chatKey} />
      ) : (
        <RoomHeader data={data} chatKey={chatKey} online={connected} />
      )}
      <BalanceBar
        balance={balance}
        isGroupOwner={groupOwner}
        onSettleMember={openSettle}
        onPay={(amount) =>
          other.upiId &&
          setPay({
            upiId: other.upiId,
            name: other.name,
            amount,
            note: room.kind === "group" ? room.title : "Settle up",
          })
        }
        onSettle={() => openSettle()}
      />
      <Timeline
        data={data}
        chatKey={chatKey}
        ops={ops}
        actions={actions}
        meId={user?.id}
      />
      <Composer
        chatKey={chatKey}
        canAdd={room.kind === "direct" || room.isOwner}
        onAddExpense={addExpense}
        onSettle={() => openSettle()}
      />

      <DisputeSheet
        split={disputing}
        onClose={() => setDisputing(null)}
        onSubmit={(reason) => {
          if (!disputing) return;
          enqueue({
            kind: "dispute",
            key: chatKey,
            splitId: disputing.id,
            reason,
          });
          setDisputing(null);
          toast.success(`Dispute sent to ${disputing.ownerName}`);
        }}
      />
      <PaySheet value={pay} onClose={() => setPay(null)} onPaid={recordPaid} />
      <SettleSheet value={settle} onClose={() => setSettle(null)} />
      <MemberPicker
        open={picking}
        members={balance.members}
        onClose={() => setPicking(false)}
        onPick={(m) => openSettle(m)}
      />
    </Shell>
  );
}

/** Full screen on phones (over the tab bar, like a messaging app); a tall
 * card inside the page on desktop. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background md:static md:z-auto md:h-[calc(100dvh-6.5rem)] md:overflow-hidden md:rounded-3xl md:border md:bg-card">
      {children}
    </div>
  );
}
