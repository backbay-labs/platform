/**
 * Technical Indicators
 *
 * Utility functions for computing technical indicators
 * to overlay on Lightweight Charts.
 */

import type { UTCTimestamp } from 'lightweight-charts';

// =============================================================================
// Types
// =============================================================================

export interface OHLCData {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface LineData {
  time: UTCTimestamp;
  value: number;
}

export interface BollingerBands {
  upper: LineData[];
  middle: LineData[];
  lower: LineData[];
}

// =============================================================================
// Simple Moving Average (SMA)
// =============================================================================

/**
 * Calculate Simple Moving Average
 * @param data - OHLC data array
 * @param period - Number of periods (default 20)
 * @returns Array of SMA values
 */
export function calculateSMA(data: OHLCData[], period: number = 20): LineData[] {
  const result: LineData[] = [];

  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += data[i - j].close;
    }
    result.push({
      time: data[i].time,
      value: sum / period,
    });
  }

  return result;
}

// =============================================================================
// Exponential Moving Average (EMA)
// =============================================================================

/**
 * Calculate Exponential Moving Average
 * @param data - OHLC data array
 * @param period - Number of periods (default 20)
 * @returns Array of EMA values
 */
export function calculateEMA(data: OHLCData[], period: number = 20): LineData[] {
  const result: LineData[] = [];
  const multiplier = 2 / (period + 1);

  // Start with SMA for first value
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i].close;
  }
  let ema = sum / period;

  result.push({
    time: data[period - 1].time,
    value: ema,
  });

  // Calculate EMA for remaining values
  for (let i = period; i < data.length; i++) {
    ema = (data[i].close - ema) * multiplier + ema;
    result.push({
      time: data[i].time,
      value: ema,
    });
  }

  return result;
}

// =============================================================================
// Bollinger Bands
// =============================================================================

/**
 * Calculate Bollinger Bands
 * @param data - OHLC data array
 * @param period - Number of periods for SMA (default 20)
 * @param stdDev - Number of standard deviations (default 2)
 * @returns Object with upper, middle, and lower band arrays
 */
export function calculateBollingerBands(
  data: OHLCData[],
  period: number = 20,
  stdDev: number = 2
): BollingerBands {
  const upper: LineData[] = [];
  const middle: LineData[] = [];
  const lower: LineData[] = [];

  for (let i = period - 1; i < data.length; i++) {
    // Calculate SMA (middle band)
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += data[i - j].close;
    }
    const sma = sum / period;

    // Calculate standard deviation
    let squaredDiffSum = 0;
    for (let j = 0; j < period; j++) {
      const diff = data[i - j].close - sma;
      squaredDiffSum += diff * diff;
    }
    const standardDeviation = Math.sqrt(squaredDiffSum / period);

    const time = data[i].time;
    const band = stdDev * standardDeviation;

    upper.push({ time, value: sma + band });
    middle.push({ time, value: sma });
    lower.push({ time, value: sma - band });
  }

  return { upper, middle, lower };
}

// =============================================================================
// RSI (Relative Strength Index)
// =============================================================================

/**
 * Calculate Relative Strength Index
 * @param data - OHLC data array
 * @param period - Number of periods (default 14)
 * @returns Array of RSI values (0-100)
 */
export function calculateRSI(data: OHLCData[], period: number = 14): LineData[] {
  const result: LineData[] = [];

  if (data.length < period + 1) return result;

  // Calculate initial average gains and losses
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i++) {
    const change = data[i].close - data[i - 1].close;
    if (change > 0) {
      avgGain += change;
    } else {
      avgLoss += Math.abs(change);
    }
  }

  avgGain /= period;
  avgLoss /= period;

  // First RSI value
  const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({
    time: data[period].time,
    value: 100 - 100 / (1 + rs),
  });

  // Calculate remaining RSI values using smoothed averages
  for (let i = period + 1; i < data.length; i++) {
    const change = data[i].close - data[i - 1].close;
    let currentGain = 0;
    let currentLoss = 0;

    if (change > 0) {
      currentGain = change;
    } else {
      currentLoss = Math.abs(change);
    }

    avgGain = (avgGain * (period - 1) + currentGain) / period;
    avgLoss = (avgLoss * (period - 1) + currentLoss) / period;

    const rsValue = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result.push({
      time: data[i].time,
      value: 100 - 100 / (1 + rsValue),
    });
  }

  return result;
}

// =============================================================================
// MACD (Moving Average Convergence Divergence)
// =============================================================================

export interface MACDResult {
  macd: LineData[];
  signal: LineData[];
  histogram: LineData[];
}

/**
 * Calculate MACD
 * @param data - OHLC data array
 * @param fastPeriod - Fast EMA period (default 12)
 * @param slowPeriod - Slow EMA period (default 26)
 * @param signalPeriod - Signal line period (default 9)
 * @returns Object with MACD line, signal line, and histogram
 */
export function calculateMACD(
  data: OHLCData[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): MACDResult {
  const fastEMA = calculateEMA(data, fastPeriod);
  const slowEMA = calculateEMA(data, slowPeriod);

  // Align EMAs by time
  const macdLine: LineData[] = [];
  const slowStartIndex = slowPeriod - fastPeriod;

  for (let i = 0; i < slowEMA.length; i++) {
    const fastIndex = i + slowStartIndex;
    if (fastIndex >= 0 && fastIndex < fastEMA.length) {
      macdLine.push({
        time: slowEMA[i].time,
        value: fastEMA[fastIndex].value - slowEMA[i].value,
      });
    }
  }

  // Calculate signal line (EMA of MACD)
  const signalLine: LineData[] = [];
  const histogram: LineData[] = [];

  if (macdLine.length >= signalPeriod) {
    const multiplier = 2 / (signalPeriod + 1);

    // Initial SMA for signal
    let sum = 0;
    for (let i = 0; i < signalPeriod; i++) {
      sum += macdLine[i].value;
    }
    let signal = sum / signalPeriod;

    signalLine.push({ time: macdLine[signalPeriod - 1].time, value: signal });
    histogram.push({
      time: macdLine[signalPeriod - 1].time,
      value: macdLine[signalPeriod - 1].value - signal,
    });

    // Calculate remaining signal values
    for (let i = signalPeriod; i < macdLine.length; i++) {
      signal = (macdLine[i].value - signal) * multiplier + signal;
      signalLine.push({ time: macdLine[i].time, value: signal });
      histogram.push({ time: macdLine[i].time, value: macdLine[i].value - signal });
    }
  }

  return {
    macd: macdLine,
    signal: signalLine,
    histogram,
  };
}

// =============================================================================
// Volume Weighted Average Price (VWAP)
// =============================================================================

/**
 * Calculate Volume Weighted Average Price
 * @param data - OHLC data array with volume
 * @returns Array of VWAP values
 */
export function calculateVWAP(data: OHLCData[]): LineData[] {
  const result: LineData[] = [];
  let cumulativeTPV = 0; // Typical Price * Volume
  let cumulativeVolume = 0;

  for (const bar of data) {
    if (bar.volume === undefined || bar.volume === 0) continue;

    const typicalPrice = (bar.high + bar.low + bar.close) / 3;
    cumulativeTPV += typicalPrice * bar.volume;
    cumulativeVolume += bar.volume;

    if (cumulativeVolume > 0) {
      result.push({
        time: bar.time,
        value: cumulativeTPV / cumulativeVolume,
      });
    }
  }

  return result;
}
