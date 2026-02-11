"use client";

/**
 * Mission Run Page — Renders the MissionShell
 * Replaces the legacy HUD implementation
 */

import { useEffect, useRef } from "react";
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import type { Route } from "next";

import { GlowButton } from "@backbay/glia";
import {
  MissionRuntimeProvider,
  MissionShell,
} from "@/compat/oos-stubs";

import { ArrowLeft, AlertCircle } from "lucide-react";

// App mission modules
import { initMissionSystem } from "@/missions/setup";
import { useMissionRunLoader } from "@/missions/useMissionRunLoader";

// ─────────────────────────────────────────────────────────────────────────────
// Mission Run Page Component
// ─────────────────────────────────────────────────────────────────────────────

export default function MissionRunPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const missionId = params?.id ?? "unknown";
  const runIdFromUrl = searchParams.get("run") ?? undefined;
  const initialRunIdRef = useRef(runIdFromUrl);

  // Initialize mission system on mount
  useEffect(() => {
    initMissionSystem();
  }, []);

  // Load mission definition via the adapter
  const {
    loadState,
    definition,
    runId,
    source,
    error,
    isReady,
  } = useMissionRunLoader({ missionId, existingRunId: initialRunIdRef.current });

  useEffect(() => {
    if (!runId) return;
    if (runIdFromUrl) return;

    const next = new URLSearchParams(searchParams.toString());
    next.set("run", runId);
    router.replace(`${pathname}?${next.toString()}` as Route);
  }, [pathname, router, runId, runIdFromUrl, searchParams]);

  // Handle mission completion
  const handleMissionComplete = () => {
    // Navigate back to lab/dashboard after completion
    router.push("/lab" as Route);
  };

  // Loading state
  if (loadState === "loading" || loadState === "idle") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-neon border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading mission...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (loadState === "error" || !isReady || !definition || !runId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4 max-w-md px-4">
          <div className="flex justify-center">
            <AlertCircle className="h-12 w-12 text-destructive" />
          </div>
          <div className="text-xl font-semibold text-foreground">
            Mission not found
          </div>
          <p className="text-sm text-muted-foreground">
            {error?.message ?? "Unable to load mission definition"}
          </p>
          {error?.type === "fetch_error" && (
            <p className="text-xs text-muted-foreground">
              Tried to load: {error.sourceId}
            </p>
          )}
          <div className="pt-4">
            <GlowButton glow="low" onClick={() => router.push("/lab" as Route)}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Return to Lab
            </GlowButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full overflow-hidden bg-background">
      <MissionRuntimeProvider
        initialDefinition={definition}
        initialRunId={runId}
        autoStart={false}
        enableTimer={true}
        timerInterval={1000}
        onComplete={handleMissionComplete}
      >
        <MissionShell
          className="h-full"
          showDevPanel={process.env.NODE_ENV === "development"}
        />
      </MissionRuntimeProvider>

      {/* Source indicator (dev only) */}
      {process.env.NODE_ENV === "development" && source && (
        <div className="fixed bottom-4 left-4 z-50 rounded-full border border-border/40 bg-card/90 px-3 py-1.5 text-xs font-mono text-muted-foreground">
          Source: {source}
        </div>
      )}
    </div>
  );
}
