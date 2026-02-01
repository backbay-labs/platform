/**
 * UsageView - Detailed usage analytics and limits
 */

import { useStudio } from "../StudioContext";

export function UsageView() {
  const { state, formatPrice, getPlanByTier, openUpgradeModal } = useStudio();
  const { organization, usage, loading } = state;

  if (!organization) return null;

  const plan = getPlanByTier(organization.plan);

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const getUsageStatus = (used: number, limit: number): "normal" | "warning" | "critical" => {
    if (limit === Infinity || limit === -1) return "normal";
    const percent = (used / limit) * 100;
    if (percent >= 90) return "critical";
    if (percent >= 75) return "warning";
    return "normal";
  };

  const formatLimit = (value: number): string => {
    if (value === -1 || value === Infinity) return "Unlimited";
    return value.toLocaleString();
  };

  if (loading.usage) {
    return (
      <div className="usage-view loading">
        <div className="loading-spinner" />
        <span>Loading usage data...</span>
      </div>
    );
  }

  if (!usage) {
    return (
      <div className="usage-view empty">
        <p>No usage data available.</p>
      </div>
    );
  }

  return (
    <div className="usage-view">
      {/* Usage Summary */}
      <section className="usage-summary">
        <h2>Resource Usage</h2>
        <p className="summary-description">
          Track your organization's resource consumption against your plan limits.
        </p>
      </section>

      {/* Main Usage Cards */}
      <div className="usage-cards">
        {/* Realms */}
        <div className={`usage-card ${getUsageStatus(usage.realms.used, usage.realms.limit)}`}>
          <div className="card-header">
            <span className="card-icon">R</span>
            <span className="card-title">Realms</span>
          </div>
          <div className="card-stats">
            <span className="stat-current">{usage.realms.used}</span>
            <span className="stat-separator">/</span>
            <span className="stat-limit">{formatLimit(usage.realms.limit)}</span>
          </div>
          <div className="card-bar">
            <div
              className="bar-fill"
              style={{
                width: usage.realms.limit === Infinity || usage.realms.limit === -1
                  ? "0%"
                  : `${Math.min((usage.realms.used / usage.realms.limit) * 100, 100)}%`,
              }}
            />
          </div>
          <div className="card-description">
            Active realms in your organization
          </div>
        </div>

        {/* Workcells */}
        <div className={`usage-card ${getUsageStatus(usage.workcells.used, usage.workcells.limit)}`}>
          <div className="card-header">
            <span className="card-icon">W</span>
            <span className="card-title">Workcells</span>
          </div>
          <div className="card-stats">
            <span className="stat-current">{usage.workcells.used}</span>
            <span className="stat-separator">/</span>
            <span className="stat-limit">{formatLimit(usage.workcells.limit)}</span>
          </div>
          <div className="card-bar">
            <div
              className="bar-fill"
              style={{
                width: usage.workcells.limit === Infinity || usage.workcells.limit === -1
                  ? "0%"
                  : `${Math.min((usage.workcells.used / usage.workcells.limit) * 100, 100)}%`,
              }}
            />
          </div>
          <div className="card-description">
            Concurrent workcells allowed
          </div>
        </div>

        {/* Team Members */}
        <div className={`usage-card ${getUsageStatus(usage.teamMembers.used, usage.teamMembers.limit)}`}>
          <div className="card-header">
            <span className="card-icon">@</span>
            <span className="card-title">Team Members</span>
          </div>
          <div className="card-stats">
            <span className="stat-current">{usage.teamMembers.used}</span>
            <span className="stat-separator">/</span>
            <span className="stat-limit">{formatLimit(usage.teamMembers.limit)}</span>
          </div>
          <div className="card-bar">
            <div
              className="bar-fill"
              style={{
                width: usage.teamMembers.limit === Infinity || usage.teamMembers.limit === -1
                  ? "0%"
                  : `${Math.min((usage.teamMembers.used / usage.teamMembers.limit) * 100, 100)}%`,
              }}
            />
          </div>
          <div className="card-description">
            Active team members
          </div>
        </div>

        {/* Storage */}
        <div className={`usage-card ${getUsageStatus(usage.storage.usedBytes, usage.storage.limitBytes)}`}>
          <div className="card-header">
            <span className="card-icon">#</span>
            <span className="card-title">Storage</span>
          </div>
          <div className="card-stats">
            <span className="stat-current">{formatBytes(usage.storage.usedBytes)}</span>
            <span className="stat-separator">/</span>
            <span className="stat-limit">{formatBytes(usage.storage.limitBytes)}</span>
          </div>
          <div className="card-bar">
            <div
              className="bar-fill"
              style={{
                width: `${Math.min((usage.storage.usedBytes / usage.storage.limitBytes) * 100, 100)}%`,
              }}
            />
          </div>
          <div className="card-description">
            Asset and artifact storage
          </div>
        </div>
      </div>

      {/* Compute Usage */}
      <section className="compute-usage">
        <h3>Compute Usage</h3>
        <div className="compute-stats">
          <div className="compute-stat">
            <span className="stat-label">This Period</span>
            <span className="stat-value">{usage.compute.currentPeriodMinutes.toLocaleString()} min</span>
          </div>
          <div className="compute-stat">
            <span className="stat-label">Lifetime Total</span>
            <span className="stat-value">{usage.compute.totalMinutes.toLocaleString()} min</span>
          </div>
          <div className="compute-stat">
            <span className="stat-label">Current Spend</span>
            <span className="stat-value">{formatPrice(usage.compute.currentPeriodCostCents)}</span>
          </div>
        </div>
      </section>

      {/* API Usage */}
      <section className="api-usage">
        <h3>API Calls</h3>
        <div className="api-stats">
          <div className="api-stat">
            <span className="stat-label">This Period</span>
            <span className="stat-value">{usage.apiCalls.currentPeriod.toLocaleString()}</span>
          </div>
          <div className="api-stat">
            <span className="stat-label">Lifetime</span>
            <span className="stat-value">{usage.apiCalls.total.toLocaleString()}</span>
          </div>
        </div>
      </section>

      {/* Plan Limits */}
      <section className="plan-limits">
        <h3>Your Plan Limits</h3>
        <div className="limits-table">
          <div className="limit-row header">
            <span className="limit-resource">Resource</span>
            <span className="limit-current">Current</span>
            <span className="limit-max">Limit</span>
            <span className="limit-status">Status</span>
          </div>
          <div className="limit-row">
            <span className="limit-resource">Realms</span>
            <span className="limit-current">{usage.realms.used}</span>
            <span className="limit-max">{formatLimit(usage.realms.limit)}</span>
            <span className={`limit-status ${getUsageStatus(usage.realms.used, usage.realms.limit)}`}>
              {getUsageStatus(usage.realms.used, usage.realms.limit) === "normal" ? "OK" :
               getUsageStatus(usage.realms.used, usage.realms.limit) === "warning" ? "75%+" : "90%+"}
            </span>
          </div>
          <div className="limit-row">
            <span className="limit-resource">Workcells</span>
            <span className="limit-current">{usage.workcells.used}</span>
            <span className="limit-max">{formatLimit(usage.workcells.limit)}</span>
            <span className={`limit-status ${getUsageStatus(usage.workcells.used, usage.workcells.limit)}`}>
              {getUsageStatus(usage.workcells.used, usage.workcells.limit) === "normal" ? "OK" :
               getUsageStatus(usage.workcells.used, usage.workcells.limit) === "warning" ? "75%+" : "90%+"}
            </span>
          </div>
          <div className="limit-row">
            <span className="limit-resource">Team Members</span>
            <span className="limit-current">{usage.teamMembers.used}</span>
            <span className="limit-max">{formatLimit(usage.teamMembers.limit)}</span>
            <span className={`limit-status ${getUsageStatus(usage.teamMembers.used, usage.teamMembers.limit)}`}>
              {getUsageStatus(usage.teamMembers.used, usage.teamMembers.limit) === "normal" ? "OK" :
               getUsageStatus(usage.teamMembers.used, usage.teamMembers.limit) === "warning" ? "75%+" : "90%+"}
            </span>
          </div>
          <div className="limit-row">
            <span className="limit-resource">Storage</span>
            <span className="limit-current">{formatBytes(usage.storage.usedBytes)}</span>
            <span className="limit-max">{formatBytes(usage.storage.limitBytes)}</span>
            <span className={`limit-status ${getUsageStatus(usage.storage.usedBytes, usage.storage.limitBytes)}`}>
              {getUsageStatus(usage.storage.usedBytes, usage.storage.limitBytes) === "normal" ? "OK" :
               getUsageStatus(usage.storage.usedBytes, usage.storage.limitBytes) === "warning" ? "75%+" : "90%+"}
            </span>
          </div>
        </div>
      </section>

      {/* Upgrade CTA */}
      {organization.plan !== "enterprise" && (
        <section className="usage-upgrade">
          <div className="upgrade-content">
            <h3>Need More Resources?</h3>
            <p>Upgrade your plan for higher limits and additional features.</p>
          </div>
          <button className="btn-upgrade" onClick={openUpgradeModal}>
            Upgrade Plan
          </button>
        </section>
      )}
    </div>
  );
}
