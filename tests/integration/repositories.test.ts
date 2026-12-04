import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "vitest";

import type {
  DatabaseSync,
} from "node:sqlite";

import {
  connectDatabase,
} from "@/infrastructure/database/connection";

import {
  DEMO_VIEWER_ID,
} from "@/features/discovery/server/settings";

import {
  DEMO_VIEWER,
  DISCOVERY_PROFILES,
} from "@/features/discovery/server/seed/profiles";

import {
  findProfileById,
  listUnseenProfiles,
  readPublicProfile,
} from "@/features/discovery/server/repositories/profiles";

import {
  findPreviousDecision,
  insertSwipeDecision,
  bothPeopleLiked,
} from "@/features/discovery/server/repositories/swipes";

import {
  findMatchBetween,
  insertMutualMatch,
  listMatchesForPerson,
} from "@/features/discovery/server/repositories/matches";

const USER = DEMO_VIEWER_ID;

const A = DISCOVERY_PROFILES[0].id;

const B = DISCOVERY_PROFILES[1].id;

const C = DISCOVERY_PROFILES[2].id;

const D = DISCOVERY_PROFILES[3].id;

const PUBLIC_PROFILE_KEYS = [
  "id",
  "name",
  "age",
  "photoUrl",
  "bio",
  "city",
  "college",
  "interests",
].sort();

