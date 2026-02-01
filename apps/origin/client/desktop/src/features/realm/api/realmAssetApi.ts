/**
 * Realm Asset API - Interface for generating realm assets
 *
 * Connects to the kernel's realm_generator to create
 * structures, companions, and terrain features.
 */

import type {
  Structure,
  AgentCompanion,
  TerrainFeature,
  Color,
  StructureSemantics,
} from "../types";
import { getAuthToken } from "@/services/walletAuth";

const DEFAULT_REALM_API_URL =
  import.meta.env.VITE_REALM_API_URL ??
  (import.meta.env.VITE_BFF_URL
    ? `${import.meta.env.VITE_BFF_URL}/cyntra/realm`
    : "/api/realm");

// =============================================================================
// TYPES
// =============================================================================

export interface AssetGenerationRequest {
  type: "structure" | "companion" | "terrain";
  prompt: string;
  style: StructureSemantics["mood"];
  complexity: number;
  colorHue: number;
  polyBudget?: number;
}

export interface AssetGenerationResult {
  requestId: string;
  success: boolean;
  assetUrl?: string;
  thumbnailUrl?: string;
  metadata?: {
    polyCount?: number;
    generationTime?: number;
    modelVersion?: string;
  };
  error?: string;
}

export interface StructureAssetRequest {
  structureType: Structure["type"];
  name: string;
  tags: string[];
  mood: StructureSemantics["mood"];
  quality: number;
  colorHue: number;
}

export interface CompanionAssetRequest {
  form: AgentCompanion["config"]["form"];
  agentType: AgentCompanion["agentType"];
  personality: AgentCompanion["personality"];
  colorHue: number;
}

export interface TerrainAssetRequest {
  featureType: string;
  terrainStyle: string;
  seed: number;
  scale: number;
}

// =============================================================================
// API CLIENT
// =============================================================================

class RealmAssetApiClient {
  private baseUrl: string;
  private pendingRequests: Map<string, Promise<AssetGenerationResult>>;

  constructor(baseUrl: string = DEFAULT_REALM_API_URL) {
    this.baseUrl = baseUrl;
    this.pendingRequests = new Map();
  }

  /**
   * Generate a structure asset
   */
  async generateStructure(
    request: StructureAssetRequest
  ): Promise<AssetGenerationResult> {
    const payload: AssetGenerationRequest = {
      type: "structure",
      prompt: this.buildStructurePrompt(request),
      style: request.mood,
      complexity: request.quality,
      colorHue: request.colorHue,
      polyBudget: 5000 + Math.floor(request.quality * 5000),
    };

    return this.submitRequest(payload);
  }

  /**
   * Generate a companion asset
   */
  async generateCompanion(
    request: CompanionAssetRequest
  ): Promise<AssetGenerationResult> {
    const payload: AssetGenerationRequest = {
      type: "companion",
      prompt: this.buildCompanionPrompt(request),
      style: "mystical",
      complexity: 0.6,
      colorHue: request.colorHue,
      polyBudget: 3000,
    };

    return this.submitRequest(payload);
  }

  /**
   * Generate a terrain feature asset
   */
  async generateTerrain(
    request: TerrainAssetRequest
  ): Promise<AssetGenerationResult> {
    const payload: AssetGenerationRequest = {
      type: "terrain",
      prompt: this.buildTerrainPrompt(request),
      style: "mystical",
      complexity: 0.4,
      colorHue: 0,
      polyBudget: 2000,
    };

    return this.submitRequest(payload);
  }

  /**
   * Check status of a generation request
   */
  async getStatus(requestId: string): Promise<{
    status: "pending" | "in_progress" | "completed" | "failed";
    result?: AssetGenerationResult;
    position?: number;
  }> {
    try {
      const response = await fetch(`${this.baseUrl}/status/${requestId}`, {
        headers: await this.getHeaders(false),
      });
      if (!response.ok) {
        throw new Error(`Status check failed: ${response.statusText}`);
      }
      return this.parseResponse(response);
    } catch (error) {
      console.error("Status check error:", error);
      return { status: "failed" };
    }
  }

