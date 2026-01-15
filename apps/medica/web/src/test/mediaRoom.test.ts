import { describe, expect, it } from "vitest";
import {
  missionLobbyMediaRoomId,
  missionMediaRoomId,
  podMediaRoomId,
  lobbyMediaRoomId,
  getMediaRoomIdFromRequest,
} from "../lib/media/mediaRoom";

describe("mediaRoom helpers", () => {
  it("maps pods, missions, and lobbies to media room ids", () => {
    expect(podMediaRoomId("pod-123")).toBe("pod:pod-123");
    expect(missionMediaRoomId("mission-9")).toBe("mission:mission-9");
    expect(missionLobbyMediaRoomId("mission-9")).toBe(
      "lobby:mission-lobby:mission-9"
    );
    expect(lobbyMediaRoomId("mission-lobby:42")).toBe(
      "lobby:mission-lobby:42"
    );
  });

  it("derives ids from MediaJoinRequest", () => {
    expect(getMediaRoomIdFromRequest({ kind: "pod", podId: "1" })).toBe(
      "pod:1"
    );
    expect(
      getMediaRoomIdFromRequest({ kind: "mission", missionId: "m1" })
    ).toBe("mission:m1");
    expect(
      getMediaRoomIdFromRequest({ kind: "lobby", lobbyId: "mission-lobby:1" })
    ).toBe("lobby:mission-lobby:1");
  });

  it("throws on empty identifiers", () => {
    expect(() => podMediaRoomId("")).toThrow(/pod id must be provided/);
    expect(() => missionMediaRoomId("")).toThrow(
      /mission id must be provided/
    );
    expect(() => missionLobbyMediaRoomId("")).toThrow(
      /mission id must be provided for lobby media rooms/
    );
  });
});
