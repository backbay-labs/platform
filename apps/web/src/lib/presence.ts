import type { PresenceState, UserPresence } from "@/types/comms";

type UiPresence = "online" | "lurking" | "shielded";

export function mapPresenceToUi(presence: PresenceState | UserPresence): UiPresence {
  if (presence === "online") return "online";
  if (presence === "idle" || presence === "away") return "lurking";
  return "shielded";
}

