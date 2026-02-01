# Atlas Phase 3 Workstream C: Equations & 2D Visualizations

**Date:** 2026-01-20
**Status:** Ready for Execution
**Dependencies:** Workstream A (KaTeX dependency)

---

## Objective

Implement KaTeX equation rendering with animations, and 2D distribution plots.

---

## Tasks

### Task 1: Create Equation Component

Create `/src/components/apps/Atlas/math/Equation.tsx`:

```typescript
'use client';

/**
 * Equation - KaTeX LaTeX equation renderer
 *
 * Renders mathematical equations with optional variable highlighting
 * and smooth number interpolation.
 */

import { useMemo, useCallback, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import styled from 'styled-components';

interface EquationProps {
  /** LaTeX string to render */
  latex: string;
  /** Display mode (block) vs inline */
  displayMode?: boolean;
  /** Variables to highlight on hover */
  highlightVars?: Record<string, { color: string; description: string }>;
  /** Dynamic values to interpolate */
  values?: Record<string, number>;
  /** Size variant */
  size?: 'small' | 'medium' | 'large';
  /** Click handler for terms */
  onTermClick?: (term: string) => void;
}

const EquationContainer = styled.div<{ $size: string; $displayMode: boolean }>`
  font-size: ${({ $size }) =>
    $size === 'small' ? '14px' : $size === 'large' ? '24px' : '18px'};
  color: var(--text-bright, #fff);
  text-align: ${({ $displayMode }) => $displayMode ? 'center' : 'inherit'};
  padding: ${({ $displayMode }) => $displayMode ? '16px 0' : '0'};

  .katex {
    font-family: 'KaTeX_Main', serif;
  }

  .katex-display {
    margin: 0;
  }

  /* Variable highlighting */
  .eq-var {
    cursor: pointer;
    transition: color 0.2s, text-shadow 0.2s;

    &:hover {
      text-shadow: 0 0 8px currentColor;
    }
  }

  .eq-var-tooltip {
    position: absolute;
    background: var(--bg-raised, #1a1a1a);
    border: 1px solid var(--border-subtle, #333);
    border-radius: 4px;
    padding: 4px 8px;
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--text-muted, #888);
    white-space: nowrap;
    pointer-events: none;
    z-index: 100;
  }
`;

const Tooltip = styled.div<{ $x: number; $y: number }>`
  position: fixed;
  left: ${({ $x }) => $x}px;
  top: ${({ $y }) => $y}px;
  transform: translateX(-50%) translateY(-100%);
  background: var(--bg-raised, #1a1a1a);
  border: 1px solid var(--gold, #d4a84b);
  border-radius: 4px;
  padding: 6px 10px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-base, #ccc);
  white-space: nowrap;
  pointer-events: none;
  z-index: 1000;
  margin-top: -8px;
`;

export function Equation({
  latex,
  displayMode = false,
  highlightVars = {},
  values = {},
  size = 'medium',
  onTermClick,
}: EquationProps) {
  const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number } | null>(null);

  // Process LaTeX with value substitution
  const processedLatex = useMemo(() => {
    let result = latex;

    // Replace value placeholders like {{var}}
    for (const [key, value] of Object.entries(values)) {
      const formatted = typeof value === 'number'
        ? (Number.isInteger(value) ? value.toString() : value.toFixed(2))
        : String(value);
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), formatted);
    }

    // Wrap highlighted variables
    for (const [varName, config] of Object.entries(highlightVars)) {
      // Match the variable in LaTeX (handle subscripts, etc.)
      const pattern = new RegExp(`(${varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'g');
      result = result.replace(pattern, `\\htmlClass{eq-var eq-var-${varName}}{\\textcolor{${config.color}}{$1}}`);
    }

    return result;
  }, [latex, values, highlightVars]);

  // Render KaTeX
  const html = useMemo(() => {
    try {
      return katex.renderToString(processedLatex, {
        displayMode,
        throwOnError: false,
        trust: true,
        strict: false,
      });
    } catch (e) {
      console.error('KaTeX error:', e);
      return `<span style="color: #e74c3c;">Error rendering equation</span>`;
    }
  }, [processedLatex, displayMode]);

  const handleMouseOver = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const varClass = Array.from(target.classList).find(c => c.startsWith('eq-var-'));

    if (varClass) {
      const varName = varClass.replace('eq-var-', '');
      const config = highlightVars[varName];

      if (config) {
        const rect = target.getBoundingClientRect();
        setTooltip({
          text: config.description,
          x: rect.left + rect.width / 2,
          y: rect.top,
        });
      }
    }
  }, [highlightVars]);

  const handleMouseOut = useCallback(() => {
    setTooltip(null);
  }, []);

  const handleClick = useCallback((e: React.MouseEvent) => {
    if (!onTermClick) return;

    const target = e.target as HTMLElement;
    const varClass = Array.from(target.classList).find(c => c.startsWith('eq-var-'));

    if (varClass) {
      const varName = varClass.replace('eq-var-', '');
      onTermClick(varName);
    }
  }, [onTermClick]);

  return (
    <>
      <EquationContainer
        $size={size}
        $displayMode={displayMode}
        dangerouslySetInnerHTML={{ __html: html }}
        onMouseOver={handleMouseOver}
        onMouseOut={handleMouseOut}
        onClick={handleClick}
      />
      {tooltip && (
        <Tooltip $x={tooltip.x} $y={tooltip.y}>
          {tooltip.text}
        </Tooltip>
      )}
    </>
  );
}

