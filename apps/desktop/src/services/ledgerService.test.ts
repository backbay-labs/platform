import { describe, it, expect, beforeEach } from "vitest";
import { mockTauriInvoke, clearTauriMocks } from "@/test/mockTauri";
import { getLedgerStats } from "./ledgerService";

describe("ledgerService", () => {
  beforeEach(() => {
    clearTauriMocks();
  });

  it("should fetch ledger stats", async () => {
    const stats = {
      total: 12,
      byType: {
        gate_passed: 4,
        gate_failed: 1,
        file_write: 7,
      },
    };
    mockTauriInvoke({ ledger_stats: stats });

    const result = await getLedgerStats({ projectRoot: "/path/to/project" });

    expect(result).toEqual(stats);
  });

  it("should fetch ledger stats scoped to a run", async () => {
    const stats = {
      total: 3,
      byType: {
        gate_passed: 2,
        gate_failed: 1,
      },
    };
    mockTauriInvoke({ ledger_stats: stats });

    const result = await getLedgerStats({
      projectRoot: "/path/to/project",
      runId: "run-123",
    });

    expect(result).toEqual(stats);
  });
});
