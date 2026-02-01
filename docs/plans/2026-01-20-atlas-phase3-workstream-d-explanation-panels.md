# Atlas Phase 3 Workstream D: Explanation Panels & Interactive Controls

**Date:** 2026-01-20
**Status:** Ready for Execution
**Dependencies:** Workstreams A, B, C (math components)

---

## Objective

Build the ExplanationPanel with step navigation and interactive parameter sliders.

---

## Tasks

### Task 1: Create ParameterSlider Component

Create `/src/components/apps/Atlas/math/ParameterSlider.tsx`:

```typescript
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
```

### Task 2: Create ExplanationPanel Component

Create `/src/components/apps/Atlas/panels/ExplanationPanel.tsx`:

```typescript
'use client';

/**
 * ExplanationPanel - Interactive mathematical explanation
 *
 * 3Blue1Brown-style animated explanation with:
 * - Step-by-step navigation
 * - Animated equations
 * - Interactive visualizations
 * - Parameter sliders
 */

import { useState, useCallback, useMemo } from 'react';
import styled from 'styled-components';
import { MathScene } from '../math/MathScene';
import { AnimatedEquation } from '../math/AnimatedEquation';
import { ParameterSlider } from '../math/ParameterSlider';
import { DistributionPlot } from '../math/DistributionPlot';
import { MonteCarloViz } from '../math/MonteCarloViz';
import { generateMonteCarloPaths } from '../math/utils';

interface ExplanationStep {
  id: string;
  title: string;
  content: string;
  equations?: Array<{ latex: string; label?: string }>;
  visualization?: 'distribution' | 'montecarlo' | 'paths' | 'none';
  parameters?: Array<{
    id: string;
    label: string;
    default: number;
    min: number;
    max: number;
    step?: number;
    unit?: string;
  }>;
}

interface ExplanationPanelProps {
  /** Panel title */
  title: string;
  /** Pack attribution */
  pack?: { glyph: string; name: string };
  /** Explanation steps */
  steps: ExplanationStep[];
  /** Initial parameter values */
  initialParams?: Record<string, number>;
  /** Called when explanation completes */
  onComplete?: () => void;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-surface, #141414);
  color: var(--text-base, #ccc);
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-subtle, #333);
`;

const Title = styled.h3`
  margin: 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 14px;
  font-weight: 500;
  color: var(--text-bright, #fff);
  display: flex;
  align-items: center;
  gap: 8px;
`;

const PackBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--gold, #d4a84b);
  background: rgba(212, 168, 75, 0.1);
  padding: 2px 8px;
  border-radius: 4px;
