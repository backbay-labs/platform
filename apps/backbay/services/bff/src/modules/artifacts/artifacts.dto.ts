import { t } from "elysia";

export const ArtifactIdParamSchema = t.Object({ id: t.String() });
export const ProjectIdParamSchema = t.Object({ id: t.String() });
export const ProjectArtifactIdParamSchema = t.Object({
  projectId: t.String(),
  id: t.String(),
});

export const ArtifactTypeSchema = t.Union([
  // BAIA
  t.Literal("image"),
  t.Literal("texture"),
  t.Literal("sprite_sheet"),
  // MUSICAE
  t.Literal("audio"),
  t.Literal("stem"),
  t.Literal("loop"),
  t.Literal("track"),
  // CANON
  t.Literal("document"),
  t.Literal("script"),
  t.Literal("outline"),
  // FORGE
  t.Literal("component"),
  t.Literal("module"),
  t.Literal("design_token"),
]);

export const CreatorTypeSchema = t.Union([t.Literal("human"), t.Literal("agent")]);

export const ListArtifactsQuerySchema = t.Object({
  type: t.Optional(ArtifactTypeSchema),
  mintable: t.Optional(t.Boolean()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const CreateArtifactSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 255 }),
  type: ArtifactTypeSchema,
  mime_type: t.String(),
  storage_uri: t.String(),
  size_bytes: t.Integer({ minimum: 0 }),
  sha256: t.String(),
  creator_type: t.Optional(CreatorTypeSchema),
  creator_id: t.Optional(t.String()),
  creator_name: t.Optional(t.String()),
  run_id: t.Optional(t.String()),
  parent_id: t.Optional(t.String()),
  mintable: t.Optional(t.Boolean()),
  metadata: t.Optional(t.Any()),
});

export const UpdateArtifactSchema = t.Partial(
  t.Object({
    name: t.String({ minLength: 1, maxLength: 255 }),
    mintable: t.Boolean(),
    metadata: t.Any(),
  })
);

export const ArtifactProvenanceSchema = t.Object({
  artifact_id: t.String(),
  created_by: t.Object({
    type: CreatorTypeSchema,
    id: t.String(),
    name: t.String(),
  }),
  run_id: t.Optional(t.String()),
  lineage: t.Array(
    t.Object({
      run_id: t.String(),
      receipt_hash: t.String(),
      toolchain: t.String(),
      timestamp: t.String(),
      action: t.Union([
        t.Literal("create"),
        t.Literal("refine"),
        t.Literal("transform"),
        t.Literal("combine"),
      ]),
      input_artifact_ids: t.Array(t.String()),
      agent: t.Object({
        id: t.String(),
        name: t.String(),
        provider: t.String(),
      }),
    })
  ),
  attestations: t.Array(
    t.Object({
      type: t.String(),
      uid: t.String(),
      timestamp: t.String(),
    })
  ),
});
