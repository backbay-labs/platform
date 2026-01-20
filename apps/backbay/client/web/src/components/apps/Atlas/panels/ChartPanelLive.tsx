'use client';

/**
 * Chart Panel (Live)
 *
 * Interactive candlestick/line chart using TradingView Lightweight Charts.
 * Connects to atlasStore for live data updates.
 */

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import styled from 'styled-components';
import { useChartData, useInstrument, useAtlasStore } from '@/state/atlasStore';
import { useFieldEmitters } from '@/providers/FieldBusProvider';
import { marketApi } from '../lib/marketData';
import {
  LightweightChart,
  type ChartType,
  type LightweightChartRef,
  type CrosshairMoveParams,
} from '../charts/LightweightChart';
import type { OHLCData } from '../charts/indicators';
import type { UTCTimestamp } from 'lightweight-charts';

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex-shrink: 0;
`;

const SymbolInfo = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
`;

const SymbolName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

const Price = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.gold};
`;

const Delta = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const Controls = styled.div`
  display: flex;
  gap: 8px;
`;

const ButtonGroup = styled.div`
  display: flex;
  gap: 2px;
`;

const ControlButton = styled.button<{ $active?: boolean }>`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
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

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const ChartArea = styled.div`
  flex: 1;
  min-height: 0;
  position: relative;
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

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex-shrink: 0;
`;

const FooterText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const IndicatorToggle = styled.button<{ $active: boolean }>`
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: ${({ $active }) =>
    $active ? 'rgba(52, 152, 219, 0.2)' : 'transparent'};
  border: 1px solid ${({ $active, theme }) =>
    $active ? '#3498db' : theme.colors.borderMid};
  color: ${({ $active }) => ($active ? '#3498db' : '#888')};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: #3498db;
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

const NoDataIcon = styled.span`
  font-size: 24px;
  opacity: 0.5;
