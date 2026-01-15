/**
 * RealmRealtime - lightweight multi-user transport for realm events.
 *
 * Uses BroadcastChannel by default and can upgrade to WebSocket or LiveKit if configured.
 * Message format is intentionally simple so it can be mirrored by Rivet or LiveKit relays.
 */

import type { RealmMode, RealmPresence, RealmSnapshot } from "./types";
import type { Room } from "livekit-client";

export type RealmRealtimeEvent =
  | { type: "presence:join"; presence: RealmPresence }
  | { type: "presence:update"; presence: RealmPresence }
  | { type: "presence:leave"; id: string }
  | { type: "snapshot:create"; snapshot: RealmSnapshot }
  | { type: "realm:mode"; mode: RealmMode; by?: string };

export interface RealmRealtimeMessage {
  realmId: string;
  senderId: string;
  ts: number;
  event: RealmRealtimeEvent;
}

export interface RealmRealtimeOptions {
  realmId: string;
  senderId: string;
  selfPresence: RealmPresence;
  wsUrl?: string;
  livekitUrl?: string;
  livekitToken?: string;
}

type EventHandler = (event: RealmRealtimeEvent) => void;

export class RealmRealtimeClient {
  private realmId: string;
  private senderId: string;
  private selfPresence: RealmPresence;
  private wsUrl?: string;
  private livekitUrl?: string;
  private livekitToken?: string;
  private ws: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private livekitRoom: Room | null = null;
  private livekitReady = false;
  private handlers: Map<RealmRealtimeEvent["type"], Set<EventHandler>> = new Map();
  private connected = false;
  private pendingEvents: RealmRealtimeEvent[] = [];

  constructor(options: RealmRealtimeOptions) {
    this.realmId = options.realmId;
    this.senderId = options.senderId;
    this.selfPresence = options.selfPresence;
    this.wsUrl = options.wsUrl;
    this.livekitUrl = options.livekitUrl;
    this.livekitToken = options.livekitToken;
  }

  connect(onConnectionChange?: (connected: boolean) => void) {
    if (this.connected) return;

    if (this.livekitUrl && this.livekitToken) {
      void this.connectLivekit(onConnectionChange);
    } else if (this.wsUrl) {
      this.connectWebSocket(onConnectionChange);
    } else {
      this.connectBroadcast(onConnectionChange);
    }

    this.connected = true;
    this.send({ type: "presence:join", presence: this.selfPresence });
  }

  disconnect() {
    if (!this.connected) return;

    this.send({ type: "presence:leave", id: this.selfPresence.id });
    this.connected = false;
    this.pendingEvents = [];

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    if (this.livekitRoom) {
      void this.livekitRoom.disconnect();
      this.livekitRoom = null;
      this.livekitReady = false;
    }

    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }

  on<T extends RealmRealtimeEvent["type"]>(
    type: T,
    handler: (event: Extract<RealmRealtimeEvent, { type: T }>) => void
  ) {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    const bucket = this.handlers.get(type)!;
    const wrapped = handler as EventHandler;
    bucket.add(wrapped);
    return () => bucket.delete(wrapped);
  }

  send(event: RealmRealtimeEvent) {
    const message: RealmRealtimeMessage = {
      realmId: this.realmId,
      senderId: this.senderId,
      ts: Date.now(),
      event,
    };

    if (this.livekitRoom) {
      if (!this.livekitReady) {
        this.pendingEvents.push(event);
        return;
      }
      const payload = new TextEncoder().encode(JSON.stringify(message));
      this.livekitRoom.localParticipant?.publishData(payload, {
        reliable: event.type !== "presence:update",
      });
      return;
    }

    if (this.ws) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(message));
        return;
      }
      this.pendingEvents.push(event);
      return;
    }

    if (this.channel) {
      this.channel.postMessage(message);
    }
  }

  private emit(event: RealmRealtimeEvent) {
    const bucket = this.handlers.get(event.type);
    if (!bucket) return;
    bucket.forEach((handler) => handler(event));
  }

  private flushPendingEvents() {
    if (this.pendingEvents.length === 0) return;
    const queued = [...this.pendingEvents];
    this.pendingEvents = [];
    queued.forEach((event) => this.send(event));
  }

  private connectBroadcast(onConnectionChange?: (connected: boolean) => void) {
    if (typeof BroadcastChannel === "undefined") {
      onConnectionChange?.(false);
      return;
    }
    this.channel = new BroadcastChannel(`realm:${this.realmId}`);
    this.channel.onmessage = (evt) => {
      const message = evt.data as RealmRealtimeMessage;
      if (!message || message.senderId === this.senderId) return;
      if (message.realmId !== this.realmId) return;
      this.emit(message.event);
    };
    onConnectionChange?.(true);
  }

  private connectWebSocket(onConnectionChange?: (connected: boolean) => void) {
    const url = new URL(this.wsUrl!);
    url.searchParams.set("realmId", this.realmId);
    url.searchParams.set("senderId", this.senderId);

    this.ws = new WebSocket(url.toString());

    this.ws.onopen = () => {
      this.flushPendingEvents();
      onConnectionChange?.(true);
    };

    this.ws.onclose = () => {
      onConnectionChange?.(false);
    };

    this.ws.onmessage = (evt) => {
      try {
        const message = JSON.parse(evt.data) as RealmRealtimeMessage;
        if (message.senderId === this.senderId) return;
        if (message.realmId !== this.realmId) return;
        this.emit(message.event);
      } catch {
        // Ignore malformed messages
      }
    };
  }

  private async connectLivekit(onConnectionChange?: (connected: boolean) => void) {
    try {
      const { Room, RoomEvent } = await import("livekit-client");
      const room = new Room();
      this.livekitRoom = room;

      room.on(RoomEvent.DataReceived, (payload) => {
        try {
          const text = new TextDecoder().decode(payload);
          const message = JSON.parse(text) as RealmRealtimeMessage;
          if (message.senderId === this.senderId) return;
          if (message.realmId !== this.realmId) return;
          this.emit(message.event);
        } catch {
          // Ignore malformed messages
        }
      });

      room.on(RoomEvent.Disconnected, () => {
        this.livekitReady = false;
        onConnectionChange?.(false);
      });

      await room.connect(this.livekitUrl!, this.livekitToken!);
      this.livekitReady = true;
      onConnectionChange?.(true);
      this.flushPendingEvents();
    } catch {
      this.livekitRoom = null;
      this.livekitReady = false;
      onConnectionChange?.(false);
      if (this.wsUrl) {
        this.connectWebSocket(onConnectionChange);
      } else {
        this.connectBroadcast(onConnectionChange);
      }
    }
  }
}
