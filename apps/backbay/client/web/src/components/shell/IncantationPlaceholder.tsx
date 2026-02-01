'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';

// =============================================================================
// Types
// =============================================================================

interface Incantation {
  /** The display phrase (uppercase Latin) */
  text: string;
  /** Index of the sigil letter in the text */
  sigilIndex: number;
  /** English translation for tooltip */
  translation: string;
}

export interface IncantationPlaceholderProps {
  /** Value of the input (to determine visibility) */
  value: string;
  /** Whether the input is focused */
  isFocused?: boolean;
  /** Font size in pixels (default: 14) */
  fontSize?: number;
  /** Padding to match input (default: '12px 14px') */
  padding?: string;
  /** Behavior when focused: 'fade' (40% opacity) or 'hide' */
  focusBehavior?: 'fade' | 'hide';
  /** Custom class name */
  className?: string;
  /** Click handler (should focus the input) */
  onClick?: () => void;
}

// =============================================================================
// Incantation Data
// =============================================================================

/**
 * Latin quest phrases with their sigil letter indices.
 * Each phrase has exactly one "sigil letter" that will be rendered in crimson
 * with an ornamental font.
 */
const INCANTATIONS: Incantation[] = [
  {
    text: 'SEQUERE FILUM.',
    sigilIndex: 8, // F in FILUM
    translation: 'Follow the thread.',
  },
  {
    text: 'SEQUERE VESTIGIA.',
    sigilIndex: 8, // V in VESTIGIA
    translation: 'Follow the traces.',
  },
  {
    text: 'PER ASPERA — PROGREDERE.',
    sigilIndex: 14, // P in PROGREDERE
    translation: 'Through hardship — advance.',
  },
  {
    text: 'INVENIAM VIAM.',
    sigilIndex: 9, // V in VIAM
    translation: 'I shall find a way.',
  },
  {
    text: 'APERI PORTAM.',
    sigilIndex: 6, // P in PORTAM
    translation: 'Open the gate.',
  },
  {
    text: 'QUAERE INTUS.',
    sigilIndex: 7, // I in INTUS
    translation: 'Seek within.',
  },
  {
    text: 'QUAERE FORIS.',
    sigilIndex: 7, // F in FORIS
    translation: 'Seek without.',
  },
];

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Get day of year (1-366) for deterministic rotation.
 */
function getDayOfYear(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now.getTime() - start.getTime();
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.floor(diff / oneDay);
}

/**
 * Get the current incantation index based on hour and day.
 * Uses (hour + dayOfYear) % length for deterministic daily variation.
 */
function getCurrentIncantationIndex(): number {
  const now = new Date();
  const hour = now.getHours();
  const dayOfYear = getDayOfYear();
  return (hour + dayOfYear) % INCANTATIONS.length;
}

/**
 * Get milliseconds until the next hour.
 */
function getMsUntilNextHour(): number {
  const now = new Date();
  const nextHour = new Date(now);
  nextHour.setHours(now.getHours() + 1, 0, 0, 0);
  return nextHour.getTime() - now.getTime();
}

// =============================================================================
// Animations
// =============================================================================

// Primary shimmer sweep - slow and stately
const shimmerSweep = keyframes`
  0% {
    background-position: 200% center;
  }
  100% {
    background-position: -200% center;
  }
`;

// Specular highlight sweep across (background-position based)
// Sweep happens in first 30% of animation, then holds for 70% pause
const specularSweep = keyframes`
  0% {
    background-position: 150% center;
  }
  30% {
    background-position: -50% center;
  }
  100% {
    background-position: -50% center;
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const PlaceholderContainer = styled(motion.div)<{
  $fontSize: number;
  $padding: string;
  $isFocused: boolean;
  $focusBehavior: 'fade' | 'hide';
}>`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  pointer-events: none;
  padding: ${({ $padding }) => $padding};
  overflow: hidden;

  /* Fade on focus if configured */
  opacity: ${({ $isFocused, $focusBehavior }) =>
    $isFocused && $focusBehavior === 'fade' ? 0.4 : 1};
  transition: opacity 0.2s ease;
`;

const InscriptionWrapper = styled.span`
  position: relative;
  display: inline-block;
