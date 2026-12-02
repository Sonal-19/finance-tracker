/**
 * Live chat sockets, in memory (one API instance assumed, like the username
 * map). Each signed-in tab with the chat module open holds one socket; the
 * server only ever sends small events ("room X has something new") and the
 * client pulls what it needs, so a dropped event costs nothing but a refetch.
 */

/** What the server sends down a socket. `key` is the room as the receiver
 * names it (`u<otherUserId>` or `g<groupId>`). */
export type ChatEvent =
  | { t: "new"; key: string; id: number }
  | { t: "refresh"; key: string }
  | { t: "typing"; key: string; name: string }
  | { t: "rooms" }
  /** Someone the receiver chats with came online (only sent when both
   * show their presence). */
  | { t: "presence"; userId: number };

type Socket = { id: string; send: (data: string) => unknown };

/** How long after the app's last unread check a user still counts as online
 * (the open app checks every minute while its tab is visible). */
export const BEAT_MS = 75_000;

class ChatHub {
  private sockets = new Map<number, Map<string, Socket>>();
  /** userId → when an open tab of theirs last checked in. */
  private beats = new Map<number, number>();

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
