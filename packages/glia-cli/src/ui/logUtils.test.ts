import { describe, expect, test } from "bun:test";
import {
  accumulateStats,
  detectLogLevel,
  findMatches,
  getSelectionRange,
  moveMatchIndex,
} from "./logUtils.js";

describe("logUtils", () => {
  test("detectLogLevel identifies severity", () => {
    expect(detectLogLevel("ERROR something")).toBe("error");
    expect(detectLogLevel("warn: heads up")).toBe("warn");
    expect(detectLogLevel("info message")).toBe("info");
  });

  test("accumulateStats counts totals and severities", () => {
    const stats = accumulateStats(["error foo", "warn bar", "info", ""]);
    expect(stats.total).toBe(3);
    expect(stats.error).toBe(1);
    expect(stats.warn).toBe(1);
  });

  test("findMatches is case-insensitive and returns line indexes", () => {
    const lines = ["First", "warning here", "another WARN", "none"];
    expect(findMatches(lines, "warn")).toEqual([1, 2]);
    expect(findMatches(lines, "missing")).toEqual([]);
  });

  test("moveMatchIndex wraps around", () => {
    const matches = [2, 5, 9];
    expect(moveMatchIndex(matches, 0, 1)).toBe(1);
    expect(moveMatchIndex(matches, 2, 1)).toBe(0);
    expect(moveMatchIndex(matches, 0, -1)).toBe(2);
  });

  test("getSelectionRange normalizes start/end", () => {
    expect(getSelectionRange(5, 2)).toEqual([2, 5]);
    expect(getSelectionRange(0, 0)).toEqual([0, 0]);
    expect(getSelectionRange(null, 2)).toBeNull();
    expect(getSelectionRange(undefined, undefined)).toBeNull();
  });
});

