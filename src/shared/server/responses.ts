import "server-only";

import type {
  ApiErrorResponse,
} from "@/features/discovery/types";

import {
  ServiceError,
} from "@/features/discovery/server/services/errors";

export function sendJson<T>(
  data: T,
  status = 200
): Response {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function sendApiError(
  error: unknown
): Response {
  if (error instanceof ServiceError) {
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    };

    return sendJson(
      body,
      error.status
    );
  }

  console.error(
    "[Coy API] Unexpected server error."
  );

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
    },
  };

  return sendJson(body, 500);
}

export async function parseJsonBody(
  request: Request
): Promise<unknown> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    throw new ServiceError(
      "INVALID_REQUEST",
      400,
      "Request body must be JSON."
    );
  }

  try {
    return await request.json();
  } catch {
    throw new ServiceError(
      "INVALID_REQUEST",
      400,
      "Malformed JSON request body."
    );
  }
}
