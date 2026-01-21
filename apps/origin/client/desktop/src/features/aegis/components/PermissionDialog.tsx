/**
 * Permission Request Dialog
 *
 * Displays a modal asking the user to grant elevated permissions
 * for Aegis security features (Network monitoring, Full access).
 */

import { useState, useEffect } from "react";
import {
  getPermissionRequest,
  grantPermission,
  type PermissionLevel,
  type PermissionRequest,
  type PermissionStatus,
} from "@/services/aegisService";
import "./PermissionDialog.css";

interface PermissionDialogProps {
  /** The permission level being requested */
  level: PermissionLevel;
  /** Callback when permission is granted */
  onGranted: (status: PermissionStatus) => void;
  /** Callback when user declines */
  onDeclined: () => void;
  /** Callback to close dialog */
  onClose: () => void;
}

export function PermissionDialog({
  level,
  onGranted,
  onDeclined,
  onClose,
}: PermissionDialogProps) {
  const [request, setRequest] = useState<PermissionRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [granting, setGranting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadRequest() {
      try {
        const req = await getPermissionRequest(level);
        setRequest(req);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load permission info");
      } finally {
        setLoading(false);
      }
    }
    loadRequest();
  }, [level]);

  const handleGrant = async () => {
    setGranting(true);
    setError(null);
    try {
      const status = await grantPermission(level);
      onGranted(status);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to grant permission");
    } finally {
      setGranting(false);
    }
  };

  const handleDecline = () => {
    onDeclined();
    onClose();
  };

  if (loading) {
    return (
      <div className="aegis-permission-dialog-overlay">
        <div className="aegis-permission-dialog">
          <div className="aegis-permission-loading">Loading...</div>
        </div>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="aegis-permission-dialog-overlay">
        <div className="aegis-permission-dialog">
          <div className="aegis-permission-error">
            {error || "Unknown error"}
            <button onClick={onClose} className="aegis-permission-btn secondary">
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const levelIcon = level === "network" ? "🌐" : "🔐";

  return (
    <div className="aegis-permission-dialog-overlay" onClick={onClose}>
      <div
        className="aegis-permission-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aegis-permission-header">
          <span className="aegis-permission-icon">{levelIcon}</span>
          <h2>{request.title}</h2>
        </div>

        <p className="aegis-permission-description">{request.description}</p>

        <div className="aegis-permission-capabilities">
          <h3>This enables:</h3>
          <ul>
            {request.capabilities.map((cap, i) => (
              <li key={i}>
                <span className="aegis-capability-check">✓</span>
                {cap}
              </li>
            ))}
          </ul>
        </div>

        {request.platformNotes && (
          <div className="aegis-permission-platform-note">
            <span className="aegis-note-icon">ℹ️</span>
            {request.platformNotes}
          </div>
        )}

        {request.requiresAdmin && (
          <div className="aegis-permission-admin-warning">
            <span className="aegis-warning-icon">⚠️</span>
            This may require administrator privileges.
          </div>
        )}

        {error && (
          <div className="aegis-permission-error-banner">
            {error}
          </div>
        )}

        <div className="aegis-permission-actions">
          <button
            onClick={handleDecline}
            className="aegis-permission-btn secondary"
            disabled={granting}
          >
            Not Now
          </button>
          <button
            onClick={handleGrant}
            className="aegis-permission-btn primary"
            disabled={granting}
          >
            {granting ? "Granting..." : "Allow"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default PermissionDialog;
