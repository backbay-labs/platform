import type { MeResponse } from "@oos/contract";
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import { getCreditsState } from "../../core/usage";
import { userService } from "../user/user.service";

export const meRoutes = new Elysia({ name: "me-routes", prefix: "/me" })
  .use(identityMiddleware)
  .get(
    "/",
    async ({ identity }) => {
      const credits = await getCreditsState(identity);

      if (identity.kind === "user") {
        const profile = await userService.getProfile(identity.userId);
        const response: MeResponse = {
          userKind: "user",
          profile: {
            id: profile.id,
            email: profile.email ?? undefined,
            firstName: profile.firstName ?? undefined,
            lastName: profile.lastName ?? undefined,
            avatarUrl: profile.avatarUrl ?? undefined,
          },
          credits,
        };
        return success(response);
      }

      const response: MeResponse = {
        userKind: "guest",
        profile: {
          id: identity.userId,
        },
        credits,
      };
      return success(response);
    },
    {
      detail: {
        tags: ["auth"],
        summary: "Get current identity",
        description: "Returns user or guest identity with credits state",
      },
    }
  );
