/**
 * PlanSelector - Plan comparison and upgrade flow
 */

import { useState } from "react";
import { useStudio } from "../StudioContext";
import type { PlanTier, BillingCycle, Plan } from "../types";

const FEATURE_LABELS: Record<keyof Plan["features"], string> = {
  maxRealms: "Realms",
  maxWorkcells: "Workcells",
  maxTeamMembers: "Team Members",
  privateVerifiers: "Private Verifiers",
  priorityRouting: "Priority Routing",
  ssoEnabled: "SSO / SAML",
  auditLogs: "Audit Logs",
  customThemes: "Custom Themes",
  dedicatedSupport: "Dedicated Support",
  apiAccess: "API Access",
  advancedAnalytics: "Advanced Analytics",
};

interface PlanSelectorProps {
  onSelect?: (plan: PlanTier, billingCycle: BillingCycle) => void;
  showCurrentPlan?: boolean;
}

export function PlanSelector({ onSelect, showCurrentPlan = true }: PlanSelectorProps) {
  const { state, formatPrice, canUpgradeTo, upgradePlan } = useStudio();
  const { plans, organization, loading } = state;

  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [selectedPlan, setSelectedPlan] = useState<PlanTier | null>(null);

  const currentPlan = organization?.plan || "solo";

  const handleSelect = async (tier: PlanTier) => {
    if (tier === currentPlan) return;

    setSelectedPlan(tier);

    if (onSelect) {
      onSelect(tier, billingCycle);
    } else {
      try {
        await upgradePlan(tier, billingCycle);
      } catch {
        // Error handled in context
      }
    }

    setSelectedPlan(null);
  };

  const getPrice = (plan: Plan): string => {
    if (plan.monthlyPriceCents === 0) return "Free";
    const price = billingCycle === "annual"
      ? plan.annualPriceCents / 12
      : plan.monthlyPriceCents;
    return formatPrice(price);
  };

  const getSavings = (plan: Plan): number | null => {
    if (plan.monthlyPriceCents === 0) return null;
    const monthlyCost = plan.monthlyPriceCents * 12;
    const annualCost = plan.annualPriceCents;
    if (monthlyCost <= annualCost) return null;
    return Math.round((1 - annualCost / monthlyCost) * 100);
  };

  const formatLimit = (value: number): string => {
    if (value === -1) return "Unlimited";
    return value.toString();
  };

  return (
    <div className="plan-selector">
      {/* Billing Toggle */}
      <div className="billing-toggle">
        <button
          className={`toggle-btn ${billingCycle === "monthly" ? "active" : ""}`}
          onClick={() => setBillingCycle("monthly")}
        >
          Monthly
        </button>
        <button
          className={`toggle-btn ${billingCycle === "annual" ? "active" : ""}`}
          onClick={() => setBillingCycle("annual")}
        >
          Annual
          <span className="savings-badge">Save 17%</span>
        </button>
      </div>

      {/* Plans Grid */}
      <div className="plans-grid">
        {plans.map((plan) => {
          const isCurrent = plan.tier === currentPlan;
          const canUpgrade = canUpgradeTo(plan.tier);
          const isDowngrade = !isCurrent && !canUpgrade && plan.tier !== "solo";
          const savings = getSavings(plan);

          return (
            <div
              key={plan.tier}
              className={`plan-card ${plan.tier} ${plan.highlighted ? "highlighted" : ""} ${isCurrent ? "current" : ""}`}
            >
              {plan.badge && <div className="plan-badge">{plan.badge}</div>}
              {showCurrentPlan && isCurrent && (
                <div className="current-badge">Current Plan</div>
              )}

              <div className="plan-header">
                <h3 className="plan-name">{plan.displayName}</h3>
                <p className="plan-description">{plan.description}</p>
              </div>

              <div className="plan-pricing">
                <span className="price">{getPrice(plan)}</span>
                {plan.monthlyPriceCents > 0 && (
                  <span className="period">/month</span>
                )}
                {billingCycle === "annual" && savings && (
                  <span className="annual-savings">
                    Save {savings}% annually
                  </span>
                )}
              </div>

              <div className="plan-features">
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.maxRealms}</span>
                  <span className="feature-value">
                    {formatLimit(plan.features.maxRealms)}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.maxWorkcells}</span>
                  <span className="feature-value">
                    {formatLimit(plan.features.maxWorkcells)}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.maxTeamMembers}</span>
                  <span className="feature-value">
                    {formatLimit(plan.features.maxTeamMembers)}
                  </span>
                </div>

                <div className="feature-divider" />

                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.privateVerifiers}</span>
                  <span className={`feature-check ${plan.features.privateVerifiers ? "yes" : "no"}`}>
                    {plan.features.privateVerifiers ? "*" : "-"}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.priorityRouting}</span>
                  <span className={`feature-check ${plan.features.priorityRouting ? "yes" : "no"}`}>
                    {plan.features.priorityRouting ? "*" : "-"}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.apiAccess}</span>
                  <span className={`feature-check ${plan.features.apiAccess ? "yes" : "no"}`}>
                    {plan.features.apiAccess ? "*" : "-"}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.customThemes}</span>
                  <span className={`feature-check ${plan.features.customThemes ? "yes" : "no"}`}>
                    {plan.features.customThemes ? "*" : "-"}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.ssoEnabled}</span>
                  <span className={`feature-check ${plan.features.ssoEnabled ? "yes" : "no"}`}>
                    {plan.features.ssoEnabled ? "*" : "-"}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.auditLogs}</span>
                  <span className={`feature-check ${plan.features.auditLogs ? "yes" : "no"}`}>
                    {plan.features.auditLogs ? "*" : "-"}
                  </span>
                </div>
                <div className="feature-row">
                  <span className="feature-label">{FEATURE_LABELS.dedicatedSupport}</span>
                  <span className={`feature-check ${plan.features.dedicatedSupport ? "yes" : "no"}`}>
                    {plan.features.dedicatedSupport ? "*" : "-"}
                  </span>
                </div>
              </div>

              <div className="plan-action">
                {isCurrent ? (
                  <button className="btn-current" disabled>
                    Current Plan
                  </button>
                ) : canUpgrade ? (
                  <button
                    className="btn-upgrade"
                    onClick={() => handleSelect(plan.tier)}
                    disabled={loading.subscription || selectedPlan === plan.tier}
                  >
                    {loading.subscription && selectedPlan === plan.tier
                      ? "Upgrading..."
                      : `Upgrade to ${plan.displayName}`}
                  </button>
                ) : isDowngrade ? (
                  <button className="btn-downgrade" disabled>
                    Downgrade
                  </button>
                ) : plan.tier === "enterprise" ? (
                  <button className="btn-contact">Contact Sales</button>
                ) : (
                  <button className="btn-select" disabled>
                    Free Tier
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Feature Comparison Link */}
      <div className="plan-footer">
        <p className="plan-note">
          All plans include community support and access to public verifiers.
          Upgrade or downgrade anytime.
        </p>
      </div>
    </div>
  );
}
