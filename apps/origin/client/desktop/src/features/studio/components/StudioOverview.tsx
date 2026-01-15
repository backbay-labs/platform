/**
 * StudioOverview - Dashboard view with org summary and quick actions
 */

import { useStudio } from "../StudioContext";

export function StudioOverview() {
  const {
    state,
    openUpgradeModal,
    setActiveView,
    formatPrice,
    getPlanByTier,
    isFeatureAvailable,
  } = useStudio();

  const { organization, usage, loading } = state;

  if (!organization) {
    return (
      <div className="studio-loading">
        <div className="loading-spinner" />
        <span>Loading organization...</span>
      </div>
    );
  }

  const plan = getPlanByTier(organization.plan);
  const subscription = organization.subscription;

  const formatLimit = (used: number, limit: number): string => {
    if (limit === Infinity) return `${used} / Unlimited`;
    return `${used} / ${limit}`;
  };

  const getUsagePercent = (used: number, limit: number): number => {
    if (limit === Infinity || limit === 0) return 0;
    return Math.min((used / limit) * 100, 100);
  };

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  return (
    <div className="studio-overview">
      {/* Organization Header */}
      <section className="org-header">
        <div className="org-identity">
          <div className="org-avatar">
            {organization.avatarUrl ? (
              <img src={organization.avatarUrl} alt="" />
            ) : (
              <span className="avatar-placeholder">
                {organization.name.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="org-info">
            <h1 className="org-name">{organization.name}</h1>
            <span className="org-slug">cyntra.io/{organization.slug}</span>
          </div>
        </div>

        <div className="org-plan">
          <span className={`plan-badge ${organization.plan}`}>
            {plan?.displayName || organization.plan}
          </span>
          {organization.plan !== "enterprise" && (
            <button className="btn-upgrade" onClick={openUpgradeModal}>
              Upgrade Plan
            </button>
          )}
        </div>
      </section>

      {/* Subscription Status */}
      {subscription && (
        <section className="subscription-status">
          <div className="status-card">
            <div className="status-header">
              <span className="status-label">Current Period</span>
              <span className={`status-badge ${subscription.status}`}>
                {subscription.status}
              </span>
            </div>
            <div className="status-dates">
              <span>
                {new Date(subscription.currentPeriodStart).toLocaleDateString()} -{" "}
                {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </span>
            </div>
            {subscription.cancelAtPeriodEnd && (
              <div className="cancel-warning">
                Your subscription will end on{" "}
                {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </div>
            )}
          </div>

          <div className="billing-summary">
            <div className="billing-item">
              <span className="billing-label">Plan</span>
              <span className="billing-value">{plan?.displayName}</span>
            </div>
            <div className="billing-item">
              <span className="billing-label">Billing Cycle</span>
              <span className="billing-value capitalize">
                {subscription.billingCycle}
              </span>
            </div>
            <div className="billing-item">
              <span className="billing-label">Next Payment</span>
              <span className="billing-value">
                {plan && formatPrice(
                  subscription.billingCycle === "annual"
                    ? plan.annualPriceCents
                    : plan.monthlyPriceCents
                )}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Usage Overview */}
      <section className="usage-overview">
        <div className="section-header">
          <h2>Usage</h2>
          <button className="btn-link" onClick={() => setActiveView("usage")}>
            View Details
          </button>
        </div>

        {loading.usage ? (
          <div className="usage-loading">Loading usage...</div>
        ) : usage ? (
          <div className="usage-grid">
            <div className="usage-card">
              <div className="usage-header">
                <span className="usage-label">Realms</span>
                <span className="usage-value">
                  {formatLimit(usage.realms.used, usage.realms.limit)}
                </span>
              </div>
              <div className="usage-bar">
                <div
                  className="usage-fill"
                  style={{ width: `${getUsagePercent(usage.realms.used, usage.realms.limit)}%` }}
                />
              </div>
            </div>

            <div className="usage-card">
              <div className="usage-header">
                <span className="usage-label">Workcells</span>
                <span className="usage-value">
                  {formatLimit(usage.workcells.used, usage.workcells.limit)}
                </span>
              </div>
              <div className="usage-bar">
                <div
                  className="usage-fill"
                  style={{ width: `${getUsagePercent(usage.workcells.used, usage.workcells.limit)}%` }}
                />
              </div>
            </div>

            <div className="usage-card">
              <div className="usage-header">
                <span className="usage-label">Team Members</span>
                <span className="usage-value">
                  {formatLimit(usage.teamMembers.used, usage.teamMembers.limit)}
                </span>
              </div>
              <div className="usage-bar">
                <div
                  className="usage-fill"
                  style={{ width: `${getUsagePercent(usage.teamMembers.used, usage.teamMembers.limit)}%` }}
                />
              </div>
            </div>

            <div className="usage-card">
              <div className="usage-header">
                <span className="usage-label">Storage</span>
                <span className="usage-value">
                  {formatBytes(usage.storage.usedBytes)} / {formatBytes(usage.storage.limitBytes)}
                </span>
              </div>
              <div className="usage-bar">
                <div
                  className="usage-fill"
                  style={{ width: `${getUsagePercent(usage.storage.usedBytes, usage.storage.limitBytes)}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="usage-empty">No usage data available</div>
        )}
      </section>

      {/* Quick Actions */}
      <section className="quick-actions">
        <h2>Quick Actions</h2>
        <div className="actions-grid">
          <button className="action-card" onClick={() => setActiveView("team")}>
            <span className="action-icon">@</span>
            <span className="action-label">Manage Team</span>
            <span className="action-count">{organization.members.length} members</span>
          </button>

          <button className="action-card" onClick={() => setActiveView("billing")}>
            <span className="action-icon">$</span>
            <span className="action-label">Billing</span>
            <span className="action-count">
              {subscription ? "Active" : "No subscription"}
            </span>
          </button>

          <button className="action-card" onClick={() => setActiveView("settings")}>
            <span className="action-icon">#</span>
            <span className="action-label">Settings</span>
            <span className="action-count">Organization</span>
          </button>

          {isFeatureAvailable("auditLogs") && (
            <button className="action-card" onClick={() => setActiveView("audit")}>
              <span className="action-icon">=</span>
              <span className="action-label">Audit Log</span>
              <span className="action-count">Activity history</span>
            </button>
          )}
        </div>
      </section>

      {/* Plan Features */}
      <section className="plan-features">
        <h2>Your Plan Features</h2>
        <div className="features-list">
          {plan && (
            <>
              <div className="feature-item available">
                <span className="feature-icon">*</span>
                <span className="feature-text">
                  {plan.features.maxRealms === -1 ? "Unlimited" : plan.features.maxRealms} Realm{plan.features.maxRealms !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="feature-item available">
                <span className="feature-icon">*</span>
                <span className="feature-text">
                  {plan.features.maxWorkcells === -1 ? "Unlimited" : plan.features.maxWorkcells} Workcell{plan.features.maxWorkcells !== 1 ? "s" : ""}
                </span>
              </div>
              <div className={`feature-item ${plan.features.privateVerifiers ? "available" : "locked"}`}>
                <span className="feature-icon">{plan.features.privateVerifiers ? "*" : "-"}</span>
                <span className="feature-text">Private Verifiers</span>
              </div>
              <div className={`feature-item ${plan.features.priorityRouting ? "available" : "locked"}`}>
                <span className="feature-icon">{plan.features.priorityRouting ? "*" : "-"}</span>
                <span className="feature-text">Priority Routing</span>
              </div>
              <div className={`feature-item ${plan.features.apiAccess ? "available" : "locked"}`}>
                <span className="feature-icon">{plan.features.apiAccess ? "*" : "-"}</span>
                <span className="feature-text">API Access</span>
              </div>
              <div className={`feature-item ${plan.features.ssoEnabled ? "available" : "locked"}`}>
                <span className="feature-icon">{plan.features.ssoEnabled ? "*" : "-"}</span>
                <span className="feature-text">SSO / SAML</span>
              </div>
            </>
          )}
        </div>
        {organization.plan !== "enterprise" && (
          <button className="btn-see-plans" onClick={openUpgradeModal}>
            See All Plans
          </button>
        )}
      </section>
    </div>
  );
}
