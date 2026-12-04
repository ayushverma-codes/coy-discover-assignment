import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import { z } from "zod";

import type {
  PublicMatch,
} from "@/features/discovery/types";

import {
  PUBLIC_PROFILE_COLUMNS,
  readPublicProfile,
} from "./profiles";

const matchMetadataSchema = z.object({
  match_id: z.number().int().positive(),
  match_created_at: z.string().min(1),
});

function readPublicMatch(
  row: Record<string, unknown>
): PublicMatch {
  const metadata =
    matchMetadataSchema.parse(row);

  return {
    id: metadata.match_id,
    profile: readPublicProfile(row),
    createdAt: metadata.match_created_at,
  };
}

export function findMatchBetween(
  database: DatabaseSync,
  viewerId: string,
  otherUserId: string
): PublicMatch | null {
  const row = database.prepare(`
    SELECT
      m.id AS match_id,
      m.created_at AS match_created_at,
      ${PUBLIC_PROFILE_COLUMNS}
    FROM matches AS m
    JOIN profiles AS p
      ON p.id = ?
    WHERE m.user_one_id = min(?, ?)
      AND m.user_two_id = max(?, ?)
  `).get(
    otherUserId,
    viewerId,
    otherUserId,
    viewerId,
    otherUserId
  );

  return row
    ? readPublicMatch(row)
    : null;
}

export function insertMutualMatch(
  database: DatabaseSync,
  viewerId: string,
  otherUserId: string
): PublicMatch {
  database.prepare(`
    INSERT INTO matches (
      user_one_id,
      user_two_id
    )
    VALUES (
      min(?, ?),
      max(?, ?)
    )
  `).run(
    viewerId,
    otherUserId,
    viewerId,
    otherUserId
  );

  const match = findMatchBetween(
    database,
    viewerId,
    otherUserId
  );

  if (!match) {
    throw new Error(
      "Created match could not be retrieved."
    );
  }

  return match;
}

export function listMatchesForPerson(
  database: DatabaseSync,
  viewerId: string
): PublicMatch[] {
  const rows = database.prepare(`
    SELECT
      m.id AS match_id,
      m.created_at AS match_created_at,
      ${PUBLIC_PROFILE_COLUMNS}
    FROM matches AS m
    JOIN profiles AS p
      ON p.id = CASE
        WHEN m.user_one_id = ?
          THEN m.user_two_id
        ELSE m.user_one_id
      END
    WHERE m.user_one_id = ?
       OR m.user_two_id = ?
    ORDER BY
      m.created_at DESC,
      m.id DESC
  `).all(
    viewerId,
    viewerId,
    viewerId
  );

  return rows.map(readPublicMatch);
}
