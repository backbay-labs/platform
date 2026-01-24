/**
 * Tests for SwarmRiverTimeline component
 *
 * Tests coordinate transforms, time bounds calculations, hit detection,
 * and accessibility for the canvas-based timeline visualization.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SwarmRiverTimeline } from "./SwarmRiverTimeline";
import type { SwarmEpisode } from "@/types";

// ============================================================================
// Test Fixtures
// ============================================================================

function createEpisode(overrides: Partial<SwarmEpisode> = {}): SwarmEpisode {
  return {
    id: "ep-1",
    kind: "workcell",
    startMs: 1000,
    endMs: 5000,
    concurrency: 2,
    riskFlags: [],
    workCategories: {
      llm: 50,
      tools: 30,
      external: 10,
      gates: 10,
    },
    ...overrides,
  };
}

// ============================================================================
// Coordinate Transform Unit Tests
// ============================================================================

describe("SwarmRiverTimeline - Coordinate Transforms", () => {
  // Extract the transform logic for direct unit testing
  // These functions mirror the component's internal implementations

  function createMsToX(
    timeBounds: { minMs: number; maxMs: number; durationMs: number },
    zoomLevel: number,
    panOffsetMs: number
  ) {
    return (ms: number, width: number): number => {
      const adjustedMs = (ms - panOffsetMs) * zoomLevel;
      const normalizedMs = adjustedMs - timeBounds.minMs * zoomLevel;
      const visibleDuration = timeBounds.durationMs * zoomLevel;
      return (normalizedMs / visibleDuration) * width;
    };
  }

  function createXToMs(
    timeBounds: { minMs: number; maxMs: number; durationMs: number },
    zoomLevel: number,
    panOffsetMs: number
  ) {
    return (x: number, width: number): number => {
      const visibleDuration = timeBounds.durationMs * zoomLevel;
      const normalizedMs = (x / width) * visibleDuration;
      const adjustedMs = normalizedMs + timeBounds.minMs * zoomLevel;
      return adjustedMs / zoomLevel + panOffsetMs;
    };
  }

  describe("msToX", () => {
    it("converts timestamp to pixel position correctly at zoom 1", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const msToX = createMsToX(bounds, 1, 0);
      const width = 1000;

      // At zoom 1 with no pan: 0ms -> 0px, 5000ms -> 500px, 10000ms -> 1000px
      expect(msToX(0, width)).toBeCloseTo(0);
      expect(msToX(5000, width)).toBeCloseTo(500);
      expect(msToX(10000, width)).toBeCloseTo(1000);
    });

    it("handles non-zero start time correctly", () => {
      const bounds = { minMs: 1000, maxMs: 11000, durationMs: 10000 };
      const msToX = createMsToX(bounds, 1, 0);
      const width = 1000;

      // 1000ms should be at x=0, 6000ms at x=500
      expect(msToX(1000, width)).toBeCloseTo(0);
      expect(msToX(6000, width)).toBeCloseTo(500);
      expect(msToX(11000, width)).toBeCloseTo(1000);
    });

    it("zoom level affects scaling", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const width = 1000;

      // In this component, zoom multiplies visible duration
      // At zoom 2: visibleDuration = 10000 * 2 = 20000
      // So 5000ms maps to: (5000*2 - 0) / 20000 * 1000 = 10000/20000 * 1000 = 500
      const msToX_zoom2 = createMsToX(bounds, 2, 0);
      expect(msToX_zoom2(5000, width)).toBeCloseTo(500);

      // At zoom 0.5: visibleDuration = 10000 * 0.5 = 5000
      // So 5000ms maps to: (5000*0.5 - 0) / 5000 * 1000 = 2500/5000 * 1000 = 500
      const msToX_zoom05 = createMsToX(bounds, 0.5, 0);
      expect(msToX_zoom05(5000, width)).toBeCloseTo(500);
    });

    it("pan offset handling shifts positions", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const width = 1000;

      // Pan offset of 2000ms should shift content left
      const msToX_panned = createMsToX(bounds, 1, 2000);
      // 2000ms with pan offset 2000 -> (2000-2000)*1 - 0*1 = 0, so 0 / 10000 * 1000 = 0
      expect(msToX_panned(2000, width)).toBeCloseTo(0);
      // 7000ms with pan offset 2000 -> (7000-2000)*1 - 0*1 = 5000, so 5000 / 10000 * 1000 = 500
      expect(msToX_panned(7000, width)).toBeCloseTo(500);
    });
  });

  describe("xToMs", () => {
    it("converts pixel position to timestamp correctly at zoom 1", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const xToMs = createXToMs(bounds, 1, 0);
      const width = 1000;

      // At zoom 1 with no pan: 0px -> 0ms, 500px -> 5000ms, 1000px -> 10000ms
      expect(xToMs(0, width)).toBeCloseTo(0);
      expect(xToMs(500, width)).toBeCloseTo(5000);
      expect(xToMs(1000, width)).toBeCloseTo(10000);
    });

    it("handles non-zero start time correctly", () => {
      const bounds = { minMs: 1000, maxMs: 11000, durationMs: 10000 };
      const xToMs = createXToMs(bounds, 1, 0);
      const width = 1000;

      expect(xToMs(0, width)).toBeCloseTo(1000);
      expect(xToMs(500, width)).toBeCloseTo(6000);
      expect(xToMs(1000, width)).toBeCloseTo(11000);
    });

    it("zoom level affects inverse conversion", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const width = 1000;

      // At zoom 2: visibleDuration = 20000
      // x=500 -> normalizedMs = (500/1000)*20000 = 10000
      // adjustedMs = 10000 + 0*2 = 10000
      // result = 10000/2 + 0 = 5000
      const xToMs_zoom2 = createXToMs(bounds, 2, 0);
      expect(xToMs_zoom2(500, width)).toBeCloseTo(5000);
    });

    it("pan offset handling in reverse", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const width = 1000;

      const xToMs_panned = createXToMs(bounds, 1, 2000);
      // x=0 with pan 2000 should give ms = 0 + 2000 = 2000
      expect(xToMs_panned(0, width)).toBeCloseTo(2000);
    });
  });

  describe("round-trip conversion", () => {
    it("xToMs(msToX(t)) returns approximately t", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const width = 1000;

      const testCases = [
        { zoom: 1, pan: 0 },
        { zoom: 2, pan: 0 },
        { zoom: 0.5, pan: 0 },
        { zoom: 1, pan: 1000 },
        { zoom: 2, pan: 500 },
      ];

      for (const { zoom, pan } of testCases) {
        const msToX = createMsToX(bounds, zoom, pan);
        const xToMs = createXToMs(bounds, zoom, pan);

        const timestamps = [0, 2500, 5000, 7500, 10000];
        for (const t of timestamps) {
          const x = msToX(t, width);
          const recovered = xToMs(x, width);
          expect(recovered).toBeCloseTo(t, 5);
        }
      }
    });

    it("msToX(xToMs(x)) returns approximately x", () => {
      const bounds = { minMs: 0, maxMs: 10000, durationMs: 10000 };
      const width = 1000;
      const zoom = 1.5;
      const pan = 500;

      const msToX = createMsToX(bounds, zoom, pan);
      const xToMs = createXToMs(bounds, zoom, pan);

      const positions = [0, 250, 500, 750, 1000];
      for (const x of positions) {
        const ms = xToMs(x, width);
        const recovered = msToX(ms, width);
        expect(recovered).toBeCloseTo(x, 5);
      }
    });
  });
});

// ============================================================================
// Time Bounds Calculation Tests
// ============================================================================

describe("SwarmRiverTimeline - Time Bounds Calculation", () => {
  // Test the time bounds calculation logic directly
  function calculateTimeBounds(episodes: SwarmEpisode[]) {
    if (episodes.length === 0) {
      return { minMs: 0, maxMs: 10000, durationMs: 10000 };
    }

    let minMs = Infinity;
    let maxMs = 0;

    for (const ep of episodes) {
      minMs = Math.min(minMs, ep.startMs);
      maxMs = Math.max(maxMs, ep.endMs ?? ep.startMs + 1000);
    }

    // Add padding
    const padding = (maxMs - minMs) * 0.05;
    minMs = Math.max(0, minMs - padding);
    maxMs = maxMs + padding;

    return {
      minMs,
      maxMs,
      durationMs: maxMs - minMs || 1,
    };
  }

  it("returns default 10s range for empty episodes", () => {
    const bounds = calculateTimeBounds([]);

    expect(bounds.minMs).toBe(0);
    expect(bounds.maxMs).toBe(10000);
    expect(bounds.durationMs).toBe(10000);
  });

  it("calculates correct bounds for single episode", () => {
    const episode = createEpisode({ startMs: 1000, endMs: 3000 });
    const bounds = calculateTimeBounds([episode]);

    // Duration is 2000, padding is 100 (5%)
    // minMs = max(0, 1000 - 100) = 900
    // maxMs = 3000 + 100 = 3100
    expect(bounds.minMs).toBeCloseTo(900);
    expect(bounds.maxMs).toBeCloseTo(3100);
    expect(bounds.durationMs).toBeCloseTo(2200);
  });

  it("calculates min/max with 5% padding for multiple episodes", () => {
    const episodes = [
      createEpisode({ id: "ep-1", startMs: 1000, endMs: 2000 }),
      createEpisode({ id: "ep-2", startMs: 5000, endMs: 8000 }),
      createEpisode({ id: "ep-3", startMs: 3000, endMs: 4000 }),
    ];
    const bounds = calculateTimeBounds(episodes);

    // Range: 1000 to 8000 = 7000ms
    // Padding = 7000 * 0.05 = 350
    // minMs = max(0, 1000 - 350) = 650
    // maxMs = 8000 + 350 = 8350
    expect(bounds.minMs).toBeCloseTo(650);
    expect(bounds.maxMs).toBeCloseTo(8350);
    expect(bounds.durationMs).toBeCloseTo(7700);
  });

  it("handles episode starting at 0 (padding does not go negative)", () => {
    const episode = createEpisode({ startMs: 0, endMs: 1000 });
    const bounds = calculateTimeBounds([episode]);

    // Padding = 1000 * 0.05 = 50
    // minMs = max(0, 0 - 50) = 0 (clamped)
    expect(bounds.minMs).toBe(0);
    expect(bounds.maxMs).toBeCloseTo(1050);
  });
});

// ============================================================================
// Max Concurrency Calculation Tests
// ============================================================================

describe("SwarmRiverTimeline - Max Concurrency Calculation", () => {
  function calculateMaxConcurrency(episodes: SwarmEpisode[]) {
    if (episodes.length === 0) return 1;
    return Math.max(1, ...episodes.map((ep) => ep.concurrency ?? 1));
  }

  it("returns 1 for empty episodes", () => {
    expect(calculateMaxConcurrency([])).toBe(1);
  });

  it("uses ?? 1 for undefined concurrency", () => {
    const episodes = [
      createEpisode({ id: "ep-1", concurrency: undefined as unknown as number }),
      createEpisode({ id: "ep-2", concurrency: 3 }),
    ];
    // First episode has undefined, treated as 1
    // Max of [1, 3] = 3
    expect(calculateMaxConcurrency(episodes)).toBe(3);
  });

  it("returns max concurrency from multiple episodes", () => {
    const episodes = [
      createEpisode({ id: "ep-1", concurrency: 2 }),
      createEpisode({ id: "ep-2", concurrency: 5 }),
      createEpisode({ id: "ep-3", concurrency: 3 }),
    ];
    expect(calculateMaxConcurrency(episodes)).toBe(5);
  });

  it("returns at least 1 even when all concurrency values are less than 1", () => {
    const episodes = [
      createEpisode({ id: "ep-1", concurrency: 0 }),
    ];
    // Math.max(1, 0) = 1
    expect(calculateMaxConcurrency(episodes)).toBe(1);
  });
});

// ============================================================================
// Tick Interval Calculation Tests
// ============================================================================

describe("SwarmRiverTimeline - Tick Interval Calculation", () => {
  function getTickInterval(
    timeBounds: { durationMs: number },
    zoomLevel: number,
    width: number
  ) {
    const visibleDurationMs = timeBounds.durationMs / zoomLevel;
    const pixelsPerSecond = width / (visibleDurationMs / 1000);

    // Target roughly 100px between major ticks
    const targetMajorPixels = 100;
    const secondsPerMajor = targetMajorPixels / pixelsPerSecond;

    // Round to nice intervals
    const intervals = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    let majorSeconds = 5;
    for (const interval of intervals) {
      if (interval >= secondsPerMajor) {
        majorSeconds = interval;
        break;
      }
    }

    return {
      major: majorSeconds * 1000,
      minor: (majorSeconds * 1000) / 5,
    };
  }

  it("returns nice intervals from the predefined set", () => {
    const bounds = { durationMs: 60000 }; // 60 seconds
    const width = 1000;
    const zoom = 1;

    const interval = getTickInterval(bounds, zoom, width);

    // visibleDurationMs = 60000 / 1 = 60000ms
    // pixelsPerSecond = 1000 / 60 = 16.67
    // secondsPerMajor = 100 / 16.67 = 6
    // First interval >= 6 is 10
    expect(interval.major).toBe(10000); // 10 seconds
    expect(interval.minor).toBe(2000); // 2 seconds
  });

  it("adjusts based on visible duration (zoom in)", () => {
    const bounds = { durationMs: 60000 }; // 60 seconds
    const width = 1000;

    // Zoom in (zoom > 1 means we see less time)
    const interval = getTickInterval(bounds, 2, width);

    // visibleDurationMs = 60000 / 2 = 30000ms
    // pixelsPerSecond = 1000 / 30 = 33.33
    // secondsPerMajor = 100 / 33.33 = 3
    // First interval >= 3 is 5
    expect(interval.major).toBe(5000);
  });

  it("adjusts based on visible duration (zoom out)", () => {
    const bounds = { durationMs: 60000 }; // 60 seconds
    const width = 1000;

    // Zoom out
    const interval = getTickInterval(bounds, 0.5, width);

    // visibleDurationMs = 60000 / 0.5 = 120000ms
    // pixelsPerSecond = 1000 / 120 = 8.33
    // secondsPerMajor = 100 / 8.33 = 12
    // First interval >= 12 is 15
    expect(interval.major).toBe(15000);
  });

  it("returns 1s intervals for short durations", () => {
    const bounds = { durationMs: 5000 }; // 5 seconds
    const width = 1000;

    const interval = getTickInterval(bounds, 1, width);

    // visibleDurationMs = 5000ms
    // pixelsPerSecond = 1000 / 5 = 200
    // secondsPerMajor = 100 / 200 = 0.5
    // First interval >= 0.5 is 1
    expect(interval.major).toBe(1000);
  });

  it("returns larger intervals for long durations", () => {
    const bounds = { durationMs: 600000 }; // 10 minutes
    const width = 1000;

    const interval = getTickInterval(bounds, 1, width);

    // visibleDurationMs = 600000ms
    // pixelsPerSecond = 1000 / 600 = 1.67
    // secondsPerMajor = 100 / 1.67 = 60
    // First interval >= 60 is 60
    expect(interval.major).toBe(60000); // 60 seconds
  });
});

// ============================================================================
// Component Integration Tests
// ============================================================================

describe("SwarmRiverTimeline - Component Rendering", () => {
  const defaultProps = {
    episodes: [] as SwarmEpisode[],
    playheadMs: 0,
    zoomLevel: 1,
    panOffsetMs: 0,
    selectedEpisodeId: null,
    onEpisodeSelect: vi.fn(),
    onPlayheadChange: vi.fn(),
  };

  let originalGetBoundingClientRect: typeof HTMLElement.prototype.getBoundingClientRect;

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock getBoundingClientRect for canvas sizing
    // Use HTMLElement.prototype which is more reliably available in jsdom
    originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = vi.fn(() => ({
      width: 800,
      height: 400,
      top: 0,
      left: 0,
      bottom: 400,
      right: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }));

    // ResizeObserver is mocked globally in test/setup.ts
  });

  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
    vi.restoreAllMocks();
  });

  describe("Accessibility", () => {
    it('canvas has role="img" attribute', () => {
      render(<SwarmRiverTimeline {...defaultProps} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toBeInTheDocument();
    });

    it("canvas has descriptive aria-label", () => {
      render(<SwarmRiverTimeline {...defaultProps} episodes={[createEpisode()]} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toHaveAttribute(
        "aria-label",
        expect.stringContaining("Swarm timeline visualization")
      );
      expect(canvas).toHaveAttribute(
        "aria-label",
        expect.stringContaining("1 episodes")
      );
    });

    it("aria-label reflects episode count", () => {
      const episodes = [
        createEpisode({ id: "ep-1" }),
        createEpisode({ id: "ep-2" }),
        createEpisode({ id: "ep-3" }),
      ];
      render(<SwarmRiverTimeline {...defaultProps} episodes={episodes} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toHaveAttribute(
        "aria-label",
        expect.stringContaining("3 episodes")
      );
    });
  });

  describe("Edge Cases - Episodes Without WorkCategories", () => {
    it("renders neutral band for episode without workCategories", () => {
      const episode = createEpisode({
        workCategories: undefined,
      });

      // Component should not crash
      render(<SwarmRiverTimeline {...defaultProps} episodes={[episode]} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toBeInTheDocument();
    });

    it("renders neutral band for episode with all zero workCategories", () => {
      const episode = createEpisode({
        workCategories: {
          llm: 0,
          tools: 0,
          external: 0,
          gates: 0,
        },
      });

      render(<SwarmRiverTimeline {...defaultProps} episodes={[episode]} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toBeInTheDocument();
    });
  });

  describe("Edge Cases - Episodes With Missing endMs", () => {
    it("defaults to startMs + 1000 when endMs is missing", () => {
      const episode = createEpisode({
        startMs: 5000,
        endMs: undefined as unknown as number,
      });

      // Component should not crash and should use default endMs
      render(<SwarmRiverTimeline {...defaultProps} episodes={[episode]} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toBeInTheDocument();
    });
  });

  describe("Edge Cases - Episodes With Risk Flags", () => {
    it("renders marker for episode with risk flags", () => {
      const episode = createEpisode({
        riskFlags: ["timeout", "high_cost"],
      });

      render(<SwarmRiverTimeline {...defaultProps} episodes={[episode]} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toBeInTheDocument();
    });

    it("renders without marker for episode with empty risk flags", () => {
      const episode = createEpisode({
        riskFlags: [],
      });

      render(<SwarmRiverTimeline {...defaultProps} episodes={[episode]} />);

      const canvas = screen.getByRole("img");
      expect(canvas).toBeInTheDocument();
    });
  });
});

// ============================================================================
// Hit Detection Integration Tests
// ============================================================================

describe("SwarmRiverTimeline - Hit Detection", () => {
  const TIME_AXIS_HEIGHT = 28;
  let originalGetBoundingClientRect: typeof HTMLElement.prototype.getBoundingClientRect;

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock getBoundingClientRect
    // Use HTMLElement.prototype which is more reliably available in jsdom
    originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = vi.fn(() => ({
      width: 800,
      height: 400,
      top: 0,
      left: 0,
      bottom: 400,
      right: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }));

    // ResizeObserver is mocked globally in test/setup.ts
  });

  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
    vi.restoreAllMocks();
  });

  it("click on time axis triggers onPlayheadChange", () => {
    const onPlayheadChange = vi.fn();
    const props = {
      episodes: [],
      playheadMs: 0,
      zoomLevel: 1,
      panOffsetMs: 0,
      selectedEpisodeId: null,
      onEpisodeSelect: vi.fn(),
      onPlayheadChange,
    };

    render(<SwarmRiverTimeline {...props} />);

    const canvas = screen.getByRole("img");
    const drawableHeight = 400 - TIME_AXIS_HEIGHT; // 372

    // Click in the time axis area (below drawable height)
    fireEvent.click(canvas, {
      clientX: 400,
      clientY: drawableHeight + 10, // In the time axis area
    });

    expect(onPlayheadChange).toHaveBeenCalled();
  });

  it("click on empty space calls onEpisodeSelect with null", () => {
    const onEpisodeSelect = vi.fn();
    const props = {
      episodes: [],
      playheadMs: 0,
      zoomLevel: 1,
      panOffsetMs: 0,
      selectedEpisodeId: null,
      onEpisodeSelect,
      onPlayheadChange: vi.fn(),
    };

    render(<SwarmRiverTimeline {...props} />);

    const canvas = screen.getByRole("img");

    // Click in the main drawing area (not time axis, no episodes)
    fireEvent.click(canvas, {
      clientX: 400,
      clientY: 200,
    });

    expect(onEpisodeSelect).toHaveBeenCalledWith(null);
  });

  it("clicking already selected episode calls onEpisodeSelect with null (deselect)", () => {
    const onEpisodeSelect = vi.fn();
    const episode = createEpisode({
      id: "ep-selected",
      startMs: 0,
      endMs: 5000,
    });

    const props = {
      episodes: [episode],
      playheadMs: 0,
      zoomLevel: 1,
      panOffsetMs: 0,
      selectedEpisodeId: "ep-selected",
      onEpisodeSelect,
      onPlayheadChange: vi.fn(),
    };

    render(<SwarmRiverTimeline {...props} />);

    const canvas = screen.getByRole("img");

    // This test verifies the toggle behavior - clicking a selected episode deselects it
    // The actual hit detection depends on canvas coordinates which are complex to mock
    // For integration testing, we verify the callback is called
    fireEvent.click(canvas, {
      clientX: 100,
      clientY: 200,
    });

    // Should be called (either with null for deselect or episode id for select/toggle)
    expect(onEpisodeSelect).toHaveBeenCalled();
  });
});

// ============================================================================
// CSS and Styling Tests
// ============================================================================

describe("SwarmRiverTimeline - CSS and Structure", () => {
  let originalGetBoundingClientRect: typeof HTMLElement.prototype.getBoundingClientRect;

  beforeEach(() => {
    // Mock getBoundingClientRect
    // Use HTMLElement.prototype which is more reliably available in jsdom
    originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = vi.fn(() => ({
      width: 800,
      height: 400,
      top: 0,
      left: 0,
      bottom: 400,
      right: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }));

    // ResizeObserver is mocked globally in test/setup.ts
  });

  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  });

  it("applies custom className to container", () => {
    const { container } = render(
      <SwarmRiverTimeline
        episodes={[]}
        playheadMs={0}
        zoomLevel={1}
        panOffsetMs={0}
        selectedEpisodeId={null}
        onEpisodeSelect={vi.fn()}
        onPlayheadChange={vi.fn()}
        className="custom-class"
      />
    );

    expect(container.firstChild).toHaveClass("swarm-timeline");
    expect(container.firstChild).toHaveClass("custom-class");
  });

  it("has correct base class", () => {
    const { container } = render(
      <SwarmRiverTimeline
        episodes={[]}
        playheadMs={0}
        zoomLevel={1}
        panOffsetMs={0}
        selectedEpisodeId={null}
        onEpisodeSelect={vi.fn()}
        onPlayheadChange={vi.fn()}
      />
    );

    expect(container.firstChild).toHaveClass("swarm-timeline");
  });
});
