/**
 * Mission module routes.
 * Study plans (missions), mission items, and scheduled blocks.
 */
import { Elysia, t } from "elysia";
import type { MissionStatus } from "@oos/contract";
import { identityMiddleware } from "../../core/identity";
import { consumeUsage } from "../../core/usage";
import { paginate, success } from "../../core/types";
import { missionService } from "./mission.service";

export const missionRoutes = new Elysia({
  name: "mission-routes",
  prefix: "/missions",
})
  .use(identityMiddleware)

  // ─────────────────────────────────────────────────────────────
  // Missions
  // ─────────────────────────────────────────────────────────────

  // List user's missions
  .get(
    "/",
    async ({ identity, query }) => {
      const { data, total } = await missionService.listMissions({
        userId: identity.userId,
        status: query.status as MissionStatus | undefined,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        status: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["mission"],
        summary: "List missions",
        description: "Returns paginated list of user's missions (study plans)",
      },
    }
  )

  // Create a new mission
  .post(
    "/",
    async ({ identity, body }) => {
      await consumeUsage(identity, { missions: 1 });
      const mission = await missionService.createMission({
        userId: identity.userId,
        ...body,
      });
      return success(mission);
    },
    {
      body: t.Object({
        title: t.String(),
        description: t.Optional(t.String()),
        startDate: t.String(), // ISO date string
        endDate: t.Optional(t.String()),
        mode: t.Optional(t.String()),
        season: t.Optional(t.String()),
        priority: t.Optional(t.String()),
        domainIds: t.Optional(t.Array(t.String())),
        objectiveIds: t.Optional(t.Array(t.String())),
      }),
      detail: {
        tags: ["mission"],
        summary: "Create mission",
        description: "Creates a new mission (study plan) for the user",
      },
    }
  )

  // Get mission by ID
  .get(
    "/:id",
    async ({ identity, params }) => {
      const mission = await missionService.getMission(params.id, identity.userId);
      return success(mission);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["mission"],
        summary: "Get mission by ID",
        description: "Returns a single mission with items and domains",
      },
    }
  )

  // Update mission
  .patch(
    "/:id",
    async ({ identity, params, body }) => {
      const mission = await missionService.updateMission(
        params.id,
        identity.userId,
        body
      );
      return success(mission);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        title: t.Optional(t.String()),
        description: t.Optional(t.String()),
        status: t.Optional(t.String()),
        endDate: t.Optional(t.String()),
        mode: t.Optional(t.String()),
        season: t.Optional(t.String()),
        priority: t.Optional(t.String()),
      }),
      detail: {
        tags: ["mission"],
        summary: "Update mission",
        description: "Updates an existing mission",
      },
    }
  )

  // Duplicate mission
  .post(
    "/:id/duplicate",
    async ({ identity, params, body }) => {
      await consumeUsage(identity, { missions: 1 });
      const mission = await missionService.duplicateMission(
        params.id,
        identity.userId,
        body.title
      );
      return success(mission);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        title: t.Optional(t.String()),
      }),
      detail: {
        tags: ["mission"],
        summary: "Duplicate mission",
        description: "Creates a copy of an existing mission",
      },
    }
  )

  // Archive mission
  .post(
    "/:id/archive",
    async ({ identity, params }) => {
      const mission = await missionService.archiveMission(
        params.id,
        identity.userId
      );
      return success(mission);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["mission"],
        summary: "Archive mission",
        description: "Archives a mission (sets status to archived)",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Mission Items
  // ─────────────────────────────────────────────────────────────

  // List mission items for a mission
  .get(
    "/:id/items",
    async ({ identity, params, query }) => {
      const { data, total } = await missionService.listMissionItems({
        missionId: params.id,
        userId: identity.userId,
        status: query.status,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 50,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 50);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      query: t.Object({
        status: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["mission"],
        summary: "List mission items",
        description: "Returns mission items (steps) for a mission",
      },
    }
  )

  // Create mission item
  .post(
    "/:id/items",
    async ({ identity, params, body }) => {
      const item = await missionService.createMissionItem({
        missionId: params.id,
        userId: identity.userId,
        ...body,
      });
      return success(item);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        type: t.String(),
        title: t.Optional(t.String()),
        description: t.Optional(t.String()),
        orderIndex: t.Optional(t.Number()),
        phase: t.Optional(t.String()),
        estimatedMinutes: t.Optional(t.Number()),
        isRequired: t.Optional(t.Boolean()),
        topicId: t.Optional(t.String()),
        objectiveId: t.Optional(t.String()),
      }),
      detail: {
        tags: ["mission"],
        summary: "Create mission item",
        description: "Creates a new item/step in a mission",
      },
    }
  )

  // Reorder mission items
  .post(
    "/:id/items/reorder",
    async ({ identity, params, body }) => {
      const items = await missionService.reorderMissionItems(
        params.id,
        identity.userId,
        body.itemIds
      );
      return success(items);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        itemIds: t.Array(t.String()),
      }),
      detail: {
        tags: ["mission"],
        summary: "Reorder mission items",
        description: "Reorders items in a mission",
      },
    }
  );

