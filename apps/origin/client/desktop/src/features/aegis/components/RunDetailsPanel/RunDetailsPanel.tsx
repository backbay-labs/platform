/**
 * RunDetailsPanel - Container for all 5 detail sections
 *
 * Displays comprehensive information about a selected sandbox run:
 * 1. Run Identity & Status
 * 2. Permission Matrix (3D)
 * 3. Event Stream
 * 4. Threat Metrics
 * 5. Resource Usage
 */

import type { ShellRunStatus, PermissionFlags } from "@/services/aegisService";
import { RunIdentity } from "./RunIdentity";
import { RunPermissions } from "./RunPermissions";
import { EventStream } from "./EventStream";
import { ThreatMetrics } from "./ThreatMetrics";
import { ResourceUsage } from "./ResourceUsage";
import "./RunDetailsPanel.css";

export interface RunDetailsPanelProps {
  run: ShellRunStatus;
  permissionFlags?: PermissionFlags;
  isPreview?: boolean;
}

export function RunDetailsPanel({
  run,
  permissionFlags,
  isPreview = false,
}: RunDetailsPanelProps) {
  return (
    <div className={`run-details ${isPreview ? "run-details--preview" : ""}`}>
      <div className="run-details__grid">
        {/* Section 1: Run Identity & Status (~20% width) */}
        <div className="run-details__section run-details__section--identity">
          <RunIdentity run={run} />
        </div>

        {/* Section 2: Permission Matrix (~25% width) */}
        <div className="run-details__section run-details__section--permissions">
          <RunPermissions run={run} flags={permissionFlags} />
        </div>

        {/* Section 3: Event Stream (~25% width) */}
        <div className="run-details__section run-details__section--events">
          <EventStream run={run} />
        </div>

        {/* Section 4: Threat Metrics (~15% width) */}
        <div className="run-details__section run-details__section--threats">
          <ThreatMetrics run={run} />
        </div>

        {/* Section 5: Resource Usage (~15% width) */}
        <div className="run-details__section run-details__section--resources">
          <ResourceUsage run={run} />
        </div>
      </div>
    </div>
  );
}

export default RunDetailsPanel;
