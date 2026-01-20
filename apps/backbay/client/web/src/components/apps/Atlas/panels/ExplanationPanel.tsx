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
    content: 'We assume the stock follows geometric Brownian motion. The drift \u03BC determines the expected return, while \u03C3 controls randomness.',
    equations: [
      { latex: 'dS = \\mu S \\, dt + \\sigma S \\, dW', label: 'Geometric Brownian Motion' },
    ],
    visualization: 'montecarlo',
    parameters: [
      { id: 'mu', label: 'Drift (\u03BC)', default: 0.05, min: -0.2, max: 0.3, step: 0.01 },
      { id: 'sigma', label: 'Volatility (\u03C3)', default: 0.3, min: 0.1, max: 0.8, step: 0.01 },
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
      { id: 'sigma', label: 'Volatility (\u03C3)', default: 0.3, min: 0.1, max: 0.8, step: 0.01 },
      { id: 'T', label: 'Time (years)', default: 0.25, min: 0.01, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'formula',
    title: 'The Black-Scholes Formula',
    content: 'The price of a call option can be expressed in closed form. N(d) is the standard normal CDF.',
    equations: [
      { latex: 'C = S_0 N(d_1) - K e^{-rT} N(d_2)', label: 'Call price' },
      { latex: 'd_1 = \\frac{\\ln(S_0/K) + (r + \\sigma^2/2)T}{\\sigma\\sqrt{T}}', label: 'd\u2081' },
      { latex: 'd_2 = d_1 - \\sigma\\sqrt{T}', label: 'd\u2082' },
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
            Previous
          </NavButton>
          <NavButton $primary onClick={handleNext}>
            {currentStep < steps.length - 1 ? 'Next' : 'Complete'}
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
