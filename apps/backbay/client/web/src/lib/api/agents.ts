import { get } from './client';
import type { CanonAgentProfile } from '../../components/apps/Canon/types';

type AppDomain = 'baia' | 'musicae' | 'canon' | 'forge';
type VerificationStatus = 'verified' | 'community' | 'experimental';

interface Agent {
  id: string;
  name: string;
  provider: string;
  domains: AppDomain[];
  tasks: string[];
  price_model: 'per_run' | 'per_token' | 'per_minute' | 'per_artifact';
  price_usd: number;
  verification_status: VerificationStatus;
  reputation_score: number;
  reproducibility: 'exact' | 'partial' | 'non_deterministic';
  safety_tier: 'safe' | 'moderate' | 'unrestricted';
  description: string;
  example_outputs: string[];
  documentation_url: string | null;
  active: boolean;
}

function toCanonAgent(agent: Agent): CanonAgentProfile {
  return {
    id: agent.id,
    name: agent.name,
    description: agent.description,
    price_usd: agent.price_usd,
    tasks: agent.tasks ?? [],
    toolchain: agent.id.replace(/-v\d+$/, ''),
  };
}

export const agentsApi = {
  async listAgents(params?: {
    domain?: AppDomain;
    task?: string;
    provider?: string;
    verification_status?: VerificationStatus;
    limit?: number;
    offset?: number;
  }): Promise<CanonAgentProfile[]> {
    const searchParams = new URLSearchParams();
    if (params?.domain) searchParams.set('domain', params.domain);
    if (params?.task) searchParams.set('task', params.task);
    if (params?.provider) searchParams.set('provider', params.provider);
    if (params?.verification_status) searchParams.set('verification_status', params.verification_status);
    if (params?.limit) searchParams.set('limit', String(params.limit));
    if (params?.offset) searchParams.set('offset', String(params.offset));
    const query = searchParams.toString();
    const agents = await get<Agent[]>(`/agents${query ? `?${query}` : ''}`);
    return agents.map(toCanonAgent);
  },

  async getAgent(agentId: string): Promise<CanonAgentProfile> {
    const agent = await get<Agent>(`/agents/${agentId}`);
    return toCanonAgent(agent);
  },
};
