/**
 * ProjectTopology - Hierarchical project-based view
 *
 * Organizes issues by project/file path, showing a tree structure.
 * Good for understanding which areas of the codebase are being worked on.
 */

import React, { useMemo, useState, useCallback } from "react";
import type { BeadsIssue, KernelWorkcell } from "@/types";

interface ProjectTopologyProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  selectedIssueId: string | null;
  onSelectIssue?: (issueId: string | null) => void;
  onRunIssue?: (issueId: string) => void;
  className?: string;
}

interface ProjectNode {
  name: string;
  path: string;
  issues: BeadsIssue[];
  children: Map<string, ProjectNode>;
  isExpanded: boolean;
}

// Extract project/path from issue
function getIssuePath(issue: BeadsIssue): string[] {
  // Try to extract from file path in title or tags
  if (issue.tags) {
    const pathTag = issue.tags.find((t) => t.startsWith("path:"));
    if (pathTag) {
      return pathTag.slice(5).split("/").filter(Boolean);
    }
  }

  // Try to extract from title (e.g., "Fix bug in src/components/Button.tsx")
  const pathMatch = issue.title.match(/(?:in|at|for)\s+([^\s]+\.[a-z]+)/i);
  if (pathMatch) {
    return pathMatch[1].split("/").filter(Boolean);
  }

  // Fallback to category from tags
  if (issue.tags?.length) {
    return [issue.tags[0]];
  }

  return ["uncategorized"];
}

// Status color
const STATUS_COLORS: Record<string, string> = {
  ready: "#22c55e",
  open: "#22c55e",
  running: "#f5c542",
  verifying: "#a855f7",
  done: "#6b7280",
  failed: "#ef4444",
};

export function ProjectTopology({
  issues,
  workcells,
  selectedIssueId,
  onSelectIssue,
  onRunIssue,
  className = "",
}: ProjectTopologyProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set([""]));

  // Build tree structure
  const rootNode = useMemo(() => {
    const root: ProjectNode = {
      name: "root",
      path: "",
      issues: [],
      children: new Map(),
      isExpanded: true,
    };

    for (const issue of issues) {
      const pathParts = getIssuePath(issue);
      let current = root;

      for (let i = 0; i < pathParts.length; i++) {
        const part = pathParts[i];
        const fullPath = pathParts.slice(0, i + 1).join("/");

        if (!current.children.has(part)) {
          current.children.set(part, {
            name: part,
            path: fullPath,
            issues: [],
            children: new Map(),
            isExpanded: expandedPaths.has(fullPath),
          });
        }
        current = current.children.get(part)!;
      }

      current.issues.push(issue);
    }

    return root;
  }, [issues, expandedPaths]);

  const toggleExpand = useCallback((path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  // Count stats for a node
  const getNodeStats = useCallback(
    (node: ProjectNode): { total: number; running: number; failed: number } => {
      let total = node.issues.length;
      let running = node.issues.filter((i) => i.status === "running").length;
      let failed = node.issues.filter((i) => i.status === "failed").length;

      for (const child of node.children.values()) {
        const childStats = getNodeStats(child);
        total += childStats.total;
        running += childStats.running;
        failed += childStats.failed;
      }

      return { total, running, failed };
    },
    []
  );

  // Render a tree node
  const renderNode = useCallback(
    (node: ProjectNode, depth: number = 0) => {
      const stats = getNodeStats(node);
      const isExpanded = expandedPaths.has(node.path);
      const hasChildren = node.children.size > 0 || node.issues.length > 0;

      if (node.name === "root") {
        // Render children directly for root
        return (
          <div className="project-tree">
            {Array.from(node.children.values()).map((child) => renderNode(child, 0))}
            {node.issues.map((issue) => renderIssueLeaf(issue, 0))}
          </div>
        );
      }

      return (
        <div key={node.path} className="project-node" style={{ marginLeft: depth * 16 }}>
          <div
            className={`project-node-header ${hasChildren ? "expandable" : ""}`}
            onClick={() => hasChildren && toggleExpand(node.path)}
          >
            <span className="project-node-icon">
              {hasChildren ? (isExpanded ? "▾" : "▸") : "○"}
            </span>
            <span className="project-node-name">{node.name}</span>
            <span className="project-node-count">
              {stats.total}
              {stats.running > 0 && <span className="running-badge">{stats.running}⚡</span>}
              {stats.failed > 0 && <span className="failed-badge">{stats.failed}✗</span>}
            </span>
          </div>

          {isExpanded && (
            <div className="project-node-children">
              {Array.from(node.children.values()).map((child) => renderNode(child, depth + 1))}
              {node.issues.map((issue) => renderIssueLeaf(issue, depth + 1))}
            </div>
          )}
        </div>
      );
    },
    [expandedPaths, toggleExpand, getNodeStats]
  );

  // Render issue leaf
  const renderIssueLeaf = useCallback(
    (issue: BeadsIssue, depth: number) => {
      const isSelected = issue.id === selectedIssueId;
      const statusColor = STATUS_COLORS[issue.status ?? "open"] ?? STATUS_COLORS.open;
      const workcell = workcells.find((w) => w.issueId === issue.id);

      return (
        <div
          key={issue.id}
          className={`project-issue ${isSelected ? "selected" : ""}`}
          style={{ marginLeft: depth * 16 }}
          onClick={() => onSelectIssue?.(issue.id)}
        >
          <span className="project-issue-status" style={{ backgroundColor: statusColor }} />
          <span className="project-issue-title">{issue.title}</span>
          {workcell && (
            <span className="project-issue-progress">
              {Math.round((workcell.progress ?? 0) * 100)}%
            </span>
          )}
          {(issue.status === "ready" || issue.status === "open") && onRunIssue && (
            <button
              className="project-issue-run"
              onClick={(e) => {
                e.stopPropagation();
                onRunIssue(issue.id);
              }}
            >
              ▸
            </button>
          )}
        </div>
      );
    },
    [selectedIssueId, workcells, onSelectIssue, onRunIssue]
  );

  if (issues.length === 0) {
    return (
      <div className={`project-topology project-topology-empty ${className}`}>
        <span className="project-topology-empty-icon">📁</span>
        <span className="project-topology-empty-text">No issues to display</span>
      </div>
    );
  }

  return <div className={`project-topology ${className}`}>{renderNode(rootNode)}</div>;
}

export default ProjectTopology;
