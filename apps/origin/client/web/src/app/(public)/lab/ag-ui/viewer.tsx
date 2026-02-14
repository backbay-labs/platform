"use client";

import { useEffect, useMemo, useState } from "react";

import { GlowButton } from "@backbay/glia";
import { PlugZap, RefreshCcw, Trash2 } from "lucide-react";

import { useAgUiSseStream } from "@/lib/agui/useAgUiSseStream";

function formatSeconds(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function FocusTimerPreview(props: {
  durationSeconds: number;
  label: string;
  mode: "countdown" | "countup";
  autoStart: boolean;
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(props.autoStart);

  useEffect(() => {
    setElapsedSeconds(0);
    setRunning(props.autoStart);
  }, [props.autoStart, props.durationSeconds, props.mode]);

  useEffect(() => {
    if (!running) return;

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [running]);

  useEffect(() => {
    if (props.mode !== "countdown") return;
    if (elapsedSeconds < props.durationSeconds) return;
    setRunning(false);
  }, [elapsedSeconds, props.durationSeconds, props.mode]);

  const displaySeconds =
    props.mode === "countdown"
      ? Math.max(0, props.durationSeconds - elapsedSeconds)
      : elapsedSeconds;

  const display = useMemo(() => formatSeconds(displaySeconds), [displaySeconds]);

  return (
    <div className="rounded-2xl border border-white/10 bg-black/40 p-5">
      <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
        focus_timer
      </p>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <div>
          <p className="text-sm text-slate-300">{props.label || "Focus timer"}</p>
          <p className="mt-2 font-mono text-4xl font-semibold tabular-nums text-cyan-neon">
            {display}
          </p>
        </div>
        <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-300">
          {running ? "running" : "paused"} • {props.mode}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        (Phase A preview: local timer + safe props)
      </p>
    </div>
  );
}

export function AgUiViewerClient({ streamUrl }: { streamUrl: string }) {
  const { status, events, dropped, workspace, narrative, clear } =
    useAgUiSseStream(streamUrl);

  const focusTimers = (workspace?.panels ?? []).filter((p: any) => p.kind === "focus_timer");
  const toasts = workspace?.toasts ?? [];

  return (
    <div className="min-h-screen w-full bg-[#050609] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.12),transparent_35%),radial-gradient(circle_at_80%_20%,rgba(244,63,94,0.10),transparent_35%)] pointer-events-none" />
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-12">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-neon/70">
              AG-UI Viewer (Phase A)
            </p>
            <h1 className="text-3xl font-semibold">Streaming workspace preview</h1>
            <p className="text-sm text-slate-400">
              Connects to the BFF SSE proxy and renders only allowlisted primitives.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                status: {status}
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                events: {events.length}
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                dropped: {dropped.length}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <GlowButton
              glow="low"
              className="gap-2"
              onClick={() => window.location.reload()}
            >
              <RefreshCcw className="h-4 w-4" />
              Reconnect
            </GlowButton>
            <GlowButton
              variant="outline"
              glow="low"
              className="gap-2"
              onClick={clear}
            >
              <Trash2 className="h-4 w-4" /> Clear
            </GlowButton>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-4">
            {focusTimers.length > 0 ? (
              focusTimers.map((panel: any) => (
                <FocusTimerPreview
                  key={panel.id}
                  durationSeconds={panel.props.durationSeconds}
                  label={panel.props.label}
                  mode={panel.props.mode}
                  autoStart={panel.props.autoStart}
                />
              ))
            ) : (
              <div className="rounded-2xl border border-white/10 bg-black/40 p-5">
                <div className="flex items-center gap-2 text-slate-300">
                  <PlugZap className="h-4 w-4 text-cyan-neon" />
                  <p className="text-sm">Waiting for a focus_timer snapshot…</p>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  The dev stream emits one snapshot after the text chunks.
                </p>
              </div>
            )}

            {toasts.length > 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/40 p-5">
                <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
                  toasts
                </p>
                <div className="mt-3 space-y-2">
                  {toasts.map((toast: any) => (
                    <div
                      key={toast.id}
                      className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-200">{toast.message}</span>
                        <span className="text-[10px] uppercase tracking-[0.18em] text-slate-500">
                          {toast.kind}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-black/40 p-5">
              <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
                text stream
              </p>
              <pre className="mt-3 max-h-52 overflow-auto whitespace-pre-wrap break-words text-sm text-slate-300">
                {narrative || "…"}
              </pre>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/40 p-5">
              <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
                event log
              </p>
              <div className="mt-3 max-h-[420px] space-y-2 overflow-auto text-xs text-slate-300">
                {events.map((event, idx) => (
                  <pre
                    key={`${event.type}-${idx}`}
                    className="rounded-xl border border-white/10 bg-white/5 p-3"
                  >
                    {JSON.stringify(event, null, 2)}
                  </pre>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
