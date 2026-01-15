/**
 * Cost Tracking Context
 *
 * Global state for AI usage and cost tracking.
 */

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useMemo,
  useEffect,
  type ReactNode,
} from 'react';
import type {
  CostState,
  UsageRecord,
  UsageSummary,
  BudgetConfig,
  BudgetStatus,
  BudgetAlert,
  AIProvider,
} from './types';
import { calculateCost, getProviderFromModel } from './types';

// =============================================================================
// Initial State
// =============================================================================

const STORAGE_KEY = 'cyntra:cost-records';
const BUDGET_KEY = 'cyntra:cost-budget';

const defaultBudget: BudgetConfig = {
  alertThreshold: 80,
};

const initialState: CostState = {
  records: [],
  summary: null,
  budget: defaultBudget,
  budgetStatus: {
    monthlySpent: 0,
    monthlyPercentage: 0,
    dailySpent: 0,
    dailyPercentage: 0,
    isOverBudget: false,
    alerts: [],
  },
  loading: true,
  error: null,
};

// =============================================================================
// Actions
// =============================================================================

type CostAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_RECORDS'; payload: UsageRecord[] }
  | { type: 'ADD_RECORD'; payload: UsageRecord }
  | { type: 'SET_BUDGET'; payload: BudgetConfig }
  | { type: 'SET_SUMMARY'; payload: UsageSummary }
  | { type: 'SET_BUDGET_STATUS'; payload: BudgetStatus }
  | { type: 'ACKNOWLEDGE_ALERT'; payload: string }
  | { type: 'CLEAR_RECORDS' };

function costReducer(state: CostState, action: CostAction): CostState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'SET_RECORDS':
      return { ...state, records: action.payload };
    case 'ADD_RECORD':
      return { ...state, records: [action.payload, ...state.records] };
    case 'SET_BUDGET':
      return { ...state, budget: action.payload };
    case 'SET_SUMMARY':
      return { ...state, summary: action.payload };
    case 'SET_BUDGET_STATUS':
      return { ...state, budgetStatus: action.payload };
    case 'ACKNOWLEDGE_ALERT':
      return {
        ...state,
        budgetStatus: {
          ...state.budgetStatus,
          alerts: state.budgetStatus.alerts.map((a) =>
            a.id === action.payload ? { ...a, acknowledged: true } : a
          ),
        },
      };
    case 'CLEAR_RECORDS':
      return { ...state, records: [] };
    default:
      return state;
  }
}

// =============================================================================
// Context
// =============================================================================

interface CostContextValue {
  state: CostState;

  // Record usage
  recordUsage: (
    model: string,
    inputTokens: number,
    outputTokens: number,
    options?: { source?: UsageRecord['source']; taskId?: string; latencyMs?: number }
  ) => void;

  // Budget management
  setBudget: (budget: Partial<BudgetConfig>) => void;
  acknowledgeAlert: (alertId: string) => void;

  // Data management
  refreshSummary: (period?: 'day' | 'week' | 'month' | 'all') => void;
  exportRecords: (format: 'csv' | 'json') => string;
  clearRecords: () => void;

  // Queries
  getUsageByProvider: () => Record<AIProvider, number>;
  getUsageByModel: () => Record<string, number>;
  getDailySpend: (days?: number) => Array<{ date: string; cost: number }>;
}

const CostContext = createContext<CostContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

