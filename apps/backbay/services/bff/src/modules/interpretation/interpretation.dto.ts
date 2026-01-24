/**
 * Interpretation Service DTO schemas.
 */
import { t } from "elysia";

export const SigilIdParamSchema = t.Object({
  id: t.String(),
});

export const InterpretRequestSchema = t.Object({
  forceRefresh: t.Optional(t.Boolean()),
});

export const BatchInterpretSchema = t.Object({
  sigilIds: t.Array(t.String(), { minItems: 1, maxItems: 10 }),
});
