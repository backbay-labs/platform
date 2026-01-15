/**
 * AdaptiveWidgetSystem - Context-aware widget surfacing
 *
 * Automatically surfaces relevant widgets based on kernel state:
 * - Running jobs → Show RunningJobsWidget, ActivitySparkline
 * - Many failures → Show EventStream (monitor mode)
 * - Idle with ready issues → Show IssueList with "ready" filter
 * - High activity → Show Stats + ActivitySparkline
 */

import React, { useMemo } from "react";
import type { BeadsIssue, KernelWorkcell, KernelEvent } from "@/types";
import type { LensId, AdaptationRule, AdaptationContext, WidgetId } from "./types";
import {
  RunningJobsWidget,
  StatsWidget,
  EventStreamWidget,
  IssueListWidget,
  ActivitySparklineWidget,
} from "./widgets";

// =============================================================================
// Widget Registry
// =============================================================================

interface WidgetDefinition {
  id: WidgetId;
  component: React.ComponentType<WidgetComponentProps>;
  defaultPriority: number;
  positions: ("sidebar" | "banner" | "inspector" | "floating")[];
}

interface WidgetComponentProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  events: KernelEvent[];
  selectedIssueId: string | null;
  onSelectIssue?: (issueId: string | null) => void;
  onRunIssue?: (issueId: string) => void;
  onCancelIssue?: (issueId: string) => void;
  className?: string;
}

// Widget wrapper components
function StatsWidgetWrapper(props: WidgetComponentProps) {
  return <StatsWidget issues={props.issues} workcells={props.workcells} />;
}

function RunningJobsWidgetWrapper(props: WidgetComponentProps) {
  const runningIssues = props.issues.filter(
    (i) =>
      i.status === "running" ||
      i.status === "assigned" ||
      i.status === "verifying" ||
      i.status === "reviewing"
  );
  const runningWorkcells = props.workcells.filter((w) => w.proofStatus === "running");
  if (runningIssues.length === 0) return null;
  return (
    <RunningJobsWidget
      issues={runningIssues}
      workcells={runningWorkcells}
      events={props.events}
      onSelectIssue={props.onSelectIssue ?? undefined}
      onCancelIssue={props.onCancelIssue}
    />
  );
}

function EventStreamWidgetWrapper(props: WidgetComponentProps) {
  return (
    <EventStreamWidget
      events={props.events}
      maxEvents={8}
      onSelectIssue={props.onSelectIssue ?? undefined}
    />
  );
}

function IssueListWidgetWrapper(props: WidgetComponentProps) {
  return (
    <IssueListWidget
      issues={props.issues}
      selectedIssueId={props.selectedIssueId}
      onSelectIssue={props.onSelectIssue ?? undefined}
      onRunIssue={props.onRunIssue}
    />
  );
}

function ActivitySparklineWidgetWrapper(props: WidgetComponentProps) {
  return <ActivitySparklineWidget events={props.events} windowMinutes={15} />;
}

const WIDGET_REGISTRY: Partial<Record<WidgetId, WidgetDefinition>> = {
  stats: {
    id: "stats",
    component: StatsWidgetWrapper,
    defaultPriority: 10,
    positions: ["sidebar"],
  },
  runningJobs: {
    id: "runningJobs",
    component: RunningJobsWidgetWrapper,
    defaultPriority: 5,
    positions: ["sidebar", "banner"],
  },
  eventStream: {
    id: "eventStream",
    component: EventStreamWidgetWrapper,
    defaultPriority: 30,
    positions: ["sidebar", "inspector"],
  },
  issueList: {
    id: "issueList",
    component: IssueListWidgetWrapper,
    defaultPriority: 20,
    positions: ["sidebar", "inspector"],
  },
  activitySparkline: {
    id: "activitySparkline",
    component: ActivitySparklineWidgetWrapper,
    defaultPriority: 15,
    positions: ["sidebar", "banner"],
  },
};

// =============================================================================
// Adaptation Rules
// =============================================================================

/**
 * Default adaptation rules that determine which widgets to show based on context
 */
const DEFAULT_ADAPTATION_RULES: AdaptationRule[] = [
  // Always show stats
  {
    id: "always-stats",
    condition: () => true,
    widgetId: "stats",
    priority: 10,
    position: "sidebar",
  },

  // Show running jobs when there are running issues
  {
    id: "running-jobs",
    condition: (ctx) => ctx.runningCount > 0,
    widgetId: "runningJobs",
    priority: 5,
    position: "sidebar",
  },

  // Show activity sparkline when there's been activity
  {
    id: "activity-sparkline",
    condition: (ctx) => ctx.recentEventCount > 0,
    widgetId: "activitySparkline",
    priority: 15,
    position: "sidebar",
  },

  // Show event stream in monitor lens
  {
    id: "monitor-events",
    condition: (ctx) => ctx.currentLens === "monitor",
    widgetId: "eventStream",
    priority: 20,
    position: "sidebar",
  },

  // Show event stream when there are failures
  {
    id: "failures-events",
    condition: (ctx) => ctx.failedCount >= 2,
    widgetId: "eventStream",
    priority: 8,
    position: "sidebar",
  },

  // Show issue list in project lens
  {
    id: "project-issues",
    condition: (ctx) => ctx.currentLens === "project",
    widgetId: "issueList",
    priority: 10,
    position: "sidebar",
  },
];

