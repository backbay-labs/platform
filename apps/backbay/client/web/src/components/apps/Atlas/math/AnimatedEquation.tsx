'use client';

/**
 * AnimatedEquation - Term-by-term equation reveal animation
 *
 * 3Blue1Brown-style animated equation building.
 */

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import styled from 'styled-components';
import { Equation } from './Equation';

interface EquationTerm {
  latex: string;
  label?: string;
  description?: string;
  duration?: number;
}

interface AnimatedEquationProps {
  /** Terms to reveal in sequence */
  terms: EquationTerm[];
  /** Auto-play animation */
  autoPlay?: boolean;
  /** Delay between terms (ms) */
  termDelay?: number;
  /** Size variant */
  size?: 'small' | 'medium' | 'large';
  /** Called when animation completes */
  onComplete?: () => void;
  /** Called when term changes */
  onTermChange?: (index: number, term: EquationTerm) => void;
}

const Container = styled.div`
  position: relative;
`;

const TermContainer = styled(motion.div)`
  display: inline-block;
`;

const ProgressBar = styled.div`
  display: flex;
  gap: 4px;
  margin-top: 12px;
  justify-content: center;
`;

const ProgressDot = styled.button<{ $active: boolean; $completed: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid ${({ $active }) => $active ? 'var(--gold, #d4a84b)' : 'var(--border-subtle, #333)'};
  background: ${({ $completed, $active }) =>
    $active ? 'var(--gold, #d4a84b)' :
    $completed ? 'var(--text-muted, #555)' : 'transparent'};
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--gold, #d4a84b);
  }
`;

const Controls = styled.div`
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-top: 16px;
`;

const ControlButton = styled.button`
  background: var(--bg-raised, #1a1a1a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  padding: 6px 12px;
  color: var(--text-base, #ccc);
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--gold, #d4a84b);
    color: var(--gold, #d4a84b);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const TermLabel = styled(motion.div)`
  text-align: center;
  margin-top: 8px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted, #888);
  min-height: 20px;
`;

export function AnimatedEquation({
  terms,
  autoPlay = false,
  termDelay = 1500,
  size = 'medium',
  onComplete,
  onTermChange,
}: AnimatedEquationProps) {
  const [currentTerm, setCurrentTerm] = useState(0);
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [revealedTerms, setRevealedTerms] = useState<number[]>([0]);

  const goToTerm = useCallback((index: number) => {
    setCurrentTerm(index);
    setRevealedTerms(prev => {
      if (prev.includes(index)) return prev;
      return [...prev, index].sort((a, b) => a - b);
    });
    onTermChange?.(index, terms[index]);
  }, [terms, onTermChange]);

  // Auto-advance
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setTimeout(() => {
      if (currentTerm < terms.length - 1) {
        goToTerm(currentTerm + 1);
      } else {
        setIsPlaying(false);
        onComplete?.();
      }
    }, terms[currentTerm]?.duration ?? termDelay);

    return () => clearTimeout(timer);
  }, [isPlaying, currentTerm, terms, termDelay, onComplete, goToTerm]);

  const handlePlayPause = useCallback(() => {
    if (currentTerm >= terms.length - 1 && !isPlaying) {
      // Reset and play
      setCurrentTerm(0);
      setRevealedTerms([0]);
      setIsPlaying(true);
    } else {
      setIsPlaying(p => !p);
    }
  }, [currentTerm, terms.length, isPlaying]);

  const handlePrev = useCallback(() => {
    if (currentTerm > 0) {
      goToTerm(currentTerm - 1);
    }
  }, [currentTerm, goToTerm]);

  const handleNext = useCallback(() => {
    if (currentTerm < terms.length - 1) {
      goToTerm(currentTerm + 1);
    }
  }, [currentTerm, terms.length, goToTerm]);

  // Build cumulative equation
  const visibleLatex = terms
    .slice(0, currentTerm + 1)
    .map(t => t.latex)
    .join(' ');

  const currentLabel = terms[currentTerm]?.label || terms[currentTerm]?.description;

  return (
    <Container>
      <AnimatePresence mode="wait">
        <TermContainer
          key={currentTerm}
          initial={{ opacity: 0, y: 10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        >
          <Equation
            latex={visibleLatex}
            displayMode
            size={size}
          />
        </TermContainer>
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <TermLabel
          key={`label-${currentTerm}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.2 }}
        >
          {currentLabel}
        </TermLabel>
      </AnimatePresence>

      <ProgressBar>
        {terms.map((_, idx) => (
          <ProgressDot
            key={idx}
            $active={idx === currentTerm}
            $completed={revealedTerms.includes(idx)}
            onClick={() => goToTerm(idx)}
            aria-label={`Go to term ${idx + 1}`}
          />
        ))}
      </ProgressBar>

      <Controls>
        <ControlButton onClick={handlePrev} disabled={currentTerm === 0}>
          Prev
        </ControlButton>
        <ControlButton onClick={handlePlayPause}>
          {isPlaying ? 'Pause' : currentTerm >= terms.length - 1 ? 'Replay' : 'Play'}
        </ControlButton>
        <ControlButton onClick={handleNext} disabled={currentTerm >= terms.length - 1}>
          Next
        </ControlButton>
      </Controls>
    </Container>
  );
}

export default AnimatedEquation;