`;

const InscriptionText = styled.span<{ $fontSize: number }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ $fontSize }) => $fontSize}px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  position: relative;

  /* Rich gold gradient with metallic sheen */
  background: linear-gradient(
    90deg,
    #7a5c1a 0%,
    #b8860b 8%,
    #daa520 15%,
    #ffd700 22%,
    #fff8dc 28%,
    #ffd700 35%,
    #daa520 45%,
    #b8860b 55%,
    #daa520 65%,
    #ffd700 72%,
    #fff8dc 78%,
    #ffd700 85%,
    #daa520 92%,
    #7a5c1a 100%
  );
  background-size: 400% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;

  /* Shimmer animation - slow sweep */
  animation: ${shimmerSweep} 8s ease-in-out infinite;

  /* Engraved depth - carved into stone */
  filter:
    drop-shadow(0 1px 0 rgba(0, 0, 0, 0.6))
    drop-shadow(0 2px 1px rgba(0, 0, 0, 0.3))
    drop-shadow(0 -1px 0 rgba(255, 215, 0, 0.2));

  /* Respect reduced motion */
  @media (prefers-reduced-motion: reduce) {
    animation: none;
    background-position: 50% center;
  }
`;

// Specular highlight layer - duplicates text with moving highlight, clipped to letters
const SpecularText = styled.span<{ $fontSize: number }>`
  position: absolute;
  top: 0;
  left: 0;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ $fontSize }) => $fontSize}px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  pointer-events: none;

  /* The specular highlight - clipped to text shape */
  background: linear-gradient(
    90deg,
    transparent 0%,
    transparent 35%,
    rgba(255, 255, 255, 0.9) 48%,
    rgba(255, 255, 240, 1) 50%,
    rgba(255, 255, 255, 0.9) 52%,
    transparent 65%,
    transparent 100%
  );
  background-size: 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;

  /* Sweep animation - slow and infrequent */
  animation: ${specularSweep} 12s ease-in-out infinite;
  animation-delay: 3s;

  @media (prefers-reduced-motion: reduce) {
    display: none;
  }
`;

const SigilLetter = styled.span<{ $fontSize: number }>`
  font-family: ${({ theme }) => theme.fonts.displayOrnate};
  font-size: ${({ $fontSize }) => $fontSize * 1.12}px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.02em;
  display: inline;
  vertical-align: baseline;
  position: relative;

  /* Deep crimson gradient */
  background: linear-gradient(
    135deg,
    #4a0a18 0%,
    #8b1538 20%,
    #dc143c 45%,
    #ff4060 55%,
    #dc143c 80%,
    #4a0a18 100%
  );
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;

  /* Crimson glow and depth */
  filter:
    drop-shadow(0 0 3px rgba(220, 20, 60, 0.6))
    drop-shadow(0 0 6px rgba(220, 20, 60, 0.3))
    drop-shadow(0 1px 0 rgba(0, 0, 0, 0.5));
`;

const TooltipWrapper = styled.div`
  position: relative;
  display: inline;
  cursor: help;
  pointer-events: auto;
`;

const Tooltip = styled(motion.div)`
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 8px;
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  font-style: italic;
  color: ${({ theme }) => theme.colors.textDim};
  white-space: nowrap;
  z-index: 100;

  /* Arrow */
  &::before {
    content: '';
    position: absolute;
    top: -4px;
    left: 50%;
    transform: translateX(-50%) rotate(45deg);
    width: 6px;
    height: 6px;
    background: ${({ theme }) => theme.colors.bgVoid};
    border-left: 1px solid ${({ theme }) => theme.colors.borderMid};
    border-top: 1px solid ${({ theme }) => theme.colors.borderMid};
  }
`;

// =============================================================================
// Component
// =============================================================================