function insertTestProfiles(
  database: DatabaseSync
): void {
  const insert = database.prepare(`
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

  const profiles = [
    DEMO_VIEWER,
    ...DISCOVERY_PROFILES.slice(0, 4),
  ];

  for (const profile of profiles) {
    insert.run(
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
}

function insertReciprocalLikes(
  database: DatabaseSync,
  first: string,
  second: string
): void {
  insertSwipeDecision(
    database,
    first,
    second,
    "like"
  );

  insertSwipeDecision(
    database,
    second,
    first,
    "like"
  );
}

describe("Database repository layer", () => {
  let database: DatabaseSync;

  beforeEach(() => {
    database = connectDatabase(":memory:");
    insertTestProfiles(database);
  });

  afterEach(() => {
    database.close();
  });

  describe("Profile repository", () => {

    it("retrieves the correct public profile", () => {
      const profile =
        findProfileById(database, A);

      expect(profile)
        .toEqual(DISCOVERY_PROFILES[0]);

      expect(
        Object.keys(profile!).sort()
      ).toEqual(PUBLIC_PROFILE_KEYS);
    });

    it("returns null for unknown or injected identifiers", () => {
      expect(
        findProfileById(
          database,
          "unknown-profile"
        )
      ).toBeNull();

      expect(
        findProfileById(
          database,
          "' OR 1=1 --"
        )
      ).toBeNull();
    });

    it("returns all unswiped profiles except the current user", () => {
      const feed =
        listUnseenProfiles(database, USER);

      expect(
        feed.map(profile => profile.id)
      ).toEqual([A, B, C, D]);
    });

    it("excludes both liked and passed profiles", () => {
      insertSwipeDecision(
        database,
        USER,
        A,
        "like"
      );

      insertSwipeDecision(
        database,
        USER,
        B,
        "pass"
      );

      const feed =
        listUnseenProfiles(database, USER);

      expect(
        feed.map(profile => profile.id)
      ).toEqual([C, D]);
    });

    it("does not change the feed when private incoming likes exist", () => {
      const before =
        listUnseenProfiles(database, USER);

      insertSwipeDecision(
        database,
        C,
        USER,
        "like"
      );

      insertSwipeDecision(
        database,
        A,
        USER,
        "like"
      );

      const after =
        listUnseenProfiles(database, USER);

      expect(after).toEqual(before);

      for (const profile of after) {
        expect(
          Object.keys(profile).sort()
        ).toEqual(PUBLIC_PROFILE_KEYS);
      }
    });

    it("returns an empty feed after every profile is swiped on", () => {
      for (const id of [A, B, C, D]) {
        insertSwipeDecision(
          database,
          USER,
          id,
          "pass"
        );
      }

      expect(
        listUnseenProfiles(database, USER)
      ).toEqual([]);
    });

    it("removes unexpected private fields during serialization", () => {
      const row = database.prepare(`
        SELECT *
        FROM profiles
        WHERE id = ?
      `).get(A);

      expect(row).toBeDefined();

      const publicProfile =
        readPublicProfile({
          ...row,
          likedYou: true,
          phoneNumber: "private",
          email: "private",
          incomingLikes: 4,
        });

      expect(
        Object.keys(publicProfile).sort()
      ).toEqual(PUBLIC_PROFILE_KEYS);

      expect(publicProfile)
        .toEqual(DISCOVERY_PROFILES[0]);
    });

  });

  describe("Swipe repository", () => {

    it("returns null when no swipe exists", () => {
      expect(
        findPreviousDecision(database, USER, A)
      ).toBeNull();
    });

    it("keeps swipe directions independent", () => {
      insertSwipeDecision(
        database,
        A,
        USER,
        "like"
      );

      expect(
        findPreviousDecision(database, A, USER)
      ).toBe("like");

      expect(
        findPreviousDecision(database, USER, A)
      ).toBeNull();
    });

    it("records and retrieves a pass", () => {
      insertSwipeDecision(
        database,
        USER,
        B,
        "pass"
      );

      expect(
        findPreviousDecision(database, USER, B)
      ).toBe("pass");
    });

    it("rejects duplicate and conflicting swipe inserts", () => {
      insertSwipeDecision(
        database,
        USER,
        A,
        "like"
      );

      expect(() =>
        insertSwipeDecision(
          database,
          USER,
          A,
          "like"
        )
      ).toThrow();

      expect(() =>
        insertSwipeDecision(
          database,
          USER,
          A,
          "pass"
        )
      ).toThrow();

      expect(
        findPreviousDecision(database, USER, A)
      ).toBe("like");
    });

    it("detects only genuine reciprocal likes", () => {
      expect(
        bothPeopleLiked(database, USER, A)
      ).toBe(false);

      insertSwipeDecision(
        database,
        A,
        USER,
        "like"
      );

      expect(
        bothPeopleLiked(database, USER, A)
      ).toBe(false);

      insertSwipeDecision(
        database,
        USER,
        A,
        "like"
      );

      expect(
        bothPeopleLiked(database, USER, A)
      ).toBe(true);

      insertSwipeDecision(
        database,
        USER,
        B,
        "pass"
      );

      insertSwipeDecision(
        database,
        B,
        USER,
        "like"
      );

      expect(
        bothPeopleLiked(database, USER, B)
      ).toBe(false);

      expect(
        bothPeopleLiked(database, USER, USER)
      ).toBe(false);
    });

  });

  describe("Match repository", () => {

    it("returns no matches before mutual matching", () => {
      expect(
        listMatchesForPerson(database, USER)
      ).toEqual([]);

      expect(
        findMatchBetween(database, USER, A)
      ).toBeNull();

      insertSwipeDecision(
        database,
        A,
        USER,
        "like"
      );

      expect(
        listMatchesForPerson(database, USER)
      ).toEqual([]);
    });

    it("rejects match creation without reciprocal likes", () => {
      insertSwipeDecision(
        database,
        USER,
        A,
        "like"
      );

      expect(() =>
        insertMutualMatch(database, USER, A)
      ).toThrow(
        /Match requires reciprocal likes/
      );

      expect(
        listMatchesForPerson(database, USER)
      ).toEqual([]);
    });

    it("creates one canonical match readable from both perspectives", () => {
      insertReciprocalLikes(
        database,
        USER,
        A
      );

      const match =
        insertMutualMatch(database, A, USER);

      expect(match.profile.id)
        .toBe(USER);

      const fromUser =
        findMatchBetween(database, USER, A);

      const fromOther =
        findMatchBetween(database, A, USER);

      expect(fromUser?.profile.id)
        .toBe(A);

      expect(fromOther?.profile.id)
        .toBe(USER);

      expect(fromUser?.id)
        .toBe(fromOther?.id);

      expect(() =>
        insertMutualMatch(database, USER, A)
      ).toThrow();

      expect(
        listMatchesForPerson(database, USER)
      ).toHaveLength(1);
    });

    it("does not return matches belonging to unrelated users", () => {
      insertReciprocalLikes(
        database,
        A,
        B
      );

      insertMutualMatch(database, A, B);

      insertReciprocalLikes(
        database,
        USER,
        C
      );

      insertMutualMatch(database, USER, C);

      const matches =
        listMatchesForPerson(database, USER);

      expect(matches)
        .toHaveLength(1);

      expect(matches[0].profile.id)
        .toBe(C);
    });

    it("returns public match fields without private swipe data", () => {
      insertReciprocalLikes(
        database,
        USER,
        A
      );

      insertMutualMatch(database, USER, A);

      const [match] =
        listMatchesForPerson(database, USER);

      expect(
        Object.keys(match).sort()
      ).toEqual([
        "createdAt",
        "id",
        "profile",
      ]);

      expect(
        Object.keys(match.profile).sort()
      ).toEqual(PUBLIC_PROFILE_KEYS);

      expect(match.profile)
        .toEqual(DISCOVERY_PROFILES[0]);

      expect(match.createdAt)
        .toBeTruthy();
    });

    it("returns matches newest-first with deterministic tie-breaking", () => {
      insertReciprocalLikes(
        database,
        USER,
        A
      );

      insertReciprocalLikes(
        database,
        USER,
        B
      );

      insertReciprocalLikes(
        database,
        USER,
        C
      );

      const insert = database.prepare(`
        INSERT INTO matches (
          user_one_id,
          user_two_id,
          created_at
        )
        VALUES (?, ?, ?)
      `);

      insert.run(
        USER,
        A,
        "2026-01-01T10:00:00.000Z"
      );

      insert.run(
        USER,
        B,
        "2026-01-02T10:00:00.000Z"
      );

      insert.run(
        USER,
        C,
        "2026-01-02T10:00:00.000Z"
      );

      const matches =
        listMatchesForPerson(database, USER);

      expect(
        matches.map(
          match => match.profile.id
        )
      ).toEqual([C, B, A]);
    });

  });

});
