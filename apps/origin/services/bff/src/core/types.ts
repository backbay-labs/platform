/**
 * Shared type definitions for the API.
 * Contains common types used across modules.
 */
import type { UserContext } from "./auth";

/**
 * Standard paginated response wrapper.
 */
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Standard success response wrapper.
 */
export interface SuccessResponse<T> {
  data: T;
}

/**
 * Pagination parameters for list queries.
 */
export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

/**
 * Sort parameters for list queries.
 */
export interface SortParams {
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

/**
 * Request context with authenticated user.
 */
export interface AuthenticatedContext {
  user: UserContext;
}

/**
 * Request context with optional user.
 */
export interface OptionalAuthContext {
  user: UserContext | null;
  isAuthenticated: boolean;
}

/**
 * Common filter operators for queries.
 */
export type FilterOperator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "in"
  | "contains"
  | "startsWith";

/**
 * Date range filter.
 */
export interface DateRange {
  from?: Date;
  to?: Date;
}

/**
 * Entity timestamps mixin.
 */
export interface Timestamps {
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Soft delete mixin.
 */
export interface SoftDeletable {
  isArchived: boolean;
  archivedAt: Date | null;
}

/**
 * Helper to create paginated response.
 */
export function paginate<T>(
  data: T[],
  total: number,
  page: number,
  pageSize: number
): PaginatedResponse<T> {
  const totalPages = Math.ceil(total / pageSize);
  return {
    data,
    pagination: {
      total,
      page,
      pageSize,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

/**
 * Helper to create success response.
 */
export function success<T>(data: T): SuccessResponse<T> {
  return { data };
}

