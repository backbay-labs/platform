/**
 * SyncSettingsModal - Cloud sync configuration modal
 *
 * Features:
 * - Wallet connection status and connect/disconnect actions
 * - Project linking: create new or link existing cloud project
 * - Sync mode selection: manual or auto with interval
 * - Sync history with last synced timestamp
 * - Unlink project option
 */
import React, { useState, useEffect, useCallback } from "react";
import { Panel } from "@/components/layout/Panel";
import { PanelHeader } from "@/components/layout/PanelHeader";
import { Button } from "@/components/ui/Button";
import { WalletConnectButton } from "@/components/wallet/WalletConnectButton";
import {
  getSyncSettings,
  saveSyncSettings,
  clearSyncSettings,
  formatLastSynced,
  formatWalletAddress,
  type SyncSettings,
  type SyncMode,
} from "@/services/syncSettingsService";
import { listProjects, createProject } from "@/services/syncService";
import type { CloudProjectDto } from "@/types";
import { useWalletAuthOptional } from "@/context/WalletAuthContext";

interface SyncSettingsModalProps {
  isOpen: boolean;
  projectRoot: string | null;
  onClose: () => void;
  /** Called after sync settings are saved */
  onSettingsSaved?: (settings: SyncSettings) => void;
}

type Tab = "settings" | "link";

