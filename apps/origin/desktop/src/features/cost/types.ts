/**
 * AI Cost Tracking Types
 *
 * Types for tracking usage and costs across AI providers.
 */

export type AIProvider = 'anthropic' | 'openai' | 'google' | 'mistral' | 'groq' | 'together' | 'replicate' | 'huggingface';

export interface UsageRecord {
  id: string;
  timestamp: string;
  provider: AIProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  /** Source of the usage (chat, agent, automation) */
  source: 'chat' | 'agent' | 'kernel' | 'playtest' | 'manual';
  /** Optional task or session ID */
  taskId?: string;
  /** Latency in milliseconds */
  latencyMs?: number;
}

export interface DailyUsage {
  date: string;
  totalCost: number;
  totalTokens: number;
  byProvider: Record<AIProvider, { cost: number; tokens: number }>;
  byModel: Record<string, { cost: number; tokens: number }>;
  bySource: Record<string, { cost: number; tokens: number }>;
}

export interface UsageSummary {
  totalCost: number;
  totalTokens: number;
  totalRequests: number;
  periodStart: string;
  periodEnd: string;
  byProvider: Record<AIProvider, ProviderUsage>;
  byModel: Record<string, ModelUsage>;
  bySource: Record<string, SourceUsage>;
  dailyUsage: DailyUsage[];
}

export interface ProviderUsage {
  provider: AIProvider;
  cost: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requests: number;
  percentage: number;
}

export interface ModelUsage {
  model: string;
  provider: AIProvider;
  cost: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requests: number;
  percentage: number;
}

export interface SourceUsage {
  source: string;
  cost: number;
  tokens: number;
  requests: number;
  percentage: number;
}

export interface BudgetConfig {
  /** Monthly budget limit in USD */
  monthlyLimit?: number;
  /** Daily budget limit in USD */
  dailyLimit?: number;
  /** Alert threshold as percentage (0-100) */
  alertThreshold: number;
  /** Per-provider limits */
  providerLimits?: Partial<Record<AIProvider, number>>;
}

export interface BudgetStatus {
  monthlySpent: number;
  monthlyLimit?: number;
  monthlyPercentage: number;
  dailySpent: number;
  dailyLimit?: number;
  dailyPercentage: number;
  isOverBudget: boolean;
  alerts: BudgetAlert[];
}

export interface BudgetAlert {
  id: string;
  type: 'warning' | 'critical';
  message: string;
  timestamp: string;
  acknowledged: boolean;
}

export interface CostState {
  records: UsageRecord[];
  summary: UsageSummary | null;
  budget: BudgetConfig;
  budgetStatus: BudgetStatus;
  loading: boolean;
  error: string | null;
}

// Model pricing (per 1M tokens)
export const MODEL_PRICING: Record<string, { input: number; output: number; provider: AIProvider }> = {
  // Anthropic
  'claude-opus-4-20250514': { input: 15, output: 75, provider: 'anthropic' },
  'claude-sonnet-4-20250514': { input: 3, output: 15, provider: 'anthropic' },
  'claude-3-5-haiku-20241022': { input: 0.25, output: 1.25, provider: 'anthropic' },
  'claude-3-opus-20240229': { input: 15, output: 75, provider: 'anthropic' },
  'claude-3-sonnet-20240229': { input: 3, output: 15, provider: 'anthropic' },
  'claude-3-haiku-20240307': { input: 0.25, output: 1.25, provider: 'anthropic' },

  // OpenAI
  'gpt-4.1': { input: 2, output: 8, provider: 'openai' },
  'gpt-4.1-mini': { input: 0.4, output: 1.6, provider: 'openai' },
  'gpt-4o': { input: 2.5, output: 10, provider: 'openai' },
  'gpt-4o-mini': { input: 0.15, output: 0.6, provider: 'openai' },
  'gpt-4-turbo': { input: 10, output: 30, provider: 'openai' },
  'gpt-4': { input: 30, output: 60, provider: 'openai' },
  'gpt-3.5-turbo': { input: 0.5, output: 1.5, provider: 'openai' },
  'o1': { input: 15, output: 60, provider: 'openai' },
  'o1-mini': { input: 3, output: 12, provider: 'openai' },

  // Google
  'gemini-2.0-flash': { input: 0.1, output: 0.4, provider: 'google' },
  'gemini-1.5-pro': { input: 1.25, output: 5, provider: 'google' },
  'gemini-1.5-flash': { input: 0.075, output: 0.3, provider: 'google' },

  // Mistral
  'mistral-large': { input: 2, output: 6, provider: 'mistral' },
  'mistral-medium': { input: 2.7, output: 8.1, provider: 'mistral' },
  'mistral-small': { input: 0.2, output: 0.6, provider: 'mistral' },

  // Groq
  'llama-3.3-70b-versatile': { input: 0.59, output: 0.79, provider: 'groq' },
  'llama-3.1-8b-instant': { input: 0.05, output: 0.08, provider: 'groq' },
  'mixtral-8x7b-32768': { input: 0.24, output: 0.24, provider: 'groq' },
};

/**
 * Calculate cost for a usage record
 */
export function calculateCost(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const pricing = MODEL_PRICING[model];
  if (!pricing) {
    // Default pricing for unknown models
    return ((inputTokens * 1) + (outputTokens * 3)) / 1_000_000;
  }
  return ((inputTokens * pricing.input) + (outputTokens * pricing.output)) / 1_000_000;
}

/**
 * Get provider from model name
 */
export function getProviderFromModel(model: string): AIProvider {
  const pricing = MODEL_PRICING[model];
  if (pricing) return pricing.provider;

  // Heuristic detection
  if (model.startsWith('claude')) return 'anthropic';
  if (model.startsWith('gpt') || model.startsWith('o1')) return 'openai';
  if (model.startsWith('gemini')) return 'google';
  if (model.startsWith('mistral')) return 'mistral';
  if (model.startsWith('llama') || model.startsWith('mixtral')) return 'groq';

  return 'openai'; // Default fallback
}
