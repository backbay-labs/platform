"use client";

import React from "react";

// ---------------------------------------------------------------------------
// Stub components — app-specific components that have no glia equivalent
// ---------------------------------------------------------------------------

export function FloatingNav(_props: { navItems: any[] }) {
  return null;
}

export function OutOfScopeScene(_props: any) {
  return null;
}

export function ScopeBox(_props: any) {
  return null;
}

export function SpecStatusIndicator(_props: any) {
  return null;
}

export function FilterPills(_props: any) {
  return null;
}

export function EpisodeCard(_props: any) {
  return null;
}

export function EpisodeTimeline(_props: any) {
  return null;
}

export function AudioPlayer(_props: any) {
  return null;
}

export function HeroParallax(_props: any) {
  return null;
}

export function ConnectionCard(_props: any) {
  return null;
}

export function SideglyphCard(_props: any) {
  return null;
}

export function MissionRuntimeProvider({ children, ...rest }: { children: React.ReactNode; [key: string]: any }) {
  return <>{children}</>;
}

export function MissionShell(_props: any) {
  return null;
}

export function ThemedAmbientLayer() {
  return null;
}

export function AgUiWorkspaceRenderer(_props: any) {
  return null;
}

export function GlyphScene(_props: any) {
  return null;
}

export function ClusterHeroPage(_props: any) {
  return null;
}

export function Sidebar({ children, open: _open, setOpen: _setOpen }: any) {
  return <>{children}</>;
}

export function SidebarBody({ children }: any) {
  return <>{children}</>;
}

export function SidebarLink(_props: any) {
  return null;
}

export function SidebarSection({ children }: any) {
  return <>{children}</>;
}

export function SidebarModule(_props: any) {
  return null;
}

export function SidebarFeaturedCard(_props: any) {
  return null;
}

export function SidebarRealmsSection({ children }: any) {
  return <>{children}</>;
}

export function HoverTooltip({ children }: any) {
  return <>{children}</>;
}

// ---------------------------------------------------------------------------
// Stub hooks
// ---------------------------------------------------------------------------

export function useMissionRuntime(): Record<string, any> {
  return { dispatch: () => {}, state: {}, config: {} };
}

export function useAmbientTokens() {
  return {
    rippleColorPrimary: "rgba(34,211,238,0.04)",
    rippleColorSecondary: "rgba(217,70,239,0.025)",
  };
}

export function useSidebar() {
  return { open: true, setOpen: () => {} };
}

// ---------------------------------------------------------------------------
// Stub functions
// ---------------------------------------------------------------------------

export function registerTool(_tool: any) {}

export function setupMissionSystem() {}

export function sanitizeGliaWorkspaceState(state: any) {
  return state;
}

// ---------------------------------------------------------------------------
// Stub constants
// ---------------------------------------------------------------------------

export const missionDefinitions: MissionDefinition[] = [];

export const CLUSTER_CONFIGS: Record<string, { name: string; tagline: string; [key: string]: any }> = {
  alexandria: { name: "Alexandria", tagline: "Knowledge & Research" },
  alpha: { name: "Alpha", tagline: "Quant Finance" },
  opus: { name: "Opus", tagline: "Healthcare" },
  baia: { name: "Baia", tagline: "Art, Gaming & Culture" },
};

// ---------------------------------------------------------------------------
// Stub types
// ---------------------------------------------------------------------------

export type EpisodeTrack = string;
export type MissionDefinition = { id: string; title: string; [key: string]: any };
export type MissionRunId = string;
export type MissionTool = any;
export type MissionToolRenderProps = any;
export type MissionKind = string;
export type MissionMode = string;
export type MissionLayoutPresetId = string;
export type MissionStep = any;
export type MissionToolRef = any;
export type GliaWorkspaceState = Record<string, any>;
export type GraphEdge = { source: string; target: string; [key: string]: any };
export type GraphNode = { id: string; [key: string]: any };
export type GraphSnapshot = { nodes: GraphNode[]; edges: GraphEdge[] };
export type ClusterId = string;
export type DockItem = {
  id: string;
  label: string;
  href: string;
  icon: React.ReactNode;
  hasActivity?: boolean;
};
export type RealmDef = {
  id: string;
  name: string;
  shortName: string;
  pixelColors: string[];
  accentColor: string;
  isLocked?: boolean;
};
export type AgUiWorkspaceAction = any;
