/**
 * RealmHQOverlay - realm operations overlay for factory + market context.
 */

import { useEffect, useMemo, useState } from "react";
import { useProject } from "@/context/ProjectContext";
import { getRunDetails, listActiveJobs } from "@/services";
import { useRealm } from "./RealmContext";

interface JobCard {
  id: string;
  title: string;
  status: "running" | "success" | "failed";
  passRate: string;
  gate: string;
  gatesPassed: number;
  gatesFailed: number;
  gateHealth: string;
  gateState: "ok" | "warn" | "pending";
}

export function RealmHQOverlay() {
  const { state } = useRealm();
  const { activeProject } = useProject();
  const [jobs, setJobs] = useState<JobCard[]>([]);

  useEffect(() => {
    if (!activeProject?.root) {
      setJobs([]);
      return;
    }

    let cancelled = false;

    const loadJobs = async () => {
      try {
        const active = await listActiveJobs();
        if (cancelled) return;
        const scoped = active.filter((job) => job.runDir.includes(activeProject.root));
        const detailsList = await Promise.all(
          scoped.map((job) =>
            getRunDetails({ projectRoot: activeProject.root, runId: job.runId }).catch(() => null)
          )
        );
        if (cancelled) return;

        const cards = scoped.map((job, index) => {
          const details = detailsList[index];
          const gatesPassed = details?.gatesPassed ?? 0;
          const gatesFailed = details?.gatesFailed ?? 0;
          const gatesTotal = gatesPassed + gatesFailed;
          const passRate = gatesTotal > 0 ? `${Math.round((gatesPassed / gatesTotal) * 100)}%` : "—";
          const gateState = gatesFailed > 0 ? "warn" : gatesPassed > 0 ? "ok" : "pending";
          const gateHealth =
            gateState === "warn" ? "Blocking failures" : gateState === "ok" ? "Healthy" : "Pending";
          const title =
            job.command.split(" ").filter(Boolean)[0] ||
            `Run ${index + 1}`;
          const gate =
            gatesTotal > 0 ? `Gates ${gatesPassed}/${gatesFailed}` : "Gates pending";
          return {
            id: job.runId,
            title,
            status: "running",
            passRate,
            gate,
            gatesPassed,
            gatesFailed,
            gateHealth,
            gateState,
          };
        });
        setJobs(cards);
      } catch {
        if (!cancelled) {
          setJobs([]);
        }
      }
    };

    void loadJobs();
    const interval = window.setInterval(loadJobs, 8000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeProject?.root]);

  const realm = state.realm;

  const selectedStructure = useMemo(() => {
    if (!realm) return null;
    return realm.structures.find(
      (structure) => structure.id === state.ui.selectedStructureId
    );
  }, [realm, state.ui.selectedStructureId]);

  const queueSummary = useMemo(() => {
    const running = jobs.filter((job) => job.status === "running").length;
    const failed = jobs.filter((job) => job.status === "failed").length;
    const gated = jobs.filter((job) => job.gatesFailed > 0).length;
    return { running, failed, gated };
  }, [jobs]);

  const gateSummary = useMemo(() => {
    const gatesPassed = jobs.reduce((sum, job) => sum + job.gatesPassed, 0);
    const gatesFailed = jobs.reduce((sum, job) => sum + job.gatesFailed, 0);
    const total = gatesPassed + gatesFailed;
    const passRate = total > 0 ? Math.round((gatesPassed / total) * 100) : null;
    return { gatesPassed, gatesFailed, passRate };
  }, [jobs]);

  const trustTier = useMemo(() => {
    if (gateSummary.passRate === null) return "Unrated";
    if (gateSummary.passRate >= 90) return "Gold";
    if (gateSummary.passRate >= 75) return "Silver";
    return "Bronze";
  }, [gateSummary.passRate]);

  if (!realm) return null;

  return (
    <div className="realm-hq-overlay">
      <aside className="realm-hq-ops">
        <div className="realm-hq-panel-title">Ops Strip</div>
        <div className="realm-hq-panel-subtitle">Live factory jobs</div>
        <div className="realm-hq-ops-list">
          {jobs.length === 0 ? (
            <div className="realm-hq-empty">No active runs. Dispatch a factory job.</div>
          ) : (
            jobs.map((job) => (
              <div key={job.id} className="realm-hq-job">
                <div className="realm-hq-job-title">{job.title}</div>
                <div className="realm-hq-job-meta">
                  <span className="realm-hq-pill">{job.status}</span>
                  <span className="realm-hq-pill">pass {job.passRate}</span>
                  <span className={`realm-hq-pill realm-hq-pill--${job.gateState}`}>
                    {job.gateHealth}
                  </span>
                </div>
                <div className="realm-hq-job-gate">{job.gate}</div>
              </div>
            ))
          )}
        </div>
      </aside>

      <aside className="realm-hq-context">
        <div className="realm-hq-panel-title">Context Panel</div>
        <div className="realm-hq-panel-subtitle">Selection + actions</div>
        <div className="realm-hq-context-body">
          {selectedStructure ? (
            <>
              <div className="realm-hq-selection">
                <div className="realm-hq-selection-label">Selected</div>
                <div className="realm-hq-selection-name">{selectedStructure.name}</div>
                <div className="realm-hq-selection-meta">
                  {selectedStructure.type} · quality {Math.round(selectedStructure.semantics.quality * 100)}%
                </div>
              </div>
              <div className="realm-hq-actions">
                <button type="button" className="realm-hq-action">Run</button>
                <button type="button" className="realm-hq-action">Lease</button>
                <button type="button" className="realm-hq-action">Verify</button>
              </div>
            </>
          ) : (
            <div className="realm-hq-empty">Select a structure to view ops.</div>
          )}
          <div className="realm-hq-signals">
            <div className="realm-hq-signal">
              <span>Gates passing</span>
              <strong>{gateSummary.passRate !== null ? `${gateSummary.passRate}%` : "—"}</strong>
            </div>
            <div className="realm-hq-signal">
              <span>Trust tier</span>
              <strong>{trustTier}</strong>
            </div>
          </div>
        </div>
      </aside>

      <div className="realm-hq-queue">
        <span>Fabrication Queue</span>
        <span className="realm-hq-queue-metrics">
          {queueSummary.running} running · {queueSummary.failed} failed · {queueSummary.gated} gated
        </span>
      </div>
    </div>
  );
}

export default RealmHQOverlay;