`;

// =============================================================================
// Types
// =============================================================================

type TimeRange = '1D' | '1W' | '1M' | '3M' | '1Y';
type Interval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

const TIME_RANGE_CONFIG: Record<TimeRange, { interval: Interval; period: string }> = {
  '1D': { interval: '5m', period: '1d' },
  '1W': { interval: '1h', period: '5d' },
  '1M': { interval: '4h', period: '1mo' },
  '3M': { interval: '1d', period: '3mo' },
  '1Y': { interval: '1d', period: '1y' },
};

// =============================================================================
// Component
// =============================================================================

interface ChartPanelLiveProps {
  symbol?: string;
}

export function ChartPanelLive({ symbol }: ChartPanelLiveProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('1W');
  const [chartType, setChartType] = useState<ChartType>('candlestick');
  const [showVolume, setShowVolume] = useState(true);
  const [showSMA, setShowSMA] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [crosshairData, setCrosshairData] = useState<CrosshairMoveParams | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const chartRef = useRef<LightweightChartRef>(null);

  // Store connections
  const chartData = useChartData(symbol || '');
  const instrument = useInstrument(symbol || '');
  const setChartDataStore = useAtlasStore((s) => s.setChartData);
  const setChartDataLoading = useAtlasStore((s) => s.setChartDataLoading);

  // FieldBus
  const { emitBurst, emitHover, emitHoverLeave } = useFieldEmitters();

  // Convert store data to LWC format
  const lwcData: OHLCData[] = useMemo(() => {
    if (!chartData) return [];
    return chartData.map((d) => ({
      time: Math.floor(d.timestamp / 1000) as UTCTimestamp,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
      volume: d.volume,
    }));
  }, [chartData]);

  // Fetch chart data when symbol or timeRange changes
  useEffect(() => {
    if (!symbol) return;

    const fetchData = async () => {
      setIsLoading(true);
      setChartDataLoading(symbol, true);

      try {
        const config = TIME_RANGE_CONFIG[timeRange];
        const data = await marketApi.getChart(symbol, {
          interval: config.interval,
          period: config.period,
        });
        setChartDataStore(symbol, data);
      } catch (error) {
        console.error('[ChartPanel] Failed to fetch chart data:', error);
      } finally {
        setIsLoading(false);
        setChartDataLoading(symbol, false);
      }
    };

    fetchData();
  }, [symbol, timeRange, setChartDataStore, setChartDataLoading]);

  // Indicator configuration
  const indicators = useMemo(() => {
    const config: {
      sma?: number[];
      bollinger?: { period: number; stdDev: number };
    } = {};

    if (showSMA) {
      config.sma = [20, 50];
    }

    if (showBollinger) {
      config.bollinger = { period: 20, stdDev: 2 };
    }

    return Object.keys(config).length > 0 ? config : undefined;
  }, [showSMA, showBollinger]);

  // Crosshair handler with FieldBus
  const handleCrosshairMove = useCallback(
    (params: CrosshairMoveParams) => {
      setCrosshairData(params);

      if (params.point) {
        emitHover(params.point.x, params.point.y, 'probe');
      } else {
        emitHoverLeave();
      }
    },
    [emitHover, emitHoverLeave]
  );

  // Click handler
  const handleClick = useCallback(
    (params: { point?: { x: number; y: number } }) => {
      if (params.point) {
        emitBurst(params.point.x, params.point.y, 0.4);
      }
    },
    [emitBurst]
  );

  // Format crosshair time
  const formatCrosshairTime = (time?: UTCTimestamp): string => {
    if (!time) return '';
    return new Date(time * 1000).toLocaleString();
  };

  // Calculate delta
  const delta = instrument?.delta24h ?? 0;

  if (!symbol) {
    return (
      <Container>
        <NoData>
          <NoDataIcon>📈</NoDataIcon>
          Enter CHART &lt;SYMBOL&gt; to view
        </NoData>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <SymbolInfo>
          <SymbolName>{symbol}</SymbolName>
          {instrument && (
            <>
              <Price>◈ {instrument.price.toLocaleString()}</Price>
              <Delta $positive={delta >= 0}>
                {delta >= 0 ? '▲' : '▼'} {delta >= 0 ? '+' : ''}{delta.toFixed(2)}%
              </Delta>
            </>
          )}
        </SymbolInfo>

        <Controls>
          <ButtonGroup>
            {(['candlestick', 'line', 'area'] as ChartType[]).map((type) => (
              <ControlButton
                key={type}
                $active={chartType === type}
                onClick={() => setChartType(type)}
              >
                {type === 'candlestick' ? '◧' : type === 'line' ? '⌇' : '▤'}
              </ControlButton>
            ))}
          </ButtonGroup>

          <ButtonGroup>
            {(['1D', '1W', '1M', '3M', '1Y'] as TimeRange[]).map((range) => (
              <ControlButton
                key={range}
                $active={timeRange === range}
                onClick={() => setTimeRange(range)}
                disabled={isLoading}
              >
                {range}
              </ControlButton>
            ))}
          </ButtonGroup>
        </Controls>
      </Header>

      <ChartArea>
        {lwcData.length > 0 ? (
          <>
            <LightweightChart
              ref={chartRef}
              type={chartType}
              data={lwcData}
              showVolume={showVolume}
              indicators={indicators}
              onCrosshairMove={handleCrosshairMove}
              onClick={handleClick}
              autoFit
            />

            {crosshairData?.time && (
              <CrosshairInfo>
                <CrosshairItem>
                  <strong>T:</strong> {formatCrosshairTime(crosshairData.time)}
                </CrosshairItem>
                {crosshairData.price && (
                  <CrosshairItem>
                    <strong>P:</strong> {crosshairData.price.toFixed(2)}
                  </CrosshairItem>
                )}
              </CrosshairInfo>
            )}
          </>
        ) : (
          <NoData>
            {isLoading ? (
              <>Loading chart data...</>
            ) : (
              <>
                <NoDataIcon>?</NoDataIcon>
                No chart data for {symbol}
              </>
            )}
          </NoData>
        )}
      </ChartArea>

      <Footer>
        <div style={{ display: 'flex', gap: '4px' }}>
          <IndicatorToggle $active={showVolume} onClick={() => setShowVolume(!showVolume)}>
            VOL
          </IndicatorToggle>
          <IndicatorToggle $active={showSMA} onClick={() => setShowSMA(!showSMA)}>
            SMA
          </IndicatorToggle>
          <IndicatorToggle $active={showBollinger} onClick={() => setShowBollinger(!showBollinger)}>
            BB
          </IndicatorToggle>
        </div>

        <FooterText>
          {lwcData.length > 0
            ? `${lwcData.length} candles • ${TIME_RANGE_CONFIG[timeRange].interval}`
            : 'No data'}
        </FooterText>
      </Footer>
    </Container>
  );
}
