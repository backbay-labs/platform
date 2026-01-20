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
        trust: (context) => ['\\htmlClass', '\\textcolor'].includes(context.command),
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