export default Equation;
```

### Task 2: Create AnimatedEquation Component

Create `/src/components/apps/Atlas/math/AnimatedEquation.tsx`:

```typescript
'use client';

/**
 * AnimatedEquation - Term-by-term equation reveal animation
 *
 * 3Blue1Brown-style animated equation building.
 */

import { useState, useEffect, useCallback } from 'react';
import { useSpring, animated, config } from '@react-spring/web';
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

const TermContainer = styled(animated.div)`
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

const TermLabel = styled(animated.div)`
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

  // Animation spring for current term
  const termSpring = useSpring({
    opacity: 1,
    transform: 'translateY(0px) scale(1)',
    from: { opacity: 0, transform: 'translateY(10px) scale(0.95)' },
    config: config.gentle,
    reset: true,
    key: currentTerm,
  });

  const labelSpring = useSpring({
    opacity: 1,
    from: { opacity: 0 },
    delay: 300,
    config: config.gentle,
    reset: true,
    key: currentTerm,
  });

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
  }, [isPlaying, currentTerm, terms, termDelay, onComplete]);

  const goToTerm = useCallback((index: number) => {
    setCurrentTerm(index);
    setRevealedTerms(prev => {
      if (prev.includes(index)) return prev;
      return [...prev, index].sort((a, b) => a - b);
    });
    onTermChange?.(index, terms[index]);
  }, [terms, onTermChange]);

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
      <TermContainer style={termSpring}>
        <Equation
          latex={visibleLatex}
          displayMode
          size={size}
        />
      </TermContainer>

      <TermLabel style={labelSpring}>
        {currentLabel}
      </TermLabel>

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
          ← Prev
        </ControlButton>
        <ControlButton onClick={handlePlayPause}>
          {isPlaying ? '⏸ Pause' : currentTerm >= terms.length - 1 ? '↻ Replay' : '▶ Play'}
        </ControlButton>
        <ControlButton onClick={handleNext} disabled={currentTerm >= terms.length - 1}>
          Next →
        </ControlButton>
      </Controls>
    </Container>
  );
}

export default AnimatedEquation;
```

### Task 3: Create DistributionPlot Component

Create `/src/components/apps/Atlas/math/DistributionPlot.tsx`:

```typescript
'use client';

/**
 * DistributionPlot - 2D/3D probability distribution visualization
 *
 * Shows bell curves, histograms, CDFs with smooth parameter morphing.
 */

