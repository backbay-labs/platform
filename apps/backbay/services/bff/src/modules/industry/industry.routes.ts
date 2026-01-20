import { Elysia, t } from "elysia";
import {
  IndustrySchema,
  IndustryIdParamSchema,
  CreateIndustrySchema,
  UpdateIndustrySchema,
  IndustryActionSchema,
  IndustryListResponseSchema,
  IndustryLogsSchema,
  IndustryTemplateSchema,
} from "./industry.dto";
import { industryStore } from "./industry.store";

// -----------------------------------------------------------------------------
// Industry Routes
// -----------------------------------------------------------------------------

export const industryRoutes = new Elysia({ prefix: "/industry" })
  // -------------------------------------------------------------------------
  // Templates
  // -------------------------------------------------------------------------
  .get(
    "/templates",
    () => {
      return {
        templates: industryStore.listTemplates(),
      };
    },
    {
      detail: {
        summary: "List industry templates",
        tags: ["Industry"],
      },
      response: {
        200: t.Object({
          templates: t.Array(IndustryTemplateSchema),
        }),
      },
    }
  )
  .get(
    "/templates/:id",
    ({ params }) => {
      const template = industryStore.getTemplate(params.id);
      if (!template) {
        throw new Error("Template not found");
      }
      return template;
    },
    {
      detail: {
        summary: "Get industry template by ID",
        tags: ["Industry"],
      },
      params: IndustryIdParamSchema,
      response: {
        200: IndustryTemplateSchema,
      },
    }
  )

  // -------------------------------------------------------------------------
  // CRUD Operations
  // -------------------------------------------------------------------------
  .get(
    "/",
    ({ query }) => {
      const industries = industryStore.list();
      // Optional type filter
      const filtered = query.type
        ? industries.filter((i) => i.type === query.type)
        : industries;
      // Optional status filter
      const statusFiltered = query.status
        ? filtered.filter((i) => i.status === query.status)
        : filtered;

      return {
        industries: statusFiltered,
        total: statusFiltered.length,
      };
    },
    {
      detail: {
        summary: "List all industries",
        tags: ["Industry"],
      },
      query: t.Object({
        type: t.Optional(t.String()),
        status: t.Optional(t.String()),
      }),
      response: {
        200: IndustryListResponseSchema,
      },
    }
  )
  .get(
    "/:id",
    ({ params }) => {
      const industry = industryStore.get(params.id);
      if (!industry) {
        throw new Error("Industry not found");
      }
      return industry;
    },
    {
      detail: {
        summary: "Get industry by ID",
        tags: ["Industry"],
      },
      params: IndustryIdParamSchema,
      response: {
        200: IndustrySchema,
      },
    }
  )
  .post(
    "/",
    ({ body }) => {
      const industry = industryStore.create(body);
      return industry;
    },
    {
      detail: {
        summary: "Create a new industry",
        tags: ["Industry"],
      },
      body: CreateIndustrySchema,
      response: {
        200: IndustrySchema,
      },
    }
  )
  .patch(
    "/:id",
    ({ params, body }) => {
      const industry = industryStore.update(params.id, body);
      if (!industry) {
        throw new Error("Industry not found");
      }
      return industry;
    },
    {
      detail: {
        summary: "Update an industry",
        tags: ["Industry"],
      },
      params: IndustryIdParamSchema,
      body: UpdateIndustrySchema,
      response: {
        200: IndustrySchema,
      },
    }
  )
  .delete(
    "/:id",
    ({ params }) => {
      const deleted = industryStore.delete(params.id);
      if (!deleted) {
        throw new Error("Industry not found");
      }
      return { success: true };
    },
    {
      detail: {
        summary: "Delete an industry",
        tags: ["Industry"],
      },
      params: IndustryIdParamSchema,
      response: {
        200: t.Object({ success: t.Boolean() }),
      },
    }
  )

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------
  .post(
    "/:id/action",
    ({ params, body }) => {
      const industry = industryStore.executeAction(params.id, body.action);
      if (!industry) {
        throw new Error("Industry not found");
      }
      return industry;
    },
    {
      detail: {
        summary: "Execute action on industry (start/stop/restart/deploy)",
        tags: ["Industry"],
      },
      params: IndustryIdParamSchema,
      body: IndustryActionSchema,
      response: {
        200: IndustrySchema,
      },
    }
  )

  // -------------------------------------------------------------------------
  // Logs
  // -------------------------------------------------------------------------
  .get(
    "/:id/logs",
    ({ params, query }) => {
      const logs = industryStore.getLogs(params.id, query.limit);
      if (!logs) {
        throw new Error("Industry not found");
      }
      return logs;
    },
    {
      detail: {
        summary: "Get industry logs",
        tags: ["Industry"],
      },
      params: IndustryIdParamSchema,
      query: t.Object({
        limit: t.Optional(t.Number({ minimum: 1, maximum: 1000, default: 100 })),
      }),
      response: {
        200: IndustryLogsSchema,
      },
    }
  );
