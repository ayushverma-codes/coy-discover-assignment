import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  PublicMatch,
  SwipeResponse,
} from "@/features/discovery/types";

import {
  DEMO_VIEWER_ID,
} from "@/features/discovery/server/settings";

import {
  findProfileById,
} from "@/features/discovery/server/repositories/profiles";

import {
  findPreviousDecision,
  insertSwipeDecision,
  bothPeopleLiked,
} from "@/features/discovery/server/repositories/swipes";

import {
  insertMutualMatch,
  findMatchBetween,
} from "@/features/discovery/server/repositories/matches";

import {
  parseSwipeDecision,
} from "@/features/discovery/server/validation/swipe";

import {
  ServiceError,
} from "./errors";

function buildSwipeResult(
  match: PublicMatch | null
): SwipeResponse {
  if (match) {
    return {
      success: true,
      matched: true,
      match,
    };
  }

  return {
    success: true,
    matched: false,
    match: null,
  };
}

export function saveSwipeDecision(
  database: DatabaseSync,
  input: unknown
): SwipeResponse {
  const request =
    parseSwipeDecision(input);

  const userId = DEMO_VIEWER_ID;
  const targetId = request.profileId;
  const action = request.action;

  if (targetId === userId) {
    throw new ServiceError(
      "SELF_SWIPE_NOT_ALLOWED",
      400,
      "You cannot swipe on your own profile."
    );
  }

  // Acquire the write lock before reading swipe state.
  database.exec("BEGIN IMMEDIATE");

  try {
    const target =
      findProfileById(database, targetId);

    if (!target) {
      throw new ServiceError(
        "PROFILE_NOT_FOUND",
        404,
        "Profile not found."
      );
    }

    const existingAction = findPreviousDecision(
      database,
      userId,
      targetId
    );

    let match: PublicMatch | null = null;

    if (existingAction !== null) {

      if (existingAction !== action) {
        throw new ServiceError(
          "SWIPE_CONFLICT",
          409,
          "This profile has already been swiped on."
        );
      }

      if (action === "like") {
        match = findMatchBetween(
          database,
          userId,
          targetId
        );
      }

    } else {

      insertSwipeDecision(
        database,
        userId,
        targetId,
        action
      );

      // Passes never inspect the other user's interest.
      if (
        action === "like" &&
        bothPeopleLiked(
          database,
          userId,
          targetId
        )
      ) {
        match = insertMutualMatch(
          database,
          userId,
          targetId
        );
      }
    }

    const response = buildSwipeResult(match);

    database.exec("COMMIT");

    return response;

  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