import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import styled from 'styled-components';

interface DistributionPlotProps {
  /** Distribution type */
  type: 'normal' | 'lognormal' | 'histogram';
  /** Mean */
  mean: number;
  /** Standard deviation */
  stdDev: number;
  /** Raw data for histogram */
  data?: number[];
  /** Number of bins for histogram */
  bins?: number;
  /** Show CDF overlay */
  showCDF?: boolean;
  /** Color for distribution */
  color?: string;
  /** Fill under curve */
  filled?: boolean;
}

// Normal PDF
function normalPDF(x: number, mean: number, stdDev: number): number {
  const coefficient = 1 / (stdDev * Math.sqrt(2 * Math.PI));
  const exponent = -Math.pow(x - mean, 2) / (2 * Math.pow(stdDev, 2));
  return coefficient * Math.exp(exponent);
}

// Normal CDF approximation
function normalCDF(x: number, mean: number, stdDev: number): number {
  const z = (x - mean) / stdDev;
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = z < 0 ? -1 : 1;
  const absZ = Math.abs(z) / Math.sqrt(2);
  const t = 1.0 / (1.0 + p * absZ);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absZ * absZ);
  return 0.5 * (1.0 + sign * y);
}

// Log-normal PDF
function lognormalPDF(x: number, mean: number, stdDev: number): number {
  if (x <= 0) return 0;
  const mu = Math.log(mean * mean / Math.sqrt(stdDev * stdDev + mean * mean));
  const sigma = Math.sqrt(Math.log(1 + (stdDev * stdDev) / (mean * mean)));
  const coefficient = 1 / (x * sigma * Math.sqrt(2 * Math.PI));
  const exponent = -Math.pow(Math.log(x) - mu, 2) / (2 * sigma * sigma);
  return coefficient * Math.exp(exponent);
}

