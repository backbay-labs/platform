import React, { useCallback, useMemo, useState } from "react";
import type { ShellMode } from "../../modes/types";
import { getPlugin } from "../../plugins";
import { useCockpits, useModeCockpits } from "../CockpitContext";
import type { CockpitManifest, CockpitShareScope } from "../types";
import { Button, Modal, Textarea, TextInput, ErrorBanner } from "@/components/ui";

type CockpitPackageV1 = {
  format: "cyntra.cockpit.package";
  version: 1;
  exportedAt: string;
  cockpit: CockpitManifest;
};

function isPackageV1(value: unknown): value is CockpitPackageV1 {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<CockpitPackageV1>;
  return v.format === "cyntra.cockpit.package" && v.version === 1 && Boolean(v.cockpit);
}

export interface CockpitSharingPanelProps {
  mode: ShellMode;
}

export function CockpitSharingPanel({ mode }: CockpitSharingPanelProps) {
  const ctx = useCockpits();
  const { effective, active } = useModeCockpits(mode);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportText, setExportText] = useState("");

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<CockpitManifest | null>(null);
  const [importMode, setImportMode] = useState<"copy" | "overwrite">("copy");
  const [importSetActive, setImportSetActive] = useState(true);

  const missingApps = useMemo(() => {
    if (!effective) return [];
    const enabled = effective.apps.filter((a) => a.enabled).map((a) => a.appId);
    return enabled.filter((appId) => !getPlugin(appId));
  }, [effective]);

  const openExport = useCallback(() => {
    if (!effective) return;
    const { state: _state, ...manifest } = effective;
    const pkg: CockpitPackageV1 = {
      format: "cyntra.cockpit.package",
      version: 1,
      exportedAt: new Date().toISOString(),
      cockpit: manifest,
    };
    setExportText(JSON.stringify(pkg, null, 2));
    setIsExportOpen(true);
  }, [effective]);

  const loadImportPreview = useCallback(() => {
    try {
      const parsed = JSON.parse(importText) as unknown;
      if (!isPackageV1(parsed)) {
        setImportError("Invalid package (expected cyntra.cockpit.package v1)");
        setImportPreview(null);
        return;
      }
      setImportPreview(parsed.cockpit);
      setImportError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to parse JSON";
      setImportError(message);
      setImportPreview(null);
    }
  }, [importText]);

  const importConflict = useMemo(() => {
    if (!importPreview) return null;
    const existing = ctx.getCockpits(importPreview.mode).find((c) => c.id === importPreview.id);
    if (!existing) return null;
    return existing.isBuiltIn ? ("builtin" as const) : ("user" as const);
  }, [ctx, importPreview]);

  const applyImport = useCallback(() => {
    if (!importPreview) return;

    const overwrite = importMode === "overwrite" && importConflict === "user";
    const inserted = ctx.upsertUserCockpit(importPreview, {
      overwrite,
      setActive: importSetActive,
    });

    // If the imported cockpit is for the currently open mode, keep navigation stable
    // by selecting the imported cockpit when requested.
    if (importSetActive && inserted.mode === mode) {
      ctx.setActiveCockpit(mode, inserted.id);
    }

    setIsImportOpen(false);
    setImportText("");
    setImportPreview(null);
    setImportError(null);
    setImportMode("copy");
  }, [ctx, importConflict, importMode, importPreview, importSetActive, mode]);

  if (!effective || !active) return null;

  return (
    <div className="cockpit-share">
      <div className="cockpit-share-header">
        <div className="cockpit-share-title">Share & Sync</div>
        <div className="cockpit-share-actions">
          <Button variant="default" onClick={openExport}>
            Export
          </Button>
          <Button
            variant="default"
            onClick={() => {
              setIsImportOpen(true);
              setImportError(null);
              setImportPreview(null);
            }}
          >
            Import
          </Button>
        </div>
      </div>

      {missingApps.length > 0 && (
        <div className="cockpit-share-warning">
          Missing apps in this cockpit: {missingApps.join(", ")}
        </div>
      )}

      <div className="cockpit-share-policy">
        <div className="cockpit-share-policy-row">
          <label>Scope</label>
          <select
            className="cockpit-select"
            value={effective.sync.scope}
            onChange={(e) =>
              ctx.setSyncPolicy(mode, { ...effective.sync, scope: e.target.value as CockpitShareScope })
            }
          >
            <option value="private">Private</option>
            <option value="project">Project</option>
            <option value="team">Team</option>
            <option value="public">Public</option>
          </select>
        </div>

        <label className="cockpit-checkbox-row">
          <input
            type="checkbox"
            checked={effective.sync.autoShare}
            onChange={(e) => ctx.setSyncPolicy(mode, { ...effective.sync, autoShare: e.target.checked })}
          />
          Auto-share (sleeptime/membrane)
        </label>

        <label className="cockpit-checkbox-row">
          <input
            type="checkbox"
            checked={effective.sync.autoPull}
            onChange={(e) => ctx.setSyncPolicy(mode, { ...effective.sync, autoPull: e.target.checked })}
          />
          Auto-pull
        </label>

        <label className="cockpit-checkbox-row">
          <input
            type="checkbox"
            checked={effective.sync.autoPush}
            onChange={(e) => ctx.setSyncPolicy(mode, { ...effective.sync, autoPush: e.target.checked })}
          />
          Auto-push
        </label>

        <div className="cockpit-share-policy-row">
          <label>Conflicts</label>
          <select
            className="cockpit-select"
            value={effective.sync.conflictStrategy}
            onChange={(e) =>
              ctx.setSyncPolicy(mode, {
                ...effective.sync,
                conflictStrategy: e.target.value as any,
              })
            }
          >
            <option value="prompt">Prompt</option>
            <option value="local-wins">Local wins</option>
            <option value="remote-wins">Remote wins</option>
            <option value="merge">Merge</option>
          </select>
        </div>
      </div>

      <Modal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        title={`Export Cockpit Package`}
        className="cockpit-json-modal"
      >
        <div className="cockpit-json-editor">
          <Textarea value={exportText} onChange={(e) => setExportText(e.target.value)} rows={16} />
          <div className="cockpit-json-actions">
            <Button variant="default" onClick={() => setIsExportOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(exportText);
                } catch {
                  // Ignore clipboard failures (still visible in textarea)
                }
              }}
            >
              Copy
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isImportOpen}
        onClose={() => {
          setIsImportOpen(false);
          setImportError(null);
          setImportPreview(null);
        }}
        title="Import Cockpit Package"
        className="cockpit-json-modal"
      >
        <div className="cockpit-json-editor">
          <ErrorBanner error={importError} onDismiss={() => setImportError(null)} />

          <Textarea
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportError(null);
              setImportPreview(null);
            }}
            rows={12}
            placeholder="Paste cockpit package JSON..."
          />

          <div className="cockpit-json-actions">
            <Button variant="default" onClick={loadImportPreview}>
              Preview
            </Button>
          </div>

          {importPreview && (
            <div className="cockpit-import-preview">
              <div className="cockpit-import-preview-title">
                <span>{importPreview.icon ?? "◇"}</span>
                <span>{importPreview.name}</span>
                <span className="cockpit-import-preview-meta">({importPreview.mode})</span>
              </div>

              <div className="cockpit-import-preview-grid">
                <TextInput value={importPreview.id} disabled />
                <TextInput
                  value={`${importPreview.apps.filter((a) => a.enabled).length} apps`}
                  disabled
                />
              </div>

              {importConflict && (
                <div className="cockpit-import-conflict">
                  Conflict detected: {importConflict === "builtin" ? "built-in cockpit ID" : "existing cockpit"}
                </div>
              )}

              {importConflict === "user" && (
                <div className="cockpit-import-mode">
                  <label className="cockpit-checkbox-row">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === "copy"}
                      onChange={() => setImportMode("copy")}
                    />
                    Import as copy
                  </label>
                  <label className="cockpit-checkbox-row">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === "overwrite"}
                      onChange={() => setImportMode("overwrite")}
                    />
                    Overwrite existing
                  </label>
                </div>
              )}

              {importConflict === "builtin" && (
                <div className="cockpit-import-mode">
                  <label className="cockpit-checkbox-row">
                    <input type="radio" checked readOnly />
                    Import as copy (built-ins are read-only)
                  </label>
                </div>
              )}

              <label className="cockpit-checkbox-row">
                <input
                  type="checkbox"
                  checked={importSetActive}
                  onChange={(e) => setImportSetActive(e.target.checked)}
                />
                Set active after import
              </label>

              <div className="cockpit-json-actions">
                <Button
                  variant="default"
                  onClick={() => {
                    setIsImportOpen(false);
                    setImportText("");
                    setImportPreview(null);
                    setImportError(null);
                    setImportMode("copy");
                  }}
                >
                  Cancel
                </Button>
                <Button variant="primary" onClick={applyImport}>
                  Import
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
