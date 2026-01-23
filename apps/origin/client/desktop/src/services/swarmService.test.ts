import { describe, it, expect, beforeEach } from "vitest";
import { mockTauriInvoke, clearTauriMocks } from "@/test/mockTauri";
import { getSwarmSummary, getExemplarData } from "./swarmService";
import type { SwarmWaypointState } from "@/types";

describe("swarmService", () => {
  beforeEach(() => {
    clearTauriMocks();
  });

  describe("getSwarmSummary", () => {
    it("should fetch swarm summary with valid projectRoot", async () => {
      const mockSummary: SwarmWaypointState = {
        episodes: [
          {
            id: "ep-1",
            kind: "cycle",
            startMs: 1000,
            endMs: 2000,
            cycleNumber: 1,
            concurrency: 2,
            riskFlags: [],
          },
        ],
        funnelGroups: [],
        outlierBeacons: [],
        exemplars: [],
        currentTime: 2000,
        isLive: true,
      };
      mockTauriInvoke({ swarm_summary: mockSummary });

      const result = await getSwarmSummary({ projectRoot: "/path/to/project" });

      expect(result).toEqual(mockSummary);
    });

    it("should pass params correctly to invoke", async () => {
      const mockSummary: SwarmWaypointState = {
        episodes: [],
        funnelGroups: [],
        outlierBeacons: [],
        exemplars: [],
        currentTime: 0,
        isLive: false,
      };
      const invokeMock = mockTauriInvoke({ swarm_summary: mockSummary });

      await getSwarmSummary({ projectRoot: "/my/project", limitEvents: 50 });

      expect(invokeMock).toHaveBeenCalledWith("swarm_summary", {
        params: { projectRoot: "/my/project", limitEvents: 50 },
      });
    });

    it("should throw descriptive error on failure", async () => {
      mockTauriInvoke({
        swarm_summary: () => Promise.reject(new Error("IPC connection failed")),
      });

      await expect(getSwarmSummary({ projectRoot: "/path" })).rejects.toThrow(
        "Failed to fetch swarm summary: IPC connection failed"
      );
    });

    it("should handle non-Error rejection", async () => {
      mockTauriInvoke({
        swarm_summary: () => Promise.reject("string error"),
      });

      await expect(getSwarmSummary({ projectRoot: "/path" })).rejects.toThrow(
        "Failed to fetch swarm summary: string error"
      );
    });
  });

  describe("getExemplarData", () => {
    it("should return parsed JSON data", async () => {
      const exemplarData = {
        traceId: "trace-123",
        toolchain: "claude",
        duration: 5000,
        events: [{ type: "start" }, { type: "complete" }],
      };
      mockTauriInvoke({ read_json_artifact: exemplarData });

      const result = await getExemplarData({
        projectRoot: "/path/to/project",
        artifactPath: ".cyntra/runs/run-1/exemplar.json",
      });

      expect(result).toEqual(exemplarData);
    });

    it("should pass projectRoot and artifactPath correctly", async () => {
      const invokeMock = mockTauriInvoke({ read_json_artifact: {} });

      await getExemplarData({
        projectRoot: "/my/project",
        artifactPath: "artifacts/trace.json",
      });

      expect(invokeMock).toHaveBeenCalledWith("read_json_artifact", {
        params: {
          projectRoot: "/my/project",
          artifactPath: "artifacts/trace.json",
        },
      });
    });
  });
});
