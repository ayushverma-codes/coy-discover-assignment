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

import type {
  SwipeAction,
  ApiErrorCode,
} from "@/features/discovery/types";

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
  insertSwipeDecision,
  findPreviousDecision,
} from "@/features/discovery/server/repositories/swipes";

import {
  insertMutualMatch,
} from "@/features/discovery/server/repositories/matches";

import {
  getDiscoverFeed,
} from "@/features/discovery/server/services/feed";

import {
  getMutualMatches,
} from "@/features/discovery/server/services/matches";

import {
  saveSwipeDecision,
} from "@/features/discovery/server/services/swipe";

import {
  ServiceError,
} from "@/features/discovery/server/services/errors";

const USER = DEMO_VIEWER_ID;

const A = DISCOVERY_PROFILES[0].id;

const B = DISCOVERY_PROFILES[1].id;

const C = DISCOVERY_PROFILES[2].id;

const D = DISCOVERY_PROFILES[3].id;

const NO_MATCH = {
  success: true,
  matched: false,
  match: null,
};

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

  for (const profile of [
    DEMO_VIEWER,
    ...DISCOVERY_PROFILES.slice(0, 4),
  ]) {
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

function countOutgoing(
  database: DatabaseSync
): number {
  const row = database.prepare(`
    SELECT COUNT(*) AS count
    FROM swipes
    WHERE swiper_id = ?
  `).get(USER);

  return Number(row?.count ?? 0);
}

function countMatches(
  database: DatabaseSync
): number {
  const row = database.prepare(`
    SELECT COUNT(*) AS count
    FROM matches
  `).get();

  return Number(row?.count ?? 0);
}

function expectServiceError(
  operation: () => unknown,
  code: ApiErrorCode,
  status: number
): void {
  let caught: unknown;

  try {
    operation();
  } catch (error) {
    caught = error;
  }

  expect(caught)
    .toBeInstanceOf(ServiceError);

  expect(caught).toMatchObject({
    code,
    status,
  });
}

const matchingCases: {
  action: SwipeAction;
  incoming: SwipeAction | null;
  matched: boolean;
}[] = [
  {
    action: "like",
    incoming: "like",
    matched: true,
  },
  {
    action: "like",
    incoming: "pass",
    matched: false,
  },
  {
    action: "like",
    incoming: null,
    matched: false,
  },
  {
    action: "pass",
    incoming: "like",
    matched: false,
  },
  {
    action: "pass",
    incoming: "pass",
    matched: false,
  },
  {
    action: "pass",
    incoming: null,
    matched: false,
  },
];

describe("Discover business logic services", () => {
  let database: DatabaseSync;

  beforeEach(() => {
    database = connectDatabase(":memory:");
    insertTestProfiles(database);
  });

  afterEach(() => {
    database.close();
  });

  describe("Feed service", () => {

    it("returns every unswiped profile except the current user", () => {
      const response = getDiscoverFeed(database);

      expect(
        response.profiles.map(p => p.id)
      ).toEqual([A, B, C, D]);

      expect(
        Object.keys(response)
      ).toEqual(["profiles"]);
    });

    it("removes both liked and passed profiles from the feed", () => {
      saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      saveSwipeDecision(database, {
        profileId: B,
        action: "pass",
      });

      expect(
        getDiscoverFeed(database).profiles.map(p => p.id)
      ).toEqual([C, D]);
    });

    it("does not expose incoming likes through feed content or order", () => {
      const before = getDiscoverFeed(database);

      insertSwipeDecision(database, A, USER, "like");
      insertSwipeDecision(database, C, USER, "like");

      const after = getDiscoverFeed(database);

      expect(after).toEqual(before);

      for (const profile of after.profiles) {
        expect(
          Object.keys(profile).sort()
        ).toEqual([
          "age",
          "bio",
          "city",
          "college",
          "id",
          "interests",
          "name",
          "photoUrl",
        ]);
      }
    });

    it("returns an empty feed after all profiles are swiped on", () => {
      for (const profileId of [A, B, C, D]) {
        saveSwipeDecision(database, {
          profileId,
          action: "pass",
        });
      }

      expect(getDiscoverFeed(database)).toEqual({
        profiles: [],
      });

      expect(countOutgoing(database)).toBe(4);
    });

  });

  describe("Swipe request validation", () => {

    it("rejects malformed requests and client-supplied private fields", () => {
      const invalidInputs: unknown[] = [
        null,
        [],
        {},
        {
          profileId: "",
          action: "like",
        },
        {
          profileId: 123,
          action: "like",
        },
        {
          profileId: A,
          action: "unknown",
        },
        {
          profileId: A,
          action: "like",
          userId: B,
        },
        {
          profileId: A,
          action: "like",
          matched: true,
        },
      ];

      for (const input of invalidInputs) {
        expectServiceError(
          () => saveSwipeDecision(database, input),
          "INVALID_REQUEST",
          400
        );
      }

      expect(countOutgoing(database)).toBe(0);
      expect(countMatches(database)).toBe(0);
    });

    it("rejects self-swipes", () => {
      expectServiceError(
        () => saveSwipeDecision(database, {
          profileId: USER,
          action: "like",
        }),
        "SELF_SWIPE_NOT_ALLOWED",
        400
      );

      expect(countOutgoing(database)).toBe(0);
    });

    it("rejects unknown profile identifiers", () => {
      expectServiceError(
        () => saveSwipeDecision(database, {
          profileId: "unknown-profile",
          action: "like",
        }),
        "PROFILE_NOT_FOUND",
        404
      );

      expect(countOutgoing(database)).toBe(0);
    });

    it("does not interpret injected profile identifiers as SQL", () => {
      expectServiceError(
        () => saveSwipeDecision(database, {
          profileId: "' OR 1=1 --",
          action: "like",
        }),
        "PROFILE_NOT_FOUND",
        404
      );

      expect(countOutgoing(database)).toBe(0);
      expect(getDiscoverFeed(database).profiles).toHaveLength(4);
    });

  });

  describe("Mutual matching rules", () => {

    it.each(matchingCases)(
      "action=$action incoming=$incoming creates match=$matched",
      ({ action, incoming, matched }) => {

        if (incoming !== null) {
          insertSwipeDecision(
            database,
            A,
            USER,
            incoming
          );
        }

        const result = saveSwipeDecision(database, {
          profileId: A,
          action,
        });

        expect(result.success).toBe(true);
        expect(result.matched).toBe(matched);

        expect(
          findPreviousDecision(database, USER, A)
        ).toBe(action);

        expect(countOutgoing(database)).toBe(1);

        expect(
          getDiscoverFeed(database).profiles.map(p => p.id)
        ).not.toContain(A);

        if (matched) {
          expect(result.match)
            .not.toBeNull();

          expect(result.match?.profile)
            .toEqual(DISCOVERY_PROFILES[0]);

          expect(
            Object.keys(result.match!).sort()
          ).toEqual([
            "createdAt",
            "id",
            "profile",
          ]);

          expect(countMatches(database)).toBe(1);

          expect(getMutualMatches(database)).toEqual({
            matches: [result.match],
          });

        } else {
          expect(result).toEqual(NO_MATCH);
          expect(countMatches(database)).toBe(0);

          expect(getMutualMatches(database)).toEqual({
            matches: [],
          });
        }
      }
    );

  });

  describe("Idempotency and conflict handling", () => {

    it("handles repeated identical passes without revealing incoming likes", () => {
      insertSwipeDecision(database, A, USER, "like");

      const first = saveSwipeDecision(database, {
        profileId: A,
        action: "pass",
      });

      const second = saveSwipeDecision(database, {
        profileId: A,
        action: "pass",
      });

      expect(first).toEqual(NO_MATCH);
      expect(second).toEqual(first);

      expect(countOutgoing(database)).toBe(1);
      expect(countMatches(database)).toBe(0);
    });

    it("handles repeated non-mutual likes safely", () => {
      const first = saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      const second = saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      expect(first).toEqual(NO_MATCH);
      expect(second).toEqual(first);

      expect(countOutgoing(database)).toBe(1);
      expect(countMatches(database)).toBe(0);
    });

    it("returns the original match on identical mutual-like retries", () => {
      insertSwipeDecision(database, A, USER, "like");

      const first = saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      const second = saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      expect(first.matched).toBe(true);
      expect(second).toEqual(first);

      expect(countOutgoing(database)).toBe(1);
      expect(countMatches(database)).toBe(1);

      expect(getMutualMatches(database).matches)
        .toHaveLength(1);
    });

    it("rejects changing a previous like to a pass", () => {
      saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      expectServiceError(
        () => saveSwipeDecision(database, {
          profileId: A,
          action: "pass",
        }),
        "SWIPE_CONFLICT",
        409
      );

      expect(
        findPreviousDecision(database, USER, A)
      ).toBe("like");

      expect(countOutgoing(database)).toBe(1);
    });

    it("rejects changing a previous pass to a like", () => {
      insertSwipeDecision(database, A, USER, "like");

      saveSwipeDecision(database, {
        profileId: A,
        action: "pass",
      });

      expectServiceError(
        () => saveSwipeDecision(database, {
          profileId: A,
          action: "like",
        }),
        "SWIPE_CONFLICT",
        409
      );

      expect(
        findPreviousDecision(database, USER, A)
      ).toBe("pass");

      expect(countMatches(database)).toBe(0);
    });

  });

  describe("Transactional integrity", () => {

    it("rolls back the swipe if match creation fails", () => {
      insertSwipeDecision(database, A, USER, "like");

      database.exec(`
        CREATE TRIGGER simulated_match_failure
        BEFORE INSERT ON matches
        BEGIN
          SELECT RAISE(
            ABORT,
            'Simulated match failure'
          );
        END;
      `);

      expect(() =>
        saveSwipeDecision(database, {
          profileId: A,
          action: "like",
        })
      ).toThrow(/Simulated match failure/);

      // No partially committed outgoing swipe.
      expect(
        findPreviousDecision(database, USER, A)
      ).toBeNull();

      // The original incoming interest survives.
      expect(
        findPreviousDecision(database, A, USER)
      ).toBe("like");

      expect(countOutgoing(database)).toBe(0);
      expect(countMatches(database)).toBe(0);

      // The failed swipe has not consumed the profile.
      expect(
        getDiscoverFeed(database).profiles.map(p => p.id)
      ).toContain(A);

      database.exec(
        "DROP TRIGGER simulated_match_failure"
      );

      // A retry can now complete successfully.
      const retry = saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      expect(retry.matched).toBe(true);
      expect(countOutgoing(database)).toBe(1);
      expect(countMatches(database)).toBe(1);
    });

  });

  describe("Matches service and privacy", () => {

    it("does not expose pending admirers or unrelated matches", () => {
      insertSwipeDecision(database, A, USER, "like");

      insertSwipeDecision(database, B, C, "like");
      insertSwipeDecision(database, C, B, "like");

      insertMutualMatch(database, B, C);

      expect(getMutualMatches(database)).toEqual({
        matches: [],
      });
    });

    it("returns only the current user's established mutual matches", () => {
      insertSwipeDecision(database, A, USER, "like");
      insertSwipeDecision(database, B, USER, "like");
      insertSwipeDecision(database, C, USER, "like");

      const mutual = saveSwipeDecision(database, {
        profileId: A,
        action: "like",
      });

      saveSwipeDecision(database, {
        profileId: B,
        action: "pass",
      });

      saveSwipeDecision(database, {
        profileId: D,
        action: "like",
      });

      const response = getMutualMatches(database);

      expect(response).toEqual({
        matches: [mutual.match],
      });

      expect(response.matches).toHaveLength(1);

      expect(response.matches[0].profile)
        .toEqual(DISCOVERY_PROFILES[0]);

      expect(countMatches(database)).toBe(1);
    });

  });

});
