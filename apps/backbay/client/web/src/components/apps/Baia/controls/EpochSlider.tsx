'use client';

/**
 * EpochSlider Component
 * A mystical slider control with glowing thumb and trailing effect.
 * Responds to epoch CSS variables for theming.
 */

import { useCallback, useRef, useState, useEffect } from 'react';
import styled from 'styled-components';

// =============================================================================
// Types
// =============================================================================

export interface EpochSliderProps {
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  showNotches?: boolean;    // Show tick marks at each integer value
  showValue?: boolean;      // Show value tooltip
  label?: string;
}

interface TrailPosition {
  percent: number;
  opacity: number;
}

// =============================================================================
// Constants
// =============================================================================

const TRACK_HEIGHT = 4;
const THUMB_SIZE = 14;
const TRAIL_MAX_LENGTH = 5;

// =============================================================================
// Styled Components
// =============================================================================

const SliderContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  position: relative;
`;

const SliderLabel = styled.label`
  font-family: var(--epoch-font-family, ${({ theme }) => theme.fonts?.display || 'serif'});
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--epoch-secondary, ${({ theme }) => theme.colors?.textDim || '#888'});
`;

const SliderTrack = styled.div`
  position: relative;
  height: ${THUMB_SIZE + 8}px;
  display: flex;
  align-items: center;
  cursor: pointer;
`;

const TrackBase = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  height: ${TRACK_HEIGHT}px;
  border-radius: ${TRACK_HEIGHT / 2}px;
  background: color-mix(
    in srgb,
    var(--epoch-primary, #d4a84b) 15%,
    transparent
  );
`;

const SliderFill = styled.div<{ $percent: number }>`
  position: absolute;
  left: 0;
  height: ${TRACK_HEIGHT}px;
  width: ${({ $percent }) => $percent}%;
  border-radius: ${TRACK_HEIGHT / 2}px;
  background: linear-gradient(
    90deg,
    var(--epoch-primary, #d4a84b),
    var(--epoch-accent, #6b8cbe)
  );
  box-shadow: 0 0 8px var(--epoch-glow, #d4a84b33);
  transition: width 0.05s ease-out;
`;

const Notch = styled.div<{ $position: number; $active: boolean }>`
  position: absolute;
  left: ${({ $position }) => $position}%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 2px;
  height: ${TRACK_HEIGHT + 4}px;
  border-radius: 1px;
  background: ${({ $active }) =>
    $active
      ? 'var(--epoch-primary, #d4a84b)'
      : 'color-mix(in srgb, var(--epoch-primary, #d4a84b) 30%, transparent)'
  };
  transition: background 0.15s ease;
  pointer-events: none;
`;

const SliderThumb = styled.div<{ $position: number }>`
  position: absolute;
  left: ${({ $position }) => $position}%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: ${THUMB_SIZE}px;
  height: ${THUMB_SIZE}px;
  border-radius: 50%;
  background: radial-gradient(
    circle at 30% 30%,
    var(--epoch-primary, #d4a84b),
    color-mix(in srgb, var(--epoch-primary, #d4a84b) 70%, black)
  );
  border: 2px solid var(--epoch-primary, #d4a84b);
  box-shadow:
    0 0 12px var(--epoch-glow, #d4a84b33),
    0 0 24px color-mix(in srgb, var(--epoch-glow, #d4a84b33) 50%, transparent);
  transition: transform 0.1s ease, box-shadow 0.15s ease;
  cursor: grab;
  z-index: 2;

  &:hover {
    transform: translate(-50%, -50%) scale(1.15);
    box-shadow:
      0 0 16px var(--epoch-glow, #d4a84b33),
      0 0 32px color-mix(in srgb, var(--epoch-glow, #d4a84b33) 60%, transparent);
  }

  &:active {
    cursor: grabbing;
  }
`;

const TrailDot = styled.div<{ $position: number; $opacity: number }>`
  position: absolute;
  left: ${({ $position }) => $position}%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: ${THUMB_SIZE * 0.7}px;
  height: ${THUMB_SIZE * 0.7}px;
  border-radius: 50%;
  background: var(--epoch-primary, #d4a84b);
  opacity: ${({ $opacity }) => $opacity * 0.4};
  pointer-events: none;
  z-index: 1;
`;

