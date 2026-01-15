import React from "react";
import type { EvolutionBudget, EvolutionGateVerdict, EvolutionRunStatus } from "@/types";

function formatBudget(budget?: EvolutionBudget): string[] {
  if (!budget) return [];
  const parts: string[] = [];
  if (budget.maxGenerations !== undefined) parts.push(`≤${budget.maxGenerations} gen`);
  if (budget.maxMinutes !== undefined) parts.push(`≤${budget.maxMinutes}m`);
  if (budget.maxUsd !== undefined) parts.push(`$≤${budget.maxUsd}`);
  return parts;
}

export function EvolutionStatusBadge({ status }: { status: EvolutionRunStatus }) {
  const label = status.toUpperCase();
  const { className, style } =
    status === "running"
      ? {
          className: "text-active",
          style: { background: "var(--badge-running-bg)", borderColor: "var(--badge-running-border)" },
        }
      : status === "paused"
        ? {
            className: "text-warning",
            style: { background: "var(--badge-warning-bg)", borderColor: "var(--badge-warning-border)" },
          }
        : status === "completed"
          ? {
              className: "text-success",
              style: { background: "var(--badge-success-bg)", borderColor: "var(--badge-success-border)" },
            }
          : status === "failed"
            ? {
                className: "text-error",
                style: { background: "var(--badge-error-bg)", borderColor: "var(--badge-error-border)" },
              }
            : {
                className: "text-tertiary",
                style: {
                  background: "rgba(148, 163, 184, 0.08)",
                  borderColor: "rgba(148, 163, 184, 0.25)",
                },
              };

  return (
    <span className={`px-2 py-0.5 rounded-md text-xs font-mono border ${className}`} style={style}>
      {label}
    </span>
  );
}

export function EvolutionVerdictBadge({ verdict }: { verdict: EvolutionGateVerdict }) {
  const label = verdict.toUpperCase();
  const { className, style } =
    verdict === "pass"
      ? {
          className: "text-success",
          style: { background: "var(--badge-success-bg)", borderColor: "var(--badge-success-border)" },
        }
      : verdict === "fail"
        ? {
            className: "text-error",
            style: { background: "var(--badge-error-bg)", borderColor: "var(--badge-error-border)" },
          }
        : {
            className: "text-tertiary",
            style: {
              background: "rgba(148, 163, 184, 0.08)",
              borderColor: "rgba(148, 163, 184, 0.25)",
            },
          };

  return (
    <span className={`px-2 py-0.5 rounded-md text-xs font-mono border ${className}`} style={style}>
      {label}
    </span>
  );
}

export function EvolutionBudgetChips({ budget }: { budget?: EvolutionBudget }) {
  const parts = formatBudget(budget);
  if (parts.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {parts.map((part) => (
        <span key={part} className="px-2 py-0.5 rounded-md text-xs font-mono border border-slate/40 bg-obsidian/40 text-secondary">
          {part}
        </span>
      ))}
    </div>
  );
}

export function EvolutionThumbnail({
  alt,
  src,
  className,
}: {
  alt: string;
  src?: string;
  className?: string;
}) {
  return (
    <div className={`relative overflow-hidden rounded-lg bg-void border border-slate/30 ${className ?? ""}`}>
      {src ? (
        <img src={src} alt={alt} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center relative">
          <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full opacity-20">
            <circle cx="30" cy="30" r="15" fill="var(--evo-cell-membrane)" opacity="0.3" />
            <circle cx="70" cy="40" r="12" fill="var(--evo-cytoplasm)" opacity="0.4" />
            <circle cx="50" cy="70" r="18" fill="var(--evo-cell-membrane)" opacity="0.25" />
            <circle cx="80" cy="80" r="10" fill="var(--evo-nucleus)" opacity="0.2" />
          </svg>
          <span className="text-2xl opacity-40">{"\uD83E\uDDEC"}</span>
        </div>
      )}
    </div>
  );
}
