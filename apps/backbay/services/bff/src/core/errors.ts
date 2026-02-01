/**
 * Error types and a global error handler for Elysia.
 */
import { Elysia } from "elysia";
import { logger } from "./logger";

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

export class ValidationError extends ApiError {
  constructor(message: string, details?: unknown) {
    super("VALIDATION_ERROR", 400, message, details);
    this.name = "ValidationError";
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = "Authentication required") {
    super("UNAUTHORIZED", 401, message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends ApiError {
  constructor(message = "Access denied") {
    super("FORBIDDEN", 403, message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends ApiError {
  constructor(resource: string, id?: string) {
    const message = id ? `${resource} with id '${id}' not found` : `${resource} not found`;
    super("NOT_FOUND", 404, message);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends ApiError {
  constructor(message = "Conflict", details?: unknown) {
    super("CONFLICT", 409, message, details);
    this.name = "ConflictError";
  }
}

export class TooManyRequestsError extends ApiError {
  constructor(message = "Too many requests", retryAfterSeconds?: number) {
    super("TOO_MANY_REQUESTS", 429, message, retryAfterSeconds ? { retry_after: retryAfterSeconds } : undefined);
    this.name = "TooManyRequestsError";
  }
}

export interface ErrorResponse {
  error: { code: string; message: string; details?: unknown };
  timestamp: string;
  path?: string;
}

function formatError(error: Error, path?: string): ErrorResponse {
  if (error instanceof ApiError) {
    return {
      error: { code: error.code, message: error.message, details: error.details },
      timestamp: new Date().toISOString(),
      path,
    };
  }

  return {
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" },
    timestamp: new Date().toISOString(),
    path,
  };
}

export const errorHandler = new Elysia({ name: "error-handler" }).onError(({ code, error, request }) => {
  const path = request.url;
  const errorMessage = error instanceof Error ? error.message : String(error);

  logger.error(`Request failed: ${errorMessage}`, { code, path, method: request.method });

  if (error instanceof ApiError) {
    return new Response(JSON.stringify(formatError(error, path)), {
      status: error.statusCode,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (code === "VALIDATION") {
    const detail = "message" in error ? String(error.message) : "Validation failed";
    const validationError = new ValidationError("Validation failed", detail);
    return new Response(JSON.stringify(formatError(validationError, path)), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (code === "NOT_FOUND") {
    const notFoundError = new NotFoundError("Endpoint");
    return new Response(JSON.stringify(formatError(notFoundError, path)), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify(formatError(new ApiError("INTERNAL_ERROR", 500, "Internal error"), path)), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });
});
