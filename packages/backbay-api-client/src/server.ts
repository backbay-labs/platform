import { edenTreaty } from "@elysiajs/eden";
import type {
  Answer,
  Attestation,
  AttestationRequest,
  CreateMissionRequest,
  DomainProgress,
  HealthResponse,
  Incident,
  IncidentCreateRequest,
  IncidentVerifyRequest,
  LiveEvent,
  MeResponse,
  Milestone,
  OriginMeResponse,
  MissionStatus,
  MissionSummary,
  Node,
  ObjectiveProgress,
  Offer,
  OfferCreateRequest,
  PaginatedResponse,
  PracticeSession,
  ProgressOverview,
  ReadyResponse,
  StartSessionRequest,
  StreaksResponse,
  SubmitAnswerRequest,
  SuccessResponse,
  Task,
  TaskClaimRequest,
  TaskCompleteRequest,
  TaskCreateRequest,
} from "@backbay/contract";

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

  const token = typeof getToken === "function" ? await getToken() : getToken ?? null;
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const cookieValue = typeof getCookies === "function" ? await getCookies() : getCookies ?? null;
  if (cookieValue) headers["Cookie"] = cookieValue;

  return headers;
}

function toError(edenError: unknown): Error {
  if (edenError instanceof Error) return edenError;
  if (typeof edenError === "object" && edenError !== null) {
    const e = edenError as Record<string, unknown>;
    if (e.value && typeof e.value === "object") {
      const value = e.value as Record<string, unknown>;
      const message = value.message ?? value.error ?? JSON.stringify(value);
      const error = new Error(String(message));
      (error as unknown as Record<string, unknown>).status = e.status;
      (error as unknown as Record<string, unknown>).value = value;
      return error;
    }
    if (e.message) return new Error(String(e.message));
  }
  return new Error("API request failed");
}

