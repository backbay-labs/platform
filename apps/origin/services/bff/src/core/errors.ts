/**
 * Error types and handling utilities.
 * Provides consistent error responses across all modules.
 */
import { Elysia } from "elysia";
import { logger } from "./logger";

/**
 * Base API error class.
 */
export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * 400 Bad Request – validation or malformed input.
 */
export class ValidationError extends ApiError {
  constructor(message: string, details?: unknown) {
    super("VALIDATION_ERROR", 400, message, details);
    this.name = "ValidationError";
  }
}

/**
 * 401 Unauthorized – missing or invalid credentials.
 */
export class UnauthorizedError extends ApiError {
  constructor(message = "Authentication required") {
    super("UNAUTHORIZED", 401, message);
    this.name = "UnauthorizedError";
  }
}

/**
 * 403 Forbidden – authenticated but not permitted.
 */
export class ForbiddenError extends ApiError {
  constructor(message = "Access denied") {
    super("FORBIDDEN", 403, message);
    this.name = "ForbiddenError";
  }
}

/**
 * 404 Not Found – resource doesn't exist.
 */
export class NotFoundError extends ApiError {
  constructor(resource: string, id?: string) {
    const message = id
      ? `${resource} with id '${id}' not found`
      : `${resource} not found`;
    super("NOT_FOUND", 404, message);
    this.name = "NotFoundError";
  }
}

/**
 * 409 Conflict – resource state conflict.
 */
export class ConflictError extends ApiError {
  constructor(message: string) {
    super("CONFLICT", 409, message);
    this.name = "ConflictError";
  }
}

/**
 * 429 Too Many Requests – usage or quota exceeded.
 */
export class UsageLimitError extends ApiError {
  constructor(message = "Credits exhausted", details?: unknown) {
    super("CREDITS_EXHAUSTED", 429, message, details);
    this.name = "UsageLimitError";
  }
}

/**
 * 500 Internal Server Error – unexpected failures.
 */
export class InternalError extends ApiError {
  constructor(message = "An unexpected error occurred") {
    super("INTERNAL_ERROR", 500, message);
    this.name = "InternalError";
  }
}

/**
 * Standard error response shape.
 */
export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: string;
  path?: string;
}

/**
 * Formats an error into the standard response shape.
 */
export function formatError(error: Error, path?: string): ErrorResponse {
  if (error instanceof ApiError) {
    return {
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
      timestamp: new Date().toISOString(),
      path,
    };
  }

  // Unknown error – treat as internal
  return {
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred",
    },
    timestamp: new Date().toISOString(),
    path,
  };
}

/**
 * Global error handler plugin for Elysia.
 */
export const errorHandler = new Elysia({ name: "error-handler" }).onError(
  ({ code, error, request }) => {
    const path = request.url;
    const errorMessage =
      error instanceof Error ? error.message : String(error);

    // Log the error
    logger.error(`Request failed: ${errorMessage}`, {
      code,
      path,
      method: request.method,
    });

    // Handle known API errors
    if (error instanceof ApiError) {
      return new Response(JSON.stringify(formatError(error, path)), {
        status: error.statusCode,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Handle Elysia validation errors
    if (code === "VALIDATION") {
      const errorMessage =
        "message" in error ? String(error.message) : "Validation failed";
      const validationError = new ValidationError(
        "Validation failed",
        errorMessage
      );
      return new Response(JSON.stringify(formatError(validationError, path)), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Handle not found
    if (code === "NOT_FOUND") {
      const notFoundError = new NotFoundError("Endpoint");
      return new Response(JSON.stringify(formatError(notFoundError, path)), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Handle unknown errors
    const internalError = new InternalError();
    return new Response(JSON.stringify(formatError(internalError, path)), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
);
