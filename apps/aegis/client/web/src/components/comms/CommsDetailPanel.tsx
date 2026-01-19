import { cn } from "@/lib/utils";
import { EyeOff, Link2, MessageSquare, Phone, Shield, StickyNote, Zap } from "lucide-react";
import { useState } from "react";
import type { Message, Person, Pod } from "./types";
import type { ChatParticipant } from "@/types/comms";
import { MediaDock, type MediaDockProps } from "../media/MediaDock";
import { RoomMediaPane } from "../media/RoomMediaPane";
import type { MediaRoomController } from "@/hooks/useMediaRoom";
import { useCommsStore } from "@/state/commsStore";

interface CommsDetailPanelProps {
  pod: Pod | null;
  people: Person[];
  messages: Message[];
  participants?: ChatParticipant[];
  onSendMessage?: (text: string) => void;
  mediaProps?: MediaDockProps;
  mediaController?: MediaRoomController;
}

export function CommsDetailPanel({
  pod,
  people,
  messages,
  participants = [],
  onSendMessage,
  mediaProps,
  mediaController,
}: CommsDetailPanelProps) {
  const {
    activeTabByPodId,
    setActiveTab,
    mediaExpandedByPodId,
    toggleMediaExpanded,
  } = useCommsStore((state) => ({
    activeTabByPodId: state.activeTabByPodId,
    setActiveTab: state.setActiveTab,
    mediaExpandedByPodId: state.mediaExpandedByPodId,
    toggleMediaExpanded: state.toggleMediaExpanded,
  }));
  const [draft, setDraft] = useState("");

  if (!pod) {
    return (
      <div className="flex h-full w-80 flex-col items-center justify-center border-l border-cyan-neon/20 bg-[#05080f]/50 p-6 text-center backdrop-blur-sm">
        <div className="mb-4 rounded-full bg-cyan-neon/5 p-4">
          <MessageSquare className="h-6 w-6 text-cyan-neon/40" />
        </div>
        <h3 className="mb-2 text-sm font-semibold text-slate-200">
          No Signal Locked
        </h3>
        <p className="text-xs text-slate-400">
          Select a pod or person to intercept their comms stream.
        </p>
      </div>
    );
  }

  const podMessages = messages.filter((m) => m.podId === pod.id);
  const members = people.filter((p) => pod.memberIds.includes(p.id));
  const activeTab = activeTabByPodId[pod.id] ?? "chat";
  const mediaExpanded = mediaExpandedByPodId[pod.id] ?? false;

  const handleTabChange = (tab: "chat" | "call" | "board") => {
    setActiveTab(pod.id, tab);
  };

  const handleToggleMediaExpanded = () => {
    toggleMediaExpanded(pod.id);
  };

  return (
    <div className="flex h-full w-80 flex-col border-l border-cyan-neon/20 bg-[#05080f]/50 backdrop-blur-sm">
      {/* Header */}
      <div className="border-b border-white/5 p-4">
        <div className="mb-3 flex items-start justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              {pod.name}
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                {pod.type}
              </span>
              <span className="h-1 w-1 rounded-full bg-slate-600" />
              <div className="flex items-center gap-1 text-[10px] text-cyan-neon">
                <Shield className="h-3 w-3" />
                {pod.circleIds.includes("inner") ? "Shielded" : "Open"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-slate-400">
            <div className="flex -space-x-2">
              {participants.slice(0, 3).map((participant) => {
                const person = people.find((p) => p.id === participant.userId);
                return (
                  <div
                    key={participant.userId}
                    className="h-6 w-6 rounded-full border border-slate-800 bg-slate-900 text-[9px] font-semibold text-slate-200 flex items-center justify-center"
                    title={person?.name ?? participant.userId}
                  >
                    {(person?.name ?? participant.userId).slice(0, 2).toUpperCase()}
                  </div>
                );
              })}
            </div>
            {participants.length > 0 ? (
              <span className="text-slate-500">
                {participants.filter((p) => p.presence === "online").length} online
              </span>
            ) : (
              <span className="text-slate-600">No active listeners</span>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 rounded-lg bg-black/20 p-1">
            {[
              { id: "chat", icon: MessageSquare, label: "Chat" },
              { id: "call", icon: Phone, label: "Call" },
              { id: "board", icon: StickyNote, label: "Board" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id as "chat" | "call" | "board")}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[10px] font-medium uppercase tracking-wider transition-all",
                  activeTab === tab.id
                    ? "bg-cyan-neon/10 text-cyan-neon shadow-sm"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
              )}
            >
              <tab.icon className="h-3 w-3" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "chat" && (
          <div className="space-y-4">
            {podMessages.map((msg) => {
              const author = people.find((p) => p.id === msg.authorId);
              return (
                <div key={msg.id} className="flex gap-3">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">
                    {author?.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 space-y-1">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-medium text-slate-200">
                        {author?.name}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {msg.timestamp}
                      </span>
                    </div>
                    <div className="rounded-lg rounded-tl-none border border-white/5 bg-white/5 p-2 text-sm text-slate-300">
                      {msg.text}
                    </div>
                  </div>
                </div>
              );
            })}
            {podMessages.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                No messages in this frequency.
              </div>
            )}
          </div>
        )}

        {activeTab === "call" && (
          <div className="space-y-4">
            {mediaProps && mediaController ? (
              <>
                <MediaDock {...mediaProps} controller={mediaController} />
                <button
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 py-2 text-xs font-semibold uppercase tracking-wider text-slate-200 hover:bg-slate-700"
                  onClick={handleToggleMediaExpanded}
                >
                  {mediaExpanded ? "Collapse" : "Expand"}
                </button>
                {mediaExpanded && <RoomMediaPane controller={mediaController} />}
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/30 p-4 text-center text-xs text-slate-400">
                Media is unavailable for this pod.
              </div>
            )}
          </div>
        )}

        {activeTab === "board" && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/5 p-3">
              <div className="h-2 w-2 rounded-full bg-cyan-neon" />
              <span className="text-xs text-slate-300">Review PR #124</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/5 p-3">
              <div className="h-2 w-2 rounded-full bg-purple-500" />
              <span className="text-xs text-slate-300">Update documentation</span>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="border-t border-white/5 p-4 space-y-3">
        {onSendMessage && (
          <form
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              onSendMessage(draft.trim());
              setDraft("");
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Send a pulse…"
              className="flex-1 bg-transparent text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-md bg-cyan-neon/15 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-cyan-neon hover:bg-cyan-neon/25"
            >
              Send
            </button>
          </form>
        )}
        <div className="flex gap-2">
          <button className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-neon/20 bg-cyan-neon/5 text-cyan-neon hover:bg-cyan-neon/10" title="Summon Glyph">
            <Zap className="h-4 w-4" />
          </button>
          <button className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200" title="Leak Filter">
            <EyeOff className="h-4 w-4" />
          </button>
          <button className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-700">
            <Link2 className="h-3 w-3" />
            Attach Mission
          </button>
        </div>
      </div>
    </div>
  );
}
