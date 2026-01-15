function assertId(value: string | undefined, message: string) {
  if (!value || !value.trim()) {
    throw new Error(message);
  }
  return value;
}

export function podMediaRoomId(podId: string): string {
  const id = assertId(podId, "pod id must be provided for media rooms");
  return `pod:${id}`;
}

export function missionMediaRoomId(missionId: string): string {
  const id = assertId(
    missionId,
    "mission id must be provided for media rooms"
  );
  return `mission:${id}`;
}

export function missionLobbyMediaRoomId(missionId: string): string {
  const id = assertId(
    missionId,
    "mission id must be provided for lobby media rooms"
  );
  return `lobby:mission-lobby:${id}`;
}

export function lobbyMediaRoomId(lobbyId: string): string {
  const id = assertId(lobbyId, "lobby id must be provided for media rooms");
  return `lobby:${id}`;
}

export function getMediaRoomIdFromRequest(
  req:
    | { kind: "pod"; podId: string }
    | { kind: "mission"; missionId: string }
    | { kind: "lobby"; lobbyId: string }
): string {
  switch (req.kind) {
    case "pod":
      return podMediaRoomId(req.podId);
    case "mission":
      return missionMediaRoomId(req.missionId);
    case "lobby":
      return lobbyMediaRoomId(req.lobbyId);
  }
}
