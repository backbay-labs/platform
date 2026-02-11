"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";

import { AndroidLogo, ChromeLogo, IosLogo, MacLogo, VSCodeLogo, WindowsLogo } from "@/components/icons/BrandIcons";
import { useHudStore } from "@/state/hudStore";
import { useMissionManager } from "@/lib/missions";
import { SoftWall } from "@/components/core/SoftWall";
import { useAppUser } from "@/hooks/useAppUser";
import { GlitchText } from "@backbay/glia";
import { HoverTooltip, OutOfScopeScene, ScopeBox } from "@/compat/oos-stubs";
import { ArrowRight } from "lucide-react";
import { taglines } from "@/data/taglines";

// ============================================================================
// HOME PAGE - Hero content with its own 3D scene
// ============================================================================

export default function Home() {
  const router = useRouter();
  const { sidebarOpen, showToast, clearToast } = useHudStore((state) => ({
    sidebarOpen: state.sidebarOpen,
    showToast: state.showToast,
    clearToast: state.clearToast,
  }));

  const { lastActiveMission } = useMissionManager();
  const { data: appUser } = useAppUser();
  const [highlightedNode, setHighlightedNode] = useState<string | null>(null);

  const handleNodeClick = (id: string) => {
    if (id === "ood" || id === "bug") {
      router.push("/lab");
    } else {
      setHighlightedNode(id === highlightedNode ? null : id);
    }
  };

  const openMissionModal = () => {
    window.dispatchEvent(new CustomEvent("oos:openMissionModal"));
  };

  const handleResumeMission = (id?: string) => {
    const targetId = id || lastActiveMission?.id;
    if (!targetId) {
      showToast({
        id: "mission-resume-toast",
        message: "No active missions to resume. Start a new one instead.",
        kind: "mission",
        expiresAt: Date.now() + 3200,
      });
      setTimeout(() => clearToast(), 3200);
      return;
    }
    router.push(`/mission/${targetId}`);
  };

  return (
    <>
      {/* 3D Scene with interactive ScopeBox - renders over shell's ambient background */}
      <div className="fixed inset-0 z-0">
        <OutOfScopeScene
          showPurpose={false}
          showLegend={false}
          sceneContent={
            <ScopeBox
              enableIntro
              onNodeClick={handleNodeClick}
              highlightedNodeId={highlightedNode ?? undefined}
              onCreateMission={openMissionModal}
              onResumeMission={handleResumeMission}
            />
          }
        />
      </div>

      {/* Hero Capsule – top-left, above the 3D scene */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{
          opacity: 1,
          y: 0,
          x: sidebarOpen ? 10 : 0,
          width: sidebarOpen ? 650 : 650,
          backgroundColor: sidebarOpen ? "rgba(5,8,15,0.3)" : "rgba(5,8,15,0.24)",
          boxShadow: sidebarOpen
            ? "0 8px 18px rgba(5,10,20,0.18)"
            : "0 6px 14px rgba(5,10,20,0.14)",
          borderColor: sidebarOpen ? "rgba(34,211,238,0.22)" : "rgba(34,211,238,0.18)",
        }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="pointer-events-auto fixed top-28 left-[40px] z-20 max-w-[86vw]"
      >
        <div className="relative overflow-visible rounded-br-md rounded-tr-none rounded-l-none border border-cyan-neon/18 border-l-0 bg-transparent px-6 py-4 md:px-7 md:py-4 backdrop-blur-2xl">
          <div className="absolute inset-y-0 right-0 w-1/4 bg-gradient-to-l from-cyan-neon/10 via-cyan-neon/2 to-transparent opacity-24 pointer-events-none" />
          <div className="relative flex items-center justify-between gap-3 md:gap-4">
            <div className="flex w-[300px] flex-shrink-0 flex-col gap-1">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-cyan-neon/16 bg-cyan-neon/3 px-2 py-0.5 text-[8px] font-mono uppercase tracking-[0.2em] text-cyan-neon/70 shadow-[0_0_4px_rgba(34,211,238,0.14)]">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-neon shadow-[0_0_6px_rgba(34,211,238,0.6)]" />
                BETA
              </span>
              {appUser ? (
                <span className="inline-flex w-fit items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-white/80">
                  {appUser.kind === "guest"
                    ? `Guest · Missions left ${
                        appUser.credits.missionsRemaining ?? "∞"
                      }`
                    : "Signed in"}
                </span>
              ) : null}
              <div className="w-full space-y-1">
                <h1 className="text-[15px] md:text-[16px] font-display font-semibold tracking-tight text-white">
                  Out-of-Scope
                </h1>
                <div className="w-full h-[36px] md:h-[40px] items-start overflow-hidden text-[10px] md:text-[11px] font-mono leading-tight text-cyan-neon/60 line-clamp-2">
                  <GlitchText variants={taglines} interval={6000} />
                </div>
              </div>
            </div>

            <div className="ml-6 mr-3 self-stretch w-px bg-gradient-to-b from-transparent via-cyan-neon/20 to-transparent" />

            <div className="flex flex-shrink-0 flex-col gap-1.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-[9px] font-mono font-bold uppercase tracking-[0.2em] text-cyan-neon/50">
                  Mission Surfaces
                </span>
                <span className="text-[8px] font-mono text-cyan-neon/40 leading-tight">
                  Apps & extensions where Out-of-Scope lives.
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="group relative flex h-7 w-7 items-center justify-center rounded-md border border-cyan-neon/20 bg-cyan-neon/5 transition-all hover:border-cyan-neon/40 hover:bg-cyan-neon/10">
                  <MacLogo className="h-3.5 w-3.5 text-cyan-neon/80" tooltip="macOS Desktop" />
                </div>
                <div className="group relative flex h-7 w-7 items-center justify-center rounded-md border border-cyan-neon/20 bg-cyan-neon/5 transition-all hover:border-cyan-neon/40 hover:bg-cyan-neon/10">
                  <WindowsLogo className="h-3.5 w-3.5 text-cyan-neon/80" tooltip="Windows Desktop" />
                </div>
                <div className="group relative flex h-7 w-7 items-center justify-center rounded-md border border-cyan-neon/20 bg-cyan-neon/5 transition-all hover:border-cyan-neon/40 hover:bg-cyan-neon/10">
                  <ChromeLogo className="h-3.5 w-3.5 text-cyan-neon/80" tooltip="Browser Extension" />
                </div>
                <div className="group relative flex h-7 w-7 items-center justify-center rounded-md border border-cyan-neon/20 bg-cyan-neon/5 transition-all hover:border-cyan-neon/40 hover:bg-cyan-neon/10">
                  <IosLogo className="h-3.5 w-3.5 text-cyan-neon/80" tooltip="iOS App" />
                </div>
                <div className="group relative flex h-7 w-7 items-center justify-center rounded-md border border-cyan-neon/20 bg-cyan-neon/5 transition-all hover:border-cyan-neon/40 hover:bg-cyan-neon/10">
                  <AndroidLogo className="h-3.5 w-3.5 text-cyan-neon/80" tooltip="Android App" />
                </div>
                <div className="group relative flex h-7 w-7 items-center justify-center rounded-md border border-cyan-neon/20 bg-cyan-neon/5 transition-all hover:border-cyan-neon/40 hover:bg-cyan-neon/10">
                  <HoverTooltip content="VS Code Extension" side="bottom">
                    <VSCodeLogo className="h-3.5 w-3.5 text-cyan-neon/80" />
                  </HoverTooltip>
                </div>
                <div className="h-4 w-px bg-cyan-neon/20 mx-1.5" />
                <button
                  onClick={() => {}}
                  className="flex h-7 items-center gap-1.5 rounded-md border border-cyan-neon/20 bg-transparent px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-300 transition-all hover:border-cyan-neon/40 hover:text-white"
                >
                  All
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {appUser?.kind === "guest" &&
        appUser.credits.missionsRemaining !== null &&
        appUser.credits.missionsRemaining <= 0 && (
          <div className="fixed bottom-6 right-6 z-30 max-w-sm">
            <SoftWall credits={appUser.credits} />
          </div>
        )}
    </>
  );
}
