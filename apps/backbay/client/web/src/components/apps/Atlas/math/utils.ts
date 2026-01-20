'use client';

/**
 * Math utilities for Atlas visualizations
 */

/** Color gradient for volatility (blue low -> red high) */
export function volToColor(normalizedVol: number): string {
  // Clamp to 0-1
  const v = Math.max(0, Math.min(1, normalizedVol));

  // Blue (low vol) -> Cyan -> Yellow -> Red (high vol)
  if (v < 0.33) {
    const t = v / 0.33;
    return `rgb(${Math.round(30 + t * 30)}, ${Math.round(100 + t * 155)}, ${Math.round(200 - t * 50)})`;
  } else if (v < 0.66) {
    const t = (v - 0.33) / 0.33;
    return `rgb(${Math.round(60 + t * 195)}, ${Math.round(255 - t * 55)}, ${Math.round(150 - t * 100)})`;
  } else {
    const t = (v - 0.66) / 0.34;
    return `rgb(${Math.round(255)}, ${Math.round(200 - t * 150)}, ${Math.round(50 - t * 50)})`;
  }
}

/** Convert hex color to RGB array */
export function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [1, 1, 1];
  return [
    parseInt(result[1], 16) / 255,
    parseInt(result[2], 16) / 255,
    parseInt(result[3], 16) / 255,
  ];
}

/** Linear interpolation */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Clamp value between min and max */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Generate range of numbers */
export function range(start: number, end: number, step: number = 1): number[] {
  const result: number[] = [];
  for (let i = start; i <= end; i += step) {
    result.push(i);
  }
  return result;
}

/** Black-Scholes call option price */
export function blackScholesCall(
  S: number,  // Spot price
  K: number,  // Strike price
  T: number,  // Time to expiry (years)
  r: number,  // Risk-free rate
  sigma: number // Volatility
): number {
  // Validate inputs to prevent NaN from Math.log
  if (S <= 0 || K <= 0 || sigma <= 0) return NaN;
  if (T <= 0) return Math.max(0, S - K);
  // Handle very small T to avoid division issues
  if (T < 1e-10) return Math.max(0, S - K);

  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);

  return S * normalCDF(d1) - K * Math.exp(-r * T) * normalCDF(d2);
}

/** Black-Scholes put option price */
export function blackScholesPut(
  S: number,
  K: number,
  T: number,
  r: number,
  sigma: number
): number {
  // Validate inputs to prevent NaN from Math.log
  if (S <= 0 || K <= 0 || sigma <= 0) return NaN;
  if (T <= 0) return Math.max(0, K - S);
  // Handle very small T to avoid division issues
  if (T < 1e-10) return Math.max(0, K - S);

  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);

  return K * Math.exp(-r * T) * normalCDF(-d2) - S * normalCDF(-d1);
}

/** Standard normal CDF approximation */
export function normalCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);

  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  return 0.5 * (1.0 + sign * y);
}

/** Standard normal PDF */
export function normalPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Delta (call) */
export function delta(S: number, K: number, T: number, r: number, sigma: number): number {
  // Validate inputs to prevent NaN from Math.log
  if (S <= 0 || K <= 0 || sigma <= 0) return NaN;
  if (T <= 0 || T < 1e-10) return S >= K ? 1 : 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  return normalCDF(d1);
}

/** Gamma */
export function gamma(S: number, K: number, T: number, r: number, sigma: number): number {
  // Validate inputs to prevent NaN from Math.log
  if (S <= 0 || K <= 0 || sigma <= 0) return NaN;
  if (T <= 0 || T < 1e-10) return 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  return normalPDF(d1) / (S * sigma * Math.sqrt(T));
}

/** Theta (call, per day) */
export function theta(S: number, K: number, T: number, r: number, sigma: number): number {
  // Validate inputs to prevent NaN from Math.log
  if (S <= 0 || K <= 0 || sigma <= 0) return NaN;
  if (T <= 0 || T < 1e-10) return 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);

  const term1 = -(S * normalPDF(d1) * sigma) / (2 * Math.sqrt(T));
  const term2 = -r * K * Math.exp(-r * T) * normalCDF(d2);

  return (term1 + term2) / 365; // Per day
}

/** Vega (per 1% vol change) */
export function vega(S: number, K: number, T: number, r: number, sigma: number): number {
  // Validate inputs to prevent NaN from Math.log
  if (S <= 0 || K <= 0 || sigma <= 0) return NaN;
  if (T <= 0 || T < 1e-10) return 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  return S * normalPDF(d1) * Math.sqrt(T) / 100; // Per 1% change
}

/** Generate geometric Brownian motion path */
export function generateGBMPath(
  S0: number,      // Initial price
  mu: number,      // Drift
  sigma: number,   // Volatility
  T: number,       // Time horizon
  steps: number    // Number of steps
): number[] {
  const dt = T / steps;
  const path = [S0];
  let S = S0;

  for (let i = 1; i <= steps; i++) {
    const dW = Math.sqrt(dt) * (Math.random() * 2 - 1 + Math.random() * 2 - 1) / Math.sqrt(2);
    S = S * Math.exp((mu - 0.5 * sigma * sigma) * dt + sigma * dW);
    path.push(S);
  }

  return path;
}

/** Generate multiple Monte Carlo paths */
export function generateMonteCarloPaths(
  S0: number,
  mu: number,
  sigma: number,
  T: number,
  steps: number,
  numPaths: number
): number[][] {
  return Array.from({ length: numPaths }, () =>
    generateGBMPath(S0, mu, sigma, T, steps)
  );
}
