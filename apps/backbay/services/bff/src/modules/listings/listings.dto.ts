import { t } from "elysia";

export const ListingIdParamSchema = t.Object({ id: t.String() });

export const ListingTypeSchema = t.Union([
  t.Literal("asset"),
  t.Literal("blueprint"),
  t.Literal("service"),
  t.Literal("bundle"),
]);

export const LicenseTypeSchema = t.Union([
  t.Literal("personal"),
  t.Literal("commercial"),
  t.Literal("commercial_resale"),
  t.Literal("exclusive"),
  t.Literal("custom"),
]);

export const ListingStatusSchema = t.Union([
  t.Literal("draft"),
  t.Literal("pending_review"),
  t.Literal("active"),
  t.Literal("sold"),
  t.Literal("delisted"),
]);

export const VerificationTierSchema = t.Union([
  t.Literal("L0"),
  t.Literal("L1"),
  t.Literal("L2"),
  t.Literal("L3"),
]);

export const SafetyCheckSchema = t.Object({
  check: t.Union([
    t.Literal("malware"),
    t.Literal("plagiarism"),
    t.Literal("copyright"),
    t.Literal("secrets"),
  ]),
  status: t.Union([t.Literal("passed"), t.Literal("warning"), t.Literal("failed")]),
  details: t.Optional(t.String()),
});

export const CreatorSplitSchema = t.Object({
  user_id: t.String(),
  bps: t.Integer({ minimum: 0, maximum: 10000 }),
});

export const ListListingsQuerySchema = t.Object({
  seller_id: t.Optional(t.String()),
  listing_type: t.Optional(ListingTypeSchema),
  status: t.Optional(ListingStatusSchema),
  query: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const CreateListingSchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 255 }),
  description: t.String({ minLength: 1 }),
  preview_uris: t.Optional(t.Array(t.String())),
  listing_type: ListingTypeSchema,
  artifact_ids: t.Array(t.String(), { minItems: 1 }),
  license_type: LicenseTypeSchema,
  license_terms: t.Optional(t.Any()),
  price_amount: t.Integer({ minimum: 0 }),
  price_currency: t.String(),

  // Royalties
  creator_splits: t.Optional(t.Array(CreatorSplitSchema)),
  agent_provider_bps: t.Optional(t.Integer({ minimum: 0, maximum: 10000 })),
  resale_royalty_bps: t.Optional(t.Integer({ minimum: 0, maximum: 2500 })),

  // Provenance
  provenance_summary: t.Optional(t.String()),
  verification_tier: t.Optional(VerificationTierSchema),

  // Trust card
  created_by: t.Optional(t.Union([t.Literal("human"), t.Literal("ai_assisted"), t.Literal("ai_generated")])),
  models_used: t.Optional(t.Array(t.String())),
  reproducibility: t.Optional(t.Union([t.Literal("exact"), t.Literal("partial"), t.Literal("none")])),
});

export const UpdateListingSchema = t.Partial(
  t.Object({
    title: t.String({ minLength: 1, maxLength: 255 }),
    description: t.String({ minLength: 1 }),
    preview_uris: t.Array(t.String()),
    price_amount: t.Integer({ minimum: 0 }),
    price_currency: t.String(),
    status: ListingStatusSchema,
  })
);

export const MintListingSchema = t.Object({
  storage_backend: t.Optional(t.Union([t.Literal("backbay"), t.Literal("ipfs")])),
  verification_tier: t.Optional(VerificationTierSchema),
});

export const PurchaseListingSchema = t.Object({
  payment_method: t.Union([t.Literal("crypto"), t.Literal("fiat")]),
  payment_reference: t.Optional(t.String()),
});