export function DistributionPlot({
  type,
  mean,
  stdDev,
  data = [],
  bins = 30,
  showCDF = false,
  color = '#3498db',
  filled = true,
}: DistributionPlotProps) {
  const { pdfPoints, cdfPoints, fillPoints, histogramBars } = useMemo(() => {
    const pdfPoints: THREE.Vector3[] = [];
    const cdfPoints: THREE.Vector3[] = [];
    const fillPoints: THREE.Vector3[] = [];
    const histogramBars: { x: number; height: number; width: number }[] = [];

    if (type === 'histogram' && data.length > 0) {
      // Histogram from data
      const min = Math.min(...data);
      const max = Math.max(...data);
      const range = max - min || 1;
      const binWidth = range / bins;
      const counts = new Array(bins).fill(0);

      data.forEach(v => {
        const binIdx = Math.min(bins - 1, Math.floor((v - min) / binWidth));
        counts[binIdx]++;
      });

      const maxCount = Math.max(...counts);

      counts.forEach((count, idx) => {
        const x = min + (idx + 0.5) * binWidth;
        const height = count / maxCount;
        histogramBars.push({
          x: ((x - mean) / (stdDev * 4)) * 4, // Normalize to -2 to 2 range
          height: height * 2,
          width: (binWidth / (stdDev * 4)) * 4,
        });
      });
    } else {
      // Analytical distribution
      const numPoints = 100;
      const xMin = mean - 4 * stdDev;
      const xMax = mean + 4 * stdDev;
      const xRange = xMax - xMin;

      const pdfFn = type === 'lognormal' ? lognormalPDF : normalPDF;

      // Find max PDF for scaling
      let maxPdf = 0;
      for (let i = 0; i <= numPoints; i++) {
        const x = xMin + (i / numPoints) * xRange;
        maxPdf = Math.max(maxPdf, pdfFn(x, mean, stdDev));
      }

      // Generate points
      for (let i = 0; i <= numPoints; i++) {
        const t = i / numPoints;
        const x = xMin + t * xRange;
        const normalizedX = (t - 0.5) * 4; // -2 to 2

        // PDF
        const pdfValue = pdfFn(x, mean, stdDev);
        const normalizedPdf = (pdfValue / maxPdf) * 2; // 0 to 2
        pdfPoints.push(new THREE.Vector3(normalizedX, normalizedPdf, 0));

        // CDF
        if (showCDF && type === 'normal') {
          const cdfValue = normalCDF(x, mean, stdDev);
          cdfPoints.push(new THREE.Vector3(normalizedX, cdfValue * 2 - 1, 0.1));
        }
      }

      // Fill points (for area under curve)
      if (filled) {
        fillPoints.push(new THREE.Vector3(-2, 0, 0));
        pdfPoints.forEach(p => fillPoints.push(p.clone()));
        fillPoints.push(new THREE.Vector3(2, 0, 0));
      }
    }

    return { pdfPoints, cdfPoints, fillPoints, histogramBars };
  }, [type, mean, stdDev, data, bins, showCDF, filled]);

  return (
    <group>
      {/* Histogram bars */}
      {histogramBars.map((bar, idx) => (
        <mesh key={idx} position={[bar.x, bar.height / 2, 0]}>
          <boxGeometry args={[bar.width * 0.9, bar.height, 0.1]} />
          <meshStandardMaterial color={color} opacity={0.7} transparent />
        </mesh>
      ))}

      {/* PDF curve */}
      {pdfPoints.length > 1 && (
        <Line
          points={pdfPoints}
          color={color}
          lineWidth={2}
        />
      )}

      {/* CDF curve */}
      {cdfPoints.length > 1 && (
        <Line
          points={cdfPoints}
          color="#9b59b6"
          lineWidth={1.5}
          dashed
          dashScale={0.5}
        />
      )}

      {/* Fill under curve */}
      {filled && fillPoints.length > 2 && (
        <mesh>
          <shapeGeometry args={[new THREE.Shape(fillPoints.map(p => new THREE.Vector2(p.x, p.y)))]} />
          <meshBasicMaterial color={color} opacity={0.2} transparent side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Grid and axes */}
      <gridHelper args={[4, 8, '#333', '#222']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.05]} />

      {/* X-axis */}
      <Line
        points={[new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0)]}
        color="#555"
        lineWidth={1}
      />

      {/* Y-axis */}
      <Line
        points={[new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.5, 0)]}
        color="#555"
        lineWidth={1}
      />

      {/* Mean indicator */}
      <mesh position={[0, -0.1, 0]}>
        <coneGeometry args={[0.05, 0.1, 3]} />
        <meshBasicMaterial color="#d4a84b" />
      </mesh>
    </group>
  );
}

export default DistributionPlot;
```

### Task 4: Update Math Index

Update `/src/components/apps/Atlas/math/index.ts`:

```typescript
export { MathScene, default as MathSceneDefault } from './MathScene';
export { VolatilitySurface } from './VolatilitySurface';
export { MonteCarloViz } from './MonteCarloViz';
export { GreeksSurface } from './GreeksSurface';
export { Equation } from './Equation';
export { AnimatedEquation } from './AnimatedEquation';
export { DistributionPlot } from './DistributionPlot';
export * from './utils';
export * from './types';
```

### Task 5: Verify TypeScript Compilation

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(math/|Error)" | head -30
```

---

## Definition of Done

- [ ] Equation component renders KaTeX with variable highlighting
- [ ] AnimatedEquation reveals terms with 3Blue1Brown-style animation
- [ ] DistributionPlot shows normal, lognormal, and histogram distributions
- [ ] Number interpolation works smoothly
- [ ] Play/pause/step controls functional
- [ ] TypeScript compiles without errors

---

## Files to Create

1. `/src/components/apps/Atlas/math/Equation.tsx`
2. `/src/components/apps/Atlas/math/AnimatedEquation.tsx`
3. `/src/components/apps/Atlas/math/DistributionPlot.tsx`
