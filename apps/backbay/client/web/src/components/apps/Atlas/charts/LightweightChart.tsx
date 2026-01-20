'use client';

/**
 * Lightweight Chart Wrapper
 *
 * React wrapper for TradingView Lightweight Charts with Backbay theming.
 * Handles chart lifecycle, resize, and provides imperative API.
 */

import {
  useEffect,
  useRef,
  useImperativeHandle,
  forwardRef,
  useCallback,
  useState,
} from 'react';
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  AreaSeries,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp,
  type MouseEventParams,
  type Time,
} from 'lightweight-charts';
import styled from 'styled-components';

import {
  BACKBAY_CHART_OPTIONS,
  CANDLESTICK_OPTIONS,
  LINE_OPTIONS,
  AREA_OPTIONS,
  VOLUME_OPTIONS,
  SMA_OPTIONS,
  EMA_OPTIONS,
  BOLLINGER_UPPER_OPTIONS,
  BOLLINGER_LOWER_OPTIONS,
  BOLLINGER_MIDDLE_OPTIONS,
  CHART_COLORS,
} from './ChartTheme';

import {
  calculateSMA,
  calculateEMA,
  calculateBollingerBands,
  type OHLCData,
  type LineData,
} from './indicators';

// =============================================================================
// Types
// =============================================================================

export type ChartType = 'candlestick' | 'line' | 'area';

export interface VolumeData {
  time: UTCTimestamp;
  value: number;
  color?: string;
}

export interface LightweightChartProps {
  /** Chart display type */
  type?: ChartType;
  /** OHLC data for candlestick, or close prices for line/area */
  data: OHLCData[];
  /** Optional volume data */
  volumeData?: VolumeData[];
  /** Show volume histogram */
  showVolume?: boolean;
  /** Indicators to display */
  indicators?: {
    sma?: number[];        // SMA periods, e.g., [20, 50]
    ema?: number[];        // EMA periods
    bollinger?: { period: number; stdDev: number };
  };
  /** Callback when crosshair moves */
  onCrosshairMove?: (params: CrosshairMoveParams) => void;
  /** Callback when chart is clicked */
  onClick?: (params: ClickParams) => void;
  /** Auto-fit content on data change */
  autoFit?: boolean;
  /** Custom height (default fills container) */
  height?: number;
}

export interface CrosshairMoveParams {
  time?: UTCTimestamp;
  price?: number;
  point?: { x: number; y: number };
  seriesData?: Map<string, number>;
}

export interface ClickParams {
  time?: UTCTimestamp;
  price?: number;
  point?: { x: number; y: number };
}

export interface LightweightChartRef {
  /** Get the chart API */
  getChart: () => IChartApi | null;
  /** Fit all content in view */
  fitContent: () => void;
  /** Scroll to specific time */
  scrollToTime: (time: UTCTimestamp) => void;
  /** Take screenshot */
  takeScreenshot: () => string | undefined;
}

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div<{ $height?: number }>`
  width: 100%;
  height: ${({ $height }) => ($height ? `${$height}px` : '100%')};
  position: relative;
`;

const ChartContainer = styled.div`
  width: 100%;
  height: 100%;
`;

const LoadingOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 10, 10, 0.8);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

// =============================================================================
// Component
// =============================================================================

