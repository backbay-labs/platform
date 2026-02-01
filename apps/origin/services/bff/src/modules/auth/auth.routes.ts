/**
 * Auth module routes.
 * Authentication and authorization endpoints.
 */
import type { ClaimGuestResponse } from "@oos/contract";
import { Elysia } from "elysia";
import { authMiddleware } from "../../core/auth";
import { db } from "../../core/db";
import { UnauthorizedError } from "../../core/errors";
import {
  clearGuestCookie,
  getGuestIdFromHeaders,
} from "../../core/identity";
import { logger } from "../../core/logger";
import { success } from "../../core/types";

async function migrateGuestData(realUserId: string, guestUserId: string) {
  return db.$transaction(async (tx) => {
    const guest = await tx.user.findUnique({ where: { id: guestUserId } });
    if (!guest) {
      return false;
    }

    await tx.studyPlan.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.practiceSession.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.scheduledBlock.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.event.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.progressEntry.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.streak.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.userMilestone.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.tutorConversation.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.lLMCall.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });
    await tx.aIRecommendation.updateMany({
      where: { userId: guestUserId },
      data: { userId: realUserId },
    });

    const guestUsage = await tx.usageCounter.findUnique({
      where: { userId: guestUserId },
    });
    if (guestUsage) {
      await tx.usageCounter.upsert({
        where: { userId: realUserId },
        create: {
          userId: realUserId,
          missionsCreatedCount: guestUsage.missionsCreatedCount,
          practiceQuestionsCount: guestUsage.practiceQuestionsCount,
          agentMessagesCount: guestUsage.agentMessagesCount,
          llmCallsCount: guestUsage.llmCallsCount,
        },
        update: {
          missionsCreatedCount: {
            increment: guestUsage.missionsCreatedCount,
          },
          practiceQuestionsCount: {
            increment: guestUsage.practiceQuestionsCount,
          },
          agentMessagesCount: {
            increment: guestUsage.agentMessagesCount,
          },
          llmCallsCount: {
            increment: guestUsage.llmCallsCount,
          },
        },
      });
      await tx.usageCounter.delete({ where: { userId: guestUserId } });
    }

    await tx.user
      .delete({
        where: { id: guestUserId },
      })
      .catch(() => undefined);

    return true;
  });
}

export const authRoutes = new Elysia({ name: "auth-routes", prefix: "/auth" })
  // Verify token and return user info
  .use(authMiddleware)
  .get(
    "/me",
    ({ user, isAuthenticated, authError }) => {
      if (!isAuthenticated || !user) {
        return {
          authenticated: false,
          error: authError || "Not authenticated",
        };
      }

      return {
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
        },
      };
    },
    {
      detail: {
        summary: "Get current user",
        description: "Returns the authenticated user's information",
      },
    }
  )
  .post(
    "/claim-guest",
    async ({ user, isAuthenticated, authError, headers, set }) => {
      if (!isAuthenticated || !user) {
        throw new UnauthorizedError(authError || "Not authenticated");
      }

      const guestUserId = getGuestIdFromHeaders(
        headers as Record<string, string | undefined>
      );

      if (!guestUserId || guestUserId === user.id) {
        clearGuestCookie(set);
        const response: ClaimGuestResponse = { success: true, claimed: false };
        return success(response);
      }

      const realUser = await db.user.upsert({
        where: { id: user.id },
        create: { id: user.id, email: user.email ?? null, isGuest: false },
        update: { email: user.email ?? null, isGuest: false },
      });

      const claimed = await migrateGuestData(realUser.id, guestUserId);
      clearGuestCookie(set);
      logger.info(`Claimed guest identity: guest=${guestUserId} user=${realUser.id} claimed=${claimed}`);

      const response: ClaimGuestResponse = { success: true, claimed };
      return success(response);
    },
    {
      detail: {
        summary: "Claim guest identity",
        description:
          "Migrates data from guest user to authenticated user and clears the guest cookie",
      },
    }
  );
