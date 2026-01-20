"use client";

/**
 * NexusSpatialWorkspace
 *
 * Full SpatialWorkspace view that renders when drilling into a NexusCluster.
 * Displays Jobs, Nodes, and Receipts using the CrystallineOrganism-powered
 * SpatialWorkspace component from bb-ui.
 *
 * Features:
 * - Back navigation to overview
 * - Full SpatialWorkspace with all entity types
 * - Selection and hover state synced with nexusStore
 * - Breadcrumb trail showing navigation path
 */

import * as React from "react";
import { useCallback } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { SpatialWorkspace } from "@backbay/bb-ui/primitives";
import {
  useNexusStore,
  useSprawledWorkspace,
  useNexusClusters,
  useSprawlStack,
} from "@/state/nexusStore";

// -----------------------------------------------------------------------------
// Breadcrumb Component
// -----------------------------------------------------------------------------

interface BreadcrumbProps {
  clusterId: string;
  clusterName: string;
  onBack: () => void;
}

function Breadcrumb({ clusterId, clusterName, onBack }: BreadcrumbProps) {
  return (
    <div className="flex items-center gap-2 text-sm font-mono">
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 px-2 py-1 rounded-md
                   bg-white/5 hover:bg-white/10 border border-white/10
                   text-white/70 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      <ChevronRight className="w-4 h-4 text-white/30" />

      <span className="text-white/50">Nexus</span>

      <ChevronRight className="w-4 h-4 text-white/30" />

      <span className="text-white font-semibold">{clusterName}</span>

      <span className="text-white/30 text-xs ml-2">
        SpatialWorkspace View
      </span>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Stats Bar Component
// -----------------------------------------------------------------------------

interface StatsBarProps {
  jobCount: number;
  nodeCount: number;
  receiptCount: number;
}

function StatsBar({ jobCount, nodeCount, receiptCount }: StatsBarProps) {
  return (
    <div className="flex items-center gap-4 text-xs font-mono">
      <div className="flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-cyan-400" />
        <span className="text-white/60">Jobs:</span>
        <span className="text-white font-semibold">{jobCount}</span>
      </div>

      <div className="flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-purple-400" />
        <span className="text-white/60">Nodes:</span>
        <span className="text-white font-semibold">{nodeCount}</span>
      </div>

      <div className="flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-green-400" />
        <span className="text-white/60">Receipts:</span>
        <span className="text-white font-semibold">{receiptCount}</span>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export function NexusSpatialWorkspace() {
  const workspace = useSprawledWorkspace();
  const clusters = useNexusClusters();
  const collapseWorkspace = useNexusStore((s) => s.collapseWorkspace);

  const handleBack = useCallback(() => {
    collapseWorkspace();
  }, [collapseWorkspace]);

  // If no workspace data, render nothing
  if (!workspace) {
    return null;
  }

  const cluster = clusters[workspace.clusterId];
  const clusterName = cluster?.name ?? workspace.clusterId;

  return (
    <div className="absolute inset-0 z-50 bg-black/95 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/50 backdrop-blur-sm">
        <Breadcrumb
          clusterId={workspace.clusterId}
          clusterName={clusterName}
          onBack={handleBack}
        />

        <StatsBar
          jobCount={workspace.jobs.length}
          nodeCount={workspace.nodes.length}
          receiptCount={workspace.receipts.length}
        />
      </div>

      {/* SpatialWorkspace Canvas */}
      <div className="flex-1 relative">
        <SpatialWorkspace
          jobs={workspace.jobs}
          nodes={workspace.nodes}
          receipts={workspace.receipts}
          layout="force-directed"
          autoRotate={false}
          enableZoom={true}
          enablePan={true}
        />

        {/* Empty state */}
        {workspace.jobs.length === 0 &&
          workspace.nodes.length === 0 &&
          workspace.receipts.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center">
                <div className="text-white/30 text-lg font-mono mb-2">
                  No workspace data
                </div>
                <div className="text-white/20 text-sm">
                  This cluster has no jobs, nodes, or receipts
                </div>
              </div>
            </div>
          )}
      </div>

      {/* Keyboard shortcut hint */}
      <div className="absolute bottom-4 left-4 text-xs text-white/30 font-mono">
        Press <kbd className="px-1.5 py-0.5 bg-white/10 rounded">Esc</kbd> or{" "}
        <kbd className="px-1.5 py-0.5 bg-white/10 rounded">Backspace</kbd> to go
        back
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Keyboard Navigation Hook
// -----------------------------------------------------------------------------

export function useWorkspaceKeyboardNav() {
  const collapseWorkspace = useNexusStore((s) => s.collapseWorkspace);
  const isWorkspaceView = useNexusStore((s) => s.sprawledWorkspace !== null);

  React.useEffect(() => {
    if (!isWorkspaceView) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Backspace") {
        e.preventDefault();
        collapseWorkspace();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isWorkspaceView, collapseWorkspace]);
}

export default NexusSpatialWorkspace;