export const createServerApi = (opts: CreateServerApiOptions = {}) => {
  const baseUrl =
    opts.baseUrl ?? process.env.BACKBAY_BFF_URL ?? process.env.NEXT_PUBLIC_BACKBAY_BFF_URL;

  if (!baseUrl) {
    throw new Error("BACKBAY_BFF_URL is required to create the Backbay API client.");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client = edenTreaty<any>(baseUrl) as ReturnType<typeof edenTreaty<any>> & Record<string, any>;

  return {
    system: {
      health: async (): Promise<HealthResponse> => {
        const res = await client.api.v1.system.health.get();
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<HealthResponse>).data;
      },
      ready: async (): Promise<ReadyResponse> => {
        const res = await client.api.v1.system.ready.get();
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<ReadyResponse>).data;
      },
    },

    me: {
      get: async (): Promise<MeResponse> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.me.get({ headers });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<MeResponse>).data;
      },
    },

    live: {
      list: async (): Promise<LiveEvent[]> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.live.events.get({ headers });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<LiveEvent[]>).data;
      },
    },

    nodes: {
      list: async (): Promise<Node[]> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.nodes.get({ headers });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<Node[]>).data;
      },
    },

    ops: {
      jobs: {
        list: async (query?: {
          status?: string;
          type?: string;
          limit?: number;
        }) => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.ops.jobs.get({ headers, query });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<unknown>).data as unknown;
        },
        get: async (id: string) => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.ops.jobs({ id }).get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<unknown>).data as unknown;
        },
      },
      stats: async () => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.ops.stats.get({ headers });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<unknown>).data as unknown;
      },
    },

    verify: {
      receipts: {
        list: async (query?: {
          status?: string;
          node_id?: string;
          job_id?: string;
          limit?: number;
        }) => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.verify.receipts.get({ headers, query });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<unknown>).data as unknown;
        },
        get: async (id: string) => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.verify.receipts({ id }).get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<unknown>).data as unknown;
        },
      },
      disputes: {
        list: async () => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.verify.disputes.get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<unknown>).data as unknown;
        },
      },
    },

    market: {
      offers: {
        list: async (query?: { type?: Offer["offer_type"] }): Promise<Offer[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.offers.get({ headers, query });
          if (res.error) throw toError(res.error);
          return res.data as Offer[];
        },
        create: async (body: OfferCreateRequest): Promise<Offer> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.offers.post({ headers, body });
          if (res.error) throw toError(res.error);
          return res.data as Offer;
        },
        get: async (offer_id: string): Promise<Offer> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.offers({ offer_id }).get({ headers });
          if (res.error) throw toError(res.error);
          return res.data as Offer;
        },
      },
      tasks: {
        create: async (body: TaskCreateRequest): Promise<Task> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.tasks.post({ headers, body });
          if (res.error) throw toError(res.error);
          return res.data as Task;
        },
        get: async (task_id: string): Promise<Task> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.tasks({ task_id }).get({ headers });
          if (res.error) throw toError(res.error);
          return res.data as Task;
        },
        claim: async (task_id: string, body: TaskClaimRequest): Promise<Task> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.tasks({ task_id }).claim.post({ headers, body });
          if (res.error) throw toError(res.error);
          return res.data as Task;
        },
        complete: async (task_id: string, body: TaskCompleteRequest): Promise<Task> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.tasks({ task_id }).complete.post({ headers, body });
          if (res.error) throw toError(res.error);
          return res.data as Task;
        },
      },
      verifier: {
        tasks: {
          list: async (query?: { status?: "open" | "claimed" | "completed" }): Promise<Task[]> => {
            const headers = await resolveHeaders(opts.getToken, opts.getCookies);
            const res = await client.api.market.verifier.tasks.get({ headers, query });
            if (res.error) throw toError(res.error);
            return res.data as Task[];
          },
          attest: async (task_id: string, body: AttestationRequest): Promise<Attestation> => {
            const headers = await resolveHeaders(opts.getToken, opts.getCookies);
            const res = await client.api.market.verifier.tasks({ task_id }).attest.post({ headers, body });
            if (res.error) throw toError(res.error);
            return res.data as Attestation;
          },
        },
      },
      incidents: {
        create: async (body: IncidentCreateRequest): Promise<Incident> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.incidents.post({ headers, body });
          if (res.error) throw toError(res.error);
          return res.data as Incident;
        },
        get: async (incident_id: string): Promise<Incident> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.incidents({ incident_id }).get({ headers });
          if (res.error) throw toError(res.error);
          return res.data as Incident;
        },
        verify: async (incident_id: string, body: IncidentVerifyRequest): Promise<Incident> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.market.incidents({ incident_id }).verify.post({ headers, body });
          if (res.error) throw toError(res.error);
          return res.data as Incident;
        },
      },
    },

    // ── Origin-specific endpoints ─────────────────────────────────────────

    auth: {
      me: async (): Promise<OriginMeResponse> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.me.get({ headers });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<OriginMeResponse>).data;
      },
    },

    mission: {
      list: async (query?: { status?: MissionStatus; page?: number; pageSize?: number }): Promise<PaginatedResponse<MissionSummary>> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.missions.get({ headers, query });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<PaginatedResponse<MissionSummary>>).data;
      },
      create: async (body: CreateMissionRequest): Promise<MissionSummary> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.missions.post({ headers, body });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<MissionSummary>).data;
      },
      get: async (id: string): Promise<MissionSummary> => {
        const headers = await resolveHeaders(opts.getToken, opts.getCookies);
        const res = await client.api.v1.missions({ id }).get({ headers });
        if (res.error) throw toError(res.error);
        return (res.data as SuccessResponse<MissionSummary>).data;
      },
    },

    practice: {
      sessions: {
        list: async (query?: { status?: string; page?: number; pageSize?: number }): Promise<PaginatedResponse<PracticeSession>> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions.get({ headers, query });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<PaginatedResponse<PracticeSession>>).data;
        },
        get: async (id: string): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id }).get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<PracticeSession>).data;
        },
        start: async (body: StartSessionRequest): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions.post({ headers, body });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<PracticeSession>).data;
        },
        complete: async (id: string): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id }).complete.post({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<PracticeSession>).data;
        },
        abandon: async (id: string): Promise<PracticeSession> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id }).abandon.post({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<PracticeSession>).data;
        },
      },
      answers: {
        submit: async (sessionId: string, body: SubmitAnswerRequest): Promise<Answer> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.practice.sessions({ id: sessionId }).answers.post({ headers, body });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<Answer>).data;
        },
      },
    },

    progress: {
      overview: {
        get: async (): Promise<ProgressOverview> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.overview.get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<ProgressOverview>).data;
        },
      },
      domains: {
        list: async (): Promise<DomainProgress[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.domains.get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<DomainProgress[]>).data;
        },
      },
      objectives: {
        list: async (query?: { domainId?: string }): Promise<ObjectiveProgress[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.objectives.get({ headers, query });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<ObjectiveProgress[]>).data;
        },
      },
      streaks: {
        get: async (): Promise<StreaksResponse> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.streaks.get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<StreaksResponse>).data;
        },
      },
      milestones: {
        list: async (): Promise<Milestone[]> => {
          const headers = await resolveHeaders(opts.getToken, opts.getCookies);
          const res = await client.api.v1.progress.milestones.get({ headers });
          if (res.error) throw toError(res.error);
          return (res.data as SuccessResponse<Milestone[]>).data;
        },
      },
    },
  };
};
