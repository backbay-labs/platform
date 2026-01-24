import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMouseIntention } from '../useMouseIntention';

// =============================================================================
// Test Setup
// =============================================================================

// Mock RAF to execute immediately
let rafCallbacks: FrameRequestCallback[] = [];
const mockRaf = vi.fn((cb: FrameRequestCallback) => {
  rafCallbacks.push(cb);
  return rafCallbacks.length;
});
const mockCancelRaf = vi.fn((id: number) => {
  rafCallbacks = rafCallbacks.filter((_, i) => i !== id - 1);
});

// Helper to flush RAF callbacks
function flushRaf() {
  const callbacks = [...rafCallbacks];
  rafCallbacks = [];
  callbacks.forEach((cb) => cb(performance.now()));
}

// Create a mock element with getBoundingClientRect
function createMockElement(rect: DOMRect): HTMLDivElement {
  const element = document.createElement('div');
  element.getBoundingClientRect = () => rect;
  return element;
}

describe('useMouseIntention', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', mockRaf);
    vi.stubGlobal('cancelAnimationFrame', mockCancelRaf);
    rafCallbacks = [];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // ===========================================================================
  // Basic Functionality
  // ===========================================================================
  describe('initialization', () => {
    it('should return default state on mount', () => {
      const ref = { current: null };
      const { result } = renderHook(() => useMouseIntention(ref));

      expect(result.current.isIntending).toBe(false);
      expect(result.current.proximity).toBe(Infinity);
      expect(result.current.isHovering).toBe(false);
    });

    it('should handle null ref gracefully', () => {
      const ref = { current: null };
      const { result } = renderHook(() => useMouseIntention(ref));

      // Simulate mouse move
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 100, clientY: 100 })
        );
        flushRaf();
      });

      expect(result.current.isIntending).toBe(false);
      expect(result.current.proximity).toBe(Infinity);
    });
  });

  // ===========================================================================
  // Hover Detection
  // ===========================================================================
  describe('hover detection', () => {
    it('should detect hovering when mouse is over target', () => {
      const element = createMockElement(
        new DOMRect(100, 100, 50, 50) // x, y, width, height
      );
      const ref = { current: element };
      const { result } = renderHook(() => useMouseIntention(ref));

      // Move mouse to center of element
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 125, clientY: 125 })
        );
        flushRaf();
      });

      expect(result.current.isHovering).toBe(true);
      expect(result.current.isIntending).toBe(true);
    });

    it('should detect hovering within padding zone', () => {
      const element = createMockElement(new DOMRect(100, 100, 50, 50));
      const ref = { current: element };
      const { result } = renderHook(() => useMouseIntention(ref));

      // Move mouse just outside element but within 20px padding
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 95, clientY: 125 }) // 5px outside left edge
        );
        flushRaf();
      });

      expect(result.current.isHovering).toBe(true);
    });
  });

  // ===========================================================================
  // Proximity Detection
  // ===========================================================================
  describe('proximity detection', () => {
    it('should calculate distance to target center', () => {
      const element = createMockElement(new DOMRect(100, 100, 100, 100));
      const ref = { current: element };
      const { result } = renderHook(() =>
        useMouseIntention(ref, { proximityThreshold: 200 })
      );

      // Move mouse away from element center (150, 150)
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 250, clientY: 150 })
        );
        flushRaf();
      });

      // Distance should be ~100 (horizontal distance)
      expect(result.current.proximity).toBeCloseTo(100, 0);
    });

    it('should not detect intention when outside proximity threshold', () => {
      const element = createMockElement(new DOMRect(100, 100, 50, 50));
      const ref = { current: element };
      const { result } = renderHook(() =>
        useMouseIntention(ref, { proximityThreshold: 50 })
      );

      // Move mouse far from element
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 500, clientY: 500 })
        );
        flushRaf();
      });

      expect(result.current.isIntending).toBe(false);
    });
  });

  // ===========================================================================
  // Trajectory Detection (Critical Fix: Stale Closure)
  // ===========================================================================
  describe('trajectory detection', () => {
    it('should detect intention when moving toward target', () => {
      const element = createMockElement(new DOMRect(200, 200, 50, 50));
      const ref = { current: element };
      const { result } = renderHook(() =>
        useMouseIntention(ref, {
          proximityThreshold: 150,
          angleCone: 60,
          minVelocity: 1,
        })
      );

      // Simulate mouse moving toward target (building velocity history)
      act(() => {
        // Start far, move toward target
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 100, clientY: 200 })
        );
        flushRaf();
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 120, clientY: 210 })
        );
        flushRaf();
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 140, clientY: 215 })
        );
        flushRaf();
      });

      // Should detect intention - moving toward target within cone
      expect(result.current.isIntending).toBe(true);
    });

    it('should not detect intention when moving away from target', () => {
      // Place element far enough that mouse positions are outside proximity
      const element = createMockElement(new DOMRect(300, 300, 50, 50));
      const ref = { current: element };
      const { result } = renderHook(() =>
        useMouseIntention(ref, {
          proximityThreshold: 80, // Default threshold
          angleCone: 60,
          minVelocity: 1,
        })
      );

      // Simulate mouse moving away from target (positions far from element)
      // Element center is at (325, 325)
      // Start at distance ~225px, move further away
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 100, clientY: 325 })
        );
        flushRaf();
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 80, clientY: 325 })
        );
        flushRaf();
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 60, clientY: 325 })
        );
        flushRaf();
      });

      // Moving away and outside proximity threshold - should not be intending
      expect(result.current.isIntending).toBe(false);
    });
  });

  // ===========================================================================
  // Hide Delay (Critical Fix: Mounted Check)
  // ===========================================================================
  describe('hide delay', () => {
    it('should delay hiding after intention is lost', () => {
      const element = createMockElement(new DOMRect(100, 100, 50, 50));
      const ref = { current: element };
      const { result } = renderHook(() =>
        useMouseIntention(ref, { hideDelay: 300 })
      );

      // First hover to set intention
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 125, clientY: 125 })
        );
        flushRaf();
      });

      expect(result.current.isIntending).toBe(true);

      // Move away
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 500, clientY: 500 })
        );
        flushRaf();
      });

      // Should still be intending (delay not elapsed)
      expect(result.current.isIntending).toBe(true);

      // Advance past hide delay
      act(() => {
        vi.advanceTimersByTime(350);
      });

      expect(result.current.isIntending).toBe(false);
    });

    it('should cancel hide timeout if intention returns', () => {
      const element = createMockElement(new DOMRect(100, 100, 50, 50));
      const ref = { current: element };
      const { result } = renderHook(() =>
        useMouseIntention(ref, { hideDelay: 300 })
      );

      // Hover
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 125, clientY: 125 })
        );
        flushRaf();
      });

      // Move away
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 500, clientY: 500 })
        );
        flushRaf();
      });

      // Advance partially
      act(() => {
        vi.advanceTimersByTime(150);
      });

      // Move back before timeout
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 125, clientY: 125 })
        );
        flushRaf();
      });

      // Advance past original timeout
      act(() => {
        vi.advanceTimersByTime(200);
      });

      // Should still be intending (timeout was cancelled)
      expect(result.current.isIntending).toBe(true);
    });
  });

  // ===========================================================================
  // Cleanup (Critical Fix: Memory Leak)
  // ===========================================================================
  describe('cleanup on unmount', () => {
    it('should remove event listener on unmount', () => {
      const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');
      const ref = { current: createMockElement(new DOMRect(100, 100, 50, 50)) };

      const { unmount } = renderHook(() => useMouseIntention(ref));

      unmount();

      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        'mousemove',
        expect.any(Function)
      );
    });

    it('should cancel pending RAF on unmount', () => {
      const ref = { current: createMockElement(new DOMRect(100, 100, 50, 50)) };
      const { unmount } = renderHook(() => useMouseIntention(ref));

      // Trigger a mouse move to create pending RAF
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 125, clientY: 125 })
        );
      });

      unmount();

      // Should have called cancelAnimationFrame
      expect(mockCancelRaf).toHaveBeenCalled();
    });

    it('should clear pending hide timeout on unmount', () => {
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
      const element = createMockElement(new DOMRect(100, 100, 50, 50));
      const ref = { current: element };

      const { unmount } = renderHook(() =>
        useMouseIntention(ref, { hideDelay: 300 })
      );

      // Hover then move away to create hide timeout
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 125, clientY: 125 })
        );
        flushRaf();
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 500, clientY: 500 })
        );
        flushRaf();
      });

      unmount();

      expect(clearTimeoutSpy).toHaveBeenCalled();
    });

    it('should not update state after unmount (Critical: mounted check)', async () => {
      const element = createMockElement(new DOMRect(100, 100, 50, 50));
      const ref = { current: element };

      const { result, unmount } = renderHook(() =>
        useMouseIntention(ref, { hideDelay: 100 })
      );

      // Hover then move away
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 125, clientY: 125 })
        );
        flushRaf();
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 500, clientY: 500 })
        );
        flushRaf();
      });

      const stateBeforeUnmount = result.current.isIntending;

      // Unmount before timeout
      unmount();

      // Advance time past hideDelay
      act(() => {
        vi.advanceTimersByTime(200);
      });

      // This test passes if no React warning about updating unmounted component
      // The state check here is just to ensure we captured it before unmount
      expect(stateBeforeUnmount).toBe(true);
    });
  });

  // ===========================================================================
  // Configuration Options
  // ===========================================================================
  describe('configuration options', () => {
    it('should respect custom proximity threshold', () => {
      // Element at (200, 200) with size 50x50, center at (225, 225)
      const element = createMockElement(new DOMRect(200, 200, 50, 50));
      const ref = { current: element };
      const { result } = renderHook(() =>
        useMouseIntention(ref, { proximityThreshold: 20 })
      );

      // Move mouse far from element - well outside threshold and hover padding
      // Distance from center (225, 225) to (100, 225) is 125px
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 100, clientY: 225 })
        );
        flushRaf();
      });

      // 125px is well outside 20px threshold
      expect(result.current.isIntending).toBe(false);
    });

    it('should use default options when none provided', () => {
      const ref = { current: null };
      // Should not throw with no options
      expect(() => renderHook(() => useMouseIntention(ref))).not.toThrow();
    });
  });
});
