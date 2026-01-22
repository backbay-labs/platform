/**
 * AppOverlayDrawer - Slide-in panel for app content in Realm
 *
 * Opens from the right side when clicking an app in the AppsRail.
 * Shows app-specific content while keeping Realm 3D visible.
 */
import React, { useEffect, useCallback, Suspense, useMemo } from "react";
import { useKernel } from "@/context/KernelContext";
import { toWorkcellInfo } from "@/types/kernel";
import "./app-overlay-drawer.css";

export interface AppOverlayDrawerProps {
  isOpen: boolean;
  appId: string | null;
  appName: string;
  onClose: () => void;
  onNavigateToFull: (appId: string) => void;
}

export function AppOverlayDrawer({
  isOpen,
  appId,
  appName,
  onClose,
  onNavigateToFull,
}: AppOverlayDrawerProps) {
  // Close on escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Close on backdrop click
  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) {
        onClose();
      }
    },
    [onClose]
  );

  if (!isOpen || !appId) return null;

  return (
    <div className="app-overlay-backdrop" onClick={handleBackdropClick}>
      <div className={`app-overlay-drawer app-overlay-drawer--${isOpen ? "open" : "closed"}`}>
        {/* Header */}
        <div className="app-overlay-drawer__header">
          <h2 className="app-overlay-drawer__title">{appName}</h2>
          <div className="app-overlay-drawer__actions">
            <button
              type="button"
              className="app-overlay-drawer__expand"
              onClick={() => onNavigateToFull(appId)}
              title="Open full view"
            >
              &#x26F6;
            </button>
            <button
              type="button"
              className="app-overlay-drawer__close"
              onClick={onClose}
              title="Close"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="app-overlay-drawer__content">
          <Suspense fallback={<DrawerLoading />}>
            <AppDrawerContent appId={appId} onNavigateToFull={onNavigateToFull} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

function DrawerLoading() {
  return (
    <div className="app-overlay-drawer__loading">
      <div className="app-overlay-drawer__spinner" />
      <span>Loading...</span>
    </div>
  );
}

interface AppDrawerContentProps {
  appId: string;
  onNavigateToFull: (appId: string) => void;
}

function AppDrawerContent({ appId, onNavigateToFull }: AppDrawerContentProps) {
  switch (appId) {
    case "dashboard":
      return <NexusDrawerContent onNavigateToFull={() => onNavigateToFull("kernel")} />;
    case "workshop":
      return <ForgeDrawerContent onNavigateToFull={() => onNavigateToFull("forge")} />;
    case "library":
      return <ArchiveDrawerContent onNavigateToFull={() => onNavigateToFull("archive")} />;
    case "syndicate":
      return <SyndicateDrawerContent onNavigateToFull={() => onNavigateToFull("marketplace")} />;
    default:
      return <div className="app-overlay-drawer__empty">App not found</div>;
  }
}

// Nexus (Dashboard) quick view
function NexusDrawerContent({ onNavigateToFull }: { onNavigateToFull: () => void }) {
  const { snapshot, kernelState, workcells: rawWorkcells } = useKernel();

  // Map KernelWorkcell[] to WorkcellInfo[] for UI
  const workcells = useMemo(
    () => rawWorkcells?.map(toWorkcellInfo) ?? [],
    [rawWorkcells]
  );

  const runningCount = workcells.filter((w) => w.state === "running").length;
  const completedCount = workcells.filter((w) => w.state === "complete" || w.state === "done").length;
  const failedCount = workcells.filter((w) => w.state === "failed" || w.state === "error").length;

  return (
    <div className="drawer-content drawer-content--nexus">
      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Kernel Status</h3>
        <div className={`drawer-content__status drawer-content__status--${kernelState}`}>
          {kernelState === "running" ? "Active" : "Idle"}
        </div>
      </div>

      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Workcells</h3>
        <div className="drawer-content__stats">
          <div className="drawer-content__stat">
            <span className="drawer-content__stat-value drawer-content__stat-value--running">{runningCount}</span>
            <span className="drawer-content__stat-label">Running</span>
          </div>
          <div className="drawer-content__stat">
            <span className="drawer-content__stat-value drawer-content__stat-value--complete">{completedCount}</span>
            <span className="drawer-content__stat-label">Complete</span>
          </div>
          <div className="drawer-content__stat">
            <span className="drawer-content__stat-value drawer-content__stat-value--failed">{failedCount}</span>
            <span className="drawer-content__stat-label">Failed</span>
          </div>
        </div>
      </div>

      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Issues</h3>
        <div className="drawer-content__count">
          {snapshot?.issues?.length ?? 0} total
        </div>
      </div>

      <button
        type="button"
        className="drawer-content__full-view-btn"
        onClick={onNavigateToFull}
      >
        Open Full Nexus
      </button>
    </div>
  );
}

// Forge (Workshop) quick view
function ForgeDrawerContent({ onNavigateToFull }: { onNavigateToFull: () => void }) {
  return (
    <div className="drawer-content drawer-content--forge">
      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Recent Builds</h3>
        <div className="drawer-content__placeholder">
          No recent builds
        </div>
      </div>

      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Quick Actions</h3>
        <div className="drawer-content__actions-grid">
          <button type="button" className="drawer-content__quick-action">
            New Build
          </button>
          <button type="button" className="drawer-content__quick-action">
            Import Asset
          </button>
        </div>
      </div>

      <button
        type="button"
        className="drawer-content__full-view-btn"
        onClick={onNavigateToFull}
      >
        Open Full Forge
      </button>
    </div>
  );
}

// Archive (Library) quick view
function ArchiveDrawerContent({ onNavigateToFull }: { onNavigateToFull: () => void }) {
  return (
    <div className="drawer-content drawer-content--archive">
      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Recent Assets</h3>
        <div className="drawer-content__placeholder">
          No recent assets
        </div>
      </div>

      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Search</h3>
        <input
          type="text"
          className="drawer-content__search"
          placeholder="Search archives..."
        />
      </div>

      <button
        type="button"
        className="drawer-content__full-view-btn"
        onClick={onNavigateToFull}
      >
        Open Full Archive
      </button>
    </div>
  );
}

// Syndicate quick view
function SyndicateDrawerContent({ onNavigateToFull }: { onNavigateToFull: () => void }) {
  return (
    <div className="drawer-content drawer-content--syndicate">
      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Marketplace</h3>
        <div className="drawer-content__placeholder">
          Connect to explore
        </div>
      </div>

      <div className="drawer-content__section">
        <h3 className="drawer-content__section-title">Your Listings</h3>
        <div className="drawer-content__count">
          0 active listings
        </div>
      </div>

      <button
        type="button"
        className="drawer-content__full-view-btn"
        onClick={onNavigateToFull}
      >
        Open Full Syndicate
      </button>
    </div>
  );
}

export default AppOverlayDrawer;
