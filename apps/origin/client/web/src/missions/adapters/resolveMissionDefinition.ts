/**
 * Mission Definition Resolver
 * Resolves mission definitions from fixtures or BFF StudyPlan
 */

import type {
  MissionDefinition,
  MissionStep,
  MissionToolRef,
  MissionLayoutPresetId,
  MissionKind,
  MissionMode,
} from "@/compat/oos-stubs";

import type {
  MissionSummary,
  MissionItem,
  PaginatedResponse,
} from "@oos/contract";

import { api } from "@/lib/api";

// ─────────────────────────────────────────────────────────────────────────────
// Mapping Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Map BFF MissionItem type to UI MissionStep kind
 */
function mapItemTypeToStepKind(type: string): MissionStep["kind"] {
  switch (type.toUpperCase()) {
    case "PRACTICE_BLOCK":
    case "EXAM_SIMULATION":
      return "practice";
    case "READING":
      return "deepWork";
    case "REVIEW":
      return "instruction";
    case "REFLECTION":
      return "instruction";
    case "DISCUSSION":
      return "discussion";
    default:
      return "instruction";
  }
}

/**
 * Map BFF mission mode to UI mission mode
 */
function mapMissionMode(mode?: string | null): MissionMode {
  if (!mode) return "solo";
  const lower = mode.toLowerCase();
  if (lower.includes("pod") || lower.includes("group") || lower.includes("collab")) {
    return "pod";
  }
  return "solo";
}

/**
 * Map BFF mission mode to UI mission kind
 */
function mapMissionKind(mode?: string | null, items?: MissionItem[]): MissionKind {
  if (!mode) return "study";
  const lower = mode.toLowerCase();
  
  if (lower.includes("lecture") || lower.includes("workshop")) return "lecture";
  if (lower.includes("review")) return "review";
  if (lower.includes("practice") || lower.includes("exam")) return "practice";
  
  // Infer from items if mode doesn't indicate
  if (items?.some(item => 
    item.type === "PRACTICE_BLOCK" || item.type === "EXAM_SIMULATION"
  )) {
    return "practice";
  }
  
  return "study";
}

/**
 * Determine layout preset based on mission mode and items
 */
function determineLayout(mode: MissionMode, items?: MissionItem[]): MissionLayoutPresetId {
  if (mode === "pod") return "TabsWorkspace";
  
  // Check if external practice (like UWorld)
  const hasExternal = items?.some(item => 
    item.title?.toLowerCase().includes("uworld") ||
    item.description?.toLowerCase().includes("external")
  );
  if (hasExternal) return "ExternalSidecar";
  
  return "FocusSplit";
}

/**
 * Build default tools based on mission type
 */
function buildDefaultTools(
  mode: MissionMode,
  kind: MissionKind,
  layout: MissionLayoutPresetId
): MissionToolRef[] {
  const tools: MissionToolRef[] = [];
  
  // Always include workspace generator tool (Glyph sidecar)
  tools.push({
    toolId: "glia.glyphWorkspace",
    placement:
      layout === "TabsWorkspace"
        ? { slot: "primary", defaultOpen: true, tabLabel: "Workspace" }
        : layout === "ExternalSidecar"
          ? { slot: "rail", defaultOpen: true, tabLabel: "Workspace" }
          : { slot: "secondary", defaultOpen: true, tabLabel: "Workspace" },
  });

  // Always include notes
  tools.push({
    toolId: "glia.notes",
    required: true,
    placement:
      layout === "ExternalSidecar"
        ? { slot: "secondary", defaultOpen: true, tabLabel: "Quick Notes" }
        : { slot: "primary", defaultOpen: true },
  });
  
  // Include practice tool for practice missions
  if (kind === "practice") {
    tools.push({
      toolId: "glia.practiceQuestion",
      placement:
        layout === "TabsWorkspace"
          ? { slot: "primary", defaultOpen: true, tabLabel: "Practice" }
          : layout === "ExternalSidecar"
            ? { slot: "rail", defaultOpen: false, tabLabel: "Practice" }
            : { slot: "dock", defaultOpen: true, tabLabel: "Practice" },
    });
  }
  
  // Include comms and media for pod missions
  if (mode === "pod") {
    tools.push({
      toolId: "glia.comms",
      required: true,
      placement: { slot: "primary", defaultOpen: true, tabLabel: "Comms" },
    });
    
    tools.push({
      toolId: "glia.drawboard",
      placement: { slot: "primary", defaultOpen: true, tabLabel: "Drawboard" },
    });
    
    // Media tool for video/audio collaboration (mounts lazily when opened)
    tools.push({
      toolId: "glia.media",
      placement: { slot: "dock", defaultOpen: false, tabLabel: "Media" },
    });
  }
  
  return tools;
}

/**
 * Convert BFF MissionItems to UI MissionSteps
 */
