/**
 * StudioView - Main studio accounts view with navigation tabs
 */

import { useStudio } from "../StudioContext";
import { StudioOverview } from "./StudioOverview";
import { TeamManagement, InviteMemberModal } from "./TeamManagement";
import { BillingView } from "./BillingView";
import { UsageView } from "./UsageView";
import { SettingsView } from "./SettingsView";
import { AuditLogView } from "./AuditLogView";
import { PlanSelector } from "./PlanSelector";
import type { StudioView as StudioViewType } from "../types";

const VIEW_CONFIG: { id: StudioViewType; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "~" },
  { id: "team", label: "Team", icon: "@" },
  { id: "billing", label: "Billing", icon: "$" },
  { id: "usage", label: "Usage", icon: "#" },
  { id: "settings", label: "Settings", icon: "*" },
  { id: "audit", label: "Audit Log", icon: "=" },
];

export function StudioView() {
  const { state, setActiveView, closeUpgradeModal, isFeatureAvailable } = useStudio();
  const { organization, loading, error, ui } = state;
  const activeView = ui.activeView;

  // Loading state
  if (loading.organization && !organization) {
    return (
      <div className="studio-view loading">
        <div className="studio-loader">
          <div className="loader-spinner" />
          <span className="loader-text">Loading organization...</span>
        </div>
      </div>
    );
  }

  // Error state
  if (error && !organization) {
    return (
      <div className="studio-view error">
        <div className="studio-error">
          <span className="error-icon">!</span>
          <h2>Failed to Load</h2>
          <p>{error}</p>
          <button className="btn-retry" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  // No organization
  if (!organization) {
    return (
      <div className="studio-view empty">
        <div className="studio-empty">
          <span className="empty-icon">?</span>
          <h2>No Organization</h2>
          <p>Create or join an organization to get started.</p>
          <button className="btn-create">Create Organization</button>
        </div>
      </div>
    );
  }

  const renderActiveView = () => {
    switch (activeView) {
      case "overview":
        return <StudioOverview />;
      case "team":
        return <TeamManagement />;
      case "billing":
        return <BillingView />;
      case "usage":
        return <UsageView />;
      case "settings":
        return <SettingsView />;
      case "audit":
        return <AuditLogView />;
      default:
        return <StudioOverview />;
    }
  };

  return (
    <div className="studio-view">
      {/* Navigation */}
      <nav className="studio-nav">
        <div className="nav-tabs">
          {VIEW_CONFIG.map((view) => {
            // Hide audit tab if feature not available
            if (view.id === "audit" && !isFeatureAvailable("auditLogs")) {
              return null;
            }

            return (
              <button
                key={view.id}
                className={`nav-tab ${activeView === view.id ? "active" : ""}`}
                onClick={() => setActiveView(view.id)}
              >
                <span className="tab-icon">{view.icon}</span>
                <span className="tab-label">{view.label}</span>
              </button>
            );
          })}
        </div>

        <div className="nav-meta">
          <span className={`plan-indicator ${organization.plan}`}>
            {organization.plan.toUpperCase()}
          </span>
        </div>
      </nav>

      {/* Content */}
      <div className="studio-content">
        {renderActiveView()}
      </div>

      {/* Modals */}
      <InviteMemberModal />
      <UpgradeModal />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Upgrade Modal Component
// ---------------------------------------------------------------------------

function UpgradeModal() {
  const { state, closeUpgradeModal } = useStudio();
  const { ui } = state;

  if (!ui.showUpgradeModal) return null;

  return (
    <div className="modal-overlay" onClick={closeUpgradeModal}>
      <div className="modal-content upgrade-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Choose Your Plan</h2>
          <button className="modal-close" onClick={closeUpgradeModal}>
            &times;
          </button>
        </div>
        <div className="modal-body">
          <PlanSelector />
        </div>
      </div>
    </div>
  );
}
