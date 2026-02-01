/**
 * Auth module DTOs.
 * Request/response schemas for auth endpoints.
 */
import { t } from "elysia";

/**
 * User info in auth responses.
 */
export const AuthUserInfo = t.Object({
  id: t.String(),
  email: t.Optional(t.String()),
  role: t.String(),
});

/**
 * Auth check response - authenticated.
 */
export const AuthenticatedResponse = t.Object({
  authenticated: t.Literal(true),
  user: AuthUserInfo,
});

/**
 * Auth check response - not authenticated.
 */
export const UnauthenticatedResponse = t.Object({
  authenticated: t.Literal(false),
  error: t.String(),
});

/**
 * Auth check response union.
 */
export const AuthCheckResponse = t.Union([
  AuthenticatedResponse,
  UnauthenticatedResponse,
]);
