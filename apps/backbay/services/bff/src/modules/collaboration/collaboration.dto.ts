import { t } from "elysia";

export const ProjectIdParamSchema = t.Object({ id: t.String() });
export const CommentIdParamSchema = t.Object({ id: t.String() });

export const ListCommentsQuerySchema = t.Object({
  document_id: t.Optional(t.String()),
  resolved: t.Optional(t.Boolean()),
});

export const CommentAnchorSchema = t.Object({
  start: t.Number(),
  end: t.Number(),
  text: t.Optional(t.String()),
});

export const CreateCommentSchema = t.Object({
  body: t.String({ minLength: 1, maxLength: 4000 }),
  document_id: t.Optional(t.String()),
  anchor: t.Optional(CommentAnchorSchema),
});

export const ReplyCommentSchema = t.Object({
  body: t.String({ minLength: 1, maxLength: 4000 }),
});

export const ResolveCommentSchema = t.Object({
  resolved: t.Boolean(),
});

export const PresenceUpdateSchema = t.Object({
  status: t.Union([t.Literal("online"), t.Literal("offline")]),
  display_name: t.Optional(t.String()),
});
