import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";

export const meRoutes = new Elysia({ name: "me-routes", prefix: "/me" })
  .use(identityMiddleware)
  .get(
    "/",
    async ({ identity }) =>
      success({
        kind: identity.kind,
        userId: identity.userId,
        isGuest: identity.isGuest,
        role: identity.role,
        email: identity.kind === "user" ? identity.email ?? null : null,
      }),
    { detail: { tags: ["identity"], summary: "Get current identity" } }
  );

