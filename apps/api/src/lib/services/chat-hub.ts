export type ChatEvent =
  | { t: "new"; key: string; id: number; from?: number | null }
  | { t: "refresh"; key: string }
  | { t: "typing"; key: string; userId: number; name: string; on: boolean }
  | { t: "pong" }
  | { t: "rooms" }
  | { t: "presence"; userId: number };

type Socket = { id: string; send: (data: string) => unknown };

export type TypingTarget = { userId: number; key: string };

export const BEAT_MS = 75_000;

class ChatHub {
  private sockets = new Map<number, Map<string, Socket>>();
  private beats = new Map<number, number>();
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

  online(userId: number) {
    return this.sockets.has(userId);
  }

  beat(userId: number) {
    this.beats.set(userId, Date.now());
  }

  present(userId: number) {
    if (this.sockets.has(userId)) return true;
    const at = this.beats.get(userId);
    if (at === undefined) return false;
    if (Date.now() - at < BEAT_MS) return true;
    this.beats.delete(userId);
    return false;
  }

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

  stopTyping(userId: number, roomId?: number) {
    const rooms = this.typers.get(userId);
    if (!rooms) return;
    for (const [id, targets] of rooms) {
      if (roomId !== undefined && id !== roomId) continue;
      rooms.delete(id);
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
