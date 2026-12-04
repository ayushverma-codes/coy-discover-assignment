import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  SwipeAction,
} from "@/features/discovery/types";

export function findPreviousDecision(
  database: DatabaseSync,
  swiperId: string,
  targetId: string
): SwipeAction | null {
  const row = database.prepare(`
    SELECT action
    FROM swipes
    WHERE swiper_id = ?
      AND target_id = ?
  `).get(
    swiperId,
    targetId
  );

  if (!row) {
    return null;
  }

  if (
    row.action !== "like" &&
    row.action !== "pass"
  ) {
    throw new Error(
      "Invalid stored swipe action."
    );
  }

  return row.action;
}

export function insertSwipeDecision(
  database: DatabaseSync,
  swiperId: string,
  targetId: string,
  action: SwipeAction
): void {
  database.prepare(`
    INSERT INTO swipes (
      swiper_id,
      target_id,
      action
    )
    VALUES (?, ?, ?)
  `).run(
    swiperId,
    targetId,
    action
  );
}

export function bothPeopleLiked(
  database: DatabaseSync,
  firstUserId: string,
  secondUserId: string
): boolean {
  if (firstUserId === secondUserId) {
    return false;
  }

  return (
    findPreviousDecision(
      database,
      firstUserId,
      secondUserId
    ) === "like" &&
    findPreviousDecision(
      database,
      secondUserId,
      firstUserId
    ) === "like"
  );
}
