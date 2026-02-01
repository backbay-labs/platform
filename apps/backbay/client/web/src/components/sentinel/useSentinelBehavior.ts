'use client';

import { useCallback, useEffect, useRef } from 'react';
import { AnimationControls } from 'motion/react';
import { useSentinelStore, OrbBehavior } from '@/state/sentinelStore';

// -----------------------------------------------------------------------------
// Behavior Configuration
// -----------------------------------------------------------------------------

interface BehaviorConfig {
  // Idle floating motion
  idleAmplitude: number;      // Pixels of drift
  idleSpeed: number;          // Seconds per cycle

  // Thinking orbital motion
  thinkingRadius: number;     // Orbital radius
  thinkingSpeed: number;      // Radians per second

  // Excited bounce
  excitedBounce: number;      // Bounce height
  excitedFrequency: number;   // Bounces per second

  // Wander settings
  wanderInterval: number;     // Ms between wander moves
  wanderMaxDistance: number;  // Max distance per move
}

const DEFAULT_CONFIG: BehaviorConfig = {
  idleAmplitude: 8,
  idleSpeed: 4,
  thinkingRadius: 15,
  thinkingSpeed: 1.5,
  excitedBounce: 12,
  excitedFrequency: 3,
  wanderInterval: 3000,
  wanderMaxDistance: 100,
};

// -----------------------------------------------------------------------------
// Hook
// -----------------------------------------------------------------------------

interface UseSentinelBehaviorOptions {
  controls: AnimationControls;
  basePosition: { x: number; y: number };
  size: number;
  enabled?: boolean;
  config?: Partial<BehaviorConfig>;
}

