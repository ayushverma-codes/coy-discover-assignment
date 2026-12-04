import {
  getDiscoverFeed,
} from "@/features/discovery/server/services/feed";

import {
  respondWithDatabase,
} from "@/shared/server/database";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export function GET(): Response {
  return respondWithDatabase(getDiscoverFeed);
}
