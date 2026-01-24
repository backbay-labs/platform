/**
 * Interpretation Routes - API endpoints for AI-powered sigil readings.
 */
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  SigilIdParamSchema,
  InterpretRequestSchema,
  BatchInterpretSchema,
} from "./interpretation.dto";
import { interpretationService } from "./interpretation.service";

export const interpretationRoutes = new Elysia({
  name: "interpretation-routes",
  prefix: "/sigils",
})
  .use(identityMiddleware)
  // Get or generate sigil interpretation
  .post(
    "/:id/interpret",
    async ({ params, body }) =>
      success(await interpretationService.interpret(params.id, body.forceRefresh)),
    {
      params: SigilIdParamSchema,
      body: InterpretRequestSchema,
      detail: { tags: ["baia"], summary: "Generate sigil interpretation (reading)" },
    }
  )
  // Extract themes from sigil
  .get(
    "/:id/themes",
    async ({ params }) => success(await interpretationService.extractThemes(params.id)),
    {
      params: SigilIdParamSchema,
      detail: { tags: ["baia"], summary: "Extract themes from sigil" },
    }
  )
  // Batch interpretation for multiple sigils
  .post(
    "/batch-interpret",
    async ({ body }) => {
      const results = await interpretationService.batchInterpret(body.sigilIds);
      return success(Object.fromEntries(results));
    },
    {
      body: BatchInterpretSchema,
      detail: { tags: ["baia"], summary: "Batch interpret multiple sigils" },
    }
  );
