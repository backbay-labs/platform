import { useEffect, useRef, useCallback } from 'react';

/**
 * Haptic pattern configurations based on arousal levels.
 *
 * | Arousal   | Vibration Intensity | Pattern                   |
 * |-----------|---------------------|---------------------------|
 * | 0.0 - 0.3 | None                | -                         |
 * | 0.3 - 0.5 | Light pulse         | Gentle 100ms pulses       |
 * | 0.5 - 0.7 | Medium              | Continuous low rumble     |
 * | 0.7 - 1.0 | Strong              | Continuous strong rumble  |
 */

export interface UseGlyphHapticsOptions {
  /** Enable haptic feedback (default: true) */
  enabled?: boolean;
  /** Intensity multiplier 0-1 (default: 1.0) */
  intensity?: number;
}

export interface UseGlyphHapticsResult {
  /** Trigger a manual haptic pulse (for event-based feedback) */
  pulse: (duration?: number) => void;
  /** Check if haptics are available */
  isAvailable: boolean;
}

/**
 * Hook that provides haptic feedback via gamepad vibration based on Glyph arousal level.
 *
 * Uses the Gamepad API to control vibration actuators. Requires HTTPS or localhost.
 * Gracefully degrades when no gamepad or haptics support is available.
 *
 * @param arousal - Current arousal level (0-1)
 * @param options - Configuration options
 * @returns Object with pulse method and availability status
 */
export function useGlyphHaptics(
  arousal: number,
  options: UseGlyphHapticsOptions = {}
): UseGlyphHapticsResult {
  const { enabled = true, intensity = 1.0 } = options;

  const intervalRef = useRef<number | null>(null);
  const isAvailableRef = useRef(false);

  // Get connected gamepad with haptic support
  const getHapticGamepad = useCallback((): Gamepad | null => {
    const gamepads = navigator.getGamepads();
    for (const gp of gamepads) {
      if (gp && gp.vibrationActuator) {
        isAvailableRef.current = true;
        return gp;
      }
    }
    isAvailableRef.current = false;
    return null;
  }, []);

  // Trigger vibration with given parameters
  const vibrate = useCallback(
    (strongMagnitude: number, weakMagnitude: number, duration: number) => {
      const gamepad = getHapticGamepad();
      if (!gamepad?.vibrationActuator) return;

      // Apply intensity multiplier and clamp to valid range
      const strong = Math.min(1, Math.max(0, strongMagnitude * intensity));
      const weak = Math.min(1, Math.max(0, weakMagnitude * intensity));

      try {
        // Standard Gamepad API dual-rumble effect
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const actuator = gamepad.vibrationActuator as any;
        if (typeof actuator.playEffect === 'function') {
          actuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration,
            weakMagnitude: weak,
            strongMagnitude: strong,
          });
          return;
        }

        // Fallback for pulse-based API (some browsers/controllers)
        if (typeof actuator.pulse === 'function') {
          actuator.pulse(strong, duration);
          return;
        }
      } catch {
        // Haptics not available or failed - silent fallback
      }
    },
    [getHapticGamepad, intensity]
  );

  // Stop any ongoing vibration
  const stopVibration = useCallback(() => {
    const gamepad = getHapticGamepad();
    if (!gamepad?.vibrationActuator) return;

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const actuator = gamepad.vibrationActuator as any;
      if (typeof actuator.reset === 'function') {
        actuator.reset();
      } else if (typeof actuator.playEffect === 'function') {
        // Stop by playing zero-intensity effect
        actuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: 0,
          weakMagnitude: 0,
          strongMagnitude: 0,
        });
      }
    } catch {
      // Silent fallback
    }
  }, [getHapticGamepad]);

  // Clear any active interval
  const clearHapticInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  // Update haptics based on arousal level
  useEffect(() => {
    if (!enabled) {
      clearHapticInterval();
      stopVibration();
      return;
    }

    // Clear previous interval
    clearHapticInterval();

    // No vibration for low arousal (0.0 - 0.3)
    if (arousal < 0.3) {
      stopVibration();
      return;
    }

    // Light pulses for medium-low arousal (0.3 - 0.5)
    // Gentle 100ms pulses every 2 seconds
    if (arousal < 0.5) {
      intervalRef.current = window.setInterval(() => {
        vibrate(0.2, 0.1, 100);
      }, 2000);
      return;
    }

    // Continuous rumble for higher arousal
    // Medium (0.5 - 0.7): Low rumble
    // Strong (0.7 - 1.0): Strong rumble
    const strongMag = arousal < 0.7 ? 0.3 : 0.6;
    const weakMag = arousal < 0.7 ? 0.2 : 0.4;

    // Trigger initial vibration immediately
    vibrate(strongMag, weakMag, 1000);

    // Refresh rumble periodically (most APIs have max duration limits)
    // Overlap slightly (900ms interval, 1000ms duration) to prevent gaps
    intervalRef.current = window.setInterval(() => {
      vibrate(strongMag, weakMag, 1000);
    }, 900);

    return () => {
      clearHapticInterval();
    };
  }, [arousal, enabled, vibrate, clearHapticInterval, stopVibration]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearHapticInterval();
      stopVibration();
    };
  }, [clearHapticInterval, stopVibration]);

  // Manual pulse for event-triggered feedback (e.g., state transitions)
  const pulse = useCallback(
    (duration: number = 200) => {
      if (!enabled) return;
      vibrate(0.5, 0.3, duration);
    },
    [enabled, vibrate]
  );

  return {
    pulse,
    isAvailable: isAvailableRef.current,
  };
}
