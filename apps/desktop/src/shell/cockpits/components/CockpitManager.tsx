import React, { useCallback, useState } from "react";
import type { ShellMode } from "../../modes/types";
import { useModeCockpits } from "../CockpitContext";
import { Modal, Button, TextInput } from "@/components/ui";
import { TabCustomizer } from "./TabCustomizer";
import { CockpitResourcesEditor } from "./CockpitResourcesEditor";
import { CockpitSharingPanel } from "./CockpitSharingPanel";

export interface CockpitManagerProps {
  mode: ShellMode;
  isOpen: boolean;
  onClose: () => void;
}

export function CockpitManager({ mode, isOpen, onClose }: CockpitManagerProps) {
  const {
    cockpits,
    activeId,
    active,
    hasPendingChanges,
    selectCockpit,
    save,
    discard,
    renameCockpit,
    deleteCockpit,
    duplicateCockpit,
    create,
  } = useModeCockpits(mode);

  const [nameDraft, setNameDraft] = useState("");

  // Keep local name draft aligned when active cockpit changes or modal opens.
  React.useEffect(() => {
    if (!isOpen) return;
    setNameDraft(active?.name ?? "");
  }, [active?.name, isOpen]);

  const canRename = Boolean(active && !active.isBuiltIn);
  const canDelete = Boolean(active && !active.isBuiltIn);

  const handleRename = useCallback(() => {
    if (!active) return;
    const trimmed = nameDraft.trim();
    if (!trimmed) return;
    renameCockpit(active.id, trimmed);
  }, [active, nameDraft, renameCockpit]);

  const handleDelete = useCallback(() => {
    if (!active) return;
    const ok = window.confirm(`Delete cockpit "${active.name}"?`);
    if (!ok) return;
    deleteCockpit(active.id);
  }, [active, deleteCockpit]);

  const handleDuplicate = useCallback(() => {
    if (!active) return;
    duplicateCockpit(active.id);
  }, [active, duplicateCockpit]);

  const handleCreate = useCallback(() => {
    const name = window.prompt("New cockpit name:", "New Cockpit");
    if (!name) return;
    create(name.trim());
  }, [create]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Manage Cockpits" className="cockpit-manager-modal">
      <div className="cockpit-manager">
        <div className="cockpit-manager-sidebar">
          <div className="cockpit-manager-sidebar-header">
            <div className="cockpit-manager-kicker">Mode</div>
            <div className="cockpit-manager-title">{mode}</div>
          </div>

          <div className="cockpit-manager-list" role="list">
            {cockpits.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cockpit-manager-item ${c.id === activeId ? "active" : ""}`}
                onClick={() => selectCockpit(c.id)}
              >
                <span className="cockpit-icon">{c.icon ?? "◇"}</span>
                <span className="cockpit-manager-item-name">{c.name}</span>
                {c.isBuiltIn && <span className="cockpit-badge">Built-in</span>}
              </button>
            ))}
          </div>

          <div className="cockpit-manager-sidebar-actions">
            <Button variant="default" onClick={handleCreate}>
              New cockpit
            </Button>
            <Button variant="default" onClick={handleDuplicate} disabled={!active}>
              Duplicate
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={!canDelete}>
              Delete
            </Button>
          </div>
        </div>

        <div className="cockpit-manager-main">
          {!active ? (
            <div className="cockpit-manager-empty">No cockpit selected.</div>
          ) : (
            <>
              <div className="cockpit-manager-header">
                <div className="cockpit-manager-header-title">
                  <span className="cockpit-icon">{active.icon ?? "◇"}</span>
                  <span>{active.name}</span>
                  {active.isBuiltIn && <span className="cockpit-badge">Built-in</span>}
                  {hasPendingChanges && <span className="cockpit-manager-dirty">●</span>}
                </div>
                <div className="cockpit-manager-header-actions">
                  <Button
                    variant="default"
                    onClick={() => {
                      discard();
                    }}
                    disabled={!hasPendingChanges}
                  >
                    Discard
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      const result = save();
                      if (!result.ok && result.reason === "builtin") {
                        const name = window.prompt("Save as new cockpit name:", `My ${active.name}`);
                        if (!name) return;
                        create(name.trim());
                      }
                    }}
                    disabled={!hasPendingChanges}
                  >
                    Save
                  </Button>
                </div>
              </div>

              <div className="cockpit-manager-section">
                <div className="cockpit-manager-section-title">Name</div>
                <div className="cockpit-manager-name-row">
                  <TextInput
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Cockpit name"
                    disabled={!canRename}
                  />
                  <Button variant="default" onClick={handleRename} disabled={!canRename}>
                    Rename
                  </Button>
                </div>
              </div>

              <div className="cockpit-manager-section">
                <div className="cockpit-manager-section-title">Apps</div>
                <TabCustomizer mode={mode} />
              </div>

              <div className="cockpit-manager-section">
                <CockpitResourcesEditor mode={mode} />
              </div>

              <div className="cockpit-manager-section">
                <CockpitSharingPanel mode={mode} />
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
