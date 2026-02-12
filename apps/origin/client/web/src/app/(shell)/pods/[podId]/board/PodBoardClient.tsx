"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Clock, Crown, ShieldX, Sparkles, X } from "lucide-react";

import {
  AgUiWorkspaceRenderer,
  sanitizeGliaWorkspaceState,
  type GliaWorkspaceState,
} from "@/compat/oos-stubs";

import { usePodWorkspace } from "@/hooks/usePodWorkspace";
import { getCurrentUser } from "@/lib/currentUser";
import { env } from "@/lib/env";
import {
  applyPodWorkspacePatch,
  describePodWorkspacePatch,
} from "@/lib/agui/podWorkspacePatch";
import type { PodWorkspacePatch, PodWorkspaceProposal } from "@/types/pods";
import { cn } from "@/lib/utils";
import { useAgUiSseStream } from "@/lib/agui/useAgUiSseStream";

function createClientId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}:${crypto.randomUUID()}`;
  }
  return `${prefix}:${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatProposalStatus(proposal: PodWorkspaceProposal): string {
  if (proposal.status === "rejected" && proposal.rejectionReason) {
    return `${proposal.status} (${proposal.rejectionReason})`;
  }
  return proposal.status;
}

export function PodBoardClient({ podId }: { podId: string }) {
  const currentUser = getCurrentUser();
  const {
    pod,
    isConnecting,
    error,
    proposePatch,
    applyProposal,
    denyProposal,
    publishSharedWorkspace,
  } = usePodWorkspace({
    podId,
    currentUserId: currentUser.id,
    displayName: currentUser.name,
    enabled: true,
  });

  const isHost = pod?.hostUserId === currentUser.id;

  const [minutes, setMinutes] = useState(25);
  const [localGlyphEnabled, setLocalGlyphEnabled] = useState(false);
  const lastPublishedRef = useRef<string | null>(null);
  const storageKey = useMemo(() => `agui:podSharedWorkspace:${podId}`, [podId]);
  const [persistedSharedWorkspace, setPersistedSharedWorkspace] =
    useState<GliaWorkspaceState | null>(null);

  const localStreamUrl = useMemo(
    () => `${env.NEXT_PUBLIC_API_URL}/api/v1/agent-ui/dev/stream`,
    []
  );
  const localGlyph = useAgUiSseStream(localGlyphEnabled ? localStreamUrl : null, {
    enabled: localGlyphEnabled,
    withCredentials: true,
    maxEvents: 200,
  });

  useEffect(() => {
    if (!isHost) return;
    if (!localGlyphEnabled) return;
    const workspace = localGlyph.workspace;
    if (!workspace) return;

    const serialized = JSON.stringify(workspace);
    if (lastPublishedRef.current === serialized) return;

    const handle = window.setTimeout(() => {
      lastPublishedRef.current = serialized;
      publishSharedWorkspace(workspace);
    }, 200);

    return () => window.clearTimeout(handle);
  }, [isHost, localGlyph.workspace, localGlyphEnabled, publishSharedWorkspace]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      setPersistedSharedWorkspace(sanitizeGliaWorkspaceState(parsed));
    } catch {
      // Ignore storage errors.
    }
  }, [storageKey]);

  const members = useMemo(() => {
    const list = pod?.members ?? [];
    return [...list].sort((a, b) => {
      if (a.role !== b.role) return a.role === "host" ? -1 : 1;
      if (a.presence !== b.presence) return a.presence === "online" ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [pod?.members]);

  useEffect(() => {
    if (!pod?.sharedWorkspace) return;
    setPersistedSharedWorkspace(pod.sharedWorkspace);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(pod.sharedWorkspace));
    } catch {
      // Ignore storage errors.
    }
  }, [pod?.sharedWorkspace, storageKey]);

  const sharedWorkspace: GliaWorkspaceState | null =
    pod?.sharedWorkspace ?? persistedSharedWorkspace ?? null;

  const onProposeFocusTimer = () => {
    const patch: PodWorkspacePatch = {
      kind: "add_focus_timer",
      panelId: createClientId("focus_timer"),
      slot: "primary",
      title: "Focus Timer",
      durationSeconds: minutes * 60,
      label: `Deep work (${minutes}m)`,
      autoStart: true,
      mode: "countdown",
    };
    proposePatch(patch);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden pl-[60px]">
      <div className="flex flex-1 flex-col gap-5 overflow-hidden p-6 text-white">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-neon" />
              <h1 className="text-xl font-semibold tracking-tight">Pod Workspace</h1>
              {isHost ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-amber-200">
                  <Crown className="h-3 w-3" />
                  Host
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-slate-300">
                  Member
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-xs text-slate-400">
              pod: {podId} • you: {currentUser.name} • revision: {pod?.revision ?? 0}
            </p>
            {pod?.lastSharedUpdate ? (
              <p className="mt-2 text-xs text-slate-300">
                {pod.lastSharedUpdate.kind === "proposal_applied"
                  ? `Applied by ${pod.lastSharedUpdate.byName}`
                  : pod.lastSharedUpdate.kind === "proposal_denied"
                    ? `Denied by ${pod.lastSharedUpdate.byName}`
                    : `Published by ${pod.lastSharedUpdate.byName}`}{" "}
                • {new Date(pod.lastSharedUpdate.at).toLocaleTimeString()}
              </p>
            ) : null}
          </div>

          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
              {isConnecting ? "connecting…" : "connected"}
            </div>
            {error ? (
              <p className="mt-1 text-xs text-rose-300">{error.message}</p>
            ) : null}
          </div>
        </header>

        {/* Presence strip */}
        <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-3">
          <span className="mr-1 text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">
            Presence
          </span>
          {members.length === 0 ? (
            <span className="text-xs text-slate-400">No members yet.</span>
          ) : (
            members.map((member) => (
              <div
                key={member.userId}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1 text-xs",
                  member.presence === "online"
                    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-100"
                    : "border-white/10 bg-white/5 text-slate-300"
                )}
                title={member.lastAction ?? undefined}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    member.presence === "online" ? "bg-emerald-400" : "bg-slate-500"
                  )}
                />
                <span className="max-w-[14rem] truncate">{member.displayName}</span>
                {member.role === "host" ? (
                  <Crown className="h-3.5 w-3.5 text-amber-300" />
                ) : null}
              </div>
            ))
          )}
        </section>

        <div className="grid flex-1 grid-cols-1 gap-5 overflow-hidden lg:grid-cols-[1.4fr_1fr]">
          {/* Shared workspace */}
          <section className="flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/5">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-cyan-300" />
                <div>
                  <p className="text-sm font-medium text-white">Shared workspace</p>
                  <p className="text-xs text-slate-400">
                    Host-authoritative snapshot (v0)
                  </p>
                </div>
              </div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                {pod?.hostUserId ? `host: ${pod.hostUserId}` : "host: —"}
              </div>
            </div>

            <div className="flex-1 overflow-auto p-5">
              {sharedWorkspace ? (
                <AgUiWorkspaceRenderer workspace={sharedWorkspace} />
              ) : (
                <div className="rounded-2xl border border-white/10 bg-black/30 p-5 text-sm text-slate-300">
                  Waiting for the host to publish a workspace snapshot…
                </div>
              )}
            </div>
          </section>

          {/* Proposals */}
          <section className="flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/5">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-fuchsia-300" />
                <div>
                  <p className="text-sm font-medium text-white">Proposals</p>
                  <p className="text-xs text-slate-400">
                    Members propose; host applies or denies
                  </p>
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                {pod?.proposals.length ?? 0} total
              </span>
            </div>

            <div className="flex-1 overflow-auto p-5">
              {isHost ? (
                <div className="mb-4 rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        Local Glyph preview (dev stream)
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Stream a local workspace and auto-sync it to the pod (host-only).
                      </p>
                      <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">
                        status: {localGlyph.status}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLocalGlyphEnabled((v) => !v)}
                        className={cn(
                          "inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium",
                          localGlyphEnabled
                            ? "border-white/15 bg-white/10 text-white hover:bg-white/15"
                            : "border-cyan-500/30 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/20"
                        )}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {localGlyphEnabled ? "Stop" : "Start"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          lastPublishedRef.current = null;
                          localGlyph.clear();
                        }}
                        className="inline-flex h-8 items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:bg-white/10"
                      >
                        <X className="h-3.5 w-3.5" />
                        Clear
                      </button>
                      <button
                        type="button"
                        disabled={!localGlyph.workspace}
                        onClick={() => {
                          if (localGlyph.workspace) publishSharedWorkspace(localGlyph.workspace);
                        }}
                        className={cn(
                          "inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium",
                          localGlyph.workspace
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20"
                            : "cursor-not-allowed border-white/10 bg-white/5 text-slate-500"
                        )}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Publish now
                      </button>
                    </div>
                  </div>

                  {localGlyph.workspace ? (
                    <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3">
                      <p className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                        Local snapshot
                      </p>
                      <AgUiWorkspaceRenderer
                        workspace={localGlyph.workspace}
                        className="mt-3"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {!isHost ? (
                <div className="mb-4 rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-white">
                        Send a proposal to the host
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        v0 supports one allowlisted patch: add a focus timer.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-300">
                        <span className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                          Minutes
                        </span>
                        <select
                          value={minutes}
                          onChange={(e) => setMinutes(Number(e.target.value))}
                          className="h-8 rounded-md border border-white/10 bg-black/40 px-2 text-xs text-white"
                        >
                          {[5, 10, 15, 25, 45, 50].map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={onProposeFocusTimer}
                        className="inline-flex h-8 items-center gap-2 rounded-md border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 text-xs font-medium text-fuchsia-100 hover:bg-fuchsia-500/20"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Propose
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mb-4 rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="flex items-start gap-3">
                    <Crown className="mt-0.5 h-4 w-4 text-amber-300" />
                    <div>
                      <p className="text-sm font-medium text-white">Host controls shared UI</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Apply or deny proposals. Applied patches update everyone within the
                        pod.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {pod?.proposals?.length ? (
                <div className="space-y-3">
                  {[...pod.proposals].reverse().map((proposal) => {
                    const preview = sharedWorkspace
                      ? applyPodWorkspacePatch(sharedWorkspace, proposal.patch, {
                          scope: "pod:shared",
                        })
                      : null;

                    return (
                      <div
                        key={proposal.id}
                        className="rounded-2xl border border-white/10 bg-black/30 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {describePodWorkspacePatch(proposal.patch)}
                            </p>
                            <p className="mt-1 text-xs text-slate-400">
                              proposed by {proposal.createdByName} •{" "}
                              {formatProposalStatus(proposal)}
                              {proposal.reviewedByName ? (
                                <>
                                  {" "}
                                  • reviewed by {proposal.reviewedByName}
                                </>
                              ) : null}
                            </p>
                          </div>

                          {isHost && proposal.status === "pending" ? (
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                onClick={() => applyProposal(proposal.id)}
                                className="inline-flex h-8 items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-100 hover:bg-emerald-500/20"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => denyProposal(proposal.id)}
                                className="inline-flex h-8 items-center gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-100 hover:bg-rose-500/20"
                              >
                                <X className="h-3.5 w-3.5" />
                                Deny
                              </button>
                            </div>
                          ) : proposal.status === "denied" ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-rose-200">
                              <ShieldX className="h-3 w-3" />
                              Denied
                            </span>
                          ) : proposal.status === "applied" ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-200">
                              <Check className="h-3 w-3" />
                              Applied
                            </span>
                          ) : null}
                        </div>

                        {preview ? (
                          <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3">
                            <p className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                              Preview
                            </p>
                            <AgUiWorkspaceRenderer
                              workspace={preview}
                              className="mt-3"
                            />
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-black/30 p-5 text-sm text-slate-300">
                  No proposals yet.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