  /**
   * Get cached asset if available
   */
  async getCachedAsset(
    type: "structure" | "companion" | "terrain",
    id: string
  ): Promise<string | null> {
    try {
      const response = await fetch(`${this.baseUrl}/cache/${type}/${id}`, {
        headers: await this.getHeaders(false),
      });
      if (response.ok) {
        const data = await this.parseResponse<{ assetUrl?: string | null }>(response);
        return data.assetUrl || null;
      }
      return null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Private methods
  // ---------------------------------------------------------------------------

  private async submitRequest(
    payload: AssetGenerationRequest
  ): Promise<AssetGenerationResult> {
    try {
      const headers = await this.getHeaders(true);
      const response = await fetch(`${this.baseUrl}/generate`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Generation request failed: ${response.statusText}`);
      }

      const result = await this.parseResponse<AssetGenerationResult>(response);
      return result;
    } catch (error) {
      console.error("Asset generation error:", error);
      return {
        requestId: "",
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  private async getHeaders(includeContentType: boolean): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    if (includeContentType) {
      headers["Content-Type"] = "application/json";
    }

    const token = await getAuthToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
  }

  private async parseResponse<T>(response: Response): Promise<T> {
    const payload = await response.json();
    if (payload && typeof payload === "object" && "success" in payload) {
      const { success, data, error } = payload as {
        success: boolean;
        data: T;
        error?: string;
      };
      if (!success) {
        throw new Error(error || "Request failed");
      }
      return data;
    }
    return payload as T;
  }

  private buildStructurePrompt(request: StructureAssetRequest): string {
    const typeDescriptions: Record<string, string> = {
      spire: "tall architectural tower monument",
      garden: "organic crystalline plants growth",
      crystal: "prismatic crystal formation",
      beacon: "signal light tower",
      monument: "commemorative achievement sculpture",
      nexus: "central hub energy core",
      portal: "dimensional gateway vortex",
      archive: "knowledge repository library",
    };

    const moodDescriptions: Record<string, string> = {
      dark: "dark gothic ominous shadowy",
      light: "luminous pristine radiant ethereal",
      mystical: "magical arcane enchanted mystical",
      technical: "mechanical precise geometric technological",
      organic: "living growing natural organic",
      abstract: "surreal impossible dreamlike abstract",
    };

    const baseDesc = typeDescriptions[request.structureType] || "mystical structure";
    const moodDesc = moodDescriptions[request.mood] || "";
    const tagDesc = request.tags.slice(0, 5).join(", ");

    return `Low-poly stylized 3D ${baseDesc} for game environment.
Style: ${moodDesc}
Theme: ${tagDesc}
Name: ${request.name}
Game-ready mesh, stylized proportions, emissive glow areas.`;
  }

  private buildCompanionPrompt(request: CompanionAssetRequest): string {
    const formDescriptions: Record<string, string> = {
      sprite: "small floating magical orb wisp",
      creature: "cute fantasy creature magical pet",
      construct: "small robot mechanical helper drone",
      elemental: "energy being elemental spirit",
    };

    const personalityHints: Record<string, string> = {
      diligent: "focused determined hardworking",
      curious: "alert inquisitive wide-eyed",
      serene: "calm peaceful meditative",
      playful: "bouncy energetic cheerful",
      guardian: "protective watchful strong",
    };

    const formDesc = formDescriptions[request.form] || "magical companion";
    const personalityDesc = personalityHints[request.personality] || "";

    return `Low-poly stylized 3D ${formDesc} game companion.
Agent type: ${request.agentType} AI assistant
Personality: ${personalityDesc}
Cute approachable design, clean topology, distinct silhouette.`;
  }

  private buildTerrainPrompt(request: TerrainAssetRequest): string {
    const featureDescriptions: Record<string, string> = {
      island: "floating island chunk rocky platform",
      bridge: "magical bridge energy connection pathway",
      crystal_cluster: "crystal formation gem cluster",
      ancient_pillar: "ruined column ancient monument",
      energy_well: "magical fountain energy source",
      floating_rock: "floating boulder suspended stone",
    };

    const styleHints: Record<string, string> = {
      floating_islands: "floating in void broken edges exposed rock layers",
      crystalline: "geometric faceted crystal growths",
      organic: "mossy overgrown living stone",
      ancient_ruins: "weathered cracked vine-covered",
      digital_void: "neon edges grid patterns holographic",
    };

    const featureDesc = featureDescriptions[request.featureType] || "terrain feature";
    const styleDesc = styleHints[request.terrainStyle] || "";

    return `Low-poly stylized 3D ${featureDesc} fantasy environment.
Style: ${styleDesc}
Modular design, clean topology, game-ready.`;
  }
}

// =============================================================================
// SINGLETON INSTANCE
// =============================================================================

export const realmAssetApi = new RealmAssetApiClient();

// =============================================================================
// HOOKS
// =============================================================================

import { useState, useCallback } from "react";

/**
 * Hook for generating realm assets
 */
export function useRealmAssetGeneration() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generateStructureAsset = useCallback(
    async (request: StructureAssetRequest) => {
      setIsGenerating(true);
      setError(null);

      try {
        const result = await realmAssetApi.generateStructure(request);
        if (!result.success) {
          setError(result.error || "Generation failed");
        }
        return result;
      } catch (e) {
        const message = e instanceof Error ? e.message : "Unknown error";
        setError(message);
        return {
          requestId: "",
          success: false,
          error: message,
        };
      } finally {
        setIsGenerating(false);
      }
    },
    []
  );

  const generateCompanionAsset = useCallback(
    async (request: CompanionAssetRequest) => {
      setIsGenerating(true);
      setError(null);

      try {
        const result = await realmAssetApi.generateCompanion(request);
        if (!result.success) {
          setError(result.error || "Generation failed");
        }
        return result;
      } catch (e) {
        const message = e instanceof Error ? e.message : "Unknown error";
        setError(message);
        return {
          requestId: "",
          success: false,
          error: message,
        };
      } finally {
        setIsGenerating(false);
      }
    },
    []
  );

  const generateTerrainAsset = useCallback(
    async (request: TerrainAssetRequest) => {
      setIsGenerating(true);
      setError(null);

      try {
        const result = await realmAssetApi.generateTerrain(request);
        if (!result.success) {
          setError(result.error || "Generation failed");
        }
        return result;
      } catch (e) {
        const message = e instanceof Error ? e.message : "Unknown error";
        setError(message);
        return {
          requestId: "",
          success: false,
          error: message,
        };
      } finally {
        setIsGenerating(false);
      }
    },
    []
  );

  return {
    isGenerating,
    error,
    generateStructureAsset,
    generateCompanionAsset,
    generateTerrainAsset,
  };
}

export default realmAssetApi;
