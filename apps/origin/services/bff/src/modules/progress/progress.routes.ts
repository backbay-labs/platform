/**
 * Progress module routes.
 * Progress metrics, streaks, and milestones.
 */
import { Elysia, t } from "elysia";
import { requireAuth } from "../../core/auth";
import { success } from "../../core/types";
import { progressService } from "./progress.service";

export const progressRoutes = new Elysia({
  name: "progress-routes",
  prefix: "/progress",
})
  .use(requireAuth)

  // ─────────────────────────────────────────────────────────────
  // Overview
  // ─────────────────────────────────────────────────────────────

  // Get progress overview
  .get(
    "/overview",
    async ({ user }) => {
      const overview = await progressService.getOverview(user.id);
      return success(overview);
    },
    {
      detail: {
        tags: ["progress"],
        summary: "Get progress overview",
        description: "Returns overall progress metrics for the user",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Domain Progress
  // ─────────────────────────────────────────────────────────────

  // Get domain-level progress
  .get(
    "/domains",
    async ({ user }) => {
      const domains = await progressService.getDomainProgress(user.id);
      return success(domains);
    },
    {
      detail: {
        tags: ["progress"],
        summary: "Get domain progress",
        description: "Returns progress metrics per study domain",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Objective Progress
  // ─────────────────────────────────────────────────────────────

  // Get objective-level progress
  .get(
    "/objectives",
    async ({ user, query }) => {
      const objectives = await progressService.getObjectiveProgress({
        userId: user.id,
        domainId: query.domainId,
      });
      return success(objectives);
    },
    {
      query: t.Object({
        domainId: t.Optional(t.String()),
      }),
      detail: {
        tags: ["progress"],
        summary: "Get objective progress",
        description: "Returns progress metrics per learning objective",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Streaks
  // ─────────────────────────────────────────────────────────────

  // Get streaks
  .get(
    "/streaks",
    async ({ user }) => {
      const streaks = await progressService.getStreaks(user.id);
      return success(streaks);
    },
    {
      detail: {
        tags: ["progress"],
        summary: "Get streaks",
        description: "Returns user's study streaks",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Milestones
  // ─────────────────────────────────────────────────────────────

  // Get milestones
  .get(
    "/milestones",
    async ({ user }) => {
      const milestones = await progressService.getMilestones(user.id);
      return success(milestones);
    },
    {
      detail: {
        tags: ["progress"],
        summary: "Get milestones",
        description: "Returns user's achieved and available milestones",
      },
    }
  )

  // Check and award milestones
  .post(
    "/milestones/check",
    async ({ user }) => {
      const awarded = await progressService.checkAndAwardMilestones(user.id);
      return success({
        awarded,
        message:
          awarded.length > 0
            ? `Congratulations! You earned ${awarded.length} new milestone(s)!`
            : "No new milestones earned.",
      });
    },
    {
      detail: {
        tags: ["progress"],
        summary: "Check milestones",
        description: "Checks and awards any earned milestones",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Activity Summary
  // ─────────────────────────────────────────────────────────────

  // Get activity summary
  .get(
    "/activity",
    async ({ user, query }) => {
      const summary = await progressService.getActivitySummary({
        userId: user.id,
        from: query.from,
        to: query.to,
      });
      return success(summary);
    },
    {
      query: t.Object({
        from: t.Optional(t.String()), // ISO date string
        to: t.Optional(t.String()),
      }),
      detail: {
        tags: ["progress"],
        summary: "Get activity summary",
        description:
          "Returns activity summary for a date range (default: last 30 days)",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Progress History
  // ─────────────────────────────────────────────────────────────

  // Get progress history
  .get(
    "/history",
    async ({ user, query }) => {
      const history = await progressService.getProgressHistory({
        userId: user.id,
        metric: query.metric,
        domainId: query.domainId,
        objectiveId: query.objectiveId,
        from: query.from,
        to: query.to,
      });
      return success(history);
    },
    {
      query: t.Object({
        metric: t.String(),
        domainId: t.Optional(t.String()),
        objectiveId: t.Optional(t.String()),
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
      }),
      detail: {
        tags: ["progress"],
        summary: "Get progress history",
        description:
          "Returns historical progress entries for a specific metric",
      },
    }
  );
