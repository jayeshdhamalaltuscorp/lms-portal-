import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError } from "zod";
import { getCurrentUser, type SessionUser } from "@/lib/auth";

/**
 * Shared helpers for REST route handlers:
 *  - consistent JSON error format: { error: { message, code, details? } }
 *  - body validation with zod
 *  - CSRF protection (same-origin check on state-changing requests)
 *  - auth / role guards
 */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "error",
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) => new ApiError(400, message, "bad_request", details);
export const unauthorized = (message = "Please log in to continue.") => new ApiError(401, message, "unauthorized");
export const forbidden = (message = "You do not have permission to do this.") => new ApiError(403, message, "forbidden");
export const notFoundError = (message = "Not found.") => new ApiError(404, message, "not_found");
export const conflict = (message: string) => new ApiError(409, message, "conflict");

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return json({ error: { message: error.message, code: error.code, details: error.details } }, error.status);
  }
  if (error instanceof ZodError) {
    return json(
      {
        error: {
          message: error.issues[0]?.message ?? "Invalid request.",
          code: "validation_error",
          details: z.flattenError(error).fieldErrors,
        },
      },
      400,
    );
  }
  console.error("[api] unexpected error", error);
  return json({ error: { message: "Something went wrong. Please try again.", code: "internal_error" } }, 500);
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Rejects cross-site state-changing requests. Browsers always send Origin
 * on cross-origin POST/PUT/PATCH/DELETE, so this blocks CSRF.
 */
function assertSameOrigin(request: NextRequest) {
  if (!UNSAFE_METHODS.has(request.method)) return;
  const origin = request.headers.get("origin");
  if (!origin) return; // non-browser clients (curl, server-to-server)
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw forbidden("Invalid request origin.");
  }
  if (originHost !== host) throw forbidden("Cross-site requests are not allowed.");
}

/** Wraps a route handler with error handling and CSRF protection. */
export function handler<Ctx>(fn: (request: NextRequest, ctx: Ctx) => Promise<Response>) {
  return async (request: NextRequest, ctx: Ctx): Promise<Response> => {
    try {
      assertSameOrigin(request);
      return await fn(request, ctx);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/** Parses and validates a JSON body. */
export async function parseBody<S extends z.ZodType>(request: NextRequest, schema: S): Promise<z.infer<S>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError(415, "Expected a JSON body.", "unsupported_media_type");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw badRequest("Request body is not valid JSON.");
  }
  return schema.parse(body);
}

/** Validates a route param as a UUID. */
export function uuidParam(value: string, name = "id"): string {
  const result = z.uuid().safeParse(value);
  if (!result.success) throw notFoundError(`Invalid ${name}.`);
  return result.data;
}

export async function apiUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  if (user.isSuspended) throw forbidden("Your account has been suspended. Contact support.");
  return user;
}

export async function apiAdmin(): Promise<SessionUser> {
  const user = await apiUser();
  if (user.role !== "admin") throw forbidden();
  return user;
}

/** Throws a 500 ApiError (logged) if a Supabase call returned an error. */
export function assertDb<T>(result: { data: T; error: { message: string; code?: string } | null }, context: string): T {
  if (result.error) {
    console.error(`[db] ${context}:`, result.error);
    throw new ApiError(500, `Database error while trying to ${context}.`, "db_error");
  }
  return result.data;
}
