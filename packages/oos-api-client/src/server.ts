import { edenTreaty } from "@elysiajs/eden";
import type { App } from "@oos/bff";
import type {
  // Common
  PaginatedResponse,
  // Mission
  MissionStatus,
  MissionSummary,
  CreateMissionRequest,
  MissionItem,
  // System
  HealthResponse,
  // Content
  Domain,
  Topic,
  Objective,
  Question,
  // Practice
  PracticeSession,
  Answer,
  PracticeEvent,
  StartSessionRequest,
  SubmitAnswerRequest,
  // Progress
  ProgressOverview,
  DomainProgress,
  ObjectiveProgress,
  StreaksResponse,
  Milestone,
  // Agent
  Conversation,
  Message,
  Recommendation,
  StartConversationRequest,
  UpdateConversationRequest,
  SendMessageResponse,
  AcceptRecommendationResponse,
  ClaimGuestResponse,
  MeResponse,
} from "@oos/contract";

type CreateServerApiOptions = {
  baseUrl?: string;
  getToken?: (() => Promise<string | null> | string | null) | null;
  getCookies?: (() => Promise<string | null> | string | null) | null;
};

async function resolveHeaders(
  getToken?: CreateServerApiOptions["getToken"],
  getCookies?: CreateServerApiOptions["getCookies"]
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};

  // Resolve auth token
  const token =
    typeof getToken === "function" ? await getToken() : getToken ?? null;
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  // Resolve cookies for forwarding (e.g., guest_user_id)
  const cookieValue =
    typeof getCookies === "function" ? await getCookies() : getCookies ?? null;
  if (cookieValue) {
    headers["Cookie"] = cookieValue;
  }

  return headers;
}

/**
 * Convert Eden Treaty error to a proper Error object with message
 */
function toError(edenError: unknown): Error {
  if (edenError instanceof Error) {
    return edenError;
  }
  
  if (typeof edenError === "object" && edenError !== null) {
    const e = edenError as Record<string, unknown>;
    
    // Eden errors have value with error details
    if (e.value && typeof e.value === "object") {
      const value = e.value as Record<string, unknown>;
      const message = value.message ?? value.error ?? JSON.stringify(value);
      const error = new Error(String(message));
      (error as unknown as Record<string, unknown>).status = e.status;
      (error as unknown as Record<string, unknown>).value = value;
      return error;
    }
    
    if (e.message) {
      return new Error(String(e.message));
    }
  }
  
  return new Error("API request failed");
}

