import React, { useState, useCallback } from "react";
import { useProject } from "./hooks/useProject";
import { saveClipProps } from "./api";
import type { ClipInfo } from "./types";
import { ProjectSelector } from "./components/ProjectSelector";
import { ClipGrid } from "./components/ClipGrid";
import { SchemaForm } from "./components/SchemaForm";
import { DiffView } from "./components/DiffView";
import { AssemblyPanel } from "./components/AssemblyPanel";
import { colors } from "./components/Layout";

export const App: React.FC = () => {
  const { projects, selectedSlug, selectProject, clips, refreshClips, loading } =
    useProject();

  const [editingClip, setEditingClip] = useState<ClipInfo | null>(null);
  const [diffClip, setDiffClip] = useState<ClipInfo | null>(null);

  const handleEdit = useCallback((clip: ClipInfo) => {
    setEditingClip(clip);
  }, []);

  const handleDiff = useCallback((clip: ClipInfo) => {
    setDiffClip(clip);
  }, []);

  const handleSave = useCallback(
    async (props: Record<string, unknown>) => {
      if (!selectedSlug || !editingClip) return;
      try {
        await saveClipProps(selectedSlug, editingClip.file, props);
        setEditingClip(null);
        refreshClips();
      } catch (err) {
        console.error("Failed to save props:", err);
      }
    },
    [selectedSlug, editingClip, refreshClips],
  );

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        background: colors.bg,
        color: colors.text,
        display: "flex",
        flexDirection: "column",
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {/* Header */}
      <header
        style={{
          padding: "12px 20px",
          borderBottom: `1px solid ${colors.border}`,
          display: "flex",
          alignItems: "center",
          gap: 16,
          background: colors.surface,
        }}
      >
        <h1
          style={{
            margin: 0,
            fontSize: 18,
            fontWeight: 600,
            color: colors.accent,
            letterSpacing: 0.5,
          }}
        >
          Production Board
        </h1>
        <ProjectSelector
          projects={projects}
          selectedSlug={selectedSlug}
          onSelect={selectProject}
        />
        {loading && (
          <span style={{ fontSize: 12, color: colors.textMuted }}>
            Loading...
          </span>
        )}
      </header>

      {/* Main content */}
      <main style={{ flex: 1, overflow: "auto" }}>
        {selectedSlug ? (
          <ClipGrid
            clips={clips}
            slug={selectedSlug}
            onEdit={handleEdit}
            onDiff={handleDiff}
          />
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
            }}
          >
            <p style={{ color: colors.textMuted, fontSize: 15 }}>
              Select a project to get started
            </p>
          </div>
        )}
      </main>

      {/* Assembly panel */}
      {selectedSlug && <AssemblyPanel slug={selectedSlug} clips={clips} />}

      {/* Schema form overlay */}
      {editingClip && (
        <SchemaForm
          compositionType={editingClip.compositionType}
          props={editingClip.props}
          onSave={handleSave}
          onClose={() => setEditingClip(null)}
        />
      )}

      {/* Diff modal */}
      {diffClip && selectedSlug && (
        <DiffView
          slug={selectedSlug}
          file={diffClip.file}
          onClose={() => setDiffClip(null)}
        />
      )}
    </div>
  );
};
