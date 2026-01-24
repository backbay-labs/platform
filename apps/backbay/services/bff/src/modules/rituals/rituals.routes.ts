/**
 * Ritual Routes - API endpoints for collective ceremonies.
 */
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  RitualIdParamSchema,
  CreateRitualSchema,
  JoinRitualSchema,
  ListRitualsQuerySchema,
  UpcomingRitualsQuerySchema,
} from "./rituals.dto";
import { ritualsService } from "./rituals.service";

export const ritualsRoutes = new Elysia({ name: "rituals-routes", prefix: "/rituals" })
  .use(identityMiddleware)
  // Create a new ritual (flash ritual)
  .post(
    "/create",
    async ({ body }) =>
      success(
        await ritualsService.create({
          type: body.type,
          intention: body.intention,
          creatorPubkey: body.creatorPubkey,
          scheduledAt: new Date(body.scheduledAt),
          minParticipants: body.minParticipants,
          maxParticipants: body.maxParticipants,
          epochId: body.epochId,
          metadata: body.metadata,
        })
      ),
    {
      body: CreateRitualSchema,
      detail: { tags: ["baia"], summary: "Create a ritual ceremony" },
    }
  )
  // List rituals with filters
  .get(
    "/",
    async ({ query }) =>
      success(
        await ritualsService.list({
          type: query.type,
          status: query.status,
          creatorPubkey: query.creatorPubkey,
          epochId: query.epochId,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    {
      query: ListRitualsQuerySchema,
      detail: { tags: ["baia"], summary: "List rituals with filters" },
    }
  )
  // Get upcoming rituals
  .get(
    "/upcoming",
    async ({ query }) => success(await ritualsService.getUpcoming(query.limit)),
    {
      query: UpcomingRitualsQuerySchema,
      detail: { tags: ["baia"], summary: "Get upcoming rituals" },
    }
  )
  // Get ritual by ID with participants
  .get(
    "/:id",
    async ({ params }) => {
      const ritual = await ritualsService.getWithParticipants(params.id);
      if (!ritual) {
        throw new Error(`Ritual ${params.id} not found`);
      }
      return success(ritual);
    },
    {
      params: RitualIdParamSchema,
      detail: { tags: ["baia"], summary: "Get ritual by ID" },
    }
  )
  // Join a ritual
  .post(
    "/:id/join",
    async ({ params, body }) =>
      success(
        await ritualsService.join({
          ritualId: params.id,
          pubkey: body.pubkey,
          sigilId: body.sigilId,
          intention: body.intention,
        })
      ),
    {
      params: RitualIdParamSchema,
      body: JoinRitualSchema,
      detail: { tags: ["baia"], summary: "Join a ritual" },
    }
  )
  // Start a ritual (usually called by scheduler)
  .post(
    "/:id/start",
    async ({ params }) => {
      const ritual = await ritualsService.startRitual(params.id);
      if (!ritual) {
        throw new Error(`Ritual ${params.id} not found`);
      }
      return success(ritual);
    },
    {
      params: RitualIdParamSchema,
      detail: { tags: ["baia"], summary: "Start a ritual" },
    }
  )
  // Complete a ritual and generate collective sigil
  .post(
    "/:id/complete",
    async ({ params }) => success(await ritualsService.completeRitual(params.id)),
    {
      params: RitualIdParamSchema,
      detail: { tags: ["baia"], summary: "Complete ritual and generate collective sigil" },
    }
  )
  // Process scheduled rituals (scheduler endpoint)
  .post(
    "/scheduler/process",
    async () => success(await ritualsService.processScheduledRituals()),
    {
      detail: { tags: ["baia"], summary: "Process scheduled rituals (scheduler)" },
    }
  );
