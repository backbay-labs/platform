/**
 * AI Cost Dashboard
 *
 * Visual dashboard for tracking AI usage and costs across providers.
 */

import React, { useState, useMemo } from 'react';
import { useCost, useBudgetStatus, useCostSummary } from './context';
import type { AIProvider } from './types';

type TimePeriod = 'day' | 'week' | 'month' | 'all';

const PROVIDER_COLORS: Record<AIProvider, string> = {
  anthropic: '#d97706', // amber
  openai: '#10b981', // emerald
  google: '#3b82f6', // blue
  mistral: '#8b5cf6', // violet
  groq: '#ec4899', // pink
  together: '#06b6d4', // cyan
  replicate: '#f43f5e', // rose
  huggingface: '#fbbf24', // yellow
};

const PROVIDER_NAMES: Record<AIProvider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
  mistral: 'Mistral',
  groq: 'Groq',
  together: 'Together',
  replicate: 'Replicate',
  huggingface: 'HuggingFace',
};

export function CostDashboard() {
  const { state, setBudget, getDailySpend, exportRecords, refreshSummary } = useCost();
  const budgetStatus = useBudgetStatus();
  const summary = useCostSummary();

  const [period, setPeriod] = useState<TimePeriod>('month');
  const [showBudgetModal, setShowBudgetModal] = useState(false);

  // Refresh summary when period changes
  React.useEffect(() => {
    refreshSummary(period);
  }, [period, refreshSummary]);

  const dailySpend = useMemo(() => getDailySpend(30), [getDailySpend]);

  // Calculate max daily spend for chart scaling
  const maxDailySpend = useMemo(() => {
    return Math.max(...dailySpend.map((d) => d.cost), 0.01);
  }, [dailySpend]);

  // Provider breakdown sorted by cost
  const providerBreakdown = useMemo(() => {
    if (!summary) return [];
    return Object.values(summary.byProvider)
      .filter((p) => p.cost > 0)
      .sort((a, b) => b.cost - a.cost);
  }, [summary]);

  // Model breakdown sorted by cost
  const modelBreakdown = useMemo(() => {
    if (!summary) return [];
    return Object.values(summary.byModel)
      .filter((m) => m.cost > 0)
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 10);
  }, [summary]);

  // Source breakdown
  const sourceBreakdown = useMemo(() => {
    if (!summary) return [];
    return Object.values(summary.bySource)
      .filter((s) => s.cost > 0)
      .sort((a, b) => b.cost - a.cost);
  }, [summary]);

  const handleExport = (format: 'csv' | 'json') => {
    const data = exportRecords(format);
    const blob = new Blob([data], { type: format === 'json' ? 'application/json' : 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyntra-costs-${new Date().toISOString().split('T')[0]}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (state.loading) {
    return (
      <div className="cost-dashboard cost-dashboard--loading">
        <div className="cost-dashboard__loading">Loading cost data...</div>
      </div>
    );
  }

  return (
    <div className="cost-dashboard">
      {/* Header */}
      <header className="cost-dashboard__header">
        <div className="cost-dashboard__title">
          <h1>AI Usage & Costs</h1>
          <span className="cost-dashboard__subtitle">
            Track spending across all AI providers
          </span>
        </div>

        <div className="cost-dashboard__controls">
          <select
            className="cost-dashboard__period-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value as TimePeriod)}
          >
            <option value="day">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="all">All Time</option>
          </select>

          <button
            className="cost-dashboard__btn"
            onClick={() => setShowBudgetModal(true)}
          >
            💰 Budget
          </button>

          <div className="cost-dashboard__export">
            <button
              className="cost-dashboard__btn cost-dashboard__btn--secondary"
              onClick={() => handleExport('csv')}
            >
              Export CSV
            </button>
          </div>
        </div>
      </header>

      {/* Budget Alert */}
      {budgetStatus.alerts.filter((a) => !a.acknowledged).length > 0 && (
        <div className="cost-dashboard__alerts">
          {budgetStatus.alerts
            .filter((a) => !a.acknowledged)
            .map((alert) => (
              <div
                key={alert.id}
                className={`cost-dashboard__alert cost-dashboard__alert--${alert.type}`}
              >
                <span>{alert.type === 'critical' ? '🚨' : '⚠️'}</span>
                <span>{alert.message}</span>
              </div>
            ))}
        </div>
      )}

      {/* Summary Cards */}
      <div className="cost-dashboard__summary">
        <div className="cost-dashboard__card cost-dashboard__card--primary">
          <div className="cost-dashboard__card-label">Total Spend</div>
          <div className="cost-dashboard__card-value">
            ${(summary?.totalCost || 0).toFixed(2)}
          </div>
          {budgetStatus.monthlyLimit && (
            <div className="cost-dashboard__card-sub">
              of ${budgetStatus.monthlyLimit.toFixed(2)} monthly
            </div>
          )}
        </div>

        <div className="cost-dashboard__card">
          <div className="cost-dashboard__card-label">Total Tokens</div>
          <div className="cost-dashboard__card-value">
            {((summary?.totalTokens || 0) / 1000).toFixed(1)}K
          </div>
          <div className="cost-dashboard__card-sub">
            {summary?.totalRequests || 0} requests
          </div>
        </div>

        <div className="cost-dashboard__card">
          <div className="cost-dashboard__card-label">Today</div>
          <div className="cost-dashboard__card-value">
            ${budgetStatus.dailySpent.toFixed(2)}
          </div>
          {budgetStatus.dailyLimit && (
            <div className="cost-dashboard__card-sub">
              {budgetStatus.dailyPercentage.toFixed(0)}% of daily
            </div>
          )}
        </div>

        <div className="cost-dashboard__card">
          <div className="cost-dashboard__card-label">Avg/Day</div>
          <div className="cost-dashboard__card-value">
            ${(dailySpend.length > 0
              ? dailySpend.reduce((s, d) => s + d.cost, 0) / dailySpend.length
              : 0
            ).toFixed(2)}
          </div>
          <div className="cost-dashboard__card-sub">over 30 days</div>
        </div>
      </div>

      {/* Budget Progress Bar */}
      {budgetStatus.monthlyLimit && (
        <div className="cost-dashboard__budget-bar">
          <div className="cost-dashboard__budget-header">
            <span>Monthly Budget</span>
            <span>
              ${budgetStatus.monthlySpent.toFixed(2)} / ${budgetStatus.monthlyLimit.toFixed(2)}
            </span>
          </div>
          <div className="cost-dashboard__budget-track">
            <div
              className={`cost-dashboard__budget-fill ${
                budgetStatus.monthlyPercentage >= 100
                  ? 'cost-dashboard__budget-fill--danger'
                  : budgetStatus.monthlyPercentage >= 80
                    ? 'cost-dashboard__budget-fill--warning'
                    : ''
              }`}
              style={{ width: `${Math.min(budgetStatus.monthlyPercentage, 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Charts Section */}
      <div className="cost-dashboard__charts">
        {/* Provider Breakdown */}
        <div className="cost-dashboard__section">
          <h2>By Provider</h2>
          {providerBreakdown.length === 0 ? (
            <div className="cost-dashboard__empty">No usage recorded yet</div>
          ) : (
            <div className="cost-dashboard__provider-bars">
              {providerBreakdown.map((provider) => (
                <div key={provider.provider} className="cost-dashboard__provider-row">
                  <div className="cost-dashboard__provider-info">
                    <span
                      className="cost-dashboard__provider-dot"
                      style={{ backgroundColor: PROVIDER_COLORS[provider.provider] }}
                    />
                    <span className="cost-dashboard__provider-name">
                      {PROVIDER_NAMES[provider.provider]}
                    </span>
                  </div>
                  <div className="cost-dashboard__provider-bar-container">
                    <div
                      className="cost-dashboard__provider-bar"
                      style={{
                        width: `${provider.percentage}%`,
                        backgroundColor: PROVIDER_COLORS[provider.provider],
                      }}
                    />
                  </div>
                  <div className="cost-dashboard__provider-cost">
                    ${provider.cost.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Daily Spend Chart */}
            <div className="cost-dashboard__section">
              <h2>Daily Spend (30 days)</h2>
              <div className="cost-dashboard__chart">
            {dailySpend.map((day) => (
                  <div
                    key={day.date}
                    className="cost-dashboard__chart-bar"
                    title={`${day.date}: $${day.cost.toFixed(2)}`}
              >
                <div
                  className="cost-dashboard__chart-bar-fill"
                  style={{ height: `${(day.cost / maxDailySpend) * 100}%` }}
                />
              </div>
            ))}
          </div>
          <div className="cost-dashboard__chart-labels">
            <span>30 days ago</span>
            <span>Today</span>
          </div>
        </div>
      </div>

      {/* Details Section */}
      <div className="cost-dashboard__details">
        {/* By Model */}
        <div className="cost-dashboard__section">
          <h2>Top Models</h2>
          {modelBreakdown.length === 0 ? (
            <div className="cost-dashboard__empty">No usage recorded</div>
          ) : (
            <div className="cost-dashboard__table">
              <div className="cost-dashboard__table-header">
                <span>Model</span>
                <span>Tokens</span>
                <span>Cost</span>
              </div>
              {modelBreakdown.map((model) => (
                <div key={model.model} className="cost-dashboard__table-row">
                  <span className="cost-dashboard__model-name">
                    <span
                      className="cost-dashboard__provider-dot"
                      style={{ backgroundColor: PROVIDER_COLORS[model.provider] }}
                    />
                    {model.model}
                  </span>
                  <span>{(model.totalTokens / 1000).toFixed(1)}K</span>
                  <span>${model.cost.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* By Source */}
        <div className="cost-dashboard__section">
          <h2>By Source</h2>
          {sourceBreakdown.length === 0 ? (
            <div className="cost-dashboard__empty">No usage recorded</div>
          ) : (
            <div className="cost-dashboard__source-list">
              {sourceBreakdown.map((source) => (
                <div key={source.source} className="cost-dashboard__source-item">
                  <span className="cost-dashboard__source-name">{source.source}</span>
                  <span className="cost-dashboard__source-requests">
                    {source.requests} requests
                  </span>
                  <span className="cost-dashboard__source-cost">
                    ${source.cost.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Budget Modal */}
      {showBudgetModal && (
        <BudgetModal
          budget={state.budget}
          onSave={(budget) => {
            setBudget(budget);
            setShowBudgetModal(false);
          }}
          onClose={() => setShowBudgetModal(false)}
        />
      )}
    </div>
  );
}

// =============================================================================
// Budget Modal
// =============================================================================

interface BudgetModalProps {
  budget: { monthlyLimit?: number; dailyLimit?: number; alertThreshold: number };
  onSave: (budget: { monthlyLimit?: number; dailyLimit?: number; alertThreshold: number }) => void;
  onClose: () => void;
}

function BudgetModal({ budget, onSave, onClose }: BudgetModalProps) {
  const [monthlyLimit, setMonthlyLimit] = useState(budget.monthlyLimit?.toString() || '');
  const [dailyLimit, setDailyLimit] = useState(budget.dailyLimit?.toString() || '');
  const [alertThreshold, setAlertThreshold] = useState(budget.alertThreshold.toString());

  const handleSave = () => {
    onSave({
      monthlyLimit: monthlyLimit ? parseFloat(monthlyLimit) : undefined,
      dailyLimit: dailyLimit ? parseFloat(dailyLimit) : undefined,
      alertThreshold: parseInt(alertThreshold) || 80,
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="cost-budget-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cost-budget-modal__header">
          <h2>Budget Settings</h2>
          <button className="cost-budget-modal__close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="cost-budget-modal__content">
          <div className="cost-budget-modal__field">
            <label>Monthly Limit ($)</label>
            <input
              type="number"
              value={monthlyLimit}
              onChange={(e) => setMonthlyLimit(e.target.value)}
              placeholder="e.g., 100"
              step="10"
              min="0"
            />
            <span className="cost-budget-modal__hint">Leave empty for no limit</span>
          </div>

          <div className="cost-budget-modal__field">
            <label>Daily Limit ($)</label>
            <input
              type="number"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              placeholder="e.g., 10"
              step="1"
              min="0"
            />
            <span className="cost-budget-modal__hint">Leave empty for no limit</span>
          </div>

          <div className="cost-budget-modal__field">
            <label>Alert Threshold (%)</label>
            <input
              type="number"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(e.target.value)}
              placeholder="80"
              step="5"
              min="50"
              max="100"
            />
            <span className="cost-budget-modal__hint">Show warning when usage reaches this %</span>
          </div>
        </div>

        <div className="cost-budget-modal__footer">
          <button className="cost-budget-modal__btn cost-budget-modal__btn--secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="cost-budget-modal__btn cost-budget-modal__btn--primary" onClick={handleSave}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

export default CostDashboard;
