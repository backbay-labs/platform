"use client";

import { useCallback, useEffect } from "react";

import { CommsDetailPanel } from "@/components/comms/CommsDetailPanel";
import { CommsPeopleRail } from "@/components/comms/CommsPeopleRail";
import { ConduitMap } from "@/components/comms/ConduitMap";
import { circles, messages, people, pods } from "@/components/comms/data";
import { useChatRoom } from "@/hooks/useChatRoom";
import { useUserSession } from "@/hooks/useUserSession";
import { getCurrentUser } from "@/lib/currentUser";
import { useCommsStore } from "@/state/commsStore";

// ============================================================================
// COMMS PAGE - Content only (shell provides sidebar, dock, rail, etc.)
// ============================================================================

export default function CommsPage() {
  const currentUser = getCurrentUser();
  
  const {
    selectedCircleId,
    selectedPodId,
    shieldSettings,
    setSelectedCircle,
    setSelectedPod,
    setShieldSettings,
  } = useCommsStore((state) => ({
    selectedCircleId: state.selectedCircleId,
    selectedPodId: state.selectedPodId,
    shieldSettings: state.shieldSettings,
    setSelectedCircle: state.setSelectedCircle,
    setSelectedPod: state.setSelectedPod,
    setShieldSettings: state.setShieldSettings,
  }));

  // Filter pods based on selected circle
  const filteredPods = selectedCircleId
    ? pods.filter((pod) => pod.circleIds.includes(selectedCircleId))
    : pods;

  const selectedPod = pods.find((p) => p.id === selectedPodId) || null;
  const activeRoomId = selectedPod ? `pod:${selectedPod.id}` : "pod:idle";
  const mediaProps = selectedPod
    ? { kind: "pod" as const, podId: selectedPod.id }
    : undefined;

  const chatRoom = useChatRoom({
    roomId: activeRoomId,
    kind: "pod",
    title: selectedPod?.name,
    description: selectedPod?.description,
    currentUserId: currentUser.id,
    loadOnMount: Boolean(selectedPod),
    enabled: Boolean(selectedPod),
  });
  
  const userSession = useUserSession({ userId: currentUser.id });
  const { joinRoom, leaveRoom } = userSession;

  useEffect(() => {
    if (selectedPod) {
      joinRoom(activeRoomId);
      return () => leaveRoom(activeRoomId);
    }
  }, [selectedPod, activeRoomId, joinRoom, leaveRoom]);

  const liveMessages =
    selectedPod && chatRoom.messages.length > 0
      ? chatRoom.messages
          .filter((m) => m.roomId === activeRoomId)
          .map((m) => ({
            id: m.id,
            podId: selectedPod.id,
            authorId: m.senderId,
            text:
              m.payload.type === "text"
                ? m.payload.text
                : `[${m.payload.type} payload]`,
            timestamp: new Date(m.createdAt).toLocaleTimeString(),
          }))
      : [];

  return (
    <div className="flex h-screen w-full overflow-hidden text-white pl-[60px]">
      {/* Main Content Area - 3 Panes */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Rail */}
        <CommsPeopleRail
          people={people}
          circles={circles}
          selectedCircleId={selectedCircleId}
          onSelectCircle={setSelectedCircle}
        />

        {/* Center Map */}
        <ConduitMap
          pods={filteredPods}
          people={people}
          selectedPodId={selectedPodId}
          onSelectPod={setSelectedPod}
          shieldSettings={shieldSettings}
          onUpdateShieldSettings={setShieldSettings}
        />

        {/* Right Detail Panel */}
        <CommsDetailPanel
          pod={selectedPod}
          people={people}
          messages={liveMessages.length > 0 && selectedPod ? liveMessages : messages}
          participants={chatRoom.participants}
          onSendMessage={
            selectedPod ? (text: string) => chatRoom.sendMessage(text) : undefined
          }
          mediaProps={mediaProps}
        />
      </div>
      
      {/* Status indicator */}
      <div className="fixed bottom-20 right-3 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-slate-300 shadow-lg z-20">
        {userSession.session?.activeRoomIds?.[0]
          ? `Active: ${userSession.session.activeRoomIds[0]}`
          : "Idle"}
      </div>
    </div>
  );
}
