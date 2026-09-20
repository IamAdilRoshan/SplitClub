import type { RealtimeChannel } from "@supabase/supabase-js";
import type { Bill } from "./splitclub";
import { supabase } from "./supabase";

export function getSupabase() {
  if (typeof window === "undefined") return null;
  return supabase;
}

export type RealtimeEvent =
  | { type: "BILL_UPDATED"; bill: Bill }
  | { type: "CLAIM_SLOT"; itemId: string; slot: number; name: string | null }
  | { type: "TOGGLE_LOCK"; locked: boolean }
  | { type: "REQUEST_STATE"; guestName: string }
  | { type: "SYNC_STATE"; bill: Bill }
  | { type: "BILL_DELETED" };

export type PresenceUser = {
  id: string;
  name: string;
  onlineAt: number;
};

export class PartyChannelManager {
  private code: string;
  private channel: RealtimeChannel | null = null;
  private localBc: BroadcastChannel | null = null;
  private listeners: Set<(event: RealtimeEvent) => void> = new Set();
  private presenceListeners: Set<(users: PresenceUser[]) => void> = new Set();
  private activeUsers: Map<string, PresenceUser> = new Map();

  constructor(code: string) {
    this.code = (code || "").trim().toUpperCase();
  }

  public connect(user: { name: string }) {
    if (typeof window === "undefined") return;

    // 1. Setup local BroadcastChannel for multi-tab sync on same device
    try {
      this.localBc = new BroadcastChannel(`splitclub:room:${this.code}`);
      this.localBc.onmessage = (e) => {
        if (e.data && e.data.type) {
          this.notifyListeners(e.data as RealtimeEvent);
        }
      };
    } catch {
      /* ignore */
    }

    // 2. Setup Supabase Realtime channel
    const client = getSupabase();
    if (client) {
      const channelName = `splitclub:room:${this.code}`;
      this.channel = client.channel(channelName, {
        config: {
          broadcast: { self: false },
          presence: { key: user.name || `guest-${Math.random().toString(36).slice(2, 6)}` },
        },
      });

      this.channel
        .on("broadcast", { event: "party_sync" }, (payload: Record<string, unknown>) => {
          if (payload["payload"]) {
            this.notifyListeners(payload["payload"] as RealtimeEvent);
          }
        })
        .on("presence", { event: "sync" }, () => {
          const state = this.channel?.presenceState<PresenceUser>() || {};
          const users: PresenceUser[] = [];
          Object.values(state).forEach((presences) => {
            presences.forEach((p) => {
              if (p && p.name) users.push(p);
            });
          });
          this.notifyPresence(users);
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED" && user.name) {
            await this.channel?.track({
              id: user.name,
              name: user.name,
              onlineAt: Date.now(),
            });
          }
        });
    }
  }

  public subscribe(callback: (event: RealtimeEvent) => void) {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  public subscribePresence(callback: (users: PresenceUser[]) => void) {
    this.presenceListeners.add(callback);
    return () => {
      this.presenceListeners.delete(callback);
    };
  }

  public broadcast(event: RealtimeEvent) {
    // Local BroadcastChannel
    try {
      this.localBc?.postMessage(event);
    } catch {
      /* ignore */
    }

    // Supabase Realtime
    if (this.channel) {
      this.channel.send({
        type: "broadcast",
        event: "party_sync",
        payload: event,
      });
    }
  }

  private notifyListeners(event: RealtimeEvent) {
    this.listeners.forEach((cb) => cb(event));
  }

  private notifyPresence(users: PresenceUser[]) {
    this.presenceListeners.forEach((cb) => cb(users));
  }

  public disconnect() {
    try {
      this.localBc?.close();
    } catch {
      /* ignore */
    }
    if (this.channel) {
      const client = getSupabase();
      if (client) client.removeChannel(this.channel);
      this.channel = null;
    }
    this.listeners.clear();
    this.presenceListeners.clear();
  }
}
