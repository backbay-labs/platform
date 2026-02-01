import { db } from "../../core/db";

export type AppType = "baia" | "musicae" | "canon" | "forge";
export type PriceModel = "per_run" | "per_token" | "per_minute" | "per_artifact";
export type VerificationStatus = "verified" | "community" | "experimental";
export type Reproducibility = "exact" | "partial" | "non_deterministic";
export type SafetyTier = "safe" | "moderate" | "unrestricted";

export interface Agent {
  id: string;
  name: string;
  provider: string;
  domains: AppType[];
  tasks: string[];
  price_model: PriceModel;
  price_usd: number;
  verification_status: VerificationStatus;
  reputation_score: number;
  reproducibility: Reproducibility;
  safety_tier: SafetyTier;
  description: string;
  example_outputs: string[];
  documentation_url: string | null;
  active: boolean;
}

// Default agents for the Creator Suite
const defaultAgents: Agent[] = [
  // CANON agents
  {
    id: "canon-draft-v1",
    name: "Canon Draft Agent",
    provider: "anthropic",
    domains: ["canon"],
    tasks: ["draft", "scene", "dialogue"],
    price_model: "per_run",
    price_usd: 0.50,
    verification_status: "verified",
    reputation_score: 92,
    reproducibility: "partial",
    safety_tier: "safe",
    description: "Drafts scenes and chapters from beat sheets or outlines. Maintains continuity with Canon Graph.",
    example_outputs: ["Scene drafts", "Dialogue passes", "Beat expansions"],
    documentation_url: "https://docs.backbay.ai/agents/canon-draft",
    active: true,
  },
  {
    id: "canon-check-v1",
    name: "Canon Continuity Checker",
    provider: "anthropic",
    domains: ["canon"],
    tasks: ["check", "continuity", "validate"],
    price_model: "per_run",
    price_usd: 0.25,
    verification_status: "verified",
    reputation_score: 95,
    reproducibility: "exact",
    safety_tier: "safe",
    description: "Validates scripts against Canon Graph for continuity errors, character consistency, and timeline issues.",
    example_outputs: ["Continuity reports", "Character drift alerts", "Timeline inconsistencies"],
    documentation_url: "https://docs.backbay.ai/agents/canon-check",
    active: true,
  },
  {
    id: "canon-rewrite-v1",
    name: "Canon Rewrite Agent",
    provider: "anthropic",
    domains: ["canon"],
    tasks: ["rewrite", "polish", "dialogue"],
    price_model: "per_run",
    price_usd: 0.40,
    verification_status: "verified",
    reputation_score: 88,
    reproducibility: "partial",
    safety_tier: "safe",
    description: "Targeted rewrites for dialogue polish, scene tightening, and voice consistency.",
    example_outputs: ["Dialogue polish", "Scene tightening", "Voice alignment"],
    documentation_url: "https://docs.backbay.ai/agents/canon-rewrite",
    active: true,
  },
  // FORGE agents
  {
    id: "forge-scaffold-v1",
    name: "Forge Scaffold Agent",
    provider: "anthropic",
    domains: ["forge"],
    tasks: ["scaffold", "component", "code"],
    price_model: "per_run",
    price_usd: 0.60,
    verification_status: "verified",
    reputation_score: 90,
    reproducibility: "exact",
    safety_tier: "safe",
    description: "Generates component scaffolds from specs. Outputs TypeScript/React with full type safety.",
    example_outputs: ["React components", "API endpoints", "Test suites"],
    documentation_url: "https://docs.backbay.ai/agents/forge-scaffold",
    active: true,
  },
  {
    id: "forge-design-v1",
    name: "Forge Design Token Agent",
    provider: "anthropic",
    domains: ["forge"],
    tasks: ["design", "tokens", "theme"],
    price_model: "per_run",
    price_usd: 0.35,
    verification_status: "verified",
    reputation_score: 85,
    reproducibility: "partial",
    safety_tier: "safe",
    description: "Generates design tokens and theme configurations from brand guidelines or visual references.",
    example_outputs: ["CSS variables", "Theme configs", "Color palettes"],
    documentation_url: "https://docs.backbay.ai/agents/forge-design",
    active: true,
  },
  {
    id: "forge-refactor-v1",
    name: "Forge Refactor Agent",
    provider: "anthropic",
    domains: ["forge"],
    tasks: ["refactor", "optimize", "cleanup"],
    price_model: "per_run",
    price_usd: 0.45,
    verification_status: "community",
    reputation_score: 82,
    reproducibility: "exact",
    safety_tier: "safe",
    description: "Safe code refactoring with full diff preview. Includes security scan before apply.",
    example_outputs: ["Refactored modules", "Optimized functions", "Cleaned imports"],
    documentation_url: "https://docs.backbay.ai/agents/forge-refactor",
    active: true,
  },
  // BAIA agents
  {
    id: "baia-generate-v1",
    name: "BAIA Generate Agent",
    provider: "stability",
    domains: ["baia"],
    tasks: ["generate", "concept", "variations"],
    price_model: "per_artifact",
    price_usd: 0.10,
    verification_status: "verified",
    reputation_score: 88,
    reproducibility: "partial",
    safety_tier: "moderate",
    description: "Generates concept art and variations. Supports style references and prompt kits.",
    example_outputs: ["Concept art", "Character designs", "Environment sketches"],
    documentation_url: "https://docs.backbay.ai/agents/baia-generate",
    active: true,
  },
  {
    id: "baia-refine-v1",
    name: "BAIA Refine Agent",
    provider: "stability",
    domains: ["baia"],
    tasks: ["refine", "upscale", "inpaint"],
    price_model: "per_artifact",
    price_usd: 0.15,
    verification_status: "verified",
    reputation_score: 90,
    reproducibility: "partial",
    safety_tier: "safe",
    description: "Refines existing images with style transfer, upscaling, and targeted inpainting.",
    example_outputs: ["Upscaled images", "Style transfers", "Inpainted regions"],
    documentation_url: "https://docs.backbay.ai/agents/baia-refine",
    active: true,
  },
  // MUSICAE agents
  {
    id: "musicae-generate-v1",
    name: "MUSICAE Generate Agent",
    provider: "replicate",
    domains: ["musicae"],
    tasks: ["generate", "melody", "stems"],
    price_model: "per_minute",
    price_usd: 0.05,
    verification_status: "community",
    reputation_score: 78,
    reproducibility: "partial",
    safety_tier: "moderate",
    description: "Generates melodies and stems from descriptions or reference tracks.",
    example_outputs: ["Melodies", "Drum loops", "Bass lines"],
    documentation_url: "https://docs.backbay.ai/agents/musicae-generate",
    active: true,
  },
  {
    id: "musicae-arrange-v1",
    name: "MUSICAE Arrange Agent",
    provider: "replicate",
    domains: ["musicae"],
    tasks: ["arrange", "structure", "mix"],
    price_model: "per_run",
    price_usd: 0.30,
    verification_status: "experimental",
    reputation_score: 72,
    reproducibility: "partial",
    safety_tier: "safe",
    description: "Arranges stems into full tracks with intro/verse/chorus structure suggestions.",
    example_outputs: ["Arrangements", "Section markers", "Mix suggestions"],
    documentation_url: "https://docs.backbay.ai/agents/musicae-arrange",
    active: true,
  },
];

