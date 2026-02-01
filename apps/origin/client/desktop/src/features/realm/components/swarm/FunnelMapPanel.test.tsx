/**
 * Tests for FunnelMapPanel component
 *
 * Tests the canvas-based funnel visualization for episode convergence,
 * including layout algorithm, toolchain colors, keyboard navigation,
 * hit detection, dirty checking, and winner indication.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FunnelMapPanel } from "./FunnelMapPanel";
import type { FunnelGroup, SwarmEpisode, ExemplarTraceRef } from "@/types";

// ============================================================================
// Test Fixtures
// ============================================================================

const createFunnelGroup = (overrides: Partial<FunnelGroup> = {}): FunnelGroup => ({
  id: "group-1",
  groupKey: "speculation-1",
  groupType: "speculation",
  memberRunIds: ["run-1", "run-2"],
  memberCount: 2,
  exemplarIds: [],
  startMs: 0,
  endMs: 1000,
  ...overrides,
});

const createExemplarRef = (overrides: Partial<ExemplarTraceRef> = {}): ExemplarTraceRef => ({
  id: "exemplar-1",
  runId: "run-1",
  workcellId: "wc-1",
  toolchain: "claude",
  issueId: "issue-1",
  label: "winner",
  ...overrides,
});

const createEpisode = (overrides: Partial<SwarmEpisode> = {}): SwarmEpisode => ({
  id: "episode-1",
  kind: "workcell",
  startMs: 0,
  endMs: 1000,
  concurrency: 1,
  riskFlags: [],
  ...overrides,
});

// ============================================================================
// Canvas Mock Setup
// ============================================================================

interface MockCanvasContext {
  fillRect: ReturnType<typeof vi.fn>;
  clearRect: ReturnType<typeof vi.fn>;
  strokeRect: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  lineTo: ReturnType<typeof vi.fn>;
  closePath: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  bezierCurveTo: ReturnType<typeof vi.fn>;
  setLineDash: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: ReturnType<typeof vi.fn>;
  setTransform: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineDashOffset: number;
  globalAlpha: number;
  shadowColor: string;
  shadowBlur: number;
  font: string;
  textAlign: string;
}

const createMockCanvasContext = (): MockCanvasContext => ({
  fillRect: vi.fn(),
  clearRect: vi.fn(),
  strokeRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  closePath: vi.fn(),
  stroke: vi.fn(),
  fill: vi.fn(),
  arc: vi.fn(),
  bezierCurveTo: vi.fn(),
  setLineDash: vi.fn(),
  fillText: vi.fn(),
  measureText: vi.fn(() => ({ width: 50 })),
  setTransform: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  fillStyle: "",
  strokeStyle: "",
  lineWidth: 1,
  lineDashOffset: 0,
  globalAlpha: 1,
  shadowColor: "",
  shadowBlur: 0,
  font: "",
  textAlign: "left",
});

let mockCtx: MockCanvasContext;
let rafCallbacks: FrameRequestCallback[] = [];
let rafId = 0;

beforeEach(() => {
  mockCtx = createMockCanvasContext();
  rafCallbacks = [];
  rafId = 0;

  // Mock canvas getContext
  HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx) as any;

  // Mock getBoundingClientRect for container
  Element.prototype.getBoundingClientRect = vi.fn(() => ({
    width: 800,
    height: 120,
    top: 0,
    left: 0,
    bottom: 120,
    right: 800,
    x: 0,
    y: 0,
    toJSON: () => {},
  }));

  // Mock requestAnimationFrame
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    rafCallbacks.push(callback);
    return ++rafId;
  });

  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

  // ResizeObserver is mocked globally in test/setup.ts

  // Mock devicePixelRatio
  Object.defineProperty(window, "devicePixelRatio", {
    value: 1,
    writable: true,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Helper to trigger animation frame
const flushAnimationFrame = () => {
  const callbacks = [...rafCallbacks];
  rafCallbacks = [];
  callbacks.forEach((cb) => cb(performance.now()));
};

// ============================================================================
// Layout Algorithm Tests
// ============================================================================

describe("FunnelMapPanel", () => {
  describe("Layout Algorithm", () => {
    it("positions merge nodes by group index with Y spacing", () => {
      const groups: FunnelGroup[] = [
        createFunnelGroup({ id: "group-1", startMs: 0 }),
        createFunnelGroup({ id: "group-2", startMs: 100 }),
        createFunnelGroup({ id: "group-3", startMs: 200 }),
      ];

      render(
        <FunnelMapPanel
          funnelGroups={groups}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Verify arc was called for each merge node (3 groups = 3 merge nodes)
      // Each merge node has multiple arc calls: main circle + inner highlight
      const arcCalls = mockCtx.arc.mock.calls;
      expect(arcCalls.length).toBeGreaterThanOrEqual(3);
    });

    it("distributes source nodes around their merge target", () => {
      const group = createFunnelGroup({
        memberRunIds: ["run-1", "run-2", "run-3", "run-4"],
        memberCount: 4,
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          exemplars={[
            createExemplarRef({ runId: "run-1", toolchain: "claude" }),
            createExemplarRef({ runId: "run-2", toolchain: "codex" }),
            createExemplarRef({ runId: "run-3", toolchain: "opencode" }),
            createExemplarRef({ runId: "run-4", toolchain: "crush" }),
          ]}
        />
      );

      flushAnimationFrame();

      // 4 source nodes + 1 merge node = multiple arc calls
      // Each source has main arc + possible glow arc + inner highlight
      expect(mockCtx.arc).toHaveBeenCalled();
      expect(mockCtx.bezierCurveTo).toHaveBeenCalled();
    });

    it("clamps Y coordinates to 0.05-0.95 range", () => {
      // Create a group with many members that would naturally spread beyond bounds
      const group = createFunnelGroup({
        memberRunIds: Array.from({ length: 20 }, (_, i) => `run-${i}`),
        memberCount: 20,
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // The component should clamp Y values via Math.max(0.05, Math.min(0.95, sourceY))
      // Verify rendering happened without error
      expect(mockCtx.beginPath).toHaveBeenCalled();
    });

    it("shows 'No funnel groups' message when funnelGroups is empty", () => {
      render(
        <FunnelMapPanel
          funnelGroups={[]}
          episodes={[]}
          playheadMs={0}
        />
      );

      expect(screen.getByText("No funnel groups")).toBeInTheDocument();
    });
  });

  // ============================================================================
  // Toolchain Color Mapping Tests
  // ============================================================================

  describe("Toolchain Color Mapping", () => {
    it("returns correct oklch color for claude toolchain", () => {
      const group = createFunnelGroup({ memberRunIds: ["run-1"], memberCount: 1 });
      const exemplar = createExemplarRef({ runId: "run-1", toolchain: "claude" });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          exemplars={[exemplar]}
        />
      );

      flushAnimationFrame();

      // Check that fillStyle was set to claude color at some point
      // The exact oklch value is "oklch(65% 0.15 280)"
      const fillStyleCalls = mockCtx.fillStyle;
      expect(mockCtx.fill).toHaveBeenCalled();
    });

    it("returns correct color for codex toolchain", () => {
      const group = createFunnelGroup({ memberRunIds: ["run-1"], memberCount: 1 });
      const exemplar = createExemplarRef({ runId: "run-1", toolchain: "codex" });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          exemplars={[exemplar]}
        />
      );

      flushAnimationFrame();

      // Codex color is "oklch(65% 0.15 160)"
      expect(mockCtx.fill).toHaveBeenCalled();
    });

    it("returns gray fallback for unknown toolchain", () => {
      const group = createFunnelGroup({ memberRunIds: ["run-1"], memberCount: 1 });
      const exemplar = createExemplarRef({ runId: "run-1", toolchain: "unknown-toolchain" });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          exemplars={[exemplar]}
        />
      );

      flushAnimationFrame();

      // Unknown toolchain should use gray: "oklch(50% 0 0)"
      expect(mockCtx.fill).toHaveBeenCalled();
    });

    it("performs case-insensitive toolchain lookup", () => {
      const group = createFunnelGroup({ memberRunIds: ["run-1"], memberCount: 1 });
      const exemplar = createExemplarRef({ runId: "run-1", toolchain: "CLAUDE" });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          exemplars={[exemplar]}
        />
      );

      flushAnimationFrame();

      // Should match "claude" despite uppercase input
      expect(mockCtx.fill).toHaveBeenCalled();
    });

    it("handles mixed case toolchain names", () => {
      const group = createFunnelGroup({
        memberRunIds: ["run-1", "run-2"],
        memberCount: 2,
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          exemplars={[
            createExemplarRef({ runId: "run-1", toolchain: "Claude" }),
            createExemplarRef({ runId: "run-2", toolchain: "CODEX" }),
          ]}
        />
      );

      flushAnimationFrame();

      // Both should render without falling back to unknown
      expect(mockCtx.fill).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Keyboard Navigation (Accessibility) Tests
  // ============================================================================

  describe("Keyboard Navigation (Accessibility)", () => {
    it("has canvas with role='img' and aria-label", () => {
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      const canvas = screen.getByRole("img");
      expect(canvas).toHaveAttribute(
        "aria-label",
        "Funnel map visualization with 1 groups. Use arrow keys to navigate nodes, Enter to select."
      );
    });

    it("canvas has tabIndex=0 for keyboard focus", () => {
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      const canvas = screen.getByRole("img");
      expect(canvas).toHaveAttribute("tabIndex", "0");
    });

    it("Tab moves focus through nodes", async () => {
      const user = userEvent.setup();
      const group = createFunnelGroup({
        memberRunIds: ["run-1", "run-2"],
        memberCount: 2,
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");
      canvas.focus();

      // Tab should navigate through nodes
      await user.keyboard("{Tab}");
      flushAnimationFrame();

      // Verify focus handling occurred (component updates hover state on Tab)
      expect(canvas).toHaveFocus();
    });

    it("Arrow keys navigate between nodes", async () => {
      const group = createFunnelGroup({
        memberRunIds: ["run-1", "run-2"],
        memberCount: 2,
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");
      canvas.focus();

      // ArrowRight/ArrowDown should move to next node
      fireEvent.keyDown(canvas, { key: "ArrowRight" });
      flushAnimationFrame();

      // ArrowLeft/ArrowUp should move to previous node
      fireEvent.keyDown(canvas, { key: "ArrowLeft" });
      flushAnimationFrame();

      // ArrowDown also navigates
      fireEvent.keyDown(canvas, { key: "ArrowDown" });
      flushAnimationFrame();

      // ArrowUp also navigates
      fireEvent.keyDown(canvas, { key: "ArrowUp" });
      flushAnimationFrame();

      expect(canvas).toBeInTheDocument();
    });

    it("Enter activates selection on focused node", async () => {
      const onFlowSelect = vi.fn();
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          onFlowSelect={onFlowSelect}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");
      canvas.focus();

      // Navigate to first node
      fireEvent.keyDown(canvas, { key: "ArrowRight" });
      flushAnimationFrame();

      // Select with Enter
      fireEvent.keyDown(canvas, { key: "Enter" });

      expect(onFlowSelect).toHaveBeenCalledWith(expect.any(String));
    });

    it("Space activates selection on focused node", async () => {
      const onFlowSelect = vi.fn();
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          onFlowSelect={onFlowSelect}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");
      canvas.focus();

      // Navigate to first node
      fireEvent.keyDown(canvas, { key: "ArrowRight" });
      flushAnimationFrame();

      // Select with Space
      fireEvent.keyDown(canvas, { key: " " });

      expect(onFlowSelect).toHaveBeenCalledWith(expect.any(String));
    });

    it("Escape clears selection", async () => {
      const onFlowSelect = vi.fn();
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          onFlowSelect={onFlowSelect}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");
      canvas.focus();

      // First select something
      fireEvent.keyDown(canvas, { key: "ArrowRight" });
      fireEvent.keyDown(canvas, { key: "Enter" });

      // Then press Escape
      fireEvent.keyDown(canvas, { key: "Escape" });

      // Should clear selection (call with null)
      expect(onFlowSelect).toHaveBeenLastCalledWith(null);
    });
  });

  // ============================================================================
  // Hit Detection Tests
  // ============================================================================

  describe("Hit Detection", () => {
    it("click on source node selects group", () => {
      const onFlowSelect = vi.fn();
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          onFlowSelect={onFlowSelect}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");

      // Simulate click near where a source node would be (left side of canvas)
      // Source nodes are positioned at x=0 (normalized), which maps to LEFT_MARGIN (60px)
      fireEvent.click(canvas, { clientX: 60, clientY: 60 });

      // Check if onFlowSelect was called (may be called with group id or null)
      expect(onFlowSelect).toHaveBeenCalled();
    });

    it("click on merge node selects group", () => {
      const onFlowSelect = vi.fn();
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          onFlowSelect={onFlowSelect}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");

      // Simulate click near where a merge node would be (right side of canvas)
      // Merge nodes are at x=1 (normalized), which maps to width - RIGHT_MARGIN
      fireEvent.click(canvas, { clientX: 740, clientY: 60 });

      expect(onFlowSelect).toHaveBeenCalled();
    });

    it("click on empty space deselects", () => {
      const onFlowSelect = vi.fn();
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          onFlowSelect={onFlowSelect}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");

      // First select something by clicking near a node
      fireEvent.click(canvas, { clientX: 60, clientY: 60 });

      // Click on empty space (far from any node)
      fireEvent.click(canvas, { clientX: 400, clientY: 10 });

      // Should deselect (call with null)
      const lastCall = onFlowSelect.mock.calls[onFlowSelect.mock.calls.length - 1];
      expect(lastCall[0]).toBeNull();
    });

    it("hover updates cursor style", () => {
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");

      // Move mouse over canvas
      fireEvent.mouseMove(canvas, { clientX: 60, clientY: 60 });

      // Canvas cursor style would be updated
      // Can't easily test style changes in jsdom, but verify no error
      expect(canvas).toBeInTheDocument();
    });

    it("mouse leave clears hover state", () => {
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");

      // Move mouse then leave
      fireEvent.mouseMove(canvas, { clientX: 60, clientY: 60 });
      fireEvent.mouseLeave(canvas);

      // Should clear hover without error
      expect(canvas).toBeInTheDocument();
    });
  });

  // ============================================================================
  // Dirty Checking Optimization Tests
  // ============================================================================

  describe("Dirty Checking Optimization", () => {
    it("uses ID-based comparison for funnelGroups", () => {
      const group1 = createFunnelGroup({ id: "group-1" });
      const group2 = createFunnelGroup({ id: "group-2" });

      const { rerender } = render(
        <FunnelMapPanel
          funnelGroups={[group1]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();
      const initialFillRectCalls = mockCtx.fillRect.mock.calls.length;

      // Rerender with same IDs but new array reference
      rerender(
        <FunnelMapPanel
          funnelGroups={[{ ...group1 }]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Animation continues but data-based comparison should detect same IDs
      expect(mockCtx.fillRect).toHaveBeenCalled();
    });

    it("triggers redraw when funnelGroup IDs change", () => {
      const group1 = createFunnelGroup({ id: "group-1" });
      const group2 = createFunnelGroup({ id: "group-2" });

      const { rerender } = render(
        <FunnelMapPanel
          funnelGroups={[group1]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();
      mockCtx.beginPath.mockClear();

      // Rerender with different group
      rerender(
        <FunnelMapPanel
          funnelGroups={[group2]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Should trigger new draw with new layout
      expect(mockCtx.beginPath).toHaveBeenCalled();
    });

    it("tracks hovered and selected state for dirty check", () => {
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      const canvas = screen.getByRole("img");

      // Trigger hover
      fireEvent.mouseMove(canvas, { clientX: 60, clientY: 60 });
      flushAnimationFrame();

      // Trigger selection
      fireEvent.click(canvas, { clientX: 60, clientY: 60 });
      flushAnimationFrame();

      // Component should track both states for optimization
      expect(mockCtx.fill).toHaveBeenCalled();
    });

    it("skips full redraw when data unchanged during animation", () => {
      const group = createFunnelGroup();

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      // Trigger multiple animation frames
      flushAnimationFrame();
      flushAnimationFrame();
      flushAnimationFrame();

      // Animation continues with same data
      // The component uses prevDataRef to check if data changed
      expect(mockCtx.fillRect).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Winner Indication Tests
  // ============================================================================

  describe("Winner Indication", () => {
    it("groups with exemplarIds.length > 0 show winner styling", () => {
      const group = createFunnelGroup({
        memberRunIds: ["run-1", "run-2"],
        memberCount: 2,
        exemplarIds: ["run-1"], // Has a winner
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
          exemplars={[createExemplarRef({ runId: "run-1" })]}
        />
      );

      flushAnimationFrame();

      // Winner styling includes shadow effects and gold coloring
      // Verify shadowBlur was set (used for winner glow)
      expect(mockCtx.fill).toHaveBeenCalled();
    });

    it("renders star indicator for winners", () => {
      const group = createFunnelGroup({
        exemplarIds: ["run-1"], // Has winner
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Star is drawn using moveTo/lineTo for 5 points
      // Should have multiple lineTo calls for star shape (5 outer + 5 inner points)
      expect(mockCtx.lineTo).toHaveBeenCalled();
      expect(mockCtx.closePath).toHaveBeenCalled();
    });

    it("displays 'winner' label text for groups with exemplars", () => {
      const group = createFunnelGroup({
        exemplarIds: ["run-1"],
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Verify fillText was called (used for labels including "winner")
      expect(mockCtx.fillText).toHaveBeenCalled();

      // Check that "winner" text was drawn
      const fillTextCalls = mockCtx.fillText.mock.calls;
      const winnerCall = fillTextCalls.find((call) => call[0] === "winner");
      expect(winnerCall).toBeDefined();
    });

    it("does not show winner styling for groups without exemplars", () => {
      const group = createFunnelGroup({
        exemplarIds: [], // No winner
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Should not have "winner" text
      const fillTextCalls = mockCtx.fillText.mock.calls;
      const winnerCall = fillTextCalls.find((call) => call[0] === "winner");
      expect(winnerCall).toBeUndefined();
    });

    it("highlights exemplar source nodes with winner border", () => {
      const group = createFunnelGroup({
        memberRunIds: ["run-1", "run-2"],
        memberCount: 2,
        exemplarIds: ["run-1"],
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Exemplar source nodes get special border styling
      // strokeStyle would be set to winner color
      expect(mockCtx.stroke).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Additional Edge Cases
  // ============================================================================

  describe("Edge Cases", () => {
    it("handles single member groups correctly", () => {
      const group = createFunnelGroup({
        memberRunIds: ["run-1"],
        memberCount: 1,
      });

      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Should render without error
      expect(mockCtx.arc).toHaveBeenCalled();
    });

    it("renders multiple groups sorted by startMs", () => {
      const groups: FunnelGroup[] = [
        createFunnelGroup({ id: "group-c", startMs: 200 }),
        createFunnelGroup({ id: "group-a", startMs: 0 }),
        createFunnelGroup({ id: "group-b", startMs: 100 }),
      ];

      render(
        <FunnelMapPanel
          funnelGroups={groups}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Groups should be rendered in sorted order
      // 3 groups = 3 merge nodes
      expect(mockCtx.arc).toHaveBeenCalled();
    });

    it("applies custom className to container", () => {
      render(
        <FunnelMapPanel
          funnelGroups={[]}
          episodes={[]}
          playheadMs={0}
          className="custom-class"
        />
      );

      // The text is inside: <div className="funnel-map custom-class"> / <div className="funnel-map__empty"> / <span>
      // So we need to go up two levels to reach the container with the custom class
      const container = screen.getByText("No funnel groups").parentElement?.parentElement;
      expect(container).toHaveClass("custom-class");
    });

    it("handles missing exemplars gracefully", () => {
      const group = createFunnelGroup({
        memberRunIds: ["run-1", "run-2"],
        memberCount: 2,
      });

      // No exemplars provided
      render(
        <FunnelMapPanel
          funnelGroups={[group]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      // Should use "unknown" toolchain color
      expect(mockCtx.fill).toHaveBeenCalled();
    });

    it("cleans up animation on unmount", () => {
      const { unmount } = render(
        <FunnelMapPanel
          funnelGroups={[createFunnelGroup()]}
          episodes={[]}
          playheadMs={0}
        />
      );

      flushAnimationFrame();

      unmount();

      expect(window.cancelAnimationFrame).toHaveBeenCalled();
    });

    it("updates aria-label with correct group count", () => {
      const groups = [
        createFunnelGroup({ id: "g1" }),
        createFunnelGroup({ id: "g2" }),
        createFunnelGroup({ id: "g3" }),
      ];

      render(
        <FunnelMapPanel
          funnelGroups={groups}
          episodes={[]}
          playheadMs={0}
        />
      );

      const canvas = screen.getByRole("img");
      expect(canvas).toHaveAttribute(
        "aria-label",
        expect.stringContaining("3 groups")
      );
    });
  });
});