export function SyncSettingsModal({
  isOpen,
  projectRoot,
  onClose,
  onSettingsSaved,
}: SyncSettingsModalProps) {
  // Modal state
  const [activeTab, setActiveTab] = useState<Tab>("settings");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Settings state
  const [settings, setSettings] = useState<SyncSettings>({
    enabled: false,
    cloudProjectId: null,
    lastSyncedMs: null,
    syncMode: "manual" as SyncMode,
    autoSyncIntervalSecs: null,
  });

  // Wallet state
  const walletAuth = useWalletAuthOptional();
  const isWalletConnected = walletAuth?.isConnected ?? false;
  const walletAddress = walletAuth?.address;

  // Cloud projects for linking
  const [cloudProjects, setCloudProjects] = useState<CloudProjectDto[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);

  // Load settings on mount
  useEffect(() => {
    if (!isOpen || !projectRoot) return;

    const loadSettings = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await getSyncSettings(projectRoot);
        setSettings(response.settings);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load settings");
      } finally {
        setIsLoading(false);
      }
    };

    loadSettings();
  }, [isOpen, projectRoot]);

  // Load cloud projects when switching to link tab
  useEffect(() => {
    if (!isOpen || activeTab !== "link" || !isWalletConnected) return;

    const loadProjects = async () => {
      setLoadingProjects(true);
      try {
        const projects = await listProjects();
        setCloudProjects(projects);
      } catch (err) {
        console.error("Failed to load projects:", err);
        setCloudProjects([]);
      } finally {
        setLoadingProjects(false);
      }
    };

    loadProjects();
  }, [isOpen, activeTab, isWalletConnected]);

  // Save settings
  const handleSave = useCallback(async () => {
    if (!projectRoot) return;

    setIsSaving(true);
    setError(null);
    try {
      await saveSyncSettings(projectRoot, settings);
      onSettingsSaved?.(settings);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  }, [projectRoot, settings, onSettingsSaved, onClose]);

  // Unlink project
  const handleUnlink = useCallback(async () => {
    if (!projectRoot) return;

    const confirmed = window.confirm(
      "Are you sure you want to unlink this project from cloud sync? Local data will be preserved."
    );
    if (!confirmed) return;

    setIsSaving(true);
    setError(null);
    try {
      await clearSyncSettings(projectRoot);
      setSettings({
        enabled: false,
        cloudProjectId: null,
        lastSyncedMs: null,
        syncMode: "manual",
        autoSyncIntervalSecs: null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to unlink project");
    } finally {
      setIsSaving(false);
    }
  }, [projectRoot]);

  // Link existing project
  const handleLinkProject = useCallback(
    async (cloudProjectId: string) => {
      if (!projectRoot) return;

      setIsSaving(true);
      setError(null);
      try {
        const newSettings: SyncSettings = {
          ...settings,
          enabled: true,
          cloudProjectId,
        };
        await saveSyncSettings(projectRoot, newSettings);
        setSettings(newSettings);
        setActiveTab("settings");
        onSettingsSaved?.(newSettings);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to link project");
      } finally {
        setIsSaving(false);
      }
    },
    [projectRoot, settings, onSettingsSaved]
  );

  // Create and link new project
  const handleCreateProject = useCallback(async () => {
    if (!projectRoot || !newProjectName.trim()) return;

    setCreatingProject(true);
    setError(null);
    try {
      const projectName = newProjectName.trim();
      const project = await createProject({
        name: projectName,
        slug: projectName.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
        description: `Cloud sync for ${projectRoot.split("/").pop()}`,
      });

      // Link the new project
      await handleLinkProject(project.id);
      setNewProjectName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setCreatingProject(false);
    }
  }, [projectRoot, newProjectName, handleLinkProject]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <Panel className="modal sync-settings-modal" onClick={(e) => e.stopPropagation()}>
        <PanelHeader
          title="Sync Settings"
          actions={
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          }
        />

        <div className="sync-settings-content">
          {/* Error message */}
          {error && <div className="sync-settings-error">{error}</div>}

          {/* Loading state */}
          {isLoading ? (
            <div className="sync-settings-loading">Loading settings...</div>
          ) : (
            <>
              {/* Wallet Section */}
              <section className="sync-settings-section">
                <h3 className="sync-settings-section-title">Wallet</h3>
                <div className="sync-settings-wallet">
                  {isWalletConnected ? (
                    <div className="sync-settings-wallet-connected">
                      <span className="sync-settings-wallet-dot" />
                      <span className="sync-settings-wallet-address">
                        {formatWalletAddress(walletAddress ?? "")}
                      </span>
                      <span className="sync-settings-wallet-status">Connected</span>
                    </div>
                  ) : (
                    <div className="sync-settings-wallet-disconnected">
                      <WalletConnectButton className="sync-settings-wallet-btn" />
                      <p className="sync-settings-wallet-hint">
                        Connect your wallet to enable cloud sync
                      </p>
                    </div>
                  )}
                </div>
              </section>

              {/* Tabs - only show if wallet connected */}
              {isWalletConnected && (
                <>
                  <div className="sync-settings-tabs">
                    <button
                      className={`sync-settings-tab ${activeTab === "settings" ? "active" : ""}`}
                      onClick={() => setActiveTab("settings")}
                    >
                      Settings
                    </button>
                    <button
                      className={`sync-settings-tab ${activeTab === "link" ? "active" : ""}`}
                      onClick={() => setActiveTab("link")}
                    >
                      {settings.cloudProjectId ? "Project" : "Link Project"}
                    </button>
                  </div>

                  {/* Settings Tab */}
                  {activeTab === "settings" && (
                    <div className="sync-settings-tab-content">
                      {/* Sync Mode */}
                      <section className="sync-settings-section">
                        <h3 className="sync-settings-section-title">Sync Mode</h3>
                        <div className="sync-settings-mode">
                          <label className="sync-settings-radio">
                            <input
                              type="radio"
                              name="syncMode"
                              value="manual"
                              checked={settings.syncMode === "manual"}
                              onChange={() =>
                                setSettings((s) => ({
                                  ...s,
                                  syncMode: "manual",
                                  autoSyncIntervalSecs: null,
                                }))
                              }
                            />
                            <span className="sync-settings-radio-label">Manual</span>
                            <span className="sync-settings-radio-desc">
                              Push and pull changes manually
                            </span>
                          </label>
                          <label className="sync-settings-radio">
                            <input
                              type="radio"
                              name="syncMode"
                              value="auto"
                              checked={settings.syncMode === "auto"}
                              onChange={() =>
                                setSettings((s) => ({
                                  ...s,
                                  syncMode: "auto",
                                  autoSyncIntervalSecs: 300, // 5 minutes default
                                }))
                              }
                            />
                            <span className="sync-settings-radio-label">Auto</span>
                            <span className="sync-settings-radio-desc">
                              Sync automatically at intervals
                            </span>
                          </label>
                        </div>

                        {/* Auto-sync interval */}
                        {settings.syncMode === "auto" && (
                          <div className="sync-settings-interval">
                            <label htmlFor="syncInterval">Sync every:</label>
                            <select
                              id="syncInterval"
                              className="text-input"
                              value={settings.autoSyncIntervalSecs ?? 300}
                              onChange={(e) =>
                                setSettings((s) => ({
                                  ...s,
                                  autoSyncIntervalSecs: parseInt(e.target.value, 10),
                                }))
                              }
                            >
                              <option value={60}>1 minute</option>
                              <option value={300}>5 minutes</option>
                              <option value={900}>15 minutes</option>
                              <option value={1800}>30 minutes</option>
                              <option value={3600}>1 hour</option>
                            </select>
                          </div>
                        )}
                      </section>

                      {/* Sync Status */}
                      <section className="sync-settings-section">
                        <h3 className="sync-settings-section-title">Status</h3>
                        <div className="sync-settings-status">
                          <div className="sync-settings-status-row">
                            <span className="sync-settings-status-label">Cloud Project:</span>
                            <span className="sync-settings-status-value">
                              {settings.cloudProjectId ? (
                                <code>{settings.cloudProjectId.slice(0, 8)}...</code>
                              ) : (
                                <span className="muted">Not linked</span>
                              )}
                            </span>
                          </div>
                          <div className="sync-settings-status-row">
                            <span className="sync-settings-status-label">Last Synced:</span>
                            <span className="sync-settings-status-value">
                              {formatLastSynced(settings.lastSyncedMs)}
                            </span>
                          </div>
                        </div>
                      </section>

                      {/* Actions */}
                      <div className="sync-settings-actions">
                        {settings.cloudProjectId && (
                          <Button variant="outline" onClick={handleUnlink} disabled={isSaving}>
                            Unlink Project
                          </Button>
                        )}
                        <div style={{ flex: 1 }} />
                        <Button variant="outline" onClick={onClose}>
                          Cancel
                        </Button>
                        <Button variant="primary" onClick={handleSave} disabled={isSaving}>
                          {isSaving ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Link Tab */}
                  {activeTab === "link" && (
                    <div className="sync-settings-tab-content">
                      {/* Current Link */}
                      {settings.cloudProjectId && (
                        <section className="sync-settings-section">
                          <h3 className="sync-settings-section-title">Currently Linked</h3>
                          <div className="sync-settings-current-project">
                            <code>{settings.cloudProjectId}</code>
                            <Button
                              variant="outline"
                              onClick={handleUnlink}
                              disabled={isSaving}
                            >
                              Unlink
                            </Button>
                          </div>
                        </section>
                      )}

                      {/* Create New Project */}
                      <section className="sync-settings-section">
                        <h3 className="sync-settings-section-title">Create New Project</h3>
                        <div className="sync-settings-create">
                          <input
                            className="text-input"
                            placeholder="Project name"
                            value={newProjectName}
                            onChange={(e) => setNewProjectName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && newProjectName.trim()) {
                                handleCreateProject();
                              }
                            }}
                          />
                          <Button
                            variant="primary"
                            onClick={handleCreateProject}
                            disabled={creatingProject || !newProjectName.trim()}
                          >
                            {creatingProject ? "Creating..." : "Create & Link"}
                          </Button>
                        </div>
                      </section>

                      {/* Existing Projects */}
                      <section className="sync-settings-section">
                        <h3 className="sync-settings-section-title">Link Existing Project</h3>
                        {loadingProjects ? (
                          <div className="sync-settings-loading">Loading projects...</div>
                        ) : cloudProjects.length === 0 ? (
                          <div className="sync-settings-empty">
                            No existing projects. Create one above.
                          </div>
                        ) : (
                          <div className="sync-settings-projects">
                            {cloudProjects.map((project) => (
                              <div key={project.id} className="sync-settings-project">
                                <div className="sync-settings-project-info">
                                  <span className="sync-settings-project-name">{project.name}</span>
                                  <span className="sync-settings-project-id">
                                    {project.id.slice(0, 8)}...
                                  </span>
                                </div>
                                <Button
                                  variant="outline"
                                  onClick={() => handleLinkProject(project.id)}
                                  disabled={
                                    isSaving || settings.cloudProjectId === project.id
                                  }
                                >
                                  {settings.cloudProjectId === project.id ? "Linked" : "Link"}
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <style>{`
          .sync-settings-modal {
            width: 480px;
            max-width: 90vw;
            max-height: 80vh;
            display: flex;
            flex-direction: column;
          }

          .sync-settings-content {
            flex: 1;
            overflow-y: auto;
            padding: var(--space-4);
          }

          .sync-settings-error {
            padding: var(--space-3);
            margin-bottom: var(--space-4);
            background: oklch(65% 0.22 25 / 0.15);
            border: 1px solid var(--signal-error);
            border-radius: var(--radius-md);
            color: var(--signal-error);
            font-size: var(--text-sm);
          }

          .sync-settings-loading {
            padding: var(--space-6);
            text-align: center;
            color: var(--text-secondary);
          }

          .sync-settings-section {
            margin-bottom: var(--space-5);
          }

          .sync-settings-section-title {
            font-size: var(--text-sm);
            font-weight: 600;
            color: var(--text-secondary);
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-bottom: var(--space-3);
          }

          /* Wallet styles */
          .sync-settings-wallet-connected {
            display: flex;
            align-items: center;
            gap: var(--space-3);
            padding: var(--space-3);
            background: var(--obsidian);
            border: 1px solid var(--signal-success);
            border-radius: var(--radius-md);
          }

          .sync-settings-wallet-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: var(--signal-success);
            box-shadow: 0 0 8px var(--signal-success);
          }

          .sync-settings-wallet-address {
            font-family: var(--font-mono);
            font-size: var(--text-sm);
            color: var(--text-primary);
          }

          .sync-settings-wallet-status {
            font-size: var(--text-xs);
            color: var(--signal-success);
            margin-left: auto;
          }

          .sync-settings-wallet-disconnected {
            display: flex;
            flex-direction: column;
            gap: var(--space-3);
          }

          .sync-settings-wallet-hint {
            font-size: var(--text-sm);
            color: var(--text-tertiary);
            margin: 0;
          }

          /* Tabs */
          .sync-settings-tabs {
            display: flex;
            gap: var(--space-1);
            margin-bottom: var(--space-4);
            border-bottom: 1px solid var(--divider);
          }

          .sync-settings-tab {
            padding: var(--space-2) var(--space-4);
            background: none;
            border: none;
            border-bottom: 2px solid transparent;
            color: var(--text-secondary);
            font-size: var(--text-sm);
            cursor: pointer;
            transition: all var(--transition-fast);
          }

          .sync-settings-tab:hover {
            color: var(--text-primary);
          }

          .sync-settings-tab.active {
            color: var(--signal-active);
            border-bottom-color: var(--signal-active);
          }

          .sync-settings-tab-content {
            animation: fadeIn 0.2s ease;
          }

          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }

          /* Mode selection */
          .sync-settings-mode {
            display: flex;
            flex-direction: column;
            gap: var(--space-3);
          }

          .sync-settings-radio {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: var(--space-2);
            padding: var(--space-3);
            background: var(--obsidian);
            border: 1px solid var(--divider);
            border-radius: var(--radius-md);
            cursor: pointer;
            transition: border-color var(--transition-fast);
          }

          .sync-settings-radio:hover {
            border-color: var(--signal-active);
          }

          .sync-settings-radio input {
            margin: 0;
          }

          .sync-settings-radio-label {
            font-weight: 500;
            color: var(--text-primary);
          }

          .sync-settings-radio-desc {
            flex-basis: 100%;
            margin-left: calc(var(--space-2) + 16px);
            font-size: var(--text-sm);
            color: var(--text-tertiary);
          }

          .sync-settings-interval {
            display: flex;
            align-items: center;
            gap: var(--space-3);
            margin-top: var(--space-3);
            padding-left: var(--space-4);
          }

          .sync-settings-interval label {
            font-size: var(--text-sm);
            color: var(--text-secondary);
          }

          .sync-settings-interval select {
            flex: 1;
            max-width: 160px;
          }

          /* Status */
          .sync-settings-status {
            display: flex;
            flex-direction: column;
            gap: var(--space-2);
            padding: var(--space-3);
            background: var(--obsidian);
            border: 1px solid var(--divider);
            border-radius: var(--radius-md);
          }

          .sync-settings-status-row {
            display: flex;
            justify-content: space-between;
            font-size: var(--text-sm);
          }

          .sync-settings-status-label {
            color: var(--text-secondary);
          }

          .sync-settings-status-value {
            color: var(--text-primary);
          }

          .sync-settings-status-value code {
            font-family: var(--font-mono);
            background: var(--surface);
            padding: 2px 6px;
            border-radius: var(--radius-sm);
          }

          /* Actions */
          .sync-settings-actions {
            display: flex;
            gap: var(--space-2);
            margin-top: var(--space-5);
            padding-top: var(--space-4);
            border-top: 1px solid var(--divider);
          }

          /* Link tab */
          .sync-settings-current-project {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: var(--space-3);
            background: var(--obsidian);
            border: 1px solid var(--signal-active);
            border-radius: var(--radius-md);
          }

          .sync-settings-current-project code {
            font-family: var(--font-mono);
            font-size: var(--text-sm);
          }

          .sync-settings-create {
            display: flex;
            gap: var(--space-2);
          }

          .sync-settings-create input {
            flex: 1;
          }

          .sync-settings-empty {
            padding: var(--space-4);
            text-align: center;
            color: var(--text-tertiary);
            font-size: var(--text-sm);
          }

          .sync-settings-projects {
            display: flex;
            flex-direction: column;
            gap: var(--space-2);
          }

          .sync-settings-project {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: var(--space-3);
            background: var(--obsidian);
            border: 1px solid var(--divider);
            border-radius: var(--radius-md);
            transition: border-color var(--transition-fast);
          }

          .sync-settings-project:hover {
            border-color: var(--signal-active);
          }

          .sync-settings-project-info {
            display: flex;
            flex-direction: column;
            gap: var(--space-1);
          }

          .sync-settings-project-name {
            font-weight: 500;
            color: var(--text-primary);
          }

          .sync-settings-project-id {
            font-family: var(--font-mono);
            font-size: var(--text-xs);
            color: var(--text-tertiary);
          }
        `}</style>
      </Panel>
    </div>
  );
}

export default SyncSettingsModal;
