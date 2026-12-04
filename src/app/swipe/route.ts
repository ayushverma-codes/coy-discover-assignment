import {
  saveSwipeDecision,
} from "@/features/discovery/server/services/swipe";

import {
  respondWithDatabase,
} from "@/shared/server/database";

import {
  parseJsonBody,
  sendApiError,
} from "@/shared/server/responses";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request
): Promise<Response> {
  try {
    const input =
      await parseJsonBody(request);

    return respondWithDatabase(
      (database) => saveSwipeDecision(database, input)
    );

  } catch (error) {
    return sendApiError(error);
  }
}