// =============================================================================
// Context Computation
// =============================================================================

function computeAdaptationContext(
  issues: BeadsIssue[],
  workcells: KernelWorkcell[],
  events: KernelEvent[],
  currentLens: LensId
): AdaptationContext {
  const now = Date.now();
  const recentWindow = 5 * 60 * 1000; // 5 minutes

  const byStatus: Record<string, number> = {};
  for (const issue of issues) {
    const status = issue.status ?? "open";
    byStatus[status] = (byStatus[status] ?? 0) + 1;
  }

  const readyCount = (byStatus["ready"] ?? 0) + (byStatus["open"] ?? 0);
  const runningCount = byStatus["running"] ?? 0;
  const failedCount = (byStatus["failed"] ?? 0) + (byStatus["blocked"] ?? 0);
  const doneCount = byStatus["done"] ?? 0;

  const activeWorkcellCount = workcells.filter((w) => w.proofStatus === "running").length;
  const idleWorkcellCount = workcells.length - activeWorkcellCount;

  const recentEventCount = events.filter((e) => {
    if (!e.timestamp) return false;
    const eventTime = new Date(e.timestamp).getTime();
    return now - eventTime < recentWindow;
  }).length;

  return {
    currentLens,
    issueCount: issues.length,
    readyCount,
    runningCount,
    failedCount,
    doneCount,
    workcellCount: workcells.length,
    activeWorkcellCount,
    idleWorkcellCount,
    recentEventCount,
  };
}

// =============================================================================
// Hook
// =============================================================================

interface UseAdaptiveWidgetsOptions {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  events: KernelEvent[];
  currentLens: LensId;
  customRules?: AdaptationRule[];
  maxWidgets?: number;
}

interface AdaptiveWidget {
  id: WidgetId;
  priority: number;
  position: "sidebar" | "banner" | "inspector" | "floating";
  component: React.ComponentType<WidgetComponentProps>;
}

export function useAdaptiveWidgets({
  issues,
  workcells,
  events,
  currentLens,
  customRules = [],
  maxWidgets = 5,
}: UseAdaptiveWidgetsOptions): AdaptiveWidget[] {
  return useMemo(() => {
    const context = computeAdaptationContext(issues, workcells, events, currentLens);
    const allRules = [...DEFAULT_ADAPTATION_RULES, ...customRules];

    // Evaluate rules and collect matching widgets
    const matchingWidgets: AdaptiveWidget[] = [];
    const seenWidgets = new Set<WidgetId>();

    for (const rule of allRules) {
      if (seenWidgets.has(rule.widgetId)) continue;
      if (!rule.condition(context)) continue;

      const definition = WIDGET_REGISTRY[rule.widgetId];
      if (!definition) continue;

      seenWidgets.add(rule.widgetId);
      matchingWidgets.push({
        id: rule.widgetId,
        priority: rule.priority,
        position: rule.position,
        component: definition.component,
      });
    }

    // Sort by priority (lower = higher priority)
    matchingWidgets.sort((a, b) => a.priority - b.priority);

    // Limit to max widgets
    return matchingWidgets.slice(0, maxWidgets);
  }, [issues, workcells, events, currentLens, customRules, maxWidgets]);
}

// =============================================================================
// Component
// =============================================================================

interface AdaptiveWidgetPanelProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  events: KernelEvent[];
  currentLens: LensId;
  selectedIssueId: string | null;
  onSelectIssue?: (issueId: string | null) => void;
  onRunIssue?: (issueId: string) => void;
  onCancelIssue?: (issueId: string) => void;
  position?: "sidebar" | "banner" | "inspector" | "floating";
  customRules?: AdaptationRule[];
  maxWidgets?: number;
  className?: string;
}

export function AdaptiveWidgetPanel({
  issues,
  workcells,
  events,
  currentLens,
  selectedIssueId,
  onSelectIssue,
  onRunIssue,
  onCancelIssue,
  position = "sidebar",
  customRules,
  maxWidgets = 5,
  className = "",
}: AdaptiveWidgetPanelProps) {
  const widgets = useAdaptiveWidgets({
    issues,
    workcells,
    events,
    currentLens,
    customRules,
    maxWidgets,
  });

  // Filter to requested position
  const positionWidgets = widgets.filter((w) => w.position === position);

  if (positionWidgets.length === 0) {
    return null;
  }

  return (
    <div className={`adaptive-widget-panel ${className}`}>
      {positionWidgets.map((widget) => {
        const Component = widget.component;
        return (
          <Component
            key={widget.id}
            issues={issues}
            workcells={workcells}
            events={events}
            selectedIssueId={selectedIssueId}
            onSelectIssue={onSelectIssue}
            onRunIssue={onRunIssue}
            onCancelIssue={onCancelIssue}
          />
        );
      })}
    </div>
  );
}

export default AdaptiveWidgetPanel;
