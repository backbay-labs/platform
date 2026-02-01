/**
 * SigilAnimator
 *
 * Main component for rendering animated sigil icons.
 * Supports frame cycling, state machine modes, style profiles,
 * animated transitions, and telemetry-driven animation.
 */

import React, { forwardRef, useImperativeHandle, useState, useMemo } from 'react';
import type {
  SigilAnimatorProps,
  SigilAnimatorHandle,
  SigilMode,
  StyleProfileName,
} from './types';
import { SIZE_PRESETS as SIZES } from './types';
import { getEffectiveProfile, ERROR_GLOW_COLOR } from './profiles';
import { useFrameCycler, useReducedMotion } from './useFrameCycler';
import { useFramePack } from './framePackRegistry';
import { FramePlayer, StaticSigil } from './FramePlayer';
import { SmoothPlayer } from './SmoothPlayer';
import { useTransition } from './useTransition';

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export const SigilAnimator = forwardRef<SigilAnimatorHandle, SigilAnimatorProps>(
  function SigilAnimator(
    {
      sigil,
      mode: modeProp = 'idle',
      profile: profileProp = 'clockwork',
      paused: pausedProp = false,
      speed: speedProp = 1.0,
      size: sizeProp = 'md',
      smooth = false,
      color,
      glowColor,
      reducedMotion = 'auto',
      ariaLabel,
      telemetry,
      onModeChange,
      onCycleComplete,
      onTransitionComplete,
      className,
    },
    ref
  ) {
    // ─────────────────────────────────────────────────────────────────────────
    // Internal state (for imperative control)
    // ─────────────────────────────────────────────────────────────────────────

    const [internalMode, setInternalMode] = useState<SigilMode>(modeProp);
    const [internalProfile, setInternalProfile] = useState<StyleProfileName>(profileProp);
    const [internalSpeed, setInternalSpeed] = useState(speedProp);
    const [internalPaused, setInternalPaused] = useState(pausedProp);

    // Use props when provided, internal state for imperative control
    const mode = modeProp;
    const profileName = profileProp;
    const speed = speedProp;
    const paused = pausedProp;

    // ─────────────────────────────────────────────────────────────────────────
    // Transitions
    // ─────────────────────────────────────────────────────────────────────────

    const {
      isTransitioning,
      fromOpacity,
      toOpacity,
      jitter,
      renderMode,
      previousMode,
      transition,
    } = useTransition({
      mode,
      onTransitionComplete,
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Derived values
    // ─────────────────────────────────────────────────────────────────────────

    const isError = renderMode === 'error';
    const profile = useMemo(
      () => getEffectiveProfile(profileName, isError),
      [profileName, isError]
    );

    const sizeValue = typeof sizeProp === 'number' ? sizeProp : SIZES[sizeProp];

    // ─────────────────────────────────────────────────────────────────────────
    // Reduced motion
    // ─────────────────────────────────────────────────────────────────────────

    const prefersReduced = useReducedMotion();
    const shouldReduce =
      reducedMotion === 'force' ||
      (reducedMotion === 'auto' && prefersReduced);

    // ─────────────────────────────────────────────────────────────────────────
    // Frame pack loading (current mode)
    // ─────────────────────────────────────────────────────────────────────────

    const {
      framePack: currentFramePack,
      loading: currentLoading,
      error: currentError,
    } = useFramePack(sigil, renderMode);

    // ─────────────────────────────────────────────────────────────────────────
    // Frame pack loading (previous mode, for transitions)
    // ─────────────────────────────────────────────────────────────────────────

    const {
      framePack: previousFramePack,
    } = useFramePack(sigil, previousMode ?? renderMode);

    // ─────────────────────────────────────────────────────────────────────────
    // Frame cycling
    // ─────────────────────────────────────────────────────────────────────────

    const { activeFrame, setFrame, reset } = useFrameCycler({
      profile,
      speed,
      paused: paused || shouldReduce || currentLoading || !currentFramePack,
      onCycleComplete,
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Imperative handle
    // ─────────────────────────────────────────────────────────────────────────

    useImperativeHandle(
      ref,
      () => ({
        play: () => setInternalPaused(false),
        pause: () => setInternalPaused(true),
        setMode: (newMode: SigilMode) => {
          setInternalMode(newMode);
          reset();
          onModeChange?.(newMode);
        },
        setProfile: (newProfile: StyleProfileName) => {
          setInternalProfile(newProfile);
        },
        setSpeed: (newSpeed: number) => {
          setInternalSpeed(Math.max(0.1, Math.min(5, newSpeed)));
        },
        getCurrentFrame: () => activeFrame,
      }),
      [activeFrame, reset, onModeChange]
    );

    // ─────────────────────────────────────────────────────────────────────────
    // Styles
    // ─────────────────────────────────────────────────────────────────────────

    const containerStyle: React.CSSProperties = useMemo(() => {
      const styles: React.CSSProperties = {
        display: 'inline-block',
        lineHeight: 0,
        position: 'relative',
      };

      if (color) {
        styles.color = color;
      }

      // Apply glow based on profile
      const effectiveGlowColor = isError
        ? ERROR_GLOW_COLOR
        : glowColor || 'currentColor';

      if (profile.glowIntensity > 0) {
        const glowSize = Math.round(sizeValue * 0.15 * profile.glowIntensity);
        styles.filter = `drop-shadow(0 0 ${glowSize}px ${effectiveGlowColor})`;
      }

      return styles;
    }, [color, glowColor, isError, profile.glowIntensity, sizeValue]);

    // ─────────────────────────────────────────────────────────────────────────
    // Loading / Error states
    // ─────────────────────────────────────────────────────────────────────────

    if (currentLoading) {
      return (
        <div
          className={className}
          style={{
            width: sizeValue,
            height: sizeValue,
            ...containerStyle,
          }}
          role="img"
          aria-label={ariaLabel || `${sigil} sigil loading`}
        />
      );
    }

    if (currentError || !currentFramePack) {
      return (
        <div
          className={className}
          style={{
            width: sizeValue,
            height: sizeValue,
            ...containerStyle,
            opacity: 0.3,
          }}
          role="img"
          aria-label={ariaLabel || `${sigil} sigil error`}
        />
      );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Render
    // ─────────────────────────────────────────────────────────────────────────

    // Reduced motion: static frame
    if (shouldReduce) {
      return (
        <div
          className={className}
          style={containerStyle}
          role="img"
          aria-label={ariaLabel || `${sigil} sigil: ${mode}`}
        >
          <StaticSigil svg={currentFramePack.frames[0]} size={sizeValue} />
        </div>
      );
    }

    // Smooth player (single animated SVG)
    if (smooth) {
      return (
        <div
          className={className}
          style={containerStyle}
          role="img"
          aria-label={ariaLabel || `${sigil} sigil: ${mode}`}
        >
          <SmoothPlayer
            mode={renderMode}
            profile={profile}
            size={sizeValue}
            color={color}
            glowColor={glowColor}
            telemetry={telemetry}
          />
        </div>
      );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Transition rendering
    // ─────────────────────────────────────────────────────────────────────────

    if (isTransitioning && previousFramePack && transition.type !== 'cut') {
      const isGlitch = transition.type === 'glitch';

      return (
        <div
          className={className}
          style={containerStyle}
          role="img"
          aria-label={ariaLabel || `${sigil} sigil: ${mode}`}
        >
          {/* Previous mode (fading out) */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: fromOpacity,
              transform: isGlitch ? `translate(${-jitter.x}px, ${-jitter.y}px)` : undefined,
              pointerEvents: 'none',
            }}
          >
            <FramePlayer
              frames={previousFramePack.frames}
              activeFrame={activeFrame}
              profile={profile}
              size={sizeValue}
            />
          </div>

          {/* Current mode (fading in) */}
          <div
            style={{
              opacity: toOpacity,
              transform: isGlitch ? `translate(${jitter.x}px, ${jitter.y}px)` : undefined,
            }}
          >
            <FramePlayer
              frames={currentFramePack.frames}
              activeFrame={activeFrame}
              profile={profile}
              size={sizeValue}
            />
          </div>
        </div>
      );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Normal rendering (no transition)
    // ─────────────────────────────────────────────────────────────────────────

    return (
      <div
        className={className}
        style={containerStyle}
        role="img"
        aria-label={ariaLabel || `${sigil} sigil: ${mode}`}
      >
        <FramePlayer
          frames={currentFramePack.frames}
          activeFrame={activeFrame}
          profile={profile}
          size={sizeValue}
        />
      </div>
    );
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Controller Hook
// ─────────────────────────────────────────────────────────────────────────────

import { useRef, useCallback } from 'react';

export function useSigilController(ref: React.RefObject<SigilAnimatorHandle | null>) {
  const play = useCallback(() => ref.current?.play(), [ref]);
  const pause = useCallback(() => ref.current?.pause(), [ref]);
  const setMode = useCallback((mode: SigilMode) => ref.current?.setMode(mode), [ref]);
  const setProfile = useCallback(
    (profile: StyleProfileName) => ref.current?.setProfile(profile),
    [ref]
  );
  const setSpeed = useCallback((speed: number) => ref.current?.setSpeed(speed), [ref]);
  const getCurrentFrame = useCallback(() => ref.current?.getCurrentFrame() ?? 0, [ref]);

  return { play, pause, setMode, setProfile, setSpeed, getCurrentFrame };
}
