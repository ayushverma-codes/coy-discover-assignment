import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  FeedResponse,
} from "@/features/discovery/types";

import {
  DEMO_VIEWER_ID,
} from "@/features/discovery/server/settings";

import {
  listUnseenProfiles,
} from "@/features/discovery/server/repositories/profiles";

export function getDiscoverFeed(
  database: DatabaseSync
): FeedResponse {
  return {
    profiles: listUnseenProfiles(
      database,
      DEMO_VIEWER_ID
    ),
  };
}
