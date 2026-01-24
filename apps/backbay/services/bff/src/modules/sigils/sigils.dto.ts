/**
 * BAIA Sigil DTO schemas for request validation.
 */
import { t } from "elysia";

export const SigilStyleSchema = t.Union([
  t.Literal("gothic"),
  t.Literal("circuit"),
  t.Literal("runic"),
  t.Literal("organic"),
]);

export const SigilRaritySchema = t.Union([
  t.Literal("common"),
  t.Literal("uncommon"),
  t.Literal("rare"),
  t.Literal("legendary"),
  t.Literal("mythic"),
]);

export const ShareFormatSchema = t.Union([
  t.Literal("link"),
  t.Literal("embed"),
  t.Literal("video"),
  t.Literal("card"),
]);

export const SigilTraitsSchema = t.Object({
  symmetry: t.Union([
    t.Literal("none"),
    t.Literal("bilateral"),
    t.Literal("radial4"),
    t.Literal("radial6"),
    t.Literal("radial8"),
    t.Literal("perfect"),
  ]),
  glyphCount: t.Number(),
  nodeCount: t.Number(),
  hasInnerCircle: t.Boolean(),
  hasOuterRing: t.Boolean(),
  hasRunicMarks: t.Boolean(),
  concentricRings: t.Number(),
  specialElements: t.Array(t.String()),
});

export const SigilIdParamSchema = t.Object({
  id: t.String(),
});

export const PublishSigilSchema = t.Object({
  id: t.String({ minLength: 1 }),
  seed: t.String({ minLength: 1 }),
  intention: t.String({ minLength: 1, maxLength: 500 }),
  style: SigilStyleSchema,
  complexity: t.Number({ minimum: 1, maximum: 100 }),
  rarity: SigilRaritySchema,
  creatorPubkey: t.String({ minLength: 1 }),
  signature: t.String({ minLength: 1 }),
  contentHash: t.String({ minLength: 1 }),
  epochId: t.String({ minLength: 1 }),
  epochStateHash: t.Optional(t.Union([t.String(), t.Null()])),
  svgData: t.Optional(t.Union([t.String(), t.Null()])),
  traits: t.Optional(t.Union([SigilTraitsSchema, t.Null()])),
  parentId: t.Optional(t.Union([t.String(), t.Null()])),
});

export const SearchSigilsQuerySchema = t.Object({
  creatorPubkey: t.Optional(t.String()),
  epochId: t.Optional(t.String()),
  rarity: t.Optional(SigilRaritySchema),
  style: t.Optional(SigilStyleSchema),
  parentId: t.Optional(t.Union([t.String(), t.Null()])),
  minComplexity: t.Optional(t.Numeric({ minimum: 1 })),
  maxComplexity: t.Optional(t.Numeric({ maximum: 100 })),
  query: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const RecordViewSchema = t.Object({
  viewerId: t.Optional(t.Union([t.String(), t.Null()])),
  ipHash: t.Optional(t.Union([t.String(), t.Null()])),
});

export const RecordShareSchema = t.Object({
  sharerId: t.Optional(t.Union([t.String(), t.Null()])),
  format: ShareFormatSchema,
  platform: t.Optional(t.Union([t.String(), t.Null()])),
});

export const ForkSigilSchema = t.Object({
  newIntention: t.String({ minLength: 1, maxLength: 500 }),
  creatorPubkey: t.String({ minLength: 1 }),
  signature: t.String({ minLength: 1 }),
});

export const LineageQuerySchema = t.Object({
  depth: t.Optional(t.Numeric({ minimum: 1, maximum: 10 })),
});
