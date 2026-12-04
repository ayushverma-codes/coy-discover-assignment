import {
  getMutualMatches,
} from "@/features/discovery/server/services/matches";

import {
  respondWithDatabase,
} from "@/shared/server/database";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export function GET(): Response {
  return respondWithDatabase(getMutualMatches);
}