export const LightweightChart = forwardRef<LightweightChartRef, LightweightChartProps>(
  function LightweightChart(
    {
      type = 'candlestick',
      data,
      volumeData,
      showVolume = true,
      indicators,
      onCrosshairMove,
      onClick,
      autoFit = true,
      height,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
    const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
    const indicatorSeriesRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map());
    const [isLoading, setIsLoading] = useState(true);

    // -------------------------------------------------------------------------
    // Chart Initialization
    // -------------------------------------------------------------------------

    useEffect(() => {
      if (!containerRef.current) return;

      // Create chart
      const chart = createChart(containerRef.current, {
        ...BACKBAY_CHART_OPTIONS,
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight,
      });

      chartRef.current = chart;

      // Add volume scale if needed
      if (showVolume) {
        chart.priceScale('volume').applyOptions({
          scaleMargins: {
            top: 0.8,
            bottom: 0,
          },
        });
      }

      // Event handlers
      if (onCrosshairMove) {
        chart.subscribeCrosshairMove((params: MouseEventParams<Time>) => {
          const seriesData = new Map<string, number>();

          if (mainSeriesRef.current && params.seriesData) {
            const mainData = params.seriesData.get(mainSeriesRef.current);
            if (mainData && typeof mainData === 'object' && 'close' in mainData) {
              seriesData.set('main', (mainData as { close: number }).close);
            } else if (mainData && typeof mainData === 'object' && 'value' in mainData) {
              seriesData.set('main', (mainData as { value: number }).value);
            }
          }

          onCrosshairMove({
            time: params.time as UTCTimestamp | undefined,
            price: seriesData.get('main'),
            point: params.point,
            seriesData,
          });
        });
      }

      if (onClick) {
        chart.subscribeClick((params: MouseEventParams<Time>) => {
          onClick({
            time: params.time as UTCTimestamp | undefined,
            point: params.point,
          });
        });
      }

      setIsLoading(false);

      // Resize observer
      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height: h } = entry.contentRect;
          chart.applyOptions({ width, height: h });
        }
      });

      resizeObserver.observe(containerRef.current);

      return () => {
        resizeObserver.disconnect();
        chart.remove();
        chartRef.current = null;
        mainSeriesRef.current = null;
        volumeSeriesRef.current = null;
        indicatorSeriesRef.current.clear();
      };
    }, []); // Only run once on mount

    // -------------------------------------------------------------------------
    // Series Management
    // -------------------------------------------------------------------------

    useEffect(() => {
      const chart = chartRef.current;
      if (!chart || data.length === 0) return;

      // Remove existing main series if type changed
      if (mainSeriesRef.current) {
        chart.removeSeries(mainSeriesRef.current);
        mainSeriesRef.current = null;
      }

      // Create main series based on type
      if (type === 'candlestick') {
        const series = chart.addSeries(CandlestickSeries, CANDLESTICK_OPTIONS);
        series.setData(data);
        mainSeriesRef.current = series;
      } else if (type === 'line') {
        const series = chart.addSeries(LineSeries, LINE_OPTIONS);
        const lineData: LineData[] = data.map((d) => ({
          time: d.time,
          value: d.close,
        }));
        series.setData(lineData);
        mainSeriesRef.current = series;
      } else if (type === 'area') {
        const series = chart.addSeries(AreaSeries, AREA_OPTIONS);
        const areaData: LineData[] = data.map((d) => ({
          time: d.time,
          value: d.close,
        }));
        series.setData(areaData);
        mainSeriesRef.current = series;
      }

      // Auto-fit
      if (autoFit) {
        chart.timeScale().fitContent();
      }
    }, [type, data, autoFit]);

    // -------------------------------------------------------------------------
    // Volume Series
    // -------------------------------------------------------------------------

    useEffect(() => {
      const chart = chartRef.current;
      if (!chart) return;

      // Remove existing volume series
      if (volumeSeriesRef.current) {
        chart.removeSeries(volumeSeriesRef.current);
        volumeSeriesRef.current = null;
      }

      if (!showVolume || !data.length) return;

      // Create volume series
      const series = chart.addSeries(HistogramSeries, {
        ...VOLUME_OPTIONS,
      });

      // Generate volume data with colors based on price movement
      const volData: VolumeData[] = data.map((d, i) => {
        const prevClose = i > 0 ? data[i - 1].close : d.open;
        const isBullish = d.close >= prevClose;
        return {
          time: d.time,
          value: d.volume || 0,
          color: isBullish ? CHART_COLORS.volumeBullish : CHART_COLORS.volumeBearish,
        };
      });

      series.setData(volData);
      volumeSeriesRef.current = series;
    }, [showVolume, data]);

    // -------------------------------------------------------------------------
    // Indicators
    // -------------------------------------------------------------------------

    useEffect(() => {
      const chart = chartRef.current;
      if (!chart || !data.length) return;

      // Clear existing indicator series
      for (const [, series] of indicatorSeriesRef.current) {
        chart.removeSeries(series);
      }
      indicatorSeriesRef.current.clear();

      if (!indicators) return;

      // SMA indicators
      if (indicators.sma) {
        for (const period of indicators.sma) {
          const smaData = calculateSMA(data, period);
          if (smaData.length > 0) {
            const series = chart.addSeries(LineSeries, {
              ...SMA_OPTIONS,
              title: `SMA ${period}`,
            });
            series.setData(smaData);
            indicatorSeriesRef.current.set(`sma-${period}`, series);
          }
        }
      }

      // EMA indicators
      if (indicators.ema) {
        for (const period of indicators.ema) {
          const emaData = calculateEMA(data, period);
          if (emaData.length > 0) {
            const series = chart.addSeries(LineSeries, {
              ...EMA_OPTIONS,
              title: `EMA ${period}`,
            });
            series.setData(emaData);
            indicatorSeriesRef.current.set(`ema-${period}`, series);
          }
        }
      }

      // Bollinger Bands
      if (indicators.bollinger) {
        const { period, stdDev } = indicators.bollinger;
        const bands = calculateBollingerBands(data, period, stdDev);

        if (bands.upper.length > 0) {
          const upperSeries = chart.addSeries(LineSeries, {
            ...BOLLINGER_UPPER_OPTIONS,
            title: `BB Upper`,
          });
          upperSeries.setData(bands.upper);
          indicatorSeriesRef.current.set('bb-upper', upperSeries);

          const middleSeries = chart.addSeries(LineSeries, {
            ...BOLLINGER_MIDDLE_OPTIONS,
            title: `BB Middle`,
          });
          middleSeries.setData(bands.middle);
          indicatorSeriesRef.current.set('bb-middle', middleSeries);

          const lowerSeries = chart.addSeries(LineSeries, {
            ...BOLLINGER_LOWER_OPTIONS,
            title: `BB Lower`,
          });
          lowerSeries.setData(bands.lower);
          indicatorSeriesRef.current.set('bb-lower', lowerSeries);
        }
      }
    }, [indicators, data]);

    // -------------------------------------------------------------------------
    // Imperative Handle
    // -------------------------------------------------------------------------

    useImperativeHandle(ref, () => ({
      getChart: () => chartRef.current,
      fitContent: () => {
        chartRef.current?.timeScale().fitContent();
      },
      scrollToTime: (time: UTCTimestamp) => {
        chartRef.current?.timeScale().scrollToPosition(-10, false);
      },
      takeScreenshot: () => {
        return chartRef.current?.takeScreenshot().toDataURL();
      },
    }));

    // -------------------------------------------------------------------------
    // Render
    // -------------------------------------------------------------------------

    return (
      <Container $height={height}>
        <ChartContainer ref={containerRef} />
        {isLoading && <LoadingOverlay>Loading chart...</LoadingOverlay>}
      </Container>
    );
  }
);