export const createServerApi = (opts: CreateServerApiOptions = {}) => {
  const baseUrl =
    opts.baseUrl ??
    process.env.OOS_API_URL ??
    process.env.NEXT_PUBLIC_API_URL;

  if (!baseUrl) {
    throw new Error("OOS_API_URL is required to create the server API client.");
  }

  const client = edenTreaty<App>(baseUrl);

  return {
    // ─────────────────────────────────────────────────────────────
    // System
    // ─────────────────────────────────────────────────────────────
    system: {
      health: async (): Promise<HealthResponse> => {
        const res = await client.api.v1.system.health.get();
        if (res.error) throw res.error;
        return res.data;
      },
    },

    // ─────────────────────────────────────────────────────────────
    // Auth / Identity
    // ─────────────────────────────────────────────────────────────
    auth: {
      me: async (): Promise<MeResponse> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.me.get({ headers });
        if (res.error) throw res.error;
        return res.data.data;
      },
      claimGuest: async (): Promise<ClaimGuestResponse> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.auth["claim-guest"].post({ headers });
        if (res.error) throw res.error;
        return res.data.data;
      },
    },

    // ─────────────────────────────────────────────────────────────
    // Mission
    // ─────────────────────────────────────────────────────────────
    mission: {
      list: async (query?: {
        status?: MissionStatus;
        page?: number;
        pageSize?: number;
      }): Promise<PaginatedResponse<MissionSummary>> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.missions.get({ headers, query });
        if (res.error) throw toError(res.error);
        return res.data;
      },
      get: async (id: string): Promise<MissionSummary> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.missions({ id }).get({ headers });
        if (res.error) throw toError(res.error);
        return res.data.data;
      },
      create: async (body: CreateMissionRequest): Promise<MissionSummary> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        console.log("[api-client] mission.create headers:", JSON.stringify(headers));
        console.log("[api-client] mission.create body:", JSON.stringify(body));
        const res = await client.api.v1.missions.post({ headers, body });
        console.log("[api-client] mission.create response:", res.status, res.error ? JSON.stringify(res.error) : "OK");
        if (res.error) throw toError(res.error);
        return res.data.data;
      },
      items: {
        list: async (
          missionId: string,
          query?: { page?: number; pageSize?: number }
        ): Promise<PaginatedResponse<MissionItem>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.missions({ id: missionId }).items.get({
            headers,
            query,
          });
          if (res.error) throw toError(res.error);
          return res.data;
        },
      },
    },

    // ─────────────────────────────────────────────────────────────
    // Content
    // ─────────────────────────────────────────────────────────────
    content: {
      domains: {
        list: async (query?: {
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<Domain>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.content.domains.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
        get: async (id: string): Promise<Domain> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.content.domains({ id }).get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      topics: {
        list: async (query?: {
          domainId?: string;
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<Topic>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.content.topics.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
      },
      objectives: {
        list: async (query?: {
          domainId?: string;
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<Objective>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.content.objectives.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
      },
      questions: {
        list: async (query?: {
          objectiveId?: string;
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<Question>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.content.questions.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
        get: async (id: string): Promise<Question> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.content.questions({ id }).get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
        getRandom: async (query?: {
          count?: number;
          objectiveId?: string;
          domainId?: string;
        }): Promise<Question[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.content.questions.random.get({ headers, query });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
    },

    // ─────────────────────────────────────────────────────────────
    // Practice
    // ─────────────────────────────────────────────────────────────
    practice: {
      sessions: {
        list: async (query?: {
          status?: string;
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<PracticeSession>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
        get: async (id: string): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id }).get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
        start: async (body: StartSessionRequest): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions.post({ headers, body });
          if (res.error) throw res.error;
          return res.data.data;
        },
        complete: async (id: string): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id }).complete.post({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
        abandon: async (id: string): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id }).abandon.post({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      answers: {
        submit: async (
          sessionId: string,
          body: SubmitAnswerRequest
        ): Promise<Answer> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id: sessionId }).answers.post({
            headers,
            body,
          });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      events: {
        list: async (query?: {
          type?: string;
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<PracticeEvent>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.events.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
      },
    },

    // ─────────────────────────────────────────────────────────────
    // Progress
    // ─────────────────────────────────────────────────────────────
    progress: {
      overview: {
        get: async (): Promise<ProgressOverview> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.overview.get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      domains: {
        list: async (): Promise<DomainProgress[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.domains.get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      objectives: {
        list: async (query?: { domainId?: string }): Promise<ObjectiveProgress[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.objectives.get({ headers, query });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      streaks: {
        get: async (): Promise<StreaksResponse> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.streaks.get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      milestones: {
        list: async (): Promise<Milestone[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.milestones.get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
    },

    // ─────────────────────────────────────────────────────────────
    // Agent
    // ─────────────────────────────────────────────────────────────
    agent: {
      conversations: {
        list: async (query?: {
          status?: string;
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<Conversation>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.conversations.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
        get: async (id: string): Promise<Conversation> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.conversations({ id }).get({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
        start: async (body: StartConversationRequest): Promise<Conversation> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.conversations.post({ headers, body });
          if (res.error) throw res.error;
          return res.data.data;
        },
        update: async (
          id: string,
          body: UpdateConversationRequest
        ): Promise<Conversation> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.conversations({ id }).patch({ headers, body });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
      messages: {
        list: async (
          conversationId: string,
          query?: { page?: number; pageSize?: number }
        ): Promise<PaginatedResponse<Message>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.conversations({ id: conversationId }).messages.get({
            headers,
            query,
          });
          if (res.error) throw res.error;
          return res.data;
        },
        send: async (
          conversationId: string,
          content: string
        ): Promise<SendMessageResponse> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent
            .conversations({ id: conversationId })
            .messages.post({ headers, body: { content } });
          if (res.error) throw res.error;
          return res.data;
        },
      },
      recommendations: {
        list: async (query?: {
          status?: string;
          page?: number;
          pageSize?: number;
        }): Promise<PaginatedResponse<Recommendation>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.recommendations.get({ headers, query });
          if (res.error) throw res.error;
          return res.data;
        },
        accept: async (id: string): Promise<AcceptRecommendationResponse> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.recommendations({ id }).accept.post({ headers });
          if (res.error) throw res.error;
          return res.data;
        },
        reject: async (id: string): Promise<Recommendation> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.agent.recommendations({ id }).reject.post({ headers });
          if (res.error) throw res.error;
          return res.data.data;
        },
      },
    },
  };
};

// Export the type for consumers
export type ServerApi = ReturnType<typeof createServerApi>;
