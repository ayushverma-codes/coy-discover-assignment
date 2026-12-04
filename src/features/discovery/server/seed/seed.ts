import "server-only";

import { randomInt } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import {
  DEMO_VIEWER_ID,
  INITIAL_ADMIRER_COUNT,
} from "@/features/discovery/server/settings";

import {
  DEMO_DATASET,
  DISCOVERY_PROFILES,
} from "./profiles";

import { checkDemoProfiles } from "./validate";

export interface SeedResult {
  status: "initialized" | "already-initialized";
  totalProfiles: number;
  discoverableProfiles: number;
  incomingLikes: number;
}

function chooseInitialAdmirers(): string[] {
  const profileIds = DISCOVERY_PROFILES.map(
    (profile) => profile.id
  );

  // Fisher-Yates shuffle.
  for (let remainingIndex = profileIds.length - 1; remainingIndex > 0; remainingIndex--) {
    const randomIndex = randomInt(remainingIndex + 1);
    [profileIds[remainingIndex], profileIds[randomIndex]] = [profileIds[randomIndex], profileIds[remainingIndex]];
  }

  return profileIds.slice(0, INITIAL_ADMIRER_COUNT);
}

function countIncomingLikes(
  database: DatabaseSync
): number {
  const row = database.prepare(`
    SELECT COUNT(*) AS count
    FROM swipes
    WHERE target_id = ?
      AND action = 'like'
  `).get(DEMO_VIEWER_ID);

  return Number(row?.count ?? 0);
}

export function populateDemoData(
  database: DatabaseSync
): SeedResult {
  checkDemoProfiles(DEMO_DATASET);

  database.exec("BEGIN IMMEDIATE");

  try {
    const existingProfiles = database.prepare(`
      SELECT id
      FROM profiles
      ORDER BY id
    `).all();

    if (existingProfiles.length > 0) {
      const existingIds = existingProfiles.map(
        (row) => String(row.id)
      );

      const expectedIds = DEMO_DATASET
        .map((profile) => profile.id)
        .sort();

      const datasetMatches =
        existingIds.length === expectedIds.length &&
        existingIds.every(
          (id, index) => id === expectedIds[index]
        );

      if (!datasetMatches) {
        throw new Error(
          "Existing database does not match the expected seed dataset."
        );
      }

      const incomingLikes = countIncomingLikes(database);

      if (incomingLikes !== INITIAL_ADMIRER_COUNT) {
        throw new Error(
          "Existing database has an unexpected incoming-like count."
        );
      }

      database.exec("COMMIT");

      return {
        status: "already-initialized",
        totalProfiles: DEMO_DATASET.length,
        discoverableProfiles: DISCOVERY_PROFILES.length,
        incomingLikes,
      };
    }

    const insertProfile = database.prepare(`
      INSERT INTO profiles (
        id,
        name,
        age,
        photo_url,
        bio,
        city,
        college,
        interests
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const profile of DEMO_DATASET) {
      insertProfile.run(
        profile.id,
        profile.name,
        profile.age,
        profile.photoUrl,
        profile.bio,
        profile.city,
        profile.college,
        JSON.stringify(profile.interests)
      );
    }

    const insertIncomingLike = database.prepare(`
      INSERT INTO swipes (
        swiper_id,
        target_id,
        action
      )
      VALUES (?, ?, 'like')
    `);

    for (const profileId of chooseInitialAdmirers()) {
      insertIncomingLike.run(
        profileId,
        DEMO_VIEWER_ID
      );
    }

    const incomingLikes = countIncomingLikes(database);

    if (incomingLikes !== INITIAL_ADMIRER_COUNT) {
      throw new Error(
        "Incoming-like initialization failed."
      );
    }

    database.exec("COMMIT");

    return {
      status: "initialized",
      totalProfiles: DEMO_DATASET.length,
      discoverableProfiles: DISCOVERY_PROFILES.length,
      incomingLikes,
    };
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
