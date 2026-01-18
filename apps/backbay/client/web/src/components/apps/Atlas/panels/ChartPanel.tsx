'use client';

import { useState, useMemo } from 'react';
import styled from 'styled-components';
import { getChartData, getQuoteData } from '../terminalData';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 12px;
  gap: 8px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const PriceInfo = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
`;

const Price = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 18px;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.gold};
`;

const Delta = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const TimeRangeButtons = styled.div`
  display: flex;
  gap: 4px;
`;

const TimeButton = styled.button<{ $active: boolean }>`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.borderMid};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const ChartArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
`;

const ChartSvg = styled.svg`
  width: 100%;
  flex: 1;
  min-height: 80px;
`;

const VolumeArea = styled.div`
  height: 40px;
  display: flex;
  align-items: flex-end;
  gap: 1px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  padding-top: 4px;
`;

const VolumeBar = styled.div<{ $height: number }>`
  flex: 1;
  height: ${({ $height }) => $height}%;
  min-height: 2px;
  background: ${({ theme }) => theme.colors.borderMid};
  opacity: 0.6;
`;

const OHLCRow = styled.div`
  display: flex;
  gap: 16px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const OHLCItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};

  strong {
    color: ${({ theme }) => theme.colors.textDim};
  }
`;

const NoData = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

type TimeRange = '1D' | '1W' | '1M' | '3M' | '1Y';

interface ChartPanelProps {
  symbol?: string;
}

export function ChartPanel({ symbol }: ChartPanelProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('1W');

  const chartData = useMemo(() => {
    if (!symbol) return null;
    return getChartData(symbol, timeRange);
  }, [symbol, timeRange]);

  const quoteData = useMemo(() => {
    if (!symbol) return null;
    return getQuoteData(symbol);
  }, [symbol]);

  if (!symbol) {
    return (
      <Container>
        <NoData>Enter CHART &lt;SYMBOL&gt; to view</NoData>
      </Container>
    );
  }

  if (!chartData || chartData.length === 0) {
    return (
      <Container>
        <NoData>No data for: {symbol}</NoData>
      </Container>
    );
  }

  const prices = chartData.map((d) => d.close);
  const volumes = chartData.map((d) => d.volume);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const priceRange = maxPrice - minPrice || 1;
  const maxVolume = Math.max(...volumes) || 1;

  // Generate SVG path for line chart
  const padding = 10;
  const pathPoints = chartData.map((d, i) => {
    const x = (i / (chartData.length - 1)) * 100;
    const y = 100 - ((d.close - minPrice) / priceRange) * 100;
    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');

  const lastPoint = chartData[chartData.length - 1];
  const firstPoint = chartData[0];
  const deltaPercent = ((lastPoint.close - firstPoint.open) / firstPoint.open) * 100;

  return (
    <Container>
      <Header>
        <PriceInfo>
          <Price>◈ {quoteData?.price.toLocaleString() || lastPoint.close.toLocaleString()}</Price>
          <Delta $positive={deltaPercent >= 0}>
            {deltaPercent >= 0 ? '▲' : '▼'} {deltaPercent >= 0 ? '+' : ''}{deltaPercent.toFixed(1)}%
          </Delta>
        </PriceInfo>
        <TimeRangeButtons>
          {(['1D', '1W', '1M', '3M', '1Y'] as TimeRange[]).map((range) => (
            <TimeButton
              key={range}
              $active={timeRange === range}
              onClick={() => setTimeRange(range)}
            >
              {range}
            </TimeButton>
          ))}
        </TimeRangeButtons>
      </Header>

      <ChartArea>
        <ChartSvg viewBox={`-${padding} -${padding} ${100 + padding * 2} ${100 + padding * 2}`} preserveAspectRatio="none">
          {/* Grid lines */}
          <line x1="0" y1="25" x2="100" y2="25" stroke="#222" strokeWidth="0.5" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#222" strokeWidth="0.5" />
          <line x1="0" y1="75" x2="100" y2="75" stroke="#222" strokeWidth="0.5" />

          {/* Price line */}
          <path
            d={pathPoints}
            fill="none"
            stroke={deltaPercent >= 0 ? '#2ecc71' : '#ff6b6b'}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />

          {/* Last point dot */}
          <circle
            cx={100}
            cy={100 - ((lastPoint.close - minPrice) / priceRange) * 100}
            r="3"
            fill={deltaPercent >= 0 ? '#2ecc71' : '#ff6b6b'}
          />
        </ChartSvg>

        <VolumeArea>
          {volumes.map((vol, i) => (
            <VolumeBar key={i} $height={(vol / maxVolume) * 100} />
          ))}
        </VolumeArea>
      </ChartArea>

      <OHLCRow>
        <OHLCItem><strong>O:</strong>{firstPoint.open.toLocaleString()}</OHLCItem>
        <OHLCItem><strong>H:</strong>{maxPrice.toLocaleString()}</OHLCItem>
        <OHLCItem><strong>L:</strong>{minPrice.toLocaleString()}</OHLCItem>
        <OHLCItem><strong>C:</strong>{lastPoint.close.toLocaleString()}</OHLCItem>
      </OHLCRow>
    </Container>
  );
}
