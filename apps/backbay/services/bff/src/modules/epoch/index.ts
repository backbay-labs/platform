/**
 * Epoch Module
 * Server-side epoch evolution engine for BAIA
 */

export * from './types';
export * from './signals';
export * from './evolution';
export * from './epoch.store';
export { epochRoutes, broadcastEpochUpdate, startEvolutionTicker, stopEvolutionTicker } from './epoch.routes';
