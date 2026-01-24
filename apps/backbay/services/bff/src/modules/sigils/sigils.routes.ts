/**
 * BAIA Sigil Routes - API endpoints for the Living Sigil Network.
 */
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  SigilIdParamSchema,
  PublishSigilSchema,
  SearchSigilsQuerySchema,
  RecordViewSchema,
  RecordShareSchema,
  ForkSigilSchema,
  LineageQuerySchema,
} from "./sigils.dto";
import { sigilsService } from "./sigils.service";

export const sigilsRoutes = new Elysia({ name: "sigils-routes", prefix: "/sigils" })
  .use(identityMiddleware)
  // Publish a new sigil to the registry
  .post(
    "/publish",
    async ({ body }) => success(await sigilsService.publish(body)),
    {
      body: PublishSigilSchema,
      detail: { tags: ["baia"], summary: "Publish sigil to registry" },
    }
  )
  // Search sigils with filters
  .get(
    "/search",
    async ({ query }) =>
      success(
        await sigilsService.search(
          {
            creatorPubkey: query.creatorPubkey,
            epochId: query.epochId,
            rarity: query.rarity,
            style: query.style,
            parentId: query.parentId,
            minComplexity: query.minComplexity,
            maxComplexity: query.maxComplexity,
            query: query.query,
          },
          query.limit ?? 20,
          query.offset ?? 0
        )
      ),
    {
      query: SearchSigilsQuerySchema,
      detail: { tags: ["baia"], summary: "Search sigils with filters" },
    }
  )
  // Get sigil by ID
  .get(
    "/:id",
    async ({ params }) => {
      const sigil = await sigilsService.getById(params.id);
      if (!sigil) {
        throw new Error(`Sigil ${params.id} not found`);
      }
      return success(sigil);
    },
    {
      params: SigilIdParamSchema,
      detail: { tags: ["baia"], summary: "Get sigil by ID" },
    }
  )
  // Get sigil with lineage tree
  .get(
    "/:id/lineage",
    async ({ params, query }) => {
      const sigil = await sigilsService.getWithLineage(params.id, query.depth ?? 3);
      if (!sigil) {
        throw new Error(`Sigil ${params.id} not found`);
      }
      return success(sigil);
    },
    {
      params: SigilIdParamSchema,
      query: LineageQuerySchema,
      detail: { tags: ["baia"], summary: "Get sigil with lineage tree" },
    }
  )
  // Get sigil children (forks)
  .get(
    "/:id/children",
    async ({ params }) => success(await sigilsService.getChildren(params.id)),
    {
      params: SigilIdParamSchema,
      detail: { tags: ["baia"], summary: "Get sigil forks (children)" },
    }
  )
  // Record a view (with debouncing)
  .post(
    "/:id/view",
    async ({ params, body }) => {
      const recorded = await sigilsService.recordView({
        sigilId: params.id,
        viewerId: body.viewerId,
        ipHash: body.ipHash,
      });
      return success({ recorded });
    },
    {
      params: SigilIdParamSchema,
      body: RecordViewSchema,
      detail: { tags: ["baia"], summary: "Record sigil view" },
    }
  )
  // Record a share
  .post(
    "/:id/share",
    async ({ params, body }) => {
      const recorded = await sigilsService.recordShare({
        sigilId: params.id,
        sharerId: body.sharerId,
        format: body.format,
        platform: body.platform,
      });
      return success({ recorded });
    },
    {
      params: SigilIdParamSchema,
      body: RecordShareSchema,
      detail: { tags: ["baia"], summary: "Record sigil share" },
    }
  )
  // Get exposure metrics (views, shares, reach)
  .get(
    "/:id/exposure",
    async ({ params }) => {
      const metrics = await sigilsService.getExposureMetrics(params.id);
      if (!metrics) {
        throw new Error(`Sigil ${params.id} not found`);
      }
      return success(metrics);
    },
    {
      params: SigilIdParamSchema,
      detail: { tags: ["baia"], summary: "Get sigil exposure metrics" },
    }
  )
  // Fork a sigil (create a remix with lineage)
  .post(
    "/:id/fork",
    async ({ params, body }) =>
      success(
        await sigilsService.fork(
          params.id,
          body.newIntention,
          body.creatorPubkey,
          body.signature
        )
      ),
    {
      params: SigilIdParamSchema,
      body: ForkSigilSchema,
      detail: { tags: ["baia"], summary: "Fork sigil with new intention" },
    }
  );
