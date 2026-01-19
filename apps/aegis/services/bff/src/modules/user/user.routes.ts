/**
 * User module routes.
 * User profile and preferences management.
 */
import { Elysia, t } from "elysia";
import { requireAuth } from "../../core/auth";
import { success } from "../../core/types";
import { userService } from "./user.service";

export const userRoutes = new Elysia({ name: "user-routes", prefix: "/user" })
  .use(requireAuth)

  // Get current user profile
  .get(
    "/profile",
    async ({ user }) => {
      const profile = await userService.getProfile(user.id);
      return success(profile);
    },
    {
      detail: {
        tags: ["user"],
        summary: "Get user profile",
        description: "Returns the authenticated user's profile",
      },
    }
  )

  // Update user profile
  .patch(
    "/profile",
    async ({ user, body }) => {
      const profile = await userService.updateProfile(user.id, body);
      return success(profile);
    },
    {
      body: t.Object({
        firstName: t.Optional(t.String()),
        lastName: t.Optional(t.String()),
        avatarUrl: t.Optional(t.String()),
        timezone: t.Optional(t.String()),
      }),
      detail: {
        tags: ["user"],
        summary: "Update user profile",
        description: "Updates the authenticated user's profile",
      },
    }
  )

  // Get user preferences
  .get(
    "/preferences",
    async ({ user }) => {
      const preferences = await userService.getPreferences(user.id);
      return success(preferences);
    },
    {
      detail: {
        tags: ["user"],
        summary: "Get user preferences",
        description: "Returns the authenticated user's preferences",
      },
    }
  )

  // Update user preferences
  .patch(
    "/preferences",
    async ({ user, body }) => {
      const preferences = await userService.updatePreferences(user.id, body);
      return success(preferences);
    },
    {
      body: t.Object({
        preferences: t.Record(t.String(), t.Unknown()),
      }),
      detail: {
        tags: ["user"],
        summary: "Update user preferences",
        description: "Updates the authenticated user's preferences",
      },
    }
  );

