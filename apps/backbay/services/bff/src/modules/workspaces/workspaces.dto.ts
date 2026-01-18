import { t } from "elysia";

export const WorkspaceIdParamSchema = t.Object({ id: t.String() });

export const CollaboratorRoleSchema = t.Union([
  t.Literal("owner"),
  t.Literal("editor"),
  t.Literal("reviewer"),
  t.Literal("viewer"),
]);

export const CollaboratorSchema = t.Object({
  user_id: t.String(),
  role: CollaboratorRoleSchema,
  royalty_split_bps: t.Optional(t.Integer({ minimum: 0, maximum: 10000 })),
});

export const ListWorkspacesQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const CreateWorkspaceSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 255 }),
  spend_cap_usd: t.Optional(t.Number({ minimum: 0 })),
  collaborators: t.Optional(t.Array(CollaboratorSchema)),
});

export const UpdateWorkspaceSchema = t.Partial(
  t.Object({
    name: t.String({ minLength: 1, maxLength: 255 }),
    spend_cap_usd: t.Nullable(t.Number({ minimum: 0 })),
  })
);

export const AddCollaboratorSchema = t.Object({
  user_id: t.String(),
  role: CollaboratorRoleSchema,
  royalty_split_bps: t.Optional(t.Integer({ minimum: 0, maximum: 10000 })),
});

export const UpdateCollaboratorSchema = t.Partial(
  t.Object({
    role: CollaboratorRoleSchema,
    royalty_split_bps: t.Integer({ minimum: 0, maximum: 10000 }),
  })
);

export const CollaboratorIdParamSchema = t.Object({
  id: t.String(),
  userId: t.String(),
});
