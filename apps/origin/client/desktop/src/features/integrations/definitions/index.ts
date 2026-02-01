/**
 * Integration Definitions Index
 *
 * Exports all integration definitions organized by category.
 */

import type { IntegrationDefinition, IntegrationCategory } from '../types';

// Category imports
import { aiProviders } from './ai-providers';
import { codingTools } from './coding-tools';
import { threeGeneration } from './3d-generation';
import { cloudInfra } from './cloud-infra';
import { devTools } from './dev-tools';
import { communication } from './communication';
import { cyntraIntegrations } from './cyntra';

// Re-export individual integrations for direct access
export * from './ai-providers';
export * from './coding-tools';
export * from './3d-generation';
export * from './cloud-infra';
export * from './dev-tools';
export * from './communication';
export * from './cyntra';

/**
 * All integrations organized by category
 */
export const integrationsByCategory: Record<IntegrationCategory, IntegrationDefinition[]> = {
  ai_providers: aiProviders,
  coding_tools: codingTools,
  '3d_generation': threeGeneration,
  cloud_infra: cloudInfra,
  dev_tools: devTools,
  communication: communication,
  cyntra: cyntraIntegrations,
};

/**
 * Flat array of all integrations
 */
export const allIntegrations: IntegrationDefinition[] = [
  ...aiProviders,
  ...codingTools,
  ...threeGeneration,
  ...cloudInfra,
  ...devTools,
  ...communication,
  ...cyntraIntegrations,
];

/**
 * Map of integration ID to definition for quick lookup
 */
export const integrationRegistry: Map<string, IntegrationDefinition> = new Map(
  allIntegrations.map((def) => [def.id, def])
);

/**
 * Get integration definition by ID
 */
export function getIntegration(id: string): IntegrationDefinition | undefined {
  return integrationRegistry.get(id);
}

/**
 * Get integrations by category
 */
export function getIntegrationsByCategory(category: IntegrationCategory): IntegrationDefinition[] {
  return integrationsByCategory[category] || [];
}

/**
 * Get integrations by capability
 */
export function getIntegrationsByCapability(
  capability: IntegrationDefinition['capabilities'][number]
): IntegrationDefinition[] {
  return allIntegrations.filter((def) => def.capabilities.includes(capability));
}

/**
 * Search integrations by name or description
 */
export function searchIntegrations(query: string): IntegrationDefinition[] {
  const q = query.toLowerCase();
  return allIntegrations.filter(
    (def) =>
      def.name.toLowerCase().includes(q) ||
      def.description.toLowerCase().includes(q) ||
      def.id.toLowerCase().includes(q)
  );
}

/**
 * Get total count of integrations
 */
export const integrationCount = allIntegrations.length;

/**
 * Category display order
 */
export const categoryOrder: IntegrationCategory[] = [
  'cyntra',
  'ai_providers',
  'coding_tools',
  '3d_generation',
  'cloud_infra',
  'dev_tools',
  'communication',
];
