'use client';

/**
 * ParameterSlider - Interactive parameter control
 *
 * Styled slider for real-time parameter manipulation.
 * Shows current value, range indicators, and optional unit.
 */

import { useCallback, useRef } from 'react';
import styled from 'styled-components';

interface ParameterSliderProps {
  /** Unique identifier */
  id: string;
  /** Display label */
  label: string;
  /** Current value */
  value: number;
  /** Minimum value */
  min: number;
  /** Maximum value */
  max: number;
  /** Step increment */
  step?: number;
  /** Unit suffix (e.g., '%', 'days') */
  unit?: string;
  /** Custom value formatter */
  format?: (value: number) => string;
  /** Change handler */
  onChange: (id: string, value: number) => void;
  /** Compact mode */
  compact?: boolean;
}

const Container = styled.div<{ $compact: boolean }>`
  display: flex;
  flex-direction: ${({ $compact }) => $compact ? 'row' : 'column'};
  align-items: ${({ $compact }) => $compact ? 'center' : 'stretch'};
  gap: ${({ $compact }) => $compact ? '12px' : '6px'};
  padding: ${({ $compact }) => $compact ? '4px 0' : '8px 0'};
`;

const LabelRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const Label = styled.label`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted, #888);
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const Value = styled.span`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--gold, #d4a84b);
  min-width: 60px;
  text-align: right;
`;

const SliderContainer = styled.div`
  position: relative;
  flex: 1;
  min-width: 100px;
`;

const SliderTrack = styled.div`
  position: relative;
  height: 4px;
  background: var(--bg-raised, #1a1a1a);
  border-radius: 2px;
  overflow: hidden;
`;

const SliderFill = styled.div<{ $percent: number }>`
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  width: ${({ $percent }) => $percent}%;
  background: linear-gradient(90deg, var(--gold-dim, #a67c35), var(--gold, #d4a84b));
  border-radius: 2px;
  transition: width 0.1s ease-out;
`;

const SliderInput = styled.input`
  position: absolute;
  top: 50%;
  left: 0;
  transform: translateY(-50%);
  width: 100%;
  height: 20px;
  margin: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  -webkit-appearance: none;

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--gold, #d4a84b);
    border: 2px solid var(--bg-void, #010100);
    cursor: grab;
    transition: transform 0.15s, box-shadow 0.15s;

    &:hover {
      transform: scale(1.15);
      box-shadow: 0 0 8px var(--gold, #d4a84b);
    }

    &:active {
      cursor: grabbing;
      transform: scale(1.1);
    }
  }

  &::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--gold, #d4a84b);
    border: 2px solid var(--bg-void, #010100);
    cursor: grab;
  }

  &:focus {
    outline: none;
  }
`;

const RangeLabels = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
`;

const RangeLabel = styled.span`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-dim, #555);
`;

export function ParameterSlider({
  id,
  label,
  value,
  min,
  max,
  step = 0.01,
  unit = '',
  format,
  onChange,
  compact = false,
}: ParameterSliderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const percent = ((value - min) / (max - min)) * 100;

  const formattedValue = format
    ? format(value)
    : `${value.toFixed(step < 1 ? 2 : 0)}${unit}`;

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(id, parseFloat(e.target.value));
  }, [id, onChange]);

  return (
    <Container $compact={compact}>
      {compact ? (
        <>
          <Label htmlFor={id}>{label}</Label>
          <SliderContainer>
            <SliderTrack>
              <SliderFill $percent={percent} />
            </SliderTrack>
            <SliderInput
              ref={inputRef}
              type="range"
              id={id}
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={handleChange}
              aria-valuemin={min}
              aria-valuemax={max}
              aria-valuenow={value}
              aria-valuetext={formattedValue}
              aria-label={label}
            />
          </SliderContainer>
          <Value>{formattedValue}</Value>
        </>
      ) : (
        <>
          <LabelRow>
            <Label htmlFor={id}>{label}</Label>
            <Value>{formattedValue}</Value>
          </LabelRow>
          <SliderContainer>
            <SliderTrack>
              <SliderFill $percent={percent} />
            </SliderTrack>
            <SliderInput
              ref={inputRef}
              type="range"
              id={id}
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={handleChange}
              aria-valuemin={min}
              aria-valuemax={max}
              aria-valuenow={value}
              aria-valuetext={formattedValue}
              aria-label={label}
            />
          </SliderContainer>
          <RangeLabels>
            <RangeLabel>{min}{unit}</RangeLabel>
            <RangeLabel>{max}{unit}</RangeLabel>
          </RangeLabels>
        </>
      )}
    </Container>
  );
}

export default ParameterSlider;