export function CostProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(costReducer, initialState);

  // Load records from localStorage on mount
  useEffect(() => {
    try {
      const storedRecords = localStorage.getItem(STORAGE_KEY);
      if (storedRecords) {
        const records: UsageRecord[] = JSON.parse(storedRecords);
        dispatch({ type: 'SET_RECORDS', payload: records });
      }

      const storedBudget = localStorage.getItem(BUDGET_KEY);
      if (storedBudget) {
        const budget: BudgetConfig = JSON.parse(storedBudget);
        dispatch({ type: 'SET_BUDGET', payload: budget });
      }
    } catch (error) {
      console.error('Failed to load cost records:', error);
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, []);

  // Persist records when they change
  useEffect(() => {
    if (!state.loading) {
      try {
        // Keep only last 1000 records to avoid storage bloat
        const recordsToStore = state.records.slice(0, 1000);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(recordsToStore));
      } catch (error) {
        console.error('Failed to persist cost records:', error);
      }
    }
  }, [state.records, state.loading]);

  // Recalculate summary and budget status when records change
  useEffect(() => {
    if (state.loading) return;

    const summary = calculateSummary(state.records, 'month');
    dispatch({ type: 'SET_SUMMARY', payload: summary });

    const budgetStatus = calculateBudgetStatus(state.records, state.budget);
    dispatch({ type: 'SET_BUDGET_STATUS', payload: budgetStatus });
  }, [state.records, state.budget, state.loading]);

  // Record usage
  const recordUsage = useCallback(
    (
      model: string,
      inputTokens: number,
      outputTokens: number,
      options?: { source?: UsageRecord['source']; taskId?: string; latencyMs?: number }
    ) => {
      const provider = getProviderFromModel(model);
      const cost = calculateCost(model, inputTokens, outputTokens);

      const record: UsageRecord = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        provider,
        model,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        cost,
        source: options?.source || 'manual',
        taskId: options?.taskId,
        latencyMs: options?.latencyMs,
      };

      dispatch({ type: 'ADD_RECORD', payload: record });
    },
    []
  );

  // Set budget
  const setBudget = useCallback((budget: Partial<BudgetConfig>) => {
    const newBudget = { ...state.budget, ...budget };
    dispatch({ type: 'SET_BUDGET', payload: newBudget });
    localStorage.setItem(BUDGET_KEY, JSON.stringify(newBudget));
  }, [state.budget]);

  // Acknowledge alert
  const acknowledgeAlert = useCallback((alertId: string) => {
    dispatch({ type: 'ACKNOWLEDGE_ALERT', payload: alertId });
  }, []);

  // Refresh summary
  const refreshSummary = useCallback(
    (period: 'day' | 'week' | 'month' | 'all' = 'month') => {
      const summary = calculateSummary(state.records, period);
      dispatch({ type: 'SET_SUMMARY', payload: summary });
    },
    [state.records]
  );

  // Export records
  const exportRecords = useCallback(
    (format: 'csv' | 'json'): string => {
      if (format === 'json') {
        return JSON.stringify(state.records, null, 2);
      }

      // CSV format
      const headers = [
        'timestamp',
        'provider',
        'model',
        'inputTokens',
        'outputTokens',
        'cost',
        'source',
        'taskId',
      ];
      const rows = state.records.map((r) =>
        [r.timestamp, r.provider, r.model, r.inputTokens, r.outputTokens, r.cost, r.source, r.taskId || ''].join(',')
      );
      return [headers.join(','), ...rows].join('\n');
    },
    [state.records]
  );

  // Clear records
  const clearRecords = useCallback(() => {
    dispatch({ type: 'CLEAR_RECORDS' });
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  // Get usage by provider
  const getUsageByProvider = useCallback((): Record<AIProvider, number> => {
    const result: Record<AIProvider, number> = {
      anthropic: 0,
      openai: 0,
      google: 0,
      mistral: 0,
      groq: 0,
      together: 0,
      replicate: 0,
      huggingface: 0,
    };

    for (const record of state.records) {
      result[record.provider] = (result[record.provider] || 0) + record.cost;
    }

    return result;
  }, [state.records]);

  // Get usage by model
  const getUsageByModel = useCallback((): Record<string, number> => {
    const result: Record<string, number> = {};
    for (const record of state.records) {
      result[record.model] = (result[record.model] || 0) + record.cost;
    }
    return result;
  }, [state.records]);

  // Get daily spend
  const getDailySpend = useCallback(
    (days = 30): Array<{ date: string; cost: number }> => {
      const now = new Date();
      const result: Record<string, number> = {};

      // Initialize all days
      for (let i = 0; i < days; i++) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        const dateStr = date.toISOString().split('T')[0];
        result[dateStr] = 0;
      }

      // Aggregate costs
      for (const record of state.records) {
        const dateStr = record.timestamp.split('T')[0];
        if (result[dateStr] !== undefined) {
          result[dateStr] += record.cost;
        }
      }

      return Object.entries(result)
        .map(([date, cost]) => ({ date, cost }))
        .sort((a, b) => a.date.localeCompare(b.date));
    },
    [state.records]
  );

  const value = useMemo(
    () => ({
      state,
      recordUsage,
      setBudget,
      acknowledgeAlert,
      refreshSummary,
      exportRecords,
      clearRecords,
      getUsageByProvider,
      getUsageByModel,
      getDailySpend,
    }),
    [
      state,
      recordUsage,
      setBudget,
      acknowledgeAlert,
      refreshSummary,
      exportRecords,
      clearRecords,
      getUsageByProvider,
      getUsageByModel,
      getDailySpend,
    ]
  );

  return <CostContext.Provider value={value}>{children}</CostContext.Provider>;
}

// =============================================================================
// Hooks
// =============================================================================

export function useCost(): CostContextValue {
  const context = useContext(CostContext);
  if (!context) {
    throw new Error('useCost must be used within CostProvider');
  }
  return context;
}

export function useBudgetStatus() {
  const { state } = useCost();
  return state.budgetStatus;
}

export function useCostSummary() {
  const { state } = useCost();
  return state.summary;
}

// =============================================================================
// Helper Functions
// =============================================================================

