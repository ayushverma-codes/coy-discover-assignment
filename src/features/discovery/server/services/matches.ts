import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  MatchesResponse,
} from "@/features/discovery/types";

import {
  DEMO_VIEWER_ID,
} from "@/features/discovery/server/settings";

import {
  listMatchesForPerson,
} from "@/features/discovery/server/repositories/matches";

export function getMutualMatches(
  database: DatabaseSync
): MatchesResponse {
  return {
    matches: listMatchesForPerson(
      database,
      DEMO_VIEWER_ID
    ),
  };
}
