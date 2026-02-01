/**
 * Synchronicity Engine Routes - API endpoints for coincidence detection.
 */
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  EventIdParamSchema,
  PubkeyParamSchema,
  DetectSynchronicitiesQuerySchema,
  ListEventsQuerySchema,
  NotificationsQuerySchema,
} from "./synchronicity.dto";
import { synchronicityService } from "./synchronicity.service";

export const synchronicityRoutes = new Elysia({
  name: "synchronicity-routes",
  prefix: "/synchronicity",
})
  .use(identityMiddleware)
  // Trigger synchronicity detection (usually called by scheduler)
  .post(
    "/detect",
    async ({ query }) => {
      const result = await synchronicityService.runFullDetection({
        sameElement: {
          enabled: true,
          windowMs: query.windowMs ?? 5 * 60 * 1000,
          minMatches: 2,
        },
        sameRarity: {
          enabled: true,
          windowMs: query.windowMs ?? 15 * 60 * 1000,
          minMatches: 3,
          targetRarities: ["rare", "legendary", "mythic"],
        },
        semanticMatch: {
          enabled: true,
          windowMs: query.windowMs ?? 60 * 60 * 1000,
          minSimilarity: query.minStrength ?? 0.6,
        },
        forkConvergence: {
          enabled: true,
          maxDepth: 5,
        },
      });
      return success(result);
    },
    {
      query: DetectSynchronicitiesQuerySchema,
      detail: { tags: ["baia"], summary: "Run synchronicity detection" },
    }
  )
  // List synchronicity events with filters
  .get(
    "/events",
    async ({ query }) =>
      success(
        await synchronicityService.list({
          type: query.type,
          creatorPubkey: query.creatorPubkey,
          sigilId: query.sigilId,
          notified: query.notified,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    {
      query: ListEventsQuerySchema,
      detail: { tags: ["baia"], summary: "List synchronicity events" },
    }
  )
  // Get a specific synchronicity event
  .get(
    "/events/:id",
    async ({ params }) => {
      const event = await synchronicityService.getById(params.id);
      if (!event) {
        throw new Error(`Synchronicity event ${params.id} not found`);
      }
      return success(event);
    },
    {
      params: EventIdParamSchema,
      detail: { tags: ["baia"], summary: "Get synchronicity event by ID" },
    }
  )
  // Mark an event as notified
  .post(
    "/events/:id/notified",
    async ({ params }) => {
      const event = await synchronicityService.markNotified(params.id);
      if (!event) {
        throw new Error(`Synchronicity event ${params.id} not found`);
      }
      return success(event);
    },
    {
      params: EventIdParamSchema,
      detail: { tags: ["baia"], summary: "Mark synchronicity event as notified" },
    }
  )
  // Get pending notifications for a creator
  .get(
    "/notifications/:pubkey",
    async ({ params, query }) =>
      success(
        await synchronicityService.getNotificationsForCreator(params.pubkey, query.limit)
      ),
    {
      params: PubkeyParamSchema,
      query: NotificationsQuerySchema,
      detail: { tags: ["baia"], summary: "Get pending synchronicity notifications" },
    }
  );
