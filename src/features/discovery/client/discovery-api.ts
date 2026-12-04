import type {
  FeedResponse,
  MatchesResponse,
  SwipeRequest,
  SwipeResponse,
  ApiErrorResponse,
} from "@/features/discovery/types";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    cache: "no-store",
  });

  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    let code: string | undefined;

    try {
      const body =
        await response.json() as ApiErrorResponse;

      message = body.error?.message || message;
      code = body.error?.code;
    } catch {
      // Keep the safe fallback message.
    }

    throw new ApiClientError(
      message,
      response.status,
      code
    );
  }

  return await response.json() as T;
}

export function loadDiscoverProfiles(
  signal?: AbortSignal
): Promise<FeedResponse> {
  return requestJson<FeedResponse>("/feed", {
    signal,
  });
}

export function loadMutualMatches(
  signal?: AbortSignal
): Promise<MatchesResponse> {
  return requestJson<MatchesResponse>("/matches", {
    signal,
  });
}

export function sendSwipeDecision(
  swipe: SwipeRequest
): Promise<SwipeResponse> {
  return requestJson<SwipeResponse>("/swipe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(swipe),
  });
}
