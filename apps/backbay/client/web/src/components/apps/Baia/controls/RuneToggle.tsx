'use client';

/**
 * RuneToggle Component
 * A mystical icon-based toggle that replaces standard button groups.
 * Responds to epoch CSS variables for theming.
 * Similar to OrbSelector but with larger circular icons and rotation animation.
 */

import { type ReactNode, useCallback, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';

// =============================================================================
// Types
// =============================================================================

export interface RuneOption<T> {
  value: T;
  icon: ReactNode;
  label: string;  // For accessibility
}

export interface RuneToggleProps<T extends string> {
  options: RuneOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

// =============================================================================
// Animations
// =============================================================================

const slowRotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Rune = styled.button<{ $active: boolean }>`
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 1px solid ${props => props.$active
    ? 'var(--epoch-primary, #d4a84b)'
    : 'color-mix(in srgb, var(--epoch-primary, #d4a84b) 20%, transparent)'
  };
  background: ${props => props.$active
    ? 'color-mix(in srgb, var(--epoch-primary, #d4a84b) 10%, transparent)'
    : 'transparent'
  };
  color: ${props => props.$active
    ? 'var(--epoch-primary, #d4a84b)'
    : 'color-mix(in srgb, var(--epoch-primary, #d4a84b) 40%, transparent)'
  };
  cursor: pointer;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  position: relative;

  svg {
    width: 24px;
    height: 24px;
    transition: transform 0.3s ease;
  }

  /* Active state - glow and rotation */
  ${props => props.$active && css`
    box-shadow: 0 0 20px var(--epoch-glow, #d4a84b33);

    svg {
      animation: ${slowRotate} 8s linear infinite;
    }
  `}

  /* Hover state (when not active) */
  &:hover:not(:disabled) {
    color: var(--epoch-primary, #d4a84b);
    opacity: ${props => props.$active ? 1 : 0.7};
    transform: scale(1.05);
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

// =============================================================================
// Component
// =============================================================================

export function RuneToggle<T extends string>({
  options,
  value,
  onChange,
}: RuneToggleProps<T>) {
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

    // Focus the new rune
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
          <Rune
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={option.label}
            tabIndex={isActive ? 0 : -1}
            $active={isActive}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            {option.icon}
          </Rune>
        );
      })}
    </Container>
  );
}

export default RuneToggle;
