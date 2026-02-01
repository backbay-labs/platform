/**
 * Core module exports.
 * Re-exports all core utilities for convenient imports.
 */

// Database
export { checkDatabaseHealth, db, disconnectDatabase, prisma } from "./db";

// Logger
export { logger } from "./logger";

// Auth
export {
  authMiddleware,
  optionalAuth,
  requireAuth,
  type AuthContext,
  type SupabaseJWTPayload,
  type UserContext,
} from "./auth";
export {
  identityMiddleware,
  type Identity,
  type IdentityContext,
} from "./identity";
export {
  consumeUsage,
  getCreditsState,
  getOrCreateUsageCounter,
  incrementUsage,
  type UsageDeltas,
} from "./usage";

// Errors
export {
  ApiError,
  ConflictError,
  ForbiddenError,
  InternalError,
  NotFoundError,
  UnauthorizedError,
  UsageLimitError,
  ValidationError,
  errorHandler,
  formatError,
  type ErrorResponse,
} from "./errors";

// Types
export {
  paginate,
  success,
  type AuthenticatedContext,
  type DateRange,
  type FilterOperator,
  type OptionalAuthContext,
  type PaginatedResponse,
  type PaginationParams,
  type SoftDeletable,
  type SortParams,
  type SuccessResponse,
  type Timestamps,
} from "./types";
