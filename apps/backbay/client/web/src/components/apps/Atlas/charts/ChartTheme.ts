/**
 * Backbay Chart Theme
 *
 * Theme configuration for TradingView Lightweight Charts
 * matching the Backbay dark aesthetic.
 */

import type {
  DeepPartial,
  ChartOptions,
  CandlestickSeriesOptions,
  LineSeriesOptions,
  HistogramSeriesOptions,
  AreaSeriesOptions,
} from 'lightweight-charts';

// =============================================================================
// Color Constants
// =============================================================================

export const CHART_COLORS = {
  // Background
  bgVoid: '#010100',
  bgBase: '#0a0a0a',
  bgSurface: '#111111',
  bgRaised: '#1a1a1a',

  // Borders
  borderSubtle: '#222222',
  borderMid: '#333333',

  // Text
  textBright: '#fafafa',
  textBase: '#d4d4d4',
  textMuted: '#888888',

  // Accent
  gold: '#ffd700',
  goldDim: '#b8960f',

  // Price movement
  bullish: '#2ecc71',
  bullishDim: '#27ae60',
  bearish: '#ff6b6b',
  bearishDim: '#e74c3c',

  // Indicators
  sma: '#3498db',
  ema: '#9b59b6',
  bollingerUpper: '#f39c12',
  bollingerLower: '#f39c12',
  bollingerMiddle: '#e67e22',

  // Volume
  volumeBullish: 'rgba(46, 204, 113, 0.5)',
  volumeBearish: 'rgba(255, 107, 107, 0.5)',
};

// =============================================================================
// Chart Options
// =============================================================================

export const BACKBAY_CHART_OPTIONS: DeepPartial<ChartOptions> = {
  layout: {
    background: { color: CHART_COLORS.bgVoid },
    textColor: CHART_COLORS.textMuted,
    fontFamily: "'JetBrains Mono', 'SF Mono', Monaco, monospace",
    fontSize: 10,
  },
  grid: {
    vertLines: {
      color: CHART_COLORS.borderSubtle,
      style: 1, // Solid
      visible: true,
    },
    horzLines: {
      color: CHART_COLORS.borderSubtle,
      style: 1,
      visible: true,
    },
  },
  crosshair: {
    mode: 1, // Magnet mode
    vertLine: {
      color: CHART_COLORS.gold,
      width: 1,
      style: 2, // Dashed
      labelBackgroundColor: CHART_COLORS.bgRaised,
    },
    horzLine: {
      color: CHART_COLORS.gold,
      width: 1,
      style: 2,
      labelBackgroundColor: CHART_COLORS.bgRaised,
    },
  },
  rightPriceScale: {
    borderColor: CHART_COLORS.borderMid,
    scaleMargins: {
      top: 0.1,
      bottom: 0.2, // Leave room for volume
    },
  },
  timeScale: {
    borderColor: CHART_COLORS.borderMid,
    timeVisible: true,
    secondsVisible: false,
    tickMarkFormatter: (time: number) => {
      const date = new Date(time * 1000);
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    },
  },
  handleScroll: {
    mouseWheel: true,
    pressedMouseMove: true,
    horzTouchDrag: true,
    vertTouchDrag: false,
  },
  handleScale: {
    axisPressedMouseMove: true,
    mouseWheel: true,
    pinch: true,
  },
};

// =============================================================================
// Series Options
// =============================================================================

export const CANDLESTICK_OPTIONS: DeepPartial<CandlestickSeriesOptions> = {
  upColor: CHART_COLORS.bullish,
  downColor: CHART_COLORS.bearish,
  borderUpColor: CHART_COLORS.bullish,
  borderDownColor: CHART_COLORS.bearish,
  wickUpColor: CHART_COLORS.bullishDim,
  wickDownColor: CHART_COLORS.bearishDim,
};

export const LINE_OPTIONS: DeepPartial<LineSeriesOptions> = {
  color: CHART_COLORS.gold,
  lineWidth: 2,
  crosshairMarkerVisible: true,
  crosshairMarkerRadius: 4,
  crosshairMarkerBackgroundColor: CHART_COLORS.gold,
  crosshairMarkerBorderColor: CHART_COLORS.bgBase,
  crosshairMarkerBorderWidth: 2,
};

export const AREA_OPTIONS: DeepPartial<AreaSeriesOptions> = {
  lineColor: CHART_COLORS.gold,
  topColor: 'rgba(255, 215, 0, 0.4)',
  bottomColor: 'rgba(255, 215, 0, 0.0)',
  lineWidth: 2,
  crosshairMarkerVisible: true,
  crosshairMarkerRadius: 4,
};

export const VOLUME_OPTIONS: DeepPartial<HistogramSeriesOptions> = {
  color: CHART_COLORS.volumeBullish,
  priceFormat: {
    type: 'volume',
  },
  priceScaleId: 'volume',
};

// =============================================================================
// Indicator Series Options
// =============================================================================

export const SMA_OPTIONS: DeepPartial<LineSeriesOptions> = {
  color: CHART_COLORS.sma,
  lineWidth: 1,
  crosshairMarkerVisible: false,
  priceLineVisible: false,
  lastValueVisible: false,
};

export const EMA_OPTIONS: DeepPartial<LineSeriesOptions> = {
  color: CHART_COLORS.ema,
  lineWidth: 1,
  crosshairMarkerVisible: false,
  priceLineVisible: false,
  lastValueVisible: false,
};

export const BOLLINGER_UPPER_OPTIONS: DeepPartial<LineSeriesOptions> = {
  color: CHART_COLORS.bollingerUpper,
  lineWidth: 1,
  lineStyle: 2, // Dashed
  crosshairMarkerVisible: false,
  priceLineVisible: false,
  lastValueVisible: false,
};

export const BOLLINGER_LOWER_OPTIONS: DeepPartial<LineSeriesOptions> = {
  color: CHART_COLORS.bollingerLower,
  lineWidth: 1,
  lineStyle: 2,
  crosshairMarkerVisible: false,
  priceLineVisible: false,
  lastValueVisible: false,
};

export const BOLLINGER_MIDDLE_OPTIONS: DeepPartial<LineSeriesOptions> = {
  color: CHART_COLORS.bollingerMiddle,
  lineWidth: 1,
  crosshairMarkerVisible: false,
  priceLineVisible: false,
  lastValueVisible: false,
};
