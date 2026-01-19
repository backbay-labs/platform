/**
 * User module DTOs.
 * Request/response schemas for user endpoints.
 */
import { t } from "elysia";

/**
 * User profile response.
 */
export const UserProfileResponse = t.Object({
  id: t.String(),
  email: t.String(),
  firstName: t.Nullable(t.String()),
  lastName: t.Nullable(t.String()),
  avatarUrl: t.Nullable(t.String()),
  timezone: t.Nullable(t.String()),
  createdAt: t.Date(),
});

/**
 * Update profile request.
 */
export const UpdateProfileRequest = t.Object({
  firstName: t.Optional(t.String()),
  lastName: t.Optional(t.String()),
  avatarUrl: t.Optional(t.String()),
  timezone: t.Optional(t.String()),
});

/**
 * User preferences - flexible key-value store.
 */
export const UserPreferences = t.Record(t.String(), t.Unknown());

/**
 * Update preferences request.
 */
export const UpdatePreferencesRequest = t.Object({
  preferences: UserPreferences,
});