function convertItemsToSteps(items: MissionItem[]): MissionStep[] {
  return items
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((item, index) => {
      const kind = mapItemTypeToStepKind(item.type);
      const step: MissionStep = {
        id: `item:${item.id}`,
        title: item.title ?? `${item.type} #${index + 1}`,
        description: item.description ?? undefined,
        kind,
        completion: item.estimatedMinutes
          ? { kind: "time", seconds: item.estimatedMinutes * 60 }
          : { kind: "manual" },
      };
      
      // Assign primary tool based on step kind
      if (kind === "practice") {
        step.primaryToolId = "glia.practiceQuestion";
      } else if (kind === "discussion") {
        step.primaryToolId = "glia.comms";
      } else {
        step.primaryToolId = "glia.notes";
      }
      
      return step;
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolution Result Type
// ─────────────────────────────────────────────────────────────────────────────

export type DefinitionSource = "fixture" | "bff" | "local";

export interface ResolvedDefinition {
  definition: MissionDefinition;
  source: DefinitionSource;
  sourceId: string;
}

export interface ResolutionError {
  type: "not_found" | "fetch_error" | "mapping_error";
  message: string;
  sourceId: string;
}

export type ResolutionResult =
  | { success: true; data: ResolvedDefinition }
  | { success: false; error: ResolutionError };

// ─────────────────────────────────────────────────────────────────────────────
// Fixture Definitions Import
// ─────────────────────────────────────────────────────────────────────────────

// Import fixture definitions dynamically to avoid circular dependencies
// Loaded dynamically to avoid circular dependencies
let fixtureDefinitions: Map<string, MissionDefinition> | null = null;

async function loadFixtureDefinitions(): Promise<Map<string, MissionDefinition>> {
  if (fixtureDefinitions) return fixtureDefinitions;
  
  try {
    const { missionDefinitions } = await import("@/compat/oos-stubs");
    fixtureDefinitions = new Map(
      (missionDefinitions as MissionDefinition[]).map(d => [d.id, d])
    );
  } catch {
    // Fallback if import fails
    fixtureDefinitions = new Map();
  }
  
  return fixtureDefinitions;
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolution Functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Try to resolve a fixture definition by ID
 */
async function resolveFromFixture(id: string): Promise<MissionDefinition | null> {
  const fixtures = await loadFixtureDefinitions();
  return fixtures.get(id) ?? null;
}

/**
 * Fetch and convert BFF StudyPlan to MissionDefinition
 */
async function resolveFromBff(missionId: string): Promise<MissionDefinition | null> {
  try {
    // Fetch mission details
    const missionResponse = await api<{ data: MissionSummary }>(
      `/missions/${missionId}`
    );
    const mission = missionResponse.data;
    
    // Fetch mission items
    const itemsResponse = await api<PaginatedResponse<MissionItem>>(
      `/missions/${missionId}/items?pageSize=50`
    );
    const items = itemsResponse.data;
    
    // Map to MissionDefinition
    const mode = mapMissionMode(mission.mode);
    const kind = mapMissionKind(mission.mode, items);
    const layout = determineLayout(mode, items);
    const tools = buildDefaultTools(mode, kind, layout);
    const steps = items.length > 0 
      ? convertItemsToSteps(items)
      : [
          {
            id: "default-step",
            title: "Start working",
            kind: "deepWork" as const,
            primaryToolId: "glia.notes",
            completion: { kind: "manual" as const },
          },
        ];
    
    // Calculate estimated duration
    const totalMinutes = items.reduce(
      (sum, item) => sum + (item.estimatedMinutes ?? 0),
      0
    );
    
    const definition: MissionDefinition = {
      id: `plan:${mission.id}`,
      version: "0.1",
      title: mission.title,
      description: mission.description ?? undefined,
      kind,
      mode,
      estimatedDurationMinutes: totalMinutes > 0 ? totalMinutes : 60,
      layout,
      tools,
      steps,
    };
    
    return definition;
  } catch (error) {
    console.warn(`[resolveMissionDefinition] Failed to fetch from BFF:`, error);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Resolution Function
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Resolve a mission definition by ID
 * Tries fixtures first, then BFF StudyPlan
 */
export async function resolveMissionDefinition(
  id: string
): Promise<ResolutionResult> {
  // 1. Try fixture definitions (e.g., "mission.master-organic-chemistry")
  const fixtureDefinition = await resolveFromFixture(id);
  if (fixtureDefinition) {
    return {
      success: true,
      data: {
        definition: fixtureDefinition,
        source: "fixture",
        sourceId: id,
      },
    };
  }
  
  // 2. Try fixtures with common prefixes stripped
  if (id.startsWith("mission.")) {
    // Already tried
  } else {
    const prefixedId = `mission.${id}`;
    const prefixedFixture = await resolveFromFixture(prefixedId);
    if (prefixedFixture) {
      return {
        success: true,
        data: {
          definition: prefixedFixture,
          source: "fixture",
          sourceId: prefixedId,
        },
      };
    }
  }
  
  // 3. Try BFF StudyPlan (if ID looks like a UUID or BFF ID)
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const isBffId = id.startsWith("plan:") || id.startsWith("cm") || isUuid;
  
  if (isBffId) {
    const cleanId = id.startsWith("plan:") ? id.slice(5) : id;
    const bffDefinition = await resolveFromBff(cleanId);
    if (bffDefinition) {
      return {
        success: true,
        data: {
          definition: bffDefinition,
          source: "bff",
          sourceId: cleanId,
        },
      };
    }
  }
  
  // 4. Fallback: try legacy local storage IDs
  if (id.startsWith("mission-")) {
    // Legacy local mission IDs - return default fixture
    const defaultFixture = await resolveFromFixture("mission.master-organic-chemistry");
    if (defaultFixture) {
      return {
        success: true,
        data: {
          definition: defaultFixture,
          source: "fixture",
          sourceId: "mission.master-organic-chemistry",
        },
      };
    }
  }
  
  return {
    success: false,
    error: {
      type: "not_found",
      message: `Mission definition not found for ID: ${id}`,
      sourceId: id,
    },
  };
}

/**
 * Get a list of available fixture definition IDs
 */
export async function getAvailableFixtureIds(): Promise<string[]> {
  const fixtures = await loadFixtureDefinitions();
  return Array.from(fixtures.keys());
}