const memoryAgents = new Map<string, Agent>(defaultAgents.map((a) => [a.id, a]));

export const agentsRepository = {
  async listAgents(params: {
    domain?: AppType;
    task?: string;
    provider?: string;
    verification_status?: VerificationStatus;
    limit: number;
    offset: number;
  }): Promise<Agent[]> {
    if (!db) {
      return Array.from(memoryAgents.values())
        .filter((a) => a.active)
        .filter((a) => (params.domain ? a.domains.includes(params.domain) : true))
        .filter((a) => (params.task ? a.tasks.includes(params.task) : true))
        .filter((a) => (params.provider ? a.provider === params.provider : true))
        .filter((a) => (params.verification_status ? a.verification_status === params.verification_status : true))
        .slice(params.offset, params.offset + params.limit);
    }

    const rows = await db.agentRegistry.findMany({
      where: {
        active: true,
        ...(params.domain ? { domains: { has: params.domain } } : {}),
        ...(params.task ? { tasks: { has: params.task } } : {}),
        ...(params.provider ? { provider: params.provider } : {}),
        ...(params.verification_status ? { verificationStatus: params.verification_status } : {}),
      },
      skip: params.offset,
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      provider: row.provider,
      domains: row.domains,
      tasks: row.tasks,
      price_model: row.priceModel as PriceModel,
      price_usd: row.priceUsd,
      verification_status: row.verificationStatus as VerificationStatus,
      reputation_score: row.reputationScore,
      reproducibility: row.reproducibility as Reproducibility,
      safety_tier: row.safetyTier as SafetyTier,
      description: row.description,
      example_outputs: row.exampleOutputs,
      documentation_url: row.documentationUrl,
      active: row.active,
    }));
  },

  async getAgent(id: string): Promise<Agent | null> {
    if (!db) {
      return memoryAgents.get(id) ?? null;
    }

    const row = await db.agentRegistry.findUnique({
      where: { id },
    });

    if (!row) return null;

    return {
      id: row.id,
      name: row.name,
      provider: row.provider,
      domains: row.domains,
      tasks: row.tasks,
      price_model: row.priceModel as PriceModel,
      price_usd: row.priceUsd,
      verification_status: row.verificationStatus as VerificationStatus,
      reputation_score: row.reputationScore,
      reproducibility: row.reproducibility as Reproducibility,
      safety_tier: row.safetyTier as SafetyTier,
      description: row.description,
      example_outputs: row.exampleOutputs,
      documentation_url: row.documentationUrl,
      active: row.active,
    };
  },

  async getAgentsForDomain(domain: AppType): Promise<Agent[]> {
    return this.listAgents({ domain, limit: 100, offset: 0 });
  },
};
