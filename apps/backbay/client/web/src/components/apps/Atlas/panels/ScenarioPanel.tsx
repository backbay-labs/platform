'use client';

/**
 * ScenarioPanel - Before/After comparison with morphing animation
 *
 * Shows how Greeks and prices change under different scenarios.
 */

import { useState, useMemo, useCallback } from 'react';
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

  return (
    <Container>
      <Header>
        <Title>{title} - {symbol}</Title>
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
            <Arrow>-&gt;</Arrow>
            <MetricValue $highlight={priceDelta > 0 ? 'positive' : priceDelta < 0 ? 'negative' : 'neutral'}>
              ${afterGreeks.price.toFixed(2)} ({priceDelta >= 0 ? '+' : ''}{priceDelta.toFixed(2)})
            </MetricValue>

            <MetricLabel>Delta</MetricLabel>
            <MetricValue>{beforeGreeks.delta.toFixed(3)}</MetricValue>
            <Arrow>-&gt;</Arrow>
            <MetricValue $highlight={deltaDelta > 0 ? 'positive' : deltaDelta < 0 ? 'negative' : 'neutral'}>
              {afterGreeks.delta.toFixed(3)} ({deltaDelta >= 0 ? '+' : ''}{deltaDelta.toFixed(3)})
            </MetricValue>

            <MetricLabel>Gamma</MetricLabel>
            <MetricValue>{beforeGreeks.gamma.toFixed(4)}</MetricValue>
            <Arrow>-&gt;</Arrow>
            <MetricValue $highlight={gammaDelta > 0 ? 'positive' : gammaDelta < 0 ? 'negative' : 'neutral'}>
              {afterGreeks.gamma.toFixed(4)}
            </MetricValue>

            <MetricLabel>Theta</MetricLabel>
            <MetricValue>{beforeGreeks.theta.toFixed(3)}</MetricValue>
            <Arrow>-&gt;</Arrow>
            <MetricValue $highlight={thetaDelta > 0 ? 'positive' : thetaDelta < 0 ? 'negative' : 'neutral'}>
              {afterGreeks.theta.toFixed(3)}
            </MetricValue>

            <MetricLabel>Vega</MetricLabel>
            <MetricValue>{beforeGreeks.vega.toFixed(3)}</MetricValue>
            <Arrow>-&gt;</Arrow>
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
