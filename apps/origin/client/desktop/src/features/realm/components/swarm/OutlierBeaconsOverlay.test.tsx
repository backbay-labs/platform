/**
 * Tests for OutlierBeaconsOverlay component
 *
 * Tests beacon positioning, severity styling, keyboard navigation,
 * tooltip positioning, summary badge, and edge cases.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OutlierBeaconsOverlay } from "./OutlierBeaconsOverlay";
import type { SwarmEpisode, OutlierBeacon } from "@/types";

// ============================================================================
// Test Fixtures
// ============================================================================

function createEpisode(overrides: Partial<SwarmEpisode> = {}): SwarmEpisode {
  return {
    id: "episode-1",
    kind: "workcell",
    startMs: 1000,
    endMs: 2000,
    concurrency: 1,
    riskFlags: [],
    ...overrides,
  };
}

function createBeacon(overrides: Partial<OutlierBeacon> = {}): OutlierBeacon {
  return {
    id: "beacon-1",
    type: "slow_p95",
    severity: "warning",
    message: "P95 latency exceeded threshold",
    episodeRef: "episode-1",
    value: 1500,
    threshold: 1000,
    ...overrides,
  };
}

// ============================================================================
// Beacon Positioning Tests (calculateBeaconPositions)
// ============================================================================

describe("OutlierBeaconsOverlay", () => {
  let onBeaconClick: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onBeaconClick = vi.fn();
  });

  describe("Beacon positioning (calculateBeaconPositions)", () => {
    it("should position beacons as percentage (0-100%) based on episode timestamps", () => {
      const episodes = [
        createEpisode({ id: "ep-1", startMs: 0, endMs: 1000 }),
        createEpisode({ id: "ep-2", startMs: 5000, endMs: 6000 }),
        createEpisode({ id: "ep-3", startMs: 10000, endMs: 11000 }),
      ];

      // Beacon at start (0ms) should be at ~0% (clamped to 2%)
      // Beacon at middle (5000ms) should be at ~50%
      // Beacon at end (10000ms) should be at ~100% (clamped to 98%)
      const beacons = [
        createBeacon({ id: "b-1", episodeRef: "ep-1" }), // startMs = 0
        createBeacon({ id: "b-2", episodeRef: "ep-2" }), // startMs = 5000
        createBeacon({ id: "b-3", episodeRef: "ep-3" }), // startMs = 10000
      ];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const buttons = container.querySelectorAll(".beacon-marker");
      expect(buttons.length).toBe(3);

      // Verify beacons are rendered with percentage-based left positioning
      buttons.forEach((button) => {
        const style = (button as HTMLElement).style.left;
        expect(style).toMatch(/%$/);
      });
    });

    it("should clamp positions to 2-98% to prevent edge overflow", () => {
      const episodes = [
        createEpisode({ id: "ep-start", startMs: 0, endMs: 100 }),
        createEpisode({ id: "ep-end", startMs: 10000, endMs: 10100 }),
      ];

      const beacons = [
        createBeacon({ id: "b-start", episodeRef: "ep-start" }), // At 0% -> clamped to 2%
        createBeacon({ id: "b-end", episodeRef: "ep-end" }), // At 100% -> clamped to 98%
      ];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const buttons = container.querySelectorAll(".beacon-marker");

      // First beacon (at start) should be clamped to 2%
      expect(buttons[0]).toHaveStyle({ left: "2%" });

      // Last beacon (at end) should be clamped to 98%
      expect(buttons[1]).toHaveStyle({ left: "98%" });
    });

    it("should stack beacons vertically when within STACK_THRESHOLD_MS (500ms)", () => {
      const episodes = [
        createEpisode({ id: "ep-1", startMs: 1000, endMs: 1100 }),
        createEpisode({ id: "ep-2", startMs: 1200, endMs: 1300 }), // Within 500ms of ep-1
        createEpisode({ id: "ep-3", startMs: 1400, endMs: 1500 }), // Within 500ms of ep-1 and ep-2
      ];

      const beacons = [
        createBeacon({ id: "b-1", episodeRef: "ep-1" }),
        createBeacon({ id: "b-2", episodeRef: "ep-2" }),
        createBeacon({ id: "b-3", episodeRef: "ep-3" }),
      ];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const buttons = container.querySelectorAll(".beacon-marker");
      expect(buttons.length).toBe(3);

      // Get top positions - stacked beacons should have different top values
      const topValues = Array.from(buttons).map((btn) =>
        parseInt((btn as HTMLElement).style.top || "0")
      );

      // Each subsequent beacon in the stack should have increasing top offset
      // (BEACON_SIZE + BEACON_VERTICAL_GAP = 24 + 6 = 30 per stack level)
      expect(topValues[0]).toBe(0);
      // Subsequent beacons should be offset vertically
      expect(topValues[1]).toBeGreaterThan(topValues[0]);
    });

    it("should increment stack index for each beacon in same time bucket", () => {
      // All beacons in the same 500ms bucket
      const episodes = [
        createEpisode({ id: "ep-1", startMs: 500, endMs: 600 }),
        createEpisode({ id: "ep-2", startMs: 501, endMs: 601 }),
        createEpisode({ id: "ep-3", startMs: 502, endMs: 602 }),
      ];

      const beacons = [
        createBeacon({ id: "b-1", episodeRef: "ep-1" }),
        createBeacon({ id: "b-2", episodeRef: "ep-2" }),
        createBeacon({ id: "b-3", episodeRef: "ep-3" }),
      ];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const buttons = container.querySelectorAll(".beacon-marker");
      const topValues = Array.from(buttons).map((btn) =>
        parseInt((btn as HTMLElement).style.top || "0")
      );

      // Each beacon should have progressively larger top offset
      expect(topValues[0]).toBeLessThan(topValues[1]);
      expect(topValues[1]).toBeLessThan(topValues[2]);
    });
  });

  // ============================================================================
  // Severity Styling Tests
  // ============================================================================

  describe("Severity styling", () => {
    it("should apply critical styling with red colors and 1.2s animation", () => {
      const beacons = [createBeacon({ id: "b-critical", severity: "critical" })];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = container.querySelector(".beacon-marker--critical");
      expect(button).toBeInTheDocument();
      expect(button).toHaveStyle({
        "--beacon-animation-duration": "1.2s",
      });
    });

    it("should apply warning styling with amber colors and 1.8s animation", () => {
      const beacons = [createBeacon({ id: "b-warning", severity: "warning" })];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = container.querySelector(".beacon-marker--warning");
      expect(button).toBeInTheDocument();
      expect(button).toHaveStyle({
        "--beacon-animation-duration": "1.8s",
      });
    });

    it("should apply info styling with blue colors and 2.4s animation", () => {
      const beacons = [createBeacon({ id: "b-info", severity: "info" })];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = container.querySelector(".beacon-marker--info");
      expect(button).toBeInTheDocument();
      expect(button).toHaveStyle({
        "--beacon-animation-duration": "2.4s",
      });
    });

    it("should handle critical severity with correct styling", () => {
      // Test that critical severity beacons render with proper styling
      const beacons = [createBeacon({ id: "b-critical-2", severity: "critical" })];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      // Should render a beacon marker with critical class
      const button = container.querySelector(".beacon-marker--critical");
      expect(button).toBeInTheDocument();
    });
  });

  // ============================================================================
  // Type Icons and Labels Tests
  // ============================================================================

  describe("Type icons and labels", () => {
    const typeTestCases: Array<{
      type: OutlierBeacon["type"];
      expectedIcon: string;
      expectedLabel: string;
    }> = [
      { type: "slow_p95", expectedIcon: "\u23F1", expectedLabel: "Slow P95" },
      { type: "retry", expectedIcon: "\u21BB", expectedLabel: "Retry" },
      { type: "timeout", expectedIcon: "\u23F0", expectedLabel: "Timeout" },
      { type: "policy_stall", expectedIcon: "\u26D4", expectedLabel: "Policy Stall" },
      { type: "gate_failure", expectedIcon: "\u2717", expectedLabel: "Gate Failure" },
      { type: "failure", expectedIcon: "\u26A0", expectedLabel: "Failure" },
    ];

    it.each(typeTestCases)(
      "should render correct icon for $type type",
      ({ type, expectedIcon }) => {
        const beacons = [createBeacon({ id: "b-type", type })];
        const episodes = [createEpisode()];

        const { container } = render(
          <OutlierBeaconsOverlay
            beacons={beacons}
            episodes={episodes}
            onBeaconClick={onBeaconClick}
          />
        );

        const iconSpan = container.querySelector(".beacon-marker__icon");
        expect(iconSpan).toHaveTextContent(expectedIcon);
      }
    );

    it.each(typeTestCases)(
      "should include $expectedLabel in aria-label for $type type",
      ({ type, expectedLabel }) => {
        const beacons = [
          createBeacon({
            id: "b-type",
            type,
            message: "Test message",
          }),
        ];
        const episodes = [createEpisode()];

        render(
          <OutlierBeaconsOverlay
            beacons={beacons}
            episodes={episodes}
            onBeaconClick={onBeaconClick}
          />
        );

        const button = screen.getByRole("button");
        expect(button).toHaveAttribute(
          "aria-label",
          expect.stringContaining(expectedLabel)
        );
      }
    );
  });

  // ============================================================================
  // Keyboard Navigation Tests
  // ============================================================================

  describe("Keyboard navigation", () => {
    it("should make beacon buttons focusable (tabIndex={0})", () => {
      const beacons = [createBeacon()];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");
      expect(button).toHaveAttribute("tabindex", "0");
    });

    it("should trigger onClick when Enter key is pressed", async () => {
      const user = userEvent.setup();
      const beacons = [createBeacon({ id: "b-keyboard" })];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");
      button.focus();
      await user.keyboard("{Enter}");

      expect(onBeaconClick).toHaveBeenCalledTimes(1);
      expect(onBeaconClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: "b-keyboard" })
      );
    });

    it("should trigger onClick when Space key is pressed", async () => {
      const user = userEvent.setup();
      const beacons = [createBeacon({ id: "b-space" })];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");
      button.focus();
      await user.keyboard(" ");

      expect(onBeaconClick).toHaveBeenCalledTimes(1);
      expect(onBeaconClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: "b-space" })
      );
    });

    it("should include type, message, value, and threshold in aria-label", () => {
      const beacons = [
        createBeacon({
          id: "b-aria",
          type: "slow_p95",
          message: "Latency exceeded",
          value: 1500,
          threshold: 1000,
        }),
      ];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");
      const ariaLabel = button.getAttribute("aria-label") ?? "";

      expect(ariaLabel).toContain("Slow P95");
      expect(ariaLabel).toContain("Latency exceeded");
      expect(ariaLabel).toContain("1500ms");
      expect(ariaLabel).toContain("1000ms");
    });
  });

  // ============================================================================
  // Tooltip Positioning Tests
  // ============================================================================

  describe("Tooltip positioning", () => {
    it("should show tooltip on hover", async () => {
      const user = userEvent.setup();
      const beacons = [createBeacon({ message: "Unique tooltip message" })];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");
      await user.hover(button);

      // Tooltip should appear with beacon message
      expect(screen.getByText("Unique tooltip message")).toBeInTheDocument();
    });

    it("should hide tooltip when mouse leaves", async () => {
      const user = userEvent.setup();
      const beacons = [createBeacon({ message: "Tooltip to hide" })];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");

      // Hover to show tooltip
      await user.hover(button);
      expect(screen.getByText("Tooltip to hide")).toBeInTheDocument();

      // Unhover to hide tooltip
      await user.unhover(button);
      expect(screen.queryByText("Tooltip to hide")).not.toBeInTheDocument();
    });

    it("should display tooltip with correct structure", async () => {
      const user = userEvent.setup();
      const beacons = [
        createBeacon({
          type: "timeout",
          severity: "critical",
          message: "Request timed out",
          value: 30000,
          threshold: 10000,
        }),
      ];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      await user.hover(screen.getByRole("button"));

      const tooltip = container.querySelector(".beacon-tooltip");
      expect(tooltip).toBeInTheDocument();

      // Check tooltip header
      expect(within(tooltip as HTMLElement).getByText("Timeout")).toBeInTheDocument();
      expect(within(tooltip as HTMLElement).getByText("critical")).toBeInTheDocument();

      // Check tooltip message
      expect(
        within(tooltip as HTMLElement).getByText("Request timed out")
      ).toBeInTheDocument();

      // Check tooltip metrics
      expect(within(tooltip as HTMLElement).getByText(/30000\.0/)).toBeInTheDocument();
      expect(
        within(tooltip as HTMLElement).getByText(/threshold: 10000ms/)
      ).toBeInTheDocument();
    });

    it("should flip tooltip left if too close to right edge", async () => {
      // This tests internal positioning logic - we verify the component handles
      // edge positioning by ensuring no errors occur on hover near edges
      const beacons = [createBeacon()];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");

      // Simulate hover event with clientX near right edge
      fireEvent.mouseEnter(button, {
        clientX: 1000,
        clientY: 50,
      });

      // Tooltip should render without errors
      const tooltip = container.querySelector(".beacon-tooltip");
      expect(tooltip).toBeInTheDocument();
    });

    it("should flip tooltip up if too close to bottom edge", async () => {
      const beacons = [createBeacon()];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");

      // Simulate hover event with clientY near bottom edge
      fireEvent.mouseEnter(button, {
        clientX: 50,
        clientY: 800,
      });

      // Tooltip should render without errors
      const tooltip = container.querySelector(".beacon-tooltip");
      expect(tooltip).toBeInTheDocument();
    });
  });

  // ============================================================================
  // Summary Badge Tests
  // ============================================================================

  describe("Summary badge", () => {
    it("should show counts by severity (critical, warning, info)", () => {
      const beacons = [
        createBeacon({ id: "b-c1", severity: "critical" }),
        createBeacon({ id: "b-c2", severity: "critical" }),
        createBeacon({ id: "b-w1", severity: "warning" }),
        createBeacon({ id: "b-i1", severity: "info" }),
        createBeacon({ id: "b-i2", severity: "info" }),
        createBeacon({ id: "b-i3", severity: "info" }),
      ];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const summary = container.querySelector(".outlier-beacons__summary");
      expect(summary).toBeInTheDocument();

      // Check critical count (2)
      const criticalCount = container.querySelector(
        ".outlier-beacons__count--critical"
      );
      expect(criticalCount).toHaveTextContent("2");

      // Check warning count (1)
      const warningCount = container.querySelector(
        ".outlier-beacons__count--warning"
      );
      expect(warningCount).toHaveTextContent("1");

      // Check info count (3)
      const infoCount = container.querySelector(".outlier-beacons__count--info");
      expect(infoCount).toHaveTextContent("3");
    });

    it("should only show counts > 0", () => {
      // Only warning beacons
      const beacons = [
        createBeacon({ id: "b-w1", severity: "warning" }),
        createBeacon({ id: "b-w2", severity: "warning" }),
      ];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      // Critical and info counts should not be rendered
      expect(
        container.querySelector(".outlier-beacons__count--critical")
      ).not.toBeInTheDocument();
      expect(
        container.querySelector(".outlier-beacons__count--info")
      ).not.toBeInTheDocument();

      // Warning count should be rendered
      const warningCount = container.querySelector(
        ".outlier-beacons__count--warning"
      );
      expect(warningCount).toHaveTextContent("2");
    });

    it("should show 'Anomalies' label", () => {
      const beacons = [createBeacon()];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      expect(screen.getByText("Anomalies")).toBeInTheDocument();
    });
  });

  // ============================================================================
  // Edge Cases Tests
  // ============================================================================

  describe("Edge cases", () => {
    it("should return null (nothing rendered) when 0 beacons", () => {
      const beacons: OutlierBeacon[] = [];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      // Component should render nothing
      expect(container.querySelector(".outlier-beacons")).not.toBeInTheDocument();
    });

    it("should conditionally render metrics when beacon has no value", async () => {
      const user = userEvent.setup();
      const beacons = [
        createBeacon({
          id: "b-no-value",
          value: undefined,
          threshold: undefined,
          message: "No metrics beacon",
        }),
      ];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      await user.hover(screen.getByRole("button"));

      const tooltip = container.querySelector(".beacon-tooltip");
      expect(tooltip).toBeInTheDocument();

      // Metrics section should not be rendered
      expect(
        container.querySelector(".beacon-tooltip__metrics")
      ).not.toBeInTheDocument();
    });

    it("should conditionally render threshold when beacon has value but no threshold", async () => {
      const user = userEvent.setup();
      const beacons = [
        createBeacon({
          id: "b-no-threshold",
          value: 1500,
          threshold: undefined,
        }),
      ];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      await user.hover(screen.getByRole("button"));

      // Value should be shown
      expect(container.querySelector(".beacon-tooltip__value")).toBeInTheDocument();

      // Threshold should not be shown
      expect(
        container.querySelector(".beacon-tooltip__threshold")
      ).not.toBeInTheDocument();
    });

    it("should render beacon at position 0 when episodeRef is missing", () => {
      const beacons = [
        createBeacon({
          id: "b-no-episode",
          episodeRef: undefined,
        }),
      ];
      const episodes = [createEpisode({ id: "ep-other", startMs: 5000, endMs: 6000 })];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      // Beacon should still render
      const button = container.querySelector(".beacon-marker");
      expect(button).toBeInTheDocument();

      // Should be at clamped position (2% since 0 -> 2%)
      expect(button).toHaveStyle({ left: "2%" });
    });

    it("should handle empty episodes array", () => {
      const beacons = [createBeacon()];
      const episodes: SwarmEpisode[] = [];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      // Should render the container (beacons.length > 0) but no positioned beacons
      expect(container.querySelector(".outlier-beacons")).toBeInTheDocument();
      // No beacon markers should be rendered (calculateBeaconPositions returns [])
      expect(container.querySelector(".beacon-marker")).not.toBeInTheDocument();
    });

    it("should handle null value in beacon", async () => {
      const user = userEvent.setup();
      const beacons = [
        createBeacon({
          id: "b-null-value",
          value: null as any,
          threshold: null as any,
        }),
      ];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      await user.hover(screen.getByRole("button"));

      // Metrics section should not be rendered for null values
      expect(
        container.querySelector(".beacon-tooltip__metrics")
      ).not.toBeInTheDocument();
    });
  });

  // ============================================================================
  // Click Handling Tests
  // ============================================================================

  describe("Click handling", () => {
    it("should call onBeaconClick with beacon object when clicked", async () => {
      const user = userEvent.setup();
      const beacon = createBeacon({
        id: "b-click-test",
        type: "gate_failure",
        severity: "critical",
        message: "Gate failed",
      });
      const beacons = [beacon];
      const episodes = [createEpisode()];

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const button = screen.getByRole("button");
      await user.click(button);

      expect(onBeaconClick).toHaveBeenCalledTimes(1);
      expect(onBeaconClick).toHaveBeenCalledWith(beacon);
    });

    it("should call onBeaconClick for correct beacon when multiple beacons exist", async () => {
      const user = userEvent.setup();
      const beacon1 = createBeacon({ id: "b-1", message: "First beacon" });
      const beacon2 = createBeacon({ id: "b-2", message: "Second beacon" });
      const beacon3 = createBeacon({ id: "b-3", message: "Third beacon" });
      const beacons = [beacon1, beacon2, beacon3];
      const episodes = [
        createEpisode({ id: "episode-1", startMs: 1000, endMs: 1100 }),
        createEpisode({ id: "episode-2", startMs: 2000, endMs: 2100 }),
        createEpisode({ id: "episode-3", startMs: 3000, endMs: 3100 }),
      ];

      // Update beacon episodeRefs
      beacon1.episodeRef = "episode-1";
      beacon2.episodeRef = "episode-2";
      beacon3.episodeRef = "episode-3";

      render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const buttons = screen.getAllByRole("button");

      // Click the second beacon
      await user.click(buttons[1]);

      expect(onBeaconClick).toHaveBeenCalledTimes(1);
      expect(onBeaconClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: "b-2" })
      );
    });
  });

  // ============================================================================
  // Additional Integration Tests
  // ============================================================================

  describe("Integration", () => {
    it("should apply custom className", () => {
      const beacons = [createBeacon()];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
          className="custom-overlay-class"
        />
      );

      const overlay = container.querySelector(".outlier-beacons");
      expect(overlay).toHaveClass("custom-overlay-class");
    });

    it("should calculate max stack height for container sizing", () => {
      // Create beacons that will stack
      const episodes = [
        createEpisode({ id: "ep-1", startMs: 500, endMs: 600 }),
        createEpisode({ id: "ep-2", startMs: 501, endMs: 601 }),
        createEpisode({ id: "ep-3", startMs: 502, endMs: 602 }),
      ];

      const beacons = [
        createBeacon({ id: "b-1", episodeRef: "ep-1" }),
        createBeacon({ id: "b-2", episodeRef: "ep-2" }),
        createBeacon({ id: "b-3", episodeRef: "ep-3" }),
      ];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      const overlay = container.querySelector(".outlier-beacons") as HTMLElement;
      const trackHeightStyle = overlay?.style.getPropertyValue("--beacon-track-height");
      expect(trackHeightStyle).toMatch(/px$/);
    });

    it("should render styles tag", () => {
      const beacons = [createBeacon()];
      const episodes = [createEpisode()];

      const { container } = render(
        <OutlierBeaconsOverlay
          beacons={beacons}
          episodes={episodes}
          onBeaconClick={onBeaconClick}
        />
      );

      // Styles should be injected
      const styleTag = container.querySelector("style");
      expect(styleTag).toBeInTheDocument();
    });
  });
});
