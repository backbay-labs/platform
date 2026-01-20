'use client';

import { useState, useMemo, useEffect, useCallback, useRef, memo } from 'react';
import styled from 'styled-components';
import { getChartData, getQuoteData } from '../terminalData';
import { useTickerSubscription } from '@/hooks/useMarketSubscription';
import { useAtlasConnectionStatus } from '@/providers/AtlasDataProvider';
import {
  LightweightChart,
  type ChartType,
  type LightweightChartRef,
  type CrosshairMoveParams,
} from '../charts/LightweightChart';
import type { OHLCData } from '../charts/indicators';
import type { UTCTimestamp } from 'lightweight-charts';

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
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LoadingDot = styled.span`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.gold};
  animation: pulse 1s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 1; }
  }
`;

const LiveBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-size: 8px;
  font-weight: 600;
  background: rgba(46, 204, 113, 0.15);
  border: 1px solid rgba(46, 204, 113, 0.3);
  border-radius: 3px;
  color: #2ecc71;
  margin-left: 8px;

  &::before {
    content: '';
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #2ecc71;
    animation: pulse 1.5s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 1; }
  }
`;

const ChartTypeButtons = styled.div`
  display: flex;
  gap: 2px;
`;

const ChartTypeButton = styled.button<{ $active: boolean }>`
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

const CrosshairInfo = styled.div`
  position: absolute;
  top: 8px;
  left: 8px;
  display: flex;
  gap: 12px;
  padding: 6px 10px;
  background: rgba(10, 10, 10, 0.85);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  z-index: 10;
  pointer-events: none;
`;

const CrosshairItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};

  strong {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const LightweightChartArea = styled.div`
  flex: 1;
  min-height: 0;
  position: relative;
`;

// =============================================================================
// Types
// =============================================================================

type TimeRange = '1D' | '1W' | '1M' | '3M' | '1Y';

interface HistoricalData {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// =============================================================================
// API Helper
// =============================================================================

async function fetchHistoricalOHLCV(
  symbol: string,
  interval: string,
  limit: number
): Promise<HistoricalData[]> {
  try {
    // Try to fetch from BFF atlas endpoint
    const response = await fetch(
      `/api/v1/atlas/ohlcv/${symbol}?interval=${interval}&limit=${limit}`
    );
    if (response.ok) {
      const data = await response.json();
      return data.data?.data ?? [];
    }
  } catch (error) {
    console.warn('[ChartPanel] Failed to fetch from atlas endpoint:', error);
  }

  // Fallback to market endpoint
  try {
    const periodMap: Record<TimeRange, string> = {
      '1D': '1d',
      '1W': '5d',
      '1M': '1mo',
      '3M': '3mo',
      '1Y': '1y',
    };
    const period = periodMap[interval as TimeRange] || '5d';

    const response = await fetch(
      `/api/v1/market/chart?symbol=${symbol}&interval=${interval}&period=${period}`
    );
    if (response.ok) {
      const data = await response.json();
      return data.data ?? [];
    }
  } catch (error) {
    console.warn('[ChartPanel] Failed to fetch from market endpoint:', error);
  }

  return [];
}

// =============================================================================
// Helpers
// =============================================================================

function formatPrice(price: number): string {
  if (price >= 1000) {
    return price.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  if (price >= 1) {
    return price.toFixed(2);
  }
  return price.toFixed(6);
}

const INTERVAL_MAP: Record<TimeRange, string> = {
  '1D': '5m',
  '1W': '1h',
  '1M': '4h',
  '3M': '1d',
  '1Y': '1d',
};

const LIMIT_MAP: Record<TimeRange, number> = {
  '1D': 288,  // 5m intervals for 24h
  '1W': 168,  // 1h intervals for 7d
  '1M': 180,  // 4h intervals for 30d
  '3M': 90,   // 1d intervals for 3mo
  '1Y': 365,  // 1d intervals for 1y
};

// =============================================================================
// Component
// =============================================================================

interface ChartPanelProps {
  symbol?: string;
}

export const ChartPanel = memo(function ChartPanel({ symbol }: ChartPanelProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('1W');
  const [chartType, setChartType] = useState<ChartType>('candlestick');
  const [historicalData, setHistoricalData] = useState<HistoricalData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [crosshairData, setCrosshairData] = useState<CrosshairMoveParams | null>(null);

  const chartRef = useRef<LightweightChartRef>(null);

  // Get live ticker data
  const { ticker } = useTickerSubscription(symbol || '', !!symbol);
  const connectionStatus = useAtlasConnectionStatus();
  const isLive = connectionStatus === 'connected' && !!ticker;

  // Fetch historical data
  useEffect(() => {
    if (!symbol) return;

    const fetchData = async () => {
      setIsLoading(true);
      const interval = INTERVAL_MAP[timeRange];
      const limit = LIMIT_MAP[timeRange];

      // Try fetching from API first
      const data = await fetchHistoricalOHLCV(symbol, interval, limit);

      if (data.length > 0) {
        setHistoricalData(data);
      } else {
        // Fall back to mock data
        const mockData = getChartData(symbol, timeRange);
        setHistoricalData(mockData || []);
      }

      setIsLoading(false);
    };

    fetchData();
  }, [symbol, timeRange]);

  // Convert to LightweightCharts format
  const lwcData: OHLCData[] = useMemo(() => {
    if (historicalData.length === 0) return [];

    return historicalData.map((d) => ({
      time: Math.floor(d.timestamp / 1000) as UTCTimestamp,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
      volume: d.volume,
    }));
  }, [historicalData]);

  // Update current candle with live ticker data
  const chartData = useMemo(() => {
    if (!ticker || lwcData.length === 0) return lwcData;

    // Update the last candle with live price
    const lastCandle = lwcData[lwcData.length - 1];
    const updatedCandle = {
      ...lastCandle,
      close: ticker.last,
      high: Math.max(lastCandle.high, ticker.last),
      low: Math.min(lastCandle.low, ticker.last),
    };

    return [...lwcData.slice(0, -1), updatedCandle];
  }, [lwcData, ticker?.last]);

  // Crosshair handler
  const handleCrosshairMove = useCallback((params: CrosshairMoveParams) => {
    setCrosshairData(params);
  }, []);

  // Get quote data for fallback
  const quoteData = useMemo(() => symbol ? getQuoteData(symbol) : null, [symbol]);

  // Calculate delta
  const deltaPercent = useMemo(() => {
    if (ticker?.changePercent24h !== undefined) {
      return ticker.changePercent24h;
    }
    if (chartData.length >= 2) {
      const first = chartData[0];
      const last = chartData[chartData.length - 1];
      return ((last.close - first.open) / first.open) * 100;
    }
    return quoteData?.deltaPct ?? 0;
  }, [ticker?.changePercent24h, chartData, quoteData?.deltaPct]);

  // Current price
  const currentPrice = ticker?.last ?? chartData[chartData.length - 1]?.close ?? quoteData?.price ?? 0;

  if (!symbol) {
    return (
      <Container>
        <NoData>Enter CHART &lt;SYMBOL&gt; to view</NoData>
      </Container>
    );
  }

  if (isLoading) {
    return (
      <Container>
        <NoData>
          <LoadingDot />
          <span>Loading chart data...</span>
        </NoData>
      </Container>
    );
  }

  if (chartData.length === 0) {
    return (
      <Container>
        <NoData>No data for: {symbol}</NoData>
      </Container>
    );
  }

  // Format crosshair time
  const formatCrosshairTime = (time?: UTCTimestamp): string => {
    if (!time) return '';
    return new Date(time * 1000).toLocaleString();
  };

  return (
    <Container>
      <Header>
        <PriceInfo>
          <Price>◈ {formatPrice(currentPrice)}</Price>
          <Delta $positive={deltaPercent >= 0}>
            {deltaPercent >= 0 ? '▲' : '▼'} {deltaPercent >= 0 ? '+' : ''}{deltaPercent.toFixed(2)}%
          </Delta>
          {isLive && <LiveBadge>LIVE</LiveBadge>}
        </PriceInfo>
        <ChartTypeButtons>
          {(['candlestick', 'line', 'area'] as ChartType[]).map((type) => (
            <ChartTypeButton
              key={type}
              $active={chartType === type}
              onClick={() => setChartType(type)}
            >
              {type === 'candlestick' ? '◧' : type === 'line' ? '⌇' : '▤'}
            </ChartTypeButton>
          ))}
        </ChartTypeButtons>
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

      <LightweightChartArea>
        <LightweightChart
          ref={chartRef}
          type={chartType}
          data={chartData}
          showVolume={true}
          onCrosshairMove={handleCrosshairMove}
          autoFit
        />

        {crosshairData?.time && (
          <CrosshairInfo>
            <CrosshairItem>
              <strong>T:</strong> {formatCrosshairTime(crosshairData.time)}
            </CrosshairItem>
            {crosshairData.price && (
              <CrosshairItem>
                <strong>P:</strong> {formatPrice(crosshairData.price)}
              </CrosshairItem>
            )}
          </CrosshairInfo>
        )}
      </LightweightChartArea>

      <OHLCRow>
        <OHLCItem><strong>O:</strong> {formatPrice(chartData[0]?.open ?? 0)}</OHLCItem>
        <OHLCItem><strong>H:</strong> {formatPrice(Math.max(...chartData.map(d => d.high)))}</OHLCItem>
        <OHLCItem><strong>L:</strong> {formatPrice(Math.min(...chartData.map(d => d.low)))}</OHLCItem>
        <OHLCItem><strong>C:</strong> {formatPrice(chartData[chartData.length - 1]?.close ?? 0)}</OHLCItem>
      </OHLCRow>
    </Container>
  );
});
