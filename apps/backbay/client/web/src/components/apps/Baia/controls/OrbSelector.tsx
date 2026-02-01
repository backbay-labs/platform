'use client';

/**
 * OrbSelector Component
 * A mystical orb-based selector that replaces standard radio buttons.
 * Responds to epoch CSS variables for theming.
 */

import { type ReactNode, useCallback, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';

// =============================================================================
// Types
// =============================================================================

export interface OrbOption<T> {
  value: T;
  label: string;
  color?: string;      // Override color for palette selector
  icon?: ReactNode;    // Optional icon inside orb
}

export interface OrbSelectorProps<T extends string> {
  options: OrbOption<T>[];
  value: T;
  onChange: (value: T) => void;
  showLabels?: boolean;  // Show text labels below orbs
  size?: 'sm' | 'md' | 'lg';  // 20px | 28px | 36px
}

// =============================================================================
// Animations
// =============================================================================

const orbit = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const conicRotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
`;

const OrbWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
`;

const SIZE_MAP = {
  sm: 20,
  md: 28,
  lg: 36,
} as const;

const Orb = styled.button<{ $active: boolean; $color?: string; $size: 'sm' | 'md' | 'lg' }>`
  position: relative;
  width: ${({ $size }) => SIZE_MAP[$size]}px;
  height: ${({ $size }) => SIZE_MAP[$size]}px;
  border-radius: 50%;
  border: 2px solid;
  border-color: ${({ $active, $color }) =>
    $active
      ? ($color || 'var(--epoch-primary, #d4a84b)')
      : `color-mix(in srgb, ${$color || 'var(--epoch-primary, #d4a84b)'} 30%, transparent)`
  };
  background: ${({ $active, $color }) =>
    $active
      ? `radial-gradient(circle at 30% 30%,
          color-mix(in srgb, ${$color || 'var(--epoch-primary, #d4a84b)'} 40%, transparent),
          color-mix(in srgb, ${$color || 'var(--epoch-primary, #d4a84b)'} 10%, transparent)
        )`
      : 'transparent'
  };
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;

  /* Display icon or color indicator */
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ $color }) => $color || 'var(--epoch-primary, #d4a84b)'};
  font-size: ${({ $size }) => SIZE_MAP[$size] * 0.5}px;

  /* Active state */
  ${({ $active, $color }) => $active && css`
    transform: scale(1.15);
    box-shadow:
      0 0 12px ${$color || 'var(--epoch-glow, #d4a84b33)'},
      0 0 24px color-mix(in srgb, ${$color || 'var(--epoch-glow, #d4a84b33)'} 50%, transparent);

    &::before {
      content: '';
      position: absolute;
      inset: -4px;
      border-radius: 50%;
      background: conic-gradient(
        from 0deg,
        ${$color || 'var(--epoch-primary, #d4a84b)'},
        transparent 30%,
        ${$color || 'var(--epoch-accent, #6b8cbe)'},
        transparent 60%,
        ${$color || 'var(--epoch-primary, #d4a84b)'} 100%
      );
      opacity: 0.6;
      animation: ${conicRotate} 3s linear infinite;
      z-index: -1;
      mask: radial-gradient(
        farthest-side,
        transparent calc(100% - 2px),
        white calc(100% - 2px)
      );
      -webkit-mask: radial-gradient(
        farthest-side,
        transparent calc(100% - 2px),
        white calc(100% - 2px)
      );
    }
  `}

  /* Hover state (only when not active) */
  &:hover:not(:disabled) {
    transform: ${({ $active }) => $active ? 'scale(1.15)' : 'scale(1.1)'};
    filter: brightness(1.2);
  }

  /* Press state */
  &:active:not(:disabled) {
    transform: scale(0.95);
  }

  /* Focus visible for keyboard navigation */
  &:focus-visible {
    outline: 2px solid var(--epoch-accent, #6b8cbe);
    outline-offset: 4px;
  }

  &:focus:not(:focus-visible) {
    outline: none;
  }
`;

const ParticleRing = styled.div<{ $color?: string }>`
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  pointer-events: none;

  /* Multiple particles using radial gradients */
  &::before,
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    animation: ${orbit} 4s linear infinite;
  }

  &::before {
    background:
      radial-gradient(circle at 50% 0%, ${({ $color }) => $color || 'var(--epoch-glow, #d4a84b)'} 2px, transparent 3px),
      radial-gradient(circle at 100% 50%, ${({ $color }) => $color || 'var(--epoch-glow, #d4a84b)'} 1.5px, transparent 2.5px),
      radial-gradient(circle at 50% 100%, ${({ $color }) => $color || 'var(--epoch-glow, #d4a84b)'} 2px, transparent 3px),
      radial-gradient(circle at 0% 50%, ${({ $color }) => $color || 'var(--epoch-glow, #d4a84b)'} 1.5px, transparent 2.5px);
    animation-duration: 4s;
  }

  &::after {
    background:
      radial-gradient(circle at 85% 15%, ${({ $color }) => $color || 'var(--epoch-accent, #6b8cbe)'} 1px, transparent 2px),
      radial-gradient(circle at 15% 85%, ${({ $color }) => $color || 'var(--epoch-accent, #6b8cbe)'} 1px, transparent 2px);
    animation-duration: 6s;
    animation-direction: reverse;
    opacity: 0.7;
  }
`;

const OrbLabel = styled.span<{ $active: boolean }>`
  font-family: var(--epoch-font-family, ${({ theme }) => theme.fonts?.body || 'sans-serif'});
  font-size: 10px;
  letter-spacing: 0.05em;
  color: ${({ $active }) =>
    $active
      ? 'var(--epoch-primary, #d4a84b)'
      : 'var(--epoch-secondary, #888)'
  };
  text-transform: uppercase;
  transition: color 0.2s ease;
  animation: ${({ $active }) => $active ? css`${pulse} 2s ease-in-out infinite` : 'none'};
`;

// =============================================================================
// Component
// =============================================================================

export function OrbSelector<T extends string>({
  options,
  value,
  onChange,
  showLabels = false,
  size = 'md',
}: OrbSelectorProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = useCallback((
    e: React.KeyboardEvent,
    currentIndex: number
  ) => {
    const { key } = e;
    let nextIndex = currentIndex;

    if (key === 'ArrowRight' || key === 'ArrowDown') {
      e.preventDefault();
      nextIndex = (currentIndex + 1) % options.length;
    } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
      e.preventDefault();
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (key === 'Home') {
      e.preventDefault();
      nextIndex = 0;
    } else if (key === 'End') {
      e.preventDefault();
      nextIndex = options.length - 1;
    } else {
      return; // Don't handle other keys
    }

    const nextOption = options[nextIndex];
    onChange(nextOption.value);

    // Focus the new orb
    const container = containerRef.current;
    if (container) {
      const buttons = container.querySelectorAll('button');
      buttons[nextIndex]?.focus();
    }
  }, [options, onChange]);

  return (
    <Container ref={containerRef} role="radiogroup">
      {options.map((option, index) => {
        const isActive = value === option.value;

        return (
          <OrbWrapper key={option.value}>
            <Orb
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={option.label}
              tabIndex={isActive ? 0 : -1}
              $active={isActive}
              $color={option.color}
              $size={size}
              onClick={() => onChange(option.value)}
              onKeyDown={(e) => handleKeyDown(e, index)}
            >
              {isActive && <ParticleRing $color={option.color} />}
              {option.icon}
            </Orb>
            {showLabels && (
              <OrbLabel $active={isActive}>
                {option.label}
              </OrbLabel>
            )}
          </OrbWrapper>
        );
      })}
    </Container>
  );
}

export default OrbSelector;
