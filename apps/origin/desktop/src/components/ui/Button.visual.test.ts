/**
 * Visual Regression Tests for Button Component
 *
 * These tests capture screenshots of Button stories and compare
 * them against baseline snapshots to detect visual regressions.
 */

import { describe, it, expect, afterAll } from "vitest";
import { visualTest, closeBrowser } from "@/test/visual";

describe("Button Visual Tests", () => {
  afterAll(async () => {
    await closeBrowser();
  });

  it("should match baseline for default variant", async () => {
    const result = await visualTest("ui-button--default");
    expect(result.passed).toBe(true);
  });

  it("should match baseline for primary variant", async () => {
    const result = await visualTest("ui-button--primary");
    expect(result.passed).toBe(true);
  });

  it("should match baseline for all variants", async () => {
    const result = await visualTest("ui-button--all-variants");
    expect(result.passed).toBe(true);
  });

  it("should match baseline for disabled state", async () => {
    const result = await visualTest("ui-button--disabled");
    expect(result.passed).toBe(true);
  });
});
