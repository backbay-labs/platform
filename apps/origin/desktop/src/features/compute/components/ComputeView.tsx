/**
 * ComputeView - Main view for the compute routing feature
 */

import { useCompute } from "../ComputeContext";
import { ComputeDashboard } from "./ComputeDashboard";
import { ComputeJobsList } from "./ComputeJobsList";
import { ComputePricingView } from "./ComputePricingView";
import { ComputeConfigModal } from "./ComputeConfigModal";
import { ComputeJobDetail } from "./ComputeJobDetail";
import "../compute.css";

type ViewTab = "dashboard" | "jobs" | "pricing";

const TABS: { id: ViewTab; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "jobs", label: "Jobs" },
  { id: "pricing", label: "Pricing" },
];

export function ComputeView() {
  const { state, setActiveView } = useCompute();
  const { ui } = state;

  const activeView = ui.activeView === "submit" ? "dashboard" : ui.activeView;

  return (
    <div className="compute-view">
      {/* Navigation Tabs */}
      <nav className="compute-nav">
        <div className="nav-tabs">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              className={`nav-tab ${activeView === tab.id ? "active" : ""}`}
              onClick={() => setActiveView(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="nav-title">
          <span className="title-icon">#</span>
          <span className="title-text">Compute</span>
        </div>
      </nav>

      {/* Main Content */}
      <main className="compute-content">
        {activeView === "dashboard" && <ComputeDashboard />}
        {activeView === "jobs" && <ComputeJobsList />}
        {activeView === "pricing" && <ComputePricingView />}
      </main>

      {/* Modals */}
      <ComputeConfigModal />
      {ui.selectedJobId && <ComputeJobDetail />}
    </div>
  );
}
