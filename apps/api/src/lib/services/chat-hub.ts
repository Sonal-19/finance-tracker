/**
 * Live chat sockets, in memory (one API instance assumed, like the username
 * map). Each signed-in tab with the chat module open holds one socket; the
 * server only ever sends small events ("room X has something new") and the
 * client pulls what it needs, so a dropped event costs nothing but a refetch.
 */

/** What the server sends down a socket. `key` is the room as the receiver
 * names it (`u<otherUserId>` or `g<groupId>`). */
export type ChatEvent =
  /** `from`: the sender (their typing in that room ends with it). */
  | { t: "new"; key: string; id: number; from?: number | null }
  | { t: "refresh"; key: string }
  /** Someone started (`on`) or stopped typing; repeated every few seconds
   * while they keep typing, so a lost "stop" expires on its own. */
  | { t: "typing"; key: string; userId: number; name: string; on: boolean }
  /** Answer to the client's keep-alive ping. */
  | { t: "pong" }
  | { t: "rooms" }
  /** Someone the receiver chats with came online (only sent when both
   * show their presence). */
  | { t: "presence"; userId: number };

type Socket = { id: string; send: (data: string) => unknown };

/** Who hears a user's typing in one room, each with the room's key as they
 * name it. */
export type TypingTarget = { userId: number; key: string };

/** How long after the app's last unread check a user still counts as online
 * (the open app checks every minute while its tab is visible). */
export const BEAT_MS = 75_000;

class ChatHub {
  private sockets = new Map<number, Map<string, Socket>>();
  /** userId → when an open tab of theirs last checked in. */
  private beats = new Map<number, number>();
  /** typer → roomId → who was told, so a closed socket or a sent message
   * can say "stopped" to exactly those. */
  private typers = new Map<number, Map<number, TypingTarget[]>>();

  add(userId: number, ws: Socket) {
    let set = this.sockets.get(userId);
    if (!set) {
      set = new Map();
      this.sockets.set(userId, set);
    }
    set.set(ws.id, ws);
  }

  remove(userId: number, ws: Socket) {
    const set = this.sockets.get(userId);
    if (!set) return;
    set.delete(ws.id);
    if (!set.size) this.sockets.delete(userId);
  }

  /** Whether any tab of this user has a chat screen open right now
   * (decides push vs. live ping). */
  online(userId: number) {
    return this.sockets.has(userId);
  }

  beat(userId: number) {
    this.beats.set(userId, Date.now());
  }

  /** Whether the user is in the app right now: a chat socket, or a recent
   * check-in from any visible tab (the "online" dot). */
  present(userId: number) {
    if (this.sockets.has(userId)) return true;
    const at = this.beats.get(userId);
    if (at === undefined) return false;
    if (Date.now() - at < BEAT_MS) return true;
    this.beats.delete(userId);
    return false;
  }

  /** Relays a typing start/stop and remembers who is typing where. */
  typing(
    userId: number,
    name: string,
    roomId: number,
    targets: TypingTarget[],
    on: boolean,
  ) {
    let rooms = this.typers.get(userId);
    if (on) {
      if (!rooms) {
        rooms = new Map();
        this.typers.set(userId, rooms);
      }
      rooms.set(roomId, targets);
    } else if (rooms) {
      rooms.delete(roomId);
      if (!rooms.size) this.typers.delete(userId);
    }
    for (const t of targets)
      this.send(t.userId, { t: "typing", key: t.key, userId, name, on });
  }

  /** Ends this user's typing in one room (their message landed) or in every
   * room (their socket closed), telling whoever was told it started. */
  stopTyping(userId: number, roomId?: number) {
    const rooms = this.typers.get(userId);
    if (!rooms) return;
    for (const [id, targets] of rooms) {
      if (roomId !== undefined && id !== roomId) continue;
      rooms.delete(id);
      // A message carries `from`, which already clears it on the client.
      if (roomId === undefined)
        for (const t of targets)
          this.send(t.userId, {
            t: "typing",
            key: t.key,
            userId,
            name: "",
            on: false,
          });
    }
    if (!rooms.size) this.typers.delete(userId);
  }

  send(userId: number, event: ChatEvent) {
    const set = this.sockets.get(userId);
    if (!set) return;
    const data = JSON.stringify(event);
    for (const ws of set.values()) {
      try {
        ws.send(data);
      } catch {
        set.delete(ws.id);
      }
    }
  }
}

export const chatHub = new ChatHub();
