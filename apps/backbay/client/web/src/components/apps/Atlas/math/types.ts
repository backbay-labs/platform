/**
 * Types for Atlas math visualizations
 */

/** Point in 3D space */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/** Surface data point */
export interface SurfacePoint {
  strike: number;
  expiry: number;
  value: number;  // IV, price, or other metric
}

/** Volatility surface data */
export interface VolSurfaceData {
  strikes: number[];
  expiries: number[];
  ivs: number[][];  // [strike][expiry]
  spotPrice: number;
  timestamp: number;
}

/** Distribution data */
export interface DistributionData {
  values: number[];
  mean: number;
  stdDev: number;
  bins?: number;
}

/** Monte Carlo result */
export interface MonteCarloResult {
  paths: number[][];
  finalPrices: number[];
  mean: number;
  percentile5: number;
  percentile95: number;
  var95: number;
}

/** Greeks data for a single option */
export interface GreeksData {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  rho?: number;
}

/** Parameter for interactive slider */
export interface SliderParam {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (v: number) => string;
}

/** Animation state for equations */
export interface EquationAnimationState {
  currentTerm: number;
  totalTerms: number;
  isPlaying: boolean;
  speed: number;
}
