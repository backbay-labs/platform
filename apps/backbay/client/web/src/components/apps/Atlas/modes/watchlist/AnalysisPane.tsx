'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useWatchlistStore } from './watchlistStore';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
`;

const Section = styled.div`
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionHeader = styled.div`
  padding: 10px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
`;

const SectionTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
`;

const SectionContent = styled.div`
  padding: 12px 16px;
`;

const CorrelationPlaceholder = styled.div`
  height: 150px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const AnomalyAlert = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.gold}15;
  border: 1px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: 4px;
  margin-top: 8px;
`;

const AnomalyIcon = styled.span`
  color: ${({ theme }) => theme.colors.gold};
`;

const AnomalyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const SimulationList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SimulationItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
`;

const SimName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const SimPnL = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const SimBadge = styled.span<{ $good: boolean }>`
  font-size: 10px;
  color: ${({ $good }) => ($good ? '#2ecc71' : '#888')};
`;

const InsightBox = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-left: 3px solid ${({ theme }) => theme.colors.gold};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textBase};
`;

export const AnalysisPane = memo(function AnalysisPane() {
  const simulations = useWatchlistStore((s) => s.simulations);
  const selectedSymbol = useWatchlistStore((s) => s.selectedSymbol);

  return (
    <Container>
      <Section>
        <SectionHeader>
          <SectionTitle>Correlation Matrix</SectionTitle>
        </SectionHeader>
        <SectionContent>
          <CorrelationPlaceholder>
            [Correlation Heatmap]
          </CorrelationPlaceholder>
          <AnomalyAlert>
            <AnomalyIcon>!</AnomalyIcon>
            <AnomalyText>ANOMALY: AAPL-NVDA decorrelation detected</AnomalyText>
          </AnomalyAlert>
        </SectionContent>
      </Section>

      <Section>
        <SectionHeader>
          <SectionTitle>Live Simulations</SectionTitle>
        </SectionHeader>
        <SectionContent>
          <SimulationList>
            {simulations.map((sim) => (
              <SimulationItem key={sim.id}>
                <SimName>{sim.name}</SimName>
                <SimPnL $positive={sim.pnlPercent >= 0}>
                  {sim.pnlPercent >= 0 ? '+' : ''}{sim.pnlPercent.toFixed(1)}%
                </SimPnL>
                <SimBadge $good={sim.winRate >= 0.6}>
                  {sim.winRate >= 0.7 ? '✓✓' : sim.winRate >= 0.6 ? '✓' : ''}
                </SimBadge>
              </SimulationItem>
            ))}
          </SimulationList>
        </SectionContent>
      </Section>

      <Section style={{ flex: 1 }}>
        <SectionHeader>
          <SectionTitle>AI Insights</SectionTitle>
        </SectionHeader>
        <SectionContent>
          <InsightBox>
            {selectedSymbol
              ? `Analyzing ${selectedSymbol}... NVDA momentum diverging from sector. Consider reducing exposure if correlation continues to break down.`
              : 'Select a symbol to see AI insights'}
          </InsightBox>
        </SectionContent>
      </Section>
    </Container>
  );
});