// Separate router for mission-item operations (not nested under missions)
export const missionItemRoutes = new Elysia({
  name: "mission-item-routes",
  prefix: "/mission-items",
})
  .use(identityMiddleware)

  // Get mission item by ID
  .get(
    "/:id",
    async ({ identity, params }) => {
      const item = await missionService.getMissionItem(
        params.id,
        identity.userId
      );
      return success(item);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["mission"],
        summary: "Get mission item",
        description: "Returns a single mission item",
      },
    }
  )

  // Update mission item
  .patch(
    "/:id",
    async ({ identity, params, body }) => {
      const item = await missionService.updateMissionItem(
        params.id,
        identity.userId,
        body
      );
      return success(item);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        title: t.Optional(t.String()),
        description: t.Optional(t.String()),
        status: t.Optional(t.String()),
        orderIndex: t.Optional(t.Number()),
        phase: t.Optional(t.String()),
        estimatedMinutes: t.Optional(t.Number()),
        isRequired: t.Optional(t.Boolean()),
      }),
      detail: {
        tags: ["mission"],
        summary: "Update mission item",
        description: "Updates an existing mission item",
      },
    }
  )

  // Delete mission item
  .delete(
    "/:id",
    async ({ identity, params }) => {
      await missionService.deleteMissionItem(params.id, identity.userId);
      return { success: true };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["mission"],
        summary: "Delete mission item",
        description: "Deletes a mission item",
      },
    }
  );

// Scheduled blocks router
export const scheduleRoutes = new Elysia({
  name: "schedule-routes",
  prefix: "/schedule",
})
  .use(identityMiddleware)

  // List scheduled blocks
  .get(
    "/blocks",
    async ({ identity, query }) => {
      const { data, total } = await missionService.listScheduledBlocks({
        userId: identity.userId,
        missionId: query.missionId,
        from: query.from,
        to: query.to,
        status: query.status,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 50,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 50);
    },
    {
      query: t.Object({
        missionId: t.Optional(t.String()),
        from: t.Optional(t.String()), // ISO date string
        to: t.Optional(t.String()),
        status: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["mission"],
        summary: "List scheduled blocks",
        description: "Returns scheduled study blocks for the user",
      },
    }
  )

  // Create scheduled block
  .post(
    "/blocks",
    async ({ identity, body }) => {
      const block = await missionService.createScheduledBlock({
        userId: identity.userId,
        ...body,
      });
      return success(block);
    },
    {
      body: t.Object({
        missionId: t.Optional(t.String()),
        missionItemId: t.Optional(t.String()),
        title: t.String(),
        description: t.Optional(t.String()),
        startTime: t.String(), // ISO datetime string
        endTime: t.String(),
        location: t.Optional(t.String()),
        flexibility: t.Optional(t.String()),
      }),
      detail: {
        tags: ["mission"],
        summary: "Create scheduled block",
        description: "Creates a new scheduled study block",
      },
    }
  )

  // Get upcoming blocks
  .get(
    "/upcoming",
    async ({ identity, query }) => {
      const blocks = await missionService.getUpcomingBlocks(
        identity.userId,
        query.limit
      );
      return success(blocks);
    },
    {
      query: t.Object({
        limit: t.Optional(t.Number({ minimum: 1, maximum: 20 })),
      }),
      detail: {
        tags: ["mission"],
        summary: "Get upcoming blocks",
        description: "Returns upcoming scheduled blocks",
      },
    }
  )

  // Get scheduled block by ID
  .get(
    "/blocks/:id",
    async ({ identity, params }) => {
      const block = await missionService.getScheduledBlock(
        params.id,
        identity.userId
      );
      return success(block);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["mission"],
        summary: "Get scheduled block",
        description: "Returns a single scheduled block",
      },
    }
  )

  // Update scheduled block
  .patch(
    "/blocks/:id",
    async ({ identity, params, body }) => {
      const block = await missionService.updateScheduledBlock(
        params.id,
        identity.userId,
        body
      );
      return success(block);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        title: t.Optional(t.String()),
        description: t.Optional(t.String()),
        startTime: t.Optional(t.String()),
        endTime: t.Optional(t.String()),
        status: t.Optional(t.String()),
        location: t.Optional(t.String()),
        flexibility: t.Optional(t.String()),
      }),
      detail: {
        tags: ["mission"],
        summary: "Update scheduled block",
        description: "Updates an existing scheduled block",
      },
    }
  )

  // Delete scheduled block
  .delete(
    "/blocks/:id",
    async ({ identity, params }) => {
      await missionService.deleteScheduledBlock(params.id, identity.userId);
      return { success: true };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["mission"],
        summary: "Delete scheduled block",
        description: "Deletes a scheduled block",
      },
    }
  );
