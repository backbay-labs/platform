"use client";

import React from "react";

// ---------------------------------------------------------------------------
// Stub components — app-specific @oos/ui components that have no glia equivalent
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

export function MissionRuntimeProvider({ children }: { children: React.ReactNode }) {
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

export function HoverTooltip({ children }: any) {
  return <>{children}</>;
}

// ---------------------------------------------------------------------------
// Stub hooks
// ---------------------------------------------------------------------------

export function useMissionRuntime() {
  return {};
}

export function useAmbientTokens() {
  return {
    rippleColorPrimary: "rgba(34,211,238,0.04)",
    rippleColorSecondary: "rgba(217,70,239,0.025)",
  };
}

// ---------------------------------------------------------------------------
// Stub functions
// ---------------------------------------------------------------------------

export function registerTool(_tool: any) {}

export function sanitizeGliaWorkspaceState(state: any) {
  return state;
}

// ---------------------------------------------------------------------------
// Stub types
// ---------------------------------------------------------------------------

export type EpisodeTrack = { id: string; title: string; [key: string]: any };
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
