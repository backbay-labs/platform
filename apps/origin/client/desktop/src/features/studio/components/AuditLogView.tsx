/**
 * AuditLogView - Activity history and compliance audit log
 */

import { useState, useEffect } from "react";
import { useStudio } from "../StudioContext";
import type { AuditLogEntry } from "../types";

const ACTION_LABELS: Record<string, string> = {
  "member.invited": "Invited team member",
  "member.joined": "Team member joined",
  "member.removed": "Removed team member",
  "member.role_changed": "Changed member role",
  "subscription.created": "Created subscription",
  "subscription.upgraded": "Upgraded subscription",
  "subscription.downgraded": "Downgraded subscription",
  "subscription.cancelled": "Cancelled subscription",
  "settings.updated": "Updated settings",
  "api_key.created": "Created API key",
  "api_key.revoked": "Revoked API key",
  "realm.created": "Created realm",
  "realm.deleted": "Deleted realm",
  "workcell.created": "Created workcell",
  "workcell.deleted": "Deleted workcell",
};

const ACTION_ICONS: Record<string, string> = {
  "member.invited": "@",
  "member.joined": "+",
  "member.removed": "-",
  "member.role_changed": "^",
  "subscription.created": "$",
  "subscription.upgraded": "+",
  "subscription.downgraded": "-",
  "subscription.cancelled": "x",
  "settings.updated": "#",
  "api_key.created": "*",
  "api_key.revoked": "x",
  "realm.created": "R",
  "realm.deleted": "R",
  "workcell.created": "W",
  "workcell.deleted": "W",
};

type FilterType = "all" | "team" | "billing" | "security" | "resources";

export function AuditLogView() {
  const { state, isFeatureAvailable } = useStudio();
  const { organization, auditLog, loading } = state;

  const [filter, setFilter] = useState<FilterType>("all");
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<"7d" | "30d" | "90d" | "all">("30d");

  if (!organization) return null;

  // Check if audit logs feature is available
  if (!isFeatureAvailable("auditLogs")) {
    return (
      <div className="audit-log-view locked">
        <div className="feature-locked">
          <span className="lock-icon">=</span>
          <h2>Audit Logs</h2>
          <p>
            Audit logs are available on Studio and Enterprise plans.
            Upgrade to track all organization activity for compliance.
          </p>
          <button className="btn-upgrade">Upgrade to Studio</button>
        </div>
      </div>
    );
  }

  const filterEntries = (entries: AuditLogEntry[]): AuditLogEntry[] => {
    return entries.filter((entry) => {
      // Filter by type
      if (filter !== "all") {
        const categoryMap: Record<FilterType, string[]> = {
          all: [],
          team: ["member.invited", "member.joined", "member.removed", "member.role_changed"],
          billing: ["subscription.created", "subscription.upgraded", "subscription.downgraded", "subscription.cancelled"],
          security: ["api_key.created", "api_key.revoked", "settings.updated"],
          resources: ["realm.created", "realm.deleted", "workcell.created", "workcell.deleted"],
        };
        if (!categoryMap[filter].includes(entry.action)) return false;
      }

      // Filter by date range
      const entryDate = new Date(entry.timestamp);
      const now = new Date();
      const diffDays = (now.getTime() - entryDate.getTime()) / (1000 * 60 * 60 * 24);

      if (dateRange === "7d" && diffDays > 7) return false;
      if (dateRange === "30d" && diffDays > 30) return false;
      if (dateRange === "90d" && diffDays > 90) return false;

      // Filter by search
      if (search) {
        const searchLower = search.toLowerCase();
        const actorMatch = entry.actorEmail?.toLowerCase().includes(searchLower);
        const actionMatch = ACTION_LABELS[entry.action]?.toLowerCase().includes(searchLower);
        const metaMatch = JSON.stringify(entry.metadata).toLowerCase().includes(searchLower);
        if (!actorMatch && !actionMatch && !metaMatch) return false;
      }

      return true;
    });
  };

  const filteredEntries = filterEntries(auditLog);

  const formatTimestamp = (iso: string): string => {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const formatRelative = (iso: string): string => {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return formatTimestamp(iso);
  };

  const getActionCategory = (action: string): string => {
    if (action.startsWith("member.")) return "team";
    if (action.startsWith("subscription.")) return "billing";
    if (action.startsWith("api_key.") || action.startsWith("settings.")) return "security";
    return "resources";
  };

  return (
    <div className="audit-log-view">
      {/* Header */}
      <div className="audit-header">
        <div className="header-info">
          <h2>Audit Log</h2>
          <p className="header-description">
            Track all activity in your organization for compliance and security.
          </p>
        </div>
        <button className="btn-export">Export CSV</button>
      </div>

      {/* Filters */}
      <div className="audit-filters">
        <div className="filter-tabs">
          {(["all", "team", "billing", "security", "resources"] as FilterType[]).map((f) => (
            <button
              key={f}
              className={`filter-tab ${filter === f ? "active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <div className="filter-controls">
          <div className="search-input">
            <input
              type="text"
              placeholder="Search logs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="date-select"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as typeof dateRange)}
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </select>
        </div>
      </div>

      {/* Log Entries */}
      {loading.auditLog ? (
        <div className="audit-loading">
          <div className="loading-spinner" />
          <span>Loading audit log...</span>
        </div>
      ) : filteredEntries.length > 0 ? (
        <div className="audit-entries">
          {filteredEntries.map((entry) => (
            <div key={entry.id} className={`audit-entry ${getActionCategory(entry.action)}`}>
              <div className="entry-icon">
                {ACTION_ICONS[entry.action] || "?"}
              </div>
              <div className="entry-content">
                <div className="entry-main">
                  <span className="entry-action">
                    {ACTION_LABELS[entry.action] || entry.action}
                  </span>
                  {entry.metadata && Object.keys(entry.metadata).length > 0 && (
                    <span className="entry-details">
                      {typeof entry.metadata.targetEmail === "string" ? (
                        <span className="detail-item">{entry.metadata.targetEmail}</span>
                      ) : null}
                      {typeof entry.metadata.newRole === "string" ? (
                        <span className="detail-item">
                          to {entry.metadata.newRole}
                        </span>
                      ) : null}
                      {typeof entry.metadata.planTier === "string" ? (
                        <span className="detail-item">
                          {entry.metadata.planTier}
                        </span>
                      ) : null}
                    </span>
                  )}
                </div>
                <div className="entry-meta">
                  <span className="entry-actor">{entry.actorEmail || "System"}</span>
                  <span className="entry-time" title={formatTimestamp(entry.timestamp)}>
                    {formatRelative(entry.timestamp)}
                  </span>
                  {entry.ipAddress && (
                    <span className="entry-ip">{entry.ipAddress}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="audit-empty">
          <p>No audit log entries found.</p>
          {(filter !== "all" || search || dateRange !== "all") && (
            <button
              className="btn-clear-filters"
              onClick={() => {
                setFilter("all");
                setSearch("");
                setDateRange("all");
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      )}

      {/* Pagination */}
      {filteredEntries.length > 0 && (
        <div className="audit-pagination">
          <span className="pagination-info">
            Showing {filteredEntries.length} entries
          </span>
          <div className="pagination-controls">
            <button className="btn-page" disabled>
              Previous
            </button>
            <button className="btn-page" disabled>
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