function calculateSummary(records: UsageRecord[], period: 'day' | 'week' | 'month' | 'all'): UsageSummary {
  const now = new Date();
  let periodStart: Date;

  switch (period) {
    case 'day':
      periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case 'week':
      periodStart = new Date(now);
      periodStart.setDate(periodStart.getDate() - 7);
      break;
    case 'month':
      periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'all':
    default:
      periodStart = new Date(0);
  }

  const filteredRecords = records.filter((r) => new Date(r.timestamp) >= periodStart);

  const summary: UsageSummary = {
    totalCost: 0,
    totalTokens: 0,
    totalRequests: filteredRecords.length,
    periodStart: periodStart.toISOString(),
    periodEnd: now.toISOString(),
    byProvider: {} as Record<AIProvider, any>,
    byModel: {},
    bySource: {},
    dailyUsage: [],
  };

  // Aggregate by provider, model, and source
  for (const record of filteredRecords) {
    summary.totalCost += record.cost;
    summary.totalTokens += record.totalTokens;

    // By provider
    if (!summary.byProvider[record.provider]) {
      summary.byProvider[record.provider] = {
        provider: record.provider,
        cost: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        requests: 0,
        percentage: 0,
      };
    }
    summary.byProvider[record.provider].cost += record.cost;
    summary.byProvider[record.provider].inputTokens += record.inputTokens;
    summary.byProvider[record.provider].outputTokens += record.outputTokens;
    summary.byProvider[record.provider].totalTokens += record.totalTokens;
    summary.byProvider[record.provider].requests += 1;

    // By model
    if (!summary.byModel[record.model]) {
      summary.byModel[record.model] = {
        model: record.model,
        provider: record.provider,
        cost: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        requests: 0,
        percentage: 0,
      };
    }
    summary.byModel[record.model].cost += record.cost;
    summary.byModel[record.model].inputTokens += record.inputTokens;
    summary.byModel[record.model].outputTokens += record.outputTokens;
    summary.byModel[record.model].totalTokens += record.totalTokens;
    summary.byModel[record.model].requests += 1;

    // By source
    if (!summary.bySource[record.source]) {
      summary.bySource[record.source] = {
        source: record.source,
        cost: 0,
        tokens: 0,
        requests: 0,
        percentage: 0,
      };
    }
    summary.bySource[record.source].cost += record.cost;
    summary.bySource[record.source].tokens += record.totalTokens;
    summary.bySource[record.source].requests += 1;
  }

  // Calculate percentages
  for (const provider of Object.values(summary.byProvider)) {
    provider.percentage = summary.totalCost > 0 ? (provider.cost / summary.totalCost) * 100 : 0;
  }
  for (const model of Object.values(summary.byModel)) {
    model.percentage = summary.totalCost > 0 ? (model.cost / summary.totalCost) * 100 : 0;
  }
  for (const source of Object.values(summary.bySource)) {
    source.percentage = summary.totalCost > 0 ? (source.cost / summary.totalCost) * 100 : 0;
  }

  return summary;
}

function calculateBudgetStatus(records: UsageRecord[], budget: BudgetConfig): BudgetStatus {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const monthlyRecords = records.filter((r) => new Date(r.timestamp) >= monthStart);
  const dailyRecords = records.filter((r) => new Date(r.timestamp) >= dayStart);

  const monthlySpent = monthlyRecords.reduce((sum, r) => sum + r.cost, 0);
  const dailySpent = dailyRecords.reduce((sum, r) => sum + r.cost, 0);

  const monthlyPercentage = budget.monthlyLimit
    ? (monthlySpent / budget.monthlyLimit) * 100
    : 0;
  const dailyPercentage = budget.dailyLimit
    ? (dailySpent / budget.dailyLimit) * 100
    : 0;

  const alerts: BudgetAlert[] = [];

  // Check monthly budget
  if (budget.monthlyLimit) {
    if (monthlySpent >= budget.monthlyLimit) {
      alerts.push({
        id: `monthly-exceeded-${now.getMonth()}`,
        type: 'critical',
        message: `Monthly budget exceeded: $${monthlySpent.toFixed(2)} / $${budget.monthlyLimit}`,
        timestamp: now.toISOString(),
        acknowledged: false,
      });
    } else if (monthlyPercentage >= budget.alertThreshold) {
      alerts.push({
        id: `monthly-warning-${now.getMonth()}`,
        type: 'warning',
        message: `Monthly budget at ${monthlyPercentage.toFixed(0)}%: $${monthlySpent.toFixed(2)} / $${budget.monthlyLimit}`,
        timestamp: now.toISOString(),
        acknowledged: false,
      });
    }
  }

  // Check daily budget
  if (budget.dailyLimit) {
    if (dailySpent >= budget.dailyLimit) {
      alerts.push({
        id: `daily-exceeded-${dayStart.toISOString()}`,
        type: 'critical',
        message: `Daily budget exceeded: $${dailySpent.toFixed(2)} / $${budget.dailyLimit}`,
        timestamp: now.toISOString(),
        acknowledged: false,
      });
    }
  }

  return {
    monthlySpent,
    monthlyLimit: budget.monthlyLimit,
    monthlyPercentage,
    dailySpent,
    dailyLimit: budget.dailyLimit,
    dailyPercentage,
    isOverBudget:
      (budget.monthlyLimit ? monthlySpent >= budget.monthlyLimit : false) ||
      (budget.dailyLimit ? dailySpent >= budget.dailyLimit : false),
    alerts,
  };
}
