import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  CreateListingSchema,
  ListingIdParamSchema,
  ListListingsQuerySchema,
  MintListingSchema,
  PurchaseListingSchema,
  UpdateListingSchema,
} from "./listings.dto";
import { listingsService } from "./listings.service";

export const listingsRoutes = new Elysia({ name: "listings-routes", prefix: "/listings" })
  .use(identityMiddleware)
  .get(
    "/",
    async ({ query }) =>
      success(
        await listingsService.listListings({
          seller_id: query.seller_id,
          listing_type: query.listing_type,
          status: query.status,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    { query: ListListingsQuerySchema, detail: { tags: ["listings"], summary: "List marketplace listings" } }
  )
  .post(
    "/",
    async ({ body, identity }) =>
      success(
        await listingsService.createListing({
          user_id: identity?.userId ?? "user-demo",
          title: body.title,
          description: body.description,
          preview_uris: body.preview_uris,
          listing_type: body.listing_type,
          artifact_ids: body.artifact_ids,
          license_type: body.license_type,
          license_terms: body.license_terms,
          price_amount: body.price_amount,
          price_currency: body.price_currency,
          creator_splits: body.creator_splits,
          agent_provider_bps: body.agent_provider_bps,
          resale_royalty_bps: body.resale_royalty_bps,
          provenance_summary: body.provenance_summary,
          verification_tier: body.verification_tier,
          created_by: body.created_by,
          models_used: body.models_used,
          reproducibility: body.reproducibility,
        })
      ),
    { body: CreateListingSchema, detail: { tags: ["listings"], summary: "Create listing" } }
  )
  .get(
    "/:id",
    async ({ params }) => success(await listingsService.getListing(params.id)),
    { params: ListingIdParamSchema, detail: { tags: ["listings"], summary: "Get listing" } }
  )
  .patch(
    "/:id",
    async ({ params, body, identity }) =>
      success(
        await listingsService.updateListing(params.id, identity?.userId ?? "user-demo", {
          title: body.title,
          description: body.description,
          preview_uris: body.preview_uris,
          price_amount: body.price_amount,
          price_currency: body.price_currency,
          status: body.status,
        })
      ),
    {
      params: ListingIdParamSchema,
      body: UpdateListingSchema,
      detail: { tags: ["listings"], summary: "Update listing" },
    }
  )
  .post(
    "/:id/mint",
    async ({ params, body, identity }) =>
      success(
        await listingsService.mintListing(params.id, identity?.userId ?? "user-demo", {
          storage_backend: body.storage_backend,
          verification_tier: body.verification_tier,
        })
      ),
    {
      params: ListingIdParamSchema,
      body: MintListingSchema,
      detail: { tags: ["listings"], summary: "Mint listing (publish to marketplace)" },
    }
  )
  .post(
    "/:id/purchase",
    async ({ params, body, identity }) =>
      success(
        await listingsService.purchaseListing(params.id, identity?.userId ?? "user-demo", {
          payment_method: body.payment_method,
          payment_reference: body.payment_reference,
        })
      ),
    {
      params: ListingIdParamSchema,
      body: PurchaseListingSchema,
      detail: { tags: ["listings"], summary: "Purchase listing" },
    }
  )
  .post(
    "/:id/delist",
    async ({ params, identity }) =>
      success(await listingsService.delistListing(params.id, identity?.userId ?? "user-demo")),
    { params: ListingIdParamSchema, detail: { tags: ["listings"], summary: "Delist listing" } }
  );
