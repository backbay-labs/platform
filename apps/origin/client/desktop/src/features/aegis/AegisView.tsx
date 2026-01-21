/**
 * Aegis View
 *
 * Main view for Aegis security features:
 * - Permission management
 * - Agent sandbox (aegis-shell)
 * - Transparency log
 */

import { useState, useEffect, useCallback } from "react";
import { PermissionDialog } from "./components/PermissionDialog";
import { ShellManager } from "./components/ShellManager";
import { TransparencyLog } from "./components/TransparencyLog";
import {
  getPermissionStatus,
  initShell,
  type PermissionStatus,
  type PermissionLevel,
} from "@/services/aegisService";
import "./AegisView.css";

export function AegisView() {
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [requestedLevel, setRequestedLevel] = useState<PermissionLevel>("network");

  const loadStatus = useCallback(async () => {
    try {
      const status = await getPermissionStatus();
      setPermissionStatus(status);

      // Initialize shell manager
      await initShell();

      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load Aegis status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleRequestPermission = (level: PermissionLevel) => {
    setRequestedLevel(level);
    setShowPermissionDialog(true);
  };

  const handlePermissionGranted = async (status: PermissionStatus) => {
    setPermissionStatus(status);
    // Reinitialize shell with new permissions
    await initShell();
  };

  if (loading) {
    return (
      <div className="aegis-view">
        <div className="aegis-view-loading">
          <div className="aegis-loading-spinner" />
          <span>Initializing Aegis...</span>
        </div>
      </div>
    );
  }

  const currentLevel = permissionStatus?.currentLevel ?? "basic";
  const flags = permissionStatus?.flags;

  return (
    <div className="aegis-view">
      <header className="aegis-view-header">
        <div className="aegis-view-title">
          <span className="aegis-view-icon">🛡️</span>
          <h1>Aegis Security</h1>
        </div>
        <p className="aegis-view-subtitle">
          Secure AI agent execution with transparency and accountability
        </p>
      </header>

      {error && (
        <div className="aegis-view-error">
          {error}
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {/* Permission Status Card */}
      <section className="aegis-section">
        <div className="aegis-permission-card">
          <div className="aegis-permission-card-header">
            <h2>Permission Level</h2>
            <span className={`aegis-level-badge ${currentLevel}`}>
              {currentLevel.charAt(0).toUpperCase() + currentLevel.slice(1)}
            </span>
          </div>

          <div className="aegis-permission-flags">
            <div className={`aegis-flag ${flags?.wasmSandbox ? "enabled" : ""}`}>
              <span className="aegis-flag-icon">{flags?.wasmSandbox ? "✓" : "○"}</span>
              Wasm Sandbox
            </div>
            <div className={`aegis-flag ${flags?.policyGuards ? "enabled" : ""}`}>
              <span className="aegis-flag-icon">{flags?.policyGuards ? "✓" : "○"}</span>
              Policy Guards
            </div>
            <div className={`aegis-flag ${flags?.receipts ? "enabled" : ""}`}>
              <span className="aegis-flag-icon">{flags?.receipts ? "✓" : "○"}</span>
              Receipts
            </div>
            <div className={`aegis-flag ${flags?.dnsFiltering ? "enabled" : ""}`}>
              <span className="aegis-flag-icon">{flags?.dnsFiltering ? "✓" : "○"}</span>
              DNS Filtering
            </div>
            <div className={`aegis-flag ${flags?.httpProxy ? "enabled" : ""}`}>
              <span className="aegis-flag-icon">{flags?.httpProxy ? "✓" : "○"}</span>
              HTTP Proxy
            </div>
            <div className={`aegis-flag ${flags?.tlsInterception ? "enabled" : ""}`}>
              <span className="aegis-flag-icon">{flags?.tlsInterception ? "✓" : "○"}</span>
              TLS Interception
            </div>
          </div>

          {permissionStatus?.upgradeAvailable && (
            <div className="aegis-permission-upgrade">
              <p>Unlock more security features by upgrading your permission level.</p>
              <div className="aegis-upgrade-buttons">
                {currentLevel === "basic" && (
                  <button
                    onClick={() => handleRequestPermission("network")}
                    className="aegis-upgrade-btn network"
                  >
                    <span>🌐</span>
                    Enable Network Monitoring
                  </button>
                )}
                {(currentLevel === "basic" || currentLevel === "network") && (
                  <button
                    onClick={() => handleRequestPermission("full")}
                    className="aegis-upgrade-btn full"
                  >
                    <span>🔐</span>
                    Enable Full Security
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Shell Manager */}
      <section className="aegis-section">
        <ShellManager
          onRunStarted={(runId) => console.log("Run started:", runId)}
          onRunStopped={(runId, exitCode) => console.log("Run stopped:", runId, exitCode)}
        />
      </section>

      {/* Transparency Log */}
      <section className="aegis-section">
        <TransparencyLog
          onLogStarted={(logId) => console.log("Log started:", logId)}
          onLogStopped={() => console.log("Log stopped")}
        />
      </section>

      {/* Permission Dialog */}
      {showPermissionDialog && (
        <PermissionDialog
          level={requestedLevel}
          onGranted={handlePermissionGranted}
          onDeclined={() => setShowPermissionDialog(false)}
          onClose={() => setShowPermissionDialog(false)}
        />
      )}
    </div>
  );
}

export default AegisView;
