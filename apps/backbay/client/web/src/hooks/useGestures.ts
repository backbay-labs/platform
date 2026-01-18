'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useWindowStore } from '@/state/windowStore';
import { useDesktopStore } from '@/state/desktopStore';

// ═══════════════════════════════════════════════════════════════════════════
// Trackpad Gesture Detection Hook
// ═══════════════════════════════════════════════════════════════════════════
//
// Detects trackpad gestures via wheel events:
// - Pinch (two fingers): ctrlKey + wheel deltaY
// - Three-finger swipes: Large deltaY without ctrlKey + momentum detection
//
// Browser wheel events don't directly expose finger count, so we infer
// three-finger swipes by detecting characteristic momentum patterns.
// ═══════════════════════════════════════════════════════════════════════════

// Gesture thresholds
const PINCH_THRESHOLD = 50; // Cumulative delta needed to trigger pinch
const SWIPE_THRESHOLD = 150; // Cumulative delta needed for swipe
const SWIPE_VELOCITY_THRESHOLD = 15; // Minimum velocity for swipe detection
const GESTURE_TIMEOUT = 150; // ms before gesture state resets
const DEBOUNCE_MS = 300; // Debounce between gesture triggers

interface GestureState {
  // Pinch tracking
  pinchDelta: number;
  pinchStartTime: number;

  // Swipe tracking (vertical)
  swipeDelta: number;
  swipeStartTime: number;
  lastSwipeTime: number;
  swipeVelocity: number;

  // Debounce
  lastGestureTrigger: number;
}

export function useGestures() {
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);
  const minimizeWindow = useWindowStore((state) => state.minimizeWindow);

  const toggleOverview = useDesktopStore((state) => state.toggleOverview);
  const toggleShowDesktop = useDesktopStore((state) => state.toggleShowDesktop);
  const isOverviewMode = useDesktopStore((state) => state.isOverviewMode);
  const isShowingDesktop = useDesktopStore((state) => state.isShowingDesktop);

  const gestureState = useRef<GestureState>({
    pinchDelta: 0,
    pinchStartTime: 0,
    swipeDelta: 0,
    swipeStartTime: 0,
    lastSwipeTime: 0,
    swipeVelocity: 0,
    lastGestureTrigger: 0,
  });

  // Reset gesture state after timeout
  const resetGestureState = useCallback(() => {
    gestureState.current.pinchDelta = 0;
    gestureState.current.swipeDelta = 0;
    gestureState.current.swipeVelocity = 0;
  }, []);

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      const now = Date.now();
      const state = gestureState.current;

      // Debounce gesture triggers
      if (now - state.lastGestureTrigger < DEBOUNCE_MS) {
        return;
      }

      // ─────────────────────────────────────────────────────────────────────
      // PINCH DETECTION (ctrlKey + wheel)
      // On macOS trackpads, pinch-to-zoom triggers wheel events with ctrlKey
      // ─────────────────────────────────────────────────────────────────────
      if (e.ctrlKey) {
        // Prevent browser zoom
        e.preventDefault();

        // Reset if gesture timed out
        if (now - state.pinchStartTime > GESTURE_TIMEOUT) {
          state.pinchDelta = 0;
        }

        state.pinchDelta += e.deltaY;
        state.pinchStartTime = now;

        // Pinch IN (fingers coming together) = negative deltaY on macOS
        // This means e.deltaY > 0 when pinching in (zoom out gesture)
        if (state.pinchDelta > PINCH_THRESHOLD && focusedWindowId) {
          minimizeWindow(focusedWindowId);
          state.lastGestureTrigger = now;
          resetGestureState();
        }

        return;
      }

      // ─────────────────────────────────────────────────────────────────────
      // THREE-FINGER SWIPE DETECTION
      // Heuristic: Large, fast vertical deltas without ctrlKey
      // Three-finger swipes produce characteristic high-velocity momentum
      // ─────────────────────────────────────────────────────────────────────

      // Only consider primarily vertical movements
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5) {
        // Horizontal component too strong, likely a scroll or horizontal swipe
        return;
      }

      // Calculate velocity
      const timeDelta = now - state.lastSwipeTime;
      if (timeDelta > 0 && timeDelta < 100) {
        state.swipeVelocity = Math.abs(e.deltaY) / timeDelta;
      }

      state.lastSwipeTime = now;

      // Reset if gesture timed out
      if (now - state.swipeStartTime > GESTURE_TIMEOUT) {
        state.swipeDelta = 0;
        state.swipeStartTime = now;
      }

      state.swipeDelta += e.deltaY;
      state.swipeStartTime = now;

      // Check for swipe threshold with velocity requirement
      // High velocity distinguishes intentional three-finger swipes from normal scrolling
      if (
        Math.abs(state.swipeDelta) > SWIPE_THRESHOLD &&
        state.swipeVelocity > SWIPE_VELOCITY_THRESHOLD
      ) {
        const isSwipeUp = state.swipeDelta < 0;

        if (isSwipeUp) {
          // Three-finger swipe UP
          if (isShowingDesktop) {
            // If showing desktop, restore windows
            toggleShowDesktop();
          } else {
            // Otherwise enter/toggle overview
            toggleOverview();
          }
        } else {
          // Three-finger swipe DOWN
          if (isOverviewMode) {
            // Exit overview if in it
            toggleOverview();
          } else {
            // Otherwise show desktop
            toggleShowDesktop();
          }
        }

        state.lastGestureTrigger = now;
        resetGestureState();
      }
    },
    [
      focusedWindowId,
      minimizeWindow,
      toggleOverview,
      toggleShowDesktop,
      isOverviewMode,
      isShowingDesktop,
      resetGestureState,
    ]
  );

  useEffect(() => {
    // Listen on window for global gesture detection
    // passive: false needed to prevent default on pinch zoom
    window.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      window.removeEventListener('wheel', handleWheel);
    };
  }, [handleWheel]);

  // Return state for components that need to know gesture status
  return {
    isOverviewMode,
    isShowingDesktop,
  };
}