export function useSentinelBehavior(options: UseSentinelBehaviorOptions) {
  const {
    controls,
    basePosition,
    size,
    enabled = true,
    config: customConfig,
  } = options;

  const config = { ...DEFAULT_CONFIG, ...customConfig };
  const animationRef = useRef<number | null>(null);
  const wanderTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const behavior = useSentinelStore((s) => s.behavior);
  const phase = useSentinelStore((s) => s.phase);
  const motionTarget = useSentinelStore((s) => s.motionTarget);
  const setOrbPosition = useSentinelStore((s) => s.setOrbPosition);
  const clearMotionTarget = useSentinelStore((s) => s.clearMotionTarget);

  // Handle explicit motion targets
  useEffect(() => {
    if (!motionTarget || phase !== 'open') return;

    const { x, y, duration = 600, easing = 'spring' } = motionTarget;

    if (easing === 'spring') {
      controls.start({
        x: x - size / 2,
        y: y - size / 2,
        transition: {
          type: 'spring',
          stiffness: 150,
          damping: 20,
          mass: 1,
        },
      }).then(() => {
        setOrbPosition({ x, y });
        clearMotionTarget();
      });
    } else {
      controls.start({
        x: x - size / 2,
        y: y - size / 2,
        transition: {
          duration: duration / 1000,
          ease: easing === 'linear' ? 'linear' : 'easeOut',
        },
      }).then(() => {
        setOrbPosition({ x, y });
        clearMotionTarget();
      });
    }
  }, [motionTarget, phase, controls, size, setOrbPosition, clearMotionTarget]);

  // Behavior-based micro-animations
  const runBehaviorAnimation = useCallback(() => {
    if (!enabled || phase !== 'open') return;

    const { current: currentBehavior, intensity } = behavior;
    const now = performance.now() / 1000;

    let offsetX = 0;
    let offsetY = 0;
    let scale = 1;

    switch (currentBehavior) {
      case 'idle': {
        // Gentle floating figure-8 motion
        const t = now * (2 * Math.PI / config.idleSpeed);
        offsetX = Math.sin(t) * config.idleAmplitude * intensity;
        offsetY = Math.sin(t * 2) * (config.idleAmplitude / 2) * intensity;
        break;
      }

      case 'attentive': {
        // Minimal subtle breathing
        const breathe = Math.sin(now * 2) * 0.02;
        scale = 1 + breathe * intensity;
        break;
      }

      case 'thinking': {
        // Orbital motion
        const angle = now * config.thinkingSpeed;
        offsetX = Math.cos(angle) * config.thinkingRadius * intensity;
        offsetY = Math.sin(angle) * config.thinkingRadius * intensity * 0.5;
        break;
      }

      case 'excited': {
        // Bouncy motion
        const bounce = Math.abs(Math.sin(now * Math.PI * config.excitedFrequency));
        offsetY = -bounce * config.excitedBounce * intensity;
        scale = 1 + bounce * 0.05 * intensity;
        break;
      }

      case 'curious': {
        // Tilting/exploring motion
        const tilt = Math.sin(now * 1.5) * 0.1 * intensity;
        offsetX = Math.sin(now * 0.7) * 20 * intensity;
        offsetY = Math.cos(now * 0.5) * 10 * intensity;
        // Note: rotation would need CSS transform support
        break;
      }

      case 'speaking': {
        // Pulsing with speech rhythm
        const pulse = (Math.sin(now * 8) + 1) / 2;
        scale = 1 + pulse * 0.08 * intensity;
        break;
      }

      case 'listening': {
        // Subtle expansion/contraction
        const listen = (Math.sin(now * 3) + 1) / 2;
        scale = 1 + listen * 0.04 * intensity;
        offsetY = Math.sin(now * 1.5) * 3 * intensity;
        break;
      }

      case 'wandering':
        // Handled by wander system, not micro-animation
        break;
    }

    // Apply micro-animation offset (don't update store, just visual)
    if (currentBehavior !== 'wandering') {
      controls.set({
        x: basePosition.x - size / 2 + offsetX,
        y: basePosition.y - size / 2 + offsetY,
        scale,
      });
    }

    animationRef.current = requestAnimationFrame(runBehaviorAnimation);
  }, [enabled, phase, behavior, basePosition, size, controls, config]);

  // Start/stop behavior animation loop
  useEffect(() => {
    if (enabled && phase === 'open' && !motionTarget) {
      animationRef.current = requestAnimationFrame(runBehaviorAnimation);
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [enabled, phase, motionTarget, runBehaviorAnimation]);

  // Auto-wander system
  useEffect(() => {
    if (!behavior.autoWander || phase !== 'open') {
      if (wanderTimeoutRef.current) {
        clearTimeout(wanderTimeoutRef.current);
        wanderTimeoutRef.current = null;
      }
      return;
    }

    const scheduleWander = () => {
      wanderTimeoutRef.current = setTimeout(() => {
        const bounds = behavior.wanderBounds || {
          minX: 100,
          maxX: window.innerWidth - 100,
          minY: 100,
          maxY: window.innerHeight - 200,
        };

        // Pick a random point within bounds
        const newX = bounds.minX + Math.random() * (bounds.maxX - bounds.minX);
        const newY = bounds.minY + Math.random() * (bounds.maxY - bounds.minY);

        // Clamp to max distance from current position
        const dx = newX - basePosition.x;
        const dy = newY - basePosition.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        let targetX = newX;
        let targetY = newY;

        if (dist > config.wanderMaxDistance) {
          const scale = config.wanderMaxDistance / dist;
          targetX = basePosition.x + dx * scale;
          targetY = basePosition.y + dy * scale;
        }

        // Animate to new position
        controls.start({
          x: targetX - size / 2,
          y: targetY - size / 2,
          transition: {
            type: 'spring',
            stiffness: 80,
            damping: 15,
            mass: 1.2,
          },
        }).then(() => {
          setOrbPosition({ x: targetX, y: targetY });
          scheduleWander();
        });
      }, config.wanderInterval + Math.random() * 2000);
    };

    scheduleWander();

    return () => {
      if (wanderTimeoutRef.current) {
        clearTimeout(wanderTimeoutRef.current);
        wanderTimeoutRef.current = null;
      }
    };
  }, [
    behavior.autoWander,
    behavior.wanderBounds,
    phase,
    basePosition,
    size,
    controls,
    config.wanderInterval,
    config.wanderMaxDistance,
    setOrbPosition,
  ]);

  return {
    // Expose methods for external control
    setBehavior: useSentinelStore.getState().setBehavior,
    setAutoWander: useSentinelStore.getState().setAutoWander,
    moveTo: useSentinelStore.getState().moveTo,
    currentBehavior: behavior.current,
  };
}