export function IncantationPlaceholder({
  value,
  isFocused = false,
  fontSize = 14,
  padding = '12px 14px',
  focusBehavior = 'fade',
  className,
  onClick,
}: IncantationPlaceholderProps) {
  const [currentIndex, setCurrentIndex] = useState(getCurrentIncantationIndex);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Check reduced motion preference
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Set up hourly rotation
  useEffect(() => {
    const scheduleNextUpdate = () => {
      const msUntilNextHour = getMsUntilNextHour();

      // Clear any existing timer
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      // Schedule the next update
      timerRef.current = setTimeout(() => {
        if (!prefersReducedMotion) {
          setIsTransitioning(true);
          // Wait for fade out, then update
          setTimeout(() => {
            setCurrentIndex(getCurrentIncantationIndex());
            setIsTransitioning(false);
          }, 250);
        } else {
          // Instant swap for reduced motion
          setCurrentIndex(getCurrentIncantationIndex());
        }

        // Schedule the next hour's update
        scheduleNextUpdate();
      }, msUntilNextHour);
    };

    scheduleNextUpdate();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [prefersReducedMotion]);

  const currentIncantation = INCANTATIONS[currentIndex];

  // Split the text into parts: before sigil, sigil, after sigil
  const renderIncantation = useMemo(() => {
    const { text, sigilIndex } = currentIncantation;
    const before = text.slice(0, sigilIndex);
    const sigil = text[sigilIndex];
    const after = text.slice(sigilIndex + 1);

    return { before, sigil, after };
  }, [currentIncantation]);

  // Determine visibility
  const isVisible = value.length === 0;
  const shouldShow = isVisible && !(isFocused && focusBehavior === 'hide');

  const handleMouseEnter = useCallback(() => {
    setShowTooltip(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setShowTooltip(false);
  }, []);

  return (
    <AnimatePresence mode="wait">
      {shouldShow && (
        <PlaceholderContainer
          key={currentIndex}
          $fontSize={fontSize}
          $padding={padding}
          $isFocused={isFocused}
          $focusBehavior={focusBehavior}
          className={className}
          onClick={onClick}
          initial={{ opacity: 0 }}
          animate={{ opacity: isTransitioning ? 0 : (isFocused && focusBehavior === 'fade' ? 0.4 : 1) }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
        >
          <TooltipWrapper
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            <InscriptionWrapper>
              {/* Base gold text */}
              <InscriptionText $fontSize={fontSize}>
                {renderIncantation.before}
                <SigilLetter $fontSize={fontSize}>
                  {renderIncantation.sigil}
                </SigilLetter>
                {renderIncantation.after}
              </InscriptionText>

              {/* Specular highlight - text-clipped sweep */}
              <SpecularText $fontSize={fontSize} aria-hidden="true">
                {currentIncantation.text}
              </SpecularText>
            </InscriptionWrapper>

            <AnimatePresence>
              {showTooltip && (
                <Tooltip
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                >
                  {currentIncantation.translation}
                </Tooltip>
              )}
            </AnimatePresence>
          </TooltipWrapper>
        </PlaceholderContainer>
      )}
    </AnimatePresence>
  );
}

// =============================================================================
// Composite Search Input Component
// =============================================================================

const SearchContainer = styled.div`
  position: relative;
  width: 100%;
`;

const SearchInput = styled.input<{ $hasValue: boolean }>`
  width: 100%;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  transition: all 0.2s ease;

  &::placeholder {
    /* Hide native placeholder - we use overlay instead */
    color: transparent;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
    box-shadow: 0 0 0 1px ${({ theme }) => theme.colors.goldGlow};
  }
`;

export interface IncantationSearchInputProps {
  /** Input value */
  value: string;
  /** Change handler */
  onChange: (value: string) => void;
  /** Submit handler */
  onSubmit?: (value: string) => void;
  /** Aria label for accessibility */
  ariaLabel?: string;
  /** Custom class name */
  className?: string;
  /** Focus behavior */
  focusBehavior?: 'fade' | 'hide';
}

/**
 * Complete search input with incantation placeholder overlay.
 * Use this component directly in your app for the full experience.
 */
export function IncantationSearchInput({
  value,
  onChange,
  onSubmit,
  ariaLabel = 'Search markets, listings, realms',
  className,
  focusBehavior = 'fade',
}: IncantationSearchInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.value);
    },
    [onChange]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && onSubmit) {
        onSubmit(value);
      }
    },
    [onSubmit, value]
  );

  const handlePlaceholderClick = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <SearchContainer className={className}>
      <SearchInput
        ref={inputRef}
        type="text"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        aria-label={ariaLabel}
        $hasValue={value.length > 0}
      />
      <IncantationPlaceholder
        value={value}
        isFocused={isFocused}
        focusBehavior={focusBehavior}
        onClick={handlePlaceholderClick}
      />
    </SearchContainer>
  );
}

export default IncantationPlaceholder;