`;

const StepIndicator = styled.div`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted, #888);
`;

const Content = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const StepTitle = styled.h4`
  margin: 0 0 8px 0;
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 500;
  color: var(--gold, #d4a84b);
`;

const StepContent = styled.p`
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-base, #ccc);
`;

const VisualizationContainer = styled.div`
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  overflow: hidden;
`;

const ParametersSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--bg-base, #0a0a0a);
  border-radius: 4px;
`;

const ParametersTitle = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted, #888);
  margin-bottom: 4px;
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-top: 1px solid var(--border-subtle, #333);
`;

const NavButtons = styled.div`
  display: flex;
  gap: 8px;
`;

const NavButton = styled.button<{ $primary?: boolean }>`
  background: ${({ $primary }) => $primary ? 'var(--gold, #d4a84b)' : 'var(--bg-raised, #1a1a1a)'};
  border: 1px solid ${({ $primary }) => $primary ? 'var(--gold, #d4a84b)' : 'var(--border-subtle, #333)'};
  border-radius: 4px;
  padding: 8px 16px;
  color: ${({ $primary }) => $primary ? 'var(--bg-void, #010100)' : 'var(--text-base, #ccc)'};
  font-family: var(--font-mono);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    border-color: var(--gold, #d4a84b);
    color: ${({ $primary }) => $primary ? 'var(--bg-void, #010100)' : 'var(--gold, #d4a84b)'};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const ProgressDots = styled.div`
  display: flex;
  gap: 6px;
`;

const ProgressDot = styled.button<{ $active: boolean; $completed: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid ${({ $active }) => $active ? 'var(--gold, #d4a84b)' : 'var(--border-subtle, #333)'};
  background: ${({ $completed, $active }) =>
    $active ? 'var(--gold, #d4a84b)' :
    $completed ? 'var(--text-dim, #555)' : 'transparent'};
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--gold, #d4a84b);
  }
`;

// Default Black-Scholes explanation steps
const DEFAULT_BS_STEPS: ExplanationStep[] = [
  {
    id: 'intro',
    title: 'The Problem',
    content: 'How do we price an option when we don\'t know what the stock price will be at expiration? The key insight: we can replicate the option payoff with a portfolio of stock and bonds.',
    equations: [{ latex: 'C = ?', label: 'Option price' }],
    visualization: 'none',
  },
  {
    id: 'gbm',
    title: 'Stock Price Dynamics',
    content: 'We assume the stock follows geometric Brownian motion. The drift μ determines the expected return, while σ controls randomness.',
    equations: [
      { latex: 'dS = \\mu S \\, dt + \\sigma S \\, dW', label: 'Geometric Brownian Motion' },
    ],
    visualization: 'montecarlo',
    parameters: [
      { id: 'mu', label: 'Drift (μ)', default: 0.05, min: -0.2, max: 0.3, step: 0.01 },
      { id: 'sigma', label: 'Volatility (σ)', default: 0.3, min: 0.1, max: 0.8, step: 0.01 },
    ],
  },
  {
    id: 'distribution',
    title: 'Terminal Distribution',
    content: 'At expiration, the stock price follows a log-normal distribution. Higher volatility means wider spread of possible outcomes.',
    equations: [
      { latex: 'S_T \\sim \\text{LogNormal}(\\mu T, \\sigma^2 T)', label: 'Log-normal distribution' },
    ],
    visualization: 'distribution',
    parameters: [
      { id: 'sigma', label: 'Volatility (σ)', default: 0.3, min: 0.1, max: 0.8, step: 0.01 },
      { id: 'T', label: 'Time (years)', default: 0.25, min: 0.01, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'formula',
    title: 'The Black-Scholes Formula',
    content: 'The price of a call option can be expressed in closed form. N(d) is the standard normal CDF.',
    equations: [
      { latex: 'C = S_0 N(d_1) - K e^{-rT} N(d_2)', label: 'Call price' },
      { latex: 'd_1 = \\frac{\\ln(S_0/K) + (r + \\sigma^2/2)T}{\\sigma\\sqrt{T}}', label: 'd₁' },
      { latex: 'd_2 = d_1 - \\sigma\\sqrt{T}', label: 'd₂' },
    ],
    visualization: 'none',
  },
];

export function ExplanationPanel({
  title,
  pack,
  steps = DEFAULT_BS_STEPS,
  initialParams = {},
  onComplete,
}: ExplanationPanelProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([0]);
  const [params, setParams] = useState<Record<string, number>>(() => {
    const defaults: Record<string, number> = {};
    steps.forEach(step => {
      step.parameters?.forEach(p => {
        defaults[p.id] = initialParams[p.id] ?? p.default;
      });
    });
    return defaults;
  });

  const step = steps[currentStep];

  const handleParamChange = useCallback((id: string, value: number) => {
    setParams(prev => ({ ...prev, [id]: value }));
  }, []);

  const goToStep = useCallback((index: number) => {
    setCurrentStep(index);
    setCompletedSteps(prev => {
      if (prev.includes(index)) return prev;
      return [...prev, index].sort((a, b) => a - b);
    });
  }, []);

  const handleNext = useCallback(() => {
    if (currentStep < steps.length - 1) {
      goToStep(currentStep + 1);
    } else {
      onComplete?.();
    }
  }, [currentStep, steps.length, goToStep, onComplete]);

  const handlePrev = useCallback(() => {
    if (currentStep > 0) {
      goToStep(currentStep - 1);
    }
  }, [currentStep, goToStep]);

  // Generate Monte Carlo paths based on params
  const mcPaths = useMemo(() => {
    if (step.visualization !== 'montecarlo') return [];
    const S0 = 100;
    const mu = params.mu ?? 0.05;
    const sigma = params.sigma ?? 0.3;
    const T = params.T ?? 0.25;
    return generateMonteCarloPaths(S0, mu, sigma, T, 50, 100);
  }, [step.visualization, params.mu, params.sigma, params.T]);

  return (
    <Container>
      <Header>
        <Title>
          {title}
          {pack && <PackBadge>{pack.glyph} {pack.name}</PackBadge>}
        </Title>
        <StepIndicator>Step {currentStep + 1}/{steps.length}</StepIndicator>
      </Header>

      <Content>
        <div>
          <StepTitle>{step.title}</StepTitle>
          <StepContent>{step.content}</StepContent>
        </div>

        {step.equations && step.equations.length > 0 && (
          <AnimatedEquation
            terms={step.equations.map(eq => ({
              latex: eq.latex,
              label: eq.label,
            }))}
            autoPlay={false}
            size="medium"
          />
        )}

        {step.visualization === 'montecarlo' && mcPaths.length > 0 && (
          <VisualizationContainer>
            <MathScene height={250} interactive>
              <MonteCarloViz paths={mcPaths} showStats />
            </MathScene>
          </VisualizationContainer>
        )}

        {step.visualization === 'distribution' && (
          <VisualizationContainer>
            <MathScene height={250} interactive={false}>
              <DistributionPlot
                type="lognormal"
                mean={100}
                stdDev={100 * (params.sigma ?? 0.3) * Math.sqrt(params.T ?? 0.25)}
              />
            </MathScene>
          </VisualizationContainer>
        )}

        {step.parameters && step.parameters.length > 0 && (
          <ParametersSection>
            <ParametersTitle>Parameters</ParametersTitle>
            {step.parameters.map(p => (
              <ParameterSlider
                key={p.id}
                id={p.id}
                label={p.label}
                value={params[p.id] ?? p.default}
                min={p.min}
                max={p.max}
                step={p.step}
                unit={p.unit}
                onChange={handleParamChange}
              />
            ))}
          </ParametersSection>
        )}
      </Content>

      <Footer>
        <NavButtons>
          <NavButton onClick={handlePrev} disabled={currentStep === 0}>
            ← Previous
          </NavButton>
          <NavButton $primary onClick={handleNext}>
            {currentStep < steps.length - 1 ? 'Next →' : 'Complete'}
          </NavButton>
        </NavButtons>

        <ProgressDots>
          {steps.map((_, idx) => (
            <ProgressDot
              key={idx}
              $active={idx === currentStep}
              $completed={completedSteps.includes(idx)}
              onClick={() => goToStep(idx)}
              aria-label={`Go to step ${idx + 1}`}
            />
          ))}
        </ProgressDots>
      </Footer>
    </Container>
  );
}

export default ExplanationPanel;
```

### Task 3: Create ScenarioPanel Component

Create `/src/components/apps/Atlas/panels/ScenarioPanel.tsx`:

```typescript
'use client';

/**
 * ScenarioPanel - Before/After comparison with morphing animation
 *
 * Shows how Greeks and prices change under different scenarios.
 */

import { useState, useMemo, useCallback } from 'react';
import { useSpring, animated } from '@react-spring/web';
import styled from 'styled-components';
import { ParameterSlider } from '../math/ParameterSlider';
import { blackScholesCall, delta, gamma, theta, vega } from '../math/utils';

interface ScenarioData {
  spotPrice: number;
  strikePrice: number;
  timeToExpiry: number;
  volatility: number;
  riskFreeRate: number;
}

interface ScenarioPanelProps {
  /** Initial scenario data */
  initial: ScenarioData;
  /** Panel title */
  title?: string;
  /** Symbol being analyzed */
  symbol?: string;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-surface, #141414);
`;

const Header = styled.div`
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-subtle, #333);
`;

const Title = styled.h3`
  margin: 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 14px;
  color: var(--text-bright, #fff);
`;

const Content = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  padding: 16px;
  overflow-y: auto;
`;

const Section = styled.div`
  background: var(--bg-base, #0a0a0a);
  border-radius: 4px;
  padding: 16px;
`;

const SectionTitle = styled.h4`
  margin: 0 0 12px 0;
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted, #888);
`;

const ComparisonGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr auto auto auto;
  gap: 8px 16px;
  align-items: center;
`;

const MetricLabel = styled.div`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted, #888);
`;

const MetricValue = styled.div<{ $highlight?: 'positive' | 'negative' | 'neutral' }>`
  font-family: var(--font-mono);
  font-size: 13px;
  text-align: right;
  color: ${({ $highlight }) =>
    $highlight === 'positive' ? 'var(--positive, #2ecc71)' :
    $highlight === 'negative' ? 'var(--negative, #e74c3c)' :
    'var(--text-bright, #fff)'};
`;

const DeltaValue = styled(animated.div)<{ $positive: boolean }>`
  font-family: var(--font-mono);
  font-size: 11px;
  text-align: right;
  color: ${({ $positive }) => $positive ? 'var(--positive, #2ecc71)' : 'var(--negative, #e74c3c)'};
`;

const Arrow = styled.span`
  color: var(--text-dim, #555);
`;

const ParametersGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
`;

function calculateGreeks(data: ScenarioData) {
  const T = data.timeToExpiry / 365;
  return {
    price: blackScholesCall(data.spotPrice, data.strikePrice, T, data.riskFreeRate, data.volatility),
    delta: delta(data.spotPrice, data.strikePrice, T, data.riskFreeRate, data.volatility),
    gamma: gamma(data.spotPrice, data.strikePrice, T, data.riskFreeRate, data.volatility),
    theta: theta(data.spotPrice, data.strikePrice, T, data.riskFreeRate, data.volatility),
    vega: vega(data.spotPrice, data.strikePrice, T, data.riskFreeRate, data.volatility),
  };
}

export function ScenarioPanel({
  initial,
  title = 'Scenario Analysis',
  symbol = 'AAPL',
}: ScenarioPanelProps) {
  const [scenario, setScenario] = useState<ScenarioData>(initial);

  const beforeGreeks = useMemo(() => calculateGreeks(initial), [initial]);
  const afterGreeks = useMemo(() => calculateGreeks(scenario), [scenario]);

  const handleParamChange = useCallback((id: string, value: number) => {
    setScenario(prev => ({ ...prev, [id]: value }));
  }, []);

  const priceDelta = afterGreeks.price - beforeGreeks.price;
  const deltaDelta = afterGreeks.delta - beforeGreeks.delta;
  const gammaDelta = afterGreeks.gamma - beforeGreeks.gamma;
  const thetaDelta = afterGreeks.theta - beforeGreeks.theta;
  const vegaDelta = afterGreeks.vega - beforeGreeks.vega;

  // Animated number springs
  const priceSpring = useSpring({ value: afterGreeks.price, config: { tension: 120, friction: 14 } });
  const deltaSpring = useSpring({ value: afterGreeks.delta, config: { tension: 120, friction: 14 } });

  return (
    <Container>
      <Header>
        <Title>{title} · {symbol}</Title>
      </Header>

      <Content>
        <Section>
          <SectionTitle>Scenario Parameters</SectionTitle>
          <ParametersGrid>
            <ParameterSlider
              id="spotPrice"
              label="Spot Price"
              value={scenario.spotPrice}
              min={initial.spotPrice * 0.7}
              max={initial.spotPrice * 1.3}
              step={0.5}
              unit=""
              format={v => `$${v.toFixed(2)}`}
              onChange={handleParamChange}
            />
            <ParameterSlider
              id="volatility"
              label="Volatility"
              value={scenario.volatility}
              min={0.1}
              max={1.0}
              step={0.01}
              format={v => `${(v * 100).toFixed(0)}%`}
              onChange={handleParamChange}
            />
            <ParameterSlider
              id="timeToExpiry"
              label="Days to Expiry"
              value={scenario.timeToExpiry}
              min={1}
              max={365}
              step={1}
              unit="d"
              onChange={handleParamChange}
            />
            <ParameterSlider
              id="riskFreeRate"
              label="Risk-Free Rate"
              value={scenario.riskFreeRate}
              min={0}
              max={0.1}
              step={0.001}
              format={v => `${(v * 100).toFixed(1)}%`}
              onChange={handleParamChange}
            />
          </ParametersGrid>
        </Section>

        <Section>
          <SectionTitle>Impact Analysis</SectionTitle>
          <ComparisonGrid>
            <MetricLabel>Option Price</MetricLabel>
            <MetricValue>${beforeGreeks.price.toFixed(2)}</MetricValue>
            <Arrow>→</Arrow>
            <MetricValue $highlight={priceDelta > 0 ? 'positive' : priceDelta < 0 ? 'negative' : 'neutral'}>
              ${afterGreeks.price.toFixed(2)} ({priceDelta >= 0 ? '+' : ''}{priceDelta.toFixed(2)})
            </MetricValue>

            <MetricLabel>Delta (∆)</MetricLabel>
            <MetricValue>{beforeGreeks.delta.toFixed(3)}</MetricValue>
            <Arrow>→</Arrow>
            <MetricValue $highlight={deltaDelta > 0 ? 'positive' : deltaDelta < 0 ? 'negative' : 'neutral'}>
              {afterGreeks.delta.toFixed(3)} ({deltaDelta >= 0 ? '+' : ''}{deltaDelta.toFixed(3)})
            </MetricValue>

            <MetricLabel>Gamma (Γ)</MetricLabel>
            <MetricValue>{beforeGreeks.gamma.toFixed(4)}</MetricValue>
            <Arrow>→</Arrow>
            <MetricValue $highlight={gammaDelta > 0 ? 'positive' : gammaDelta < 0 ? 'negative' : 'neutral'}>
              {afterGreeks.gamma.toFixed(4)}
            </MetricValue>

            <MetricLabel>Theta (Θ)</MetricLabel>
            <MetricValue>{beforeGreeks.theta.toFixed(3)}</MetricValue>
            <Arrow>→</Arrow>
            <MetricValue $highlight={thetaDelta > 0 ? 'positive' : thetaDelta < 0 ? 'negative' : 'neutral'}>
              {afterGreeks.theta.toFixed(3)}
            </MetricValue>

            <MetricLabel>Vega (ν)</MetricLabel>
            <MetricValue>{beforeGreeks.vega.toFixed(3)}</MetricValue>
            <Arrow>→</Arrow>
            <MetricValue $highlight={vegaDelta > 0 ? 'positive' : vegaDelta < 0 ? 'negative' : 'neutral'}>
              {afterGreeks.vega.toFixed(3)}
            </MetricValue>
          </ComparisonGrid>
        </Section>
      </Content>
    </Container>
  );
}

export default ScenarioPanel;
```

### Task 4: Update Panel Exports

Update `/src/components/apps/Atlas/panels/index.ts` to include new panels:

```typescript
export { default as QuotePanel } from './QuotePanel';
export { default as QuotePanelLive } from './QuotePanelLive';
export { default as ChartPanel } from './ChartPanel';
export { default as ChartPanelLive } from './ChartPanelLive';
export { default as WatchPanel } from './WatchPanel';
export { default as DepthPanel } from './DepthPanel';
export { default as AlertsPanel } from './AlertsPanel';
export { default as StagedOrdersPanel } from './StagedOrdersPanel';
export { default as CorrelationMatrixPanel } from './CorrelationMatrixPanel';
export { default as SignalsPanel } from './SignalsPanel';
export { default as PipelinePanel } from './PipelinePanel';
export { default as InstrumentsPanel } from './InstrumentsPanel';
export { ExplanationPanel } from './ExplanationPanel';
export { ScenarioPanel } from './ScenarioPanel';
```

### Task 5: Update Math Index with ParameterSlider

Update `/src/components/apps/Atlas/math/index.ts`:

```typescript
export { MathScene, default as MathSceneDefault } from './MathScene';
export { VolatilitySurface } from './VolatilitySurface';
export { MonteCarloViz } from './MonteCarloViz';
export { GreeksSurface } from './GreeksSurface';
export { Equation } from './Equation';
export { AnimatedEquation } from './AnimatedEquation';
export { DistributionPlot } from './DistributionPlot';
export { ParameterSlider } from './ParameterSlider';
export * from './utils';
export * from './types';
```

### Task 6: Verify TypeScript Compilation

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(panels/Explanation|panels/Scenario|math/Parameter|Error)" | head -30
```

---

## Definition of Done

- [ ] ParameterSlider component with styled track and thumb
- [ ] ExplanationPanel with step navigation and embedded visualizations
- [ ] ScenarioPanel with before/after comparison
- [ ] Parameter changes trigger smooth re-rendering
- [ ] Keyboard navigation works (arrow keys for steps)
- [ ] TypeScript compiles without errors

---

## Files to Create

1. `/src/components/apps/Atlas/math/ParameterSlider.tsx`
2. `/src/components/apps/Atlas/panels/ExplanationPanel.tsx`
3. `/src/components/apps/Atlas/panels/ScenarioPanel.tsx`
