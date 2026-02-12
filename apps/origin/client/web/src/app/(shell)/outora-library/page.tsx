"use client";

import { useEffect, useMemo } from "react";
import { GlowButton } from "@backbay/glia";
import { BookOpen, Search, Sparkles } from "lucide-react";
import { useChatRoom } from "@/hooks/useChatRoom";
import { useLobby } from "@/hooks/useLobby";
import { useUserSession } from "@/hooks/useUserSession";
import { getCurrentUser } from "@/lib/currentUser";
import { mapPresenceToUi } from "@/lib/presence";

export default function OutoraLibraryPage() {
  const currentUser = getCurrentUser();
  const userSession = useUserSession({ userId: currentUser.id });
  const realmId = "outora";
  const realmLobbyId = `realm-lobby:${realmId}`;
  const realmRoomId = `realm:${realmId}`;

  const realmLobby = useLobby({
    lobbyId: realmLobbyId,
    name: "Outora Library Lobby",
    type: "realm",
    realmId,
    currentUserId: currentUser.id,
    role: "member",
  });

  const realmChat = useChatRoom({
    roomId: realmRoomId,
    kind: "realm",
    title: "Outora Library",
    currentUserId: currentUser.id,
    enabled: true,
    loadOnMount: true,
  });

  const activePresence = useMemo(() => {
    const p = userSession.session?.presence ?? "offline";
    return mapPresenceToUi(p);
  }, [userSession.session]);

  useEffect(() => {
    userSession.setActiveRealm(realmId);
    userSession.joinRoom(realmRoomId);
    return () => {
      userSession.setActiveRealm(undefined);
      userSession.leaveRoom(realmRoomId);
    };
  }, [realmRoomId, realmId, userSession]);

  return (
    <div className="min-h-screen w-full bg-[#050609] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.12),transparent_35%),radial-gradient(circle_at_80%_20%,rgba(244,63,94,0.12),transparent_35%)] pointer-events-none" />
      <div className="relative z-10 max-w-6xl mx-auto px-6 py-12 space-y-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-neon/70">
              Realms
            </p>
            <h1 className="text-3xl font-semibold">Outora Library</h1>
            <p className="text-slate-400 text-sm">
              A curated collection of knowledge, insights, and documented patterns.
            </p>
            <div className="text-xs uppercase tracking-[0.16em] text-slate-500">
              Presence: <span className="text-cyan-neon">{activePresence}</span> • Lobby:{" "}
              <span className="text-cyan-neon">{realmLobby.lobby?.status ?? "open"}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <GlowButton variant="outline" glow="low" className="gap-2">
              <Search className="w-4 h-4" />
              Search
            </GlowButton>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-white/10 bg-black/50 p-6">
            <BookOpen className="w-8 h-8 mb-3 text-cyan-neon" />
            <h3 className="text-lg font-semibold mb-2">Documentation</h3>
            <p className="text-sm text-slate-400">
              Guides, specs, and reference materials for building in Out-of-Scope.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/50 p-6">
            <Sparkles className="w-8 h-8 mb-3 text-cyan-neon" />
            <h3 className="text-lg font-semibold mb-2">Patterns</h3>
            <p className="text-sm text-slate-400">
              Reusable patterns and templates for missions, workflows, and realms.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/50 p-6">
            <BookOpen className="w-8 h-8 mb-3 text-cyan-neon" />
            <h3 className="text-lg font-semibold mb-2">Archive</h3>
            <p className="text-sm text-slate-400">
              Historical missions, debriefs, and learnings from past explorations.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/50 p-8 text-center">
          <BookOpen className="w-12 h-12 mx-auto mb-4 text-cyan-neon/50" />
          <h2 className="text-xl font-semibold mb-2">Library is empty</h2>
          <p className="text-slate-400 mb-6">
            Content will appear here as you document missions and patterns.
          </p>
        </div>
      </div>
    </div>
  );
}
