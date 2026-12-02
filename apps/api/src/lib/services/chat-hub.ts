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
  | { t: "rooms" };

type Socket = { id: string; send: (data: string) => unknown };

class ChatHub {
  private sockets = new Map<number, Map<string, Socket>>();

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

  /** Whether any tab of this user is connected right now. */
  online(userId: number) {
    return this.sockets.has(userId);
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