const ValueTooltip = styled.div<{ $visible: boolean; $position: number }>`
  position: absolute;
  left: ${({ $position }) => $position}%;
  bottom: 100%;
  transform: translateX(-50%);
  padding: 4px 8px;
  margin-bottom: 8px;
  font-family: var(--epoch-font-family, ${({ theme }) => theme.fonts?.mono || 'monospace'});
  font-size: 11px;
  font-weight: 600;
  color: var(--epoch-primary, #d4a84b);
  background: color-mix(in srgb, var(--epoch-primary, #d4a84b) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--epoch-primary, #d4a84b) 40%, transparent);
  border-radius: 4px;
  white-space: nowrap;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  pointer-events: none;
  transition: opacity 0.15s ease;
  z-index: 10;

  &::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    border: 4px solid transparent;
    border-top-color: color-mix(in srgb, var(--epoch-primary, #d4a84b) 40%, transparent);
  }
`;

const HiddenInput = styled.input`
  position: absolute;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  z-index: 3;
  margin: 0;
`;

// =============================================================================
// Component
// =============================================================================

export function EpochSlider({
  min,
  max,
  value,
  onChange,
  showNotches = false,
  showValue = false,
  label,
}: EpochSliderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [trail, setTrail] = useState<TrailPosition[]>([]);
  const trackRef = useRef<HTMLDivElement>(null);
  const lastPositionRef = useRef<number | null>(null);

  const range = max - min;
  const percent = range > 0 ? ((value - min) / range) * 100 : 0;

  // Update trail during drag
  const updateTrail = useCallback((newPercent: number) => {
    if (lastPositionRef.current !== null && lastPositionRef.current !== newPercent) {
      setTrail((prev) => {
        const newTrail = [
          { percent: lastPositionRef.current!, opacity: 1 },
          ...prev.slice(0, TRAIL_MAX_LENGTH - 1).map((t) => ({
            ...t,
            opacity: t.opacity * 0.6, // Decay opacity
          })),
        ].filter((t) => t.opacity > 0.05);
        return newTrail;
      });
    }
    lastPositionRef.current = newPercent;
  }, []);

  // Clear trail when not dragging
  useEffect(() => {
    if (!isDragging) {
      const timer = setTimeout(() => {
        setTrail([]);
        lastPositionRef.current = null;
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isDragging]);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const newValue = Number(e.target.value);
      const newPercent = range > 0 ? ((newValue - min) / range) * 100 : 0;

      if (isDragging) {
        updateTrail(newPercent);
      }

      onChange(newValue);
    },
    [onChange, min, range, isDragging, updateTrail]
  );

  const handleMouseDown = useCallback(() => {
    setIsDragging(true);
    lastPositionRef.current = percent;
  }, [percent]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleMouseEnter = useCallback(() => {
    setIsHovering(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovering(false);
  }, []);

  // Global mouse up listener to handle drag ending outside the component
  useEffect(() => {
    if (isDragging) {
      const handleGlobalMouseUp = () => setIsDragging(false);
      window.addEventListener('mouseup', handleGlobalMouseUp);
      window.addEventListener('touchend', handleGlobalMouseUp);
      return () => {
        window.removeEventListener('mouseup', handleGlobalMouseUp);
        window.removeEventListener('touchend', handleGlobalMouseUp);
      };
    }
  }, [isDragging]);

  // Generate notch positions
  const notches = showNotches
    ? Array.from({ length: max - min + 1 }).map((_, i) => ({
        position: range > 0 ? (i / range) * 100 : 0,
        active: min + i <= value,
      }))
    : [];

  return (
    <SliderContainer>
      {label && <SliderLabel>{label}</SliderLabel>}
      <SliderTrack
        ref={trackRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <TrackBase />
        <SliderFill $percent={percent} />

        {showNotches &&
          notches.map((notch, i) => (
            <Notch
              key={i}
              $position={notch.position}
              $active={notch.active}
            />
          ))}

        {/* Trail dots (only visible during drag) */}
        {isDragging &&
          trail.map((t, i) => (
            <TrailDot key={i} $position={t.percent} $opacity={t.opacity} />
          ))}

        <SliderThumb $position={percent} />

        {showValue && (
          <ValueTooltip
            $visible={isHovering || isDragging}
            $position={percent}
          >
            {value}
          </ValueTooltip>
        )}

        <HiddenInput
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={handleInputChange}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onTouchStart={handleMouseDown}
          onTouchEnd={handleMouseUp}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
        />
      </SliderTrack>
    </SliderContainer>
  );
}

export default EpochSlider;
