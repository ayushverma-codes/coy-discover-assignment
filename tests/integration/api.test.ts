import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";

import {
  mkdtempSync,
  rmSync,
  existsSync,
} from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  connectDatabase,
} from "@/infrastructure/database/connection";

import {
  populateDemoData,
} from "@/features/discovery/server/seed/seed";

import {
  DEMO_VIEWER_ID,
} from "@/features/discovery/server/settings";

import {
  GET as getFeedRoute,
} from "@/app/feed/route";

import {
  POST as postSwipeRoute,
} from "@/app/swipe/route";

import {
  GET as getMatchesRoute,
} from "@/app/matches/route";

const NO_MATCH = {
  success: true,
  matched: false,
  match: null,
};

const PUBLIC_PROFILE_KEYS = [
  "age",
  "bio",
  "city",
  "college",
  "id",
  "interests",
  "name",
  "photoUrl",
];

function swipeRequest(
  body: unknown
): Request {
  return new Request(
    "http://localhost/swipe",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }
  );
}

function expectNoCache(
  response: Response
): void {
  expect(
    response.headers.get("cache-control")
  ).toContain("no-store");

  expect(
    response.headers.get("content-type")
  ).toContain("application/json");
}

describe("Discover HTTP route handlers", () => {
  let directory: string;
  let databasePath: string;

  let admirerId: string;
  let ordinaryProfileId: string;

  beforeEach(() => {
    directory = mkdtempSync(
      join(tmpdir(), "coy-api-test-")
    );

    databasePath = join(
      directory,
      "test.sqlite"
    );

    vi.stubEnv(
      "COY_DATABASE_PATH",
      databasePath
    );

    const database = connectDatabase(databasePath);

    try {
      populateDemoData(database);

      const admirer = database.prepare(`
        SELECT swiper_id
        FROM swipes
        WHERE target_id = ?
          AND action = 'like'
        ORDER BY swiper_id
        LIMIT 1
      `).get(DEMO_VIEWER_ID);

      const ordinary = database.prepare(`
        SELECT p.id
        FROM profiles AS p
        WHERE p.id <> ?
          AND NOT EXISTS (
            SELECT 1
            FROM swipes AS s
            WHERE s.swiper_id = p.id
              AND s.target_id = ?
              AND s.action = 'like'
          )
        ORDER BY p.id
        LIMIT 1
      `).get(
        DEMO_VIEWER_ID,
        DEMO_VIEWER_ID
      );

      expect(admirer).toBeDefined();
      expect(ordinary).toBeDefined();

      admirerId = String(
        admirer?.swiper_id
      );

      ordinaryProfileId = String(
        ordinary?.id
      );

    } finally {
      database.close();
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();

    rmSync(directory, {
      recursive: true,
      force: true,
    });
  });

  it("GET /feed returns 30 public profiles without private fields", async () => {
    const response = getFeedRoute();

    expect(response.status).toBe(200);

    expectNoCache(response);

    const body = await response.json();

    expect(
      Object.keys(body)
    ).toEqual(["profiles"]);

    expect(body.profiles)
      .toHaveLength(30);

    for (const profile of body.profiles) {
      expect(
        Object.keys(profile).sort()
      ).toEqual(PUBLIC_PROFILE_KEYS);

      expect(profile.id)
        .not.toBe(DEMO_VIEWER_ID);

      expect(profile.age)
        .toBeGreaterThanOrEqual(18);
    }

    expect(
      body.profiles.map(
        (profile: { id: string }) => profile.id
      )
    ).toContain(admirerId);
  });

  it("GET /matches does not expose pending admirers", async () => {
    const response = getMatchesRoute();

    expect(response.status).toBe(200);

    expectNoCache(response);

    expect(
      await response.json()
    ).toEqual({
      matches: [],
    });
  });

  it("POST /swipe returns identical pass responses for admirers and non-admirers", async () => {
    const first = await postSwipeRoute(
      swipeRequest({
        profileId: admirerId,
        action: "pass",
      })
    );

    const second = await postSwipeRoute(
      swipeRequest({
        profileId: ordinaryProfileId,
        action: "pass",
      })
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    expectNoCache(first);
    expectNoCache(second);

    expect(
      await first.json()
    ).toEqual(NO_MATCH);

    expect(
      await second.json()
    ).toEqual(NO_MATCH);

    const feed =
      await getFeedRoute().json();

    expect(feed.profiles)
      .toHaveLength(28);

    const ids = feed.profiles.map(
      (profile: { id: string }) => profile.id
    );

    expect(ids)
      .not.toContain(admirerId);

    expect(ids)
      .not.toContain(ordinaryProfileId);

    expect(
      await getMatchesRoute().json()
    ).toEqual({
      matches: [],
    });
  });

  it("POST /swipe records a non-mutual like without creating a match", async () => {
    const response = await postSwipeRoute(
      swipeRequest({
        profileId: ordinaryProfileId,
        action: "like",
      })
    );

    expect(response.status).toBe(200);

    expect(
      await response.json()
    ).toEqual(NO_MATCH);

    const feed =
      await getFeedRoute().json();

    expect(feed.profiles)
      .toHaveLength(29);

    expect(
      await getMatchesRoute().json()
    ).toEqual({
      matches: [],
    });
  });

  it("POST /swipe reveals only an established mutual match", async () => {
    const response = await postSwipeRoute(
      swipeRequest({
        profileId: admirerId,
        action: "like",
      })
    );

    expect(response.status).toBe(200);

    const body = await response.json();

    expect(body.success).toBe(true);
    expect(body.matched).toBe(true);

    expect(body.match.profile.id)
      .toBe(admirerId);

    expect(
      Object.keys(body.match).sort()
    ).toEqual([
      "createdAt",
      "id",
      "profile",
    ]);

    expect(
      Object.keys(body.match.profile).sort()
    ).toEqual(PUBLIC_PROFILE_KEYS);

    expect(
      await getMatchesRoute().json()
    ).toEqual({
      matches: [body.match],
    });

    const feed =
      await getFeedRoute().json();

    expect(feed.profiles)
      .toHaveLength(29);
  });

  it("handles identical match requests without duplicate records", async () => {
    const payload = {
      profileId: admirerId,
      action: "like",
    };

    const first = await postSwipeRoute(
      swipeRequest(payload)
    );

    const second = await postSwipeRoute(
      swipeRequest(payload)
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    const firstBody = await first.json();
    const secondBody = await second.json();

    expect(firstBody.matched)
      .toBe(true);

    expect(secondBody)
      .toEqual(firstBody);

    const body =
      await getMatchesRoute().json();

    expect(body.matches)
      .toHaveLength(1);

    const database = connectDatabase(databasePath);

    try {
      const row = database.prepare(`
        SELECT COUNT(*) AS count
        FROM swipes
        WHERE swiper_id = ?
      `).get(DEMO_VIEWER_ID);

      expect(row?.count).toBe(1);
    } finally {
      database.close();
    }
  });

  it("rejects conflicting repeated decisions with HTTP 409", async () => {
    const first = await postSwipeRoute(
      swipeRequest({
        profileId: admirerId,
        action: "pass",
      })
    );

    expect(first.status).toBe(200);

    const second = await postSwipeRoute(
      swipeRequest({
        profileId: admirerId,
        action: "like",
      })
    );

    expect(second.status).toBe(409);

    expectNoCache(second);

    expect(
      await second.json()
    ).toMatchObject({
      success: false,
      error: {
        code: "SWIPE_CONFLICT",
      },
    });

    expect(
      await getMatchesRoute().json()
    ).toEqual({
      matches: [],
    });
  });

  it("rejects invalid input and client-supplied identity fields", async () => {
    const invalidInputs = [
      {},
      {
        profileId: admirerId,
        action: "invalid",
      },
      {
        profileId: admirerId,
        action: "like",
        userId: ordinaryProfileId,
      },
      {
        profileId: admirerId,
        action: "like",
        matched: true,
      },
    ];

    for (const input of invalidInputs) {
      const response =
        await postSwipeRoute(
          swipeRequest(input)
        );

      expect(response.status)
        .toBe(400);

      expect(
        await response.json()
      ).toMatchObject({
        success: false,
        error: {
          code: "INVALID_REQUEST",
        },
      });
    }

    const feed =
      await getFeedRoute().json();

    expect(feed.profiles)
      .toHaveLength(30);
  });

  it("rejects malformed JSON without exposing parsing details", async () => {
    const request = new Request(
      "http://localhost/swipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: '{"profileId":',
      }
    );

    const response =
      await postSwipeRoute(request);

    expect(response.status).toBe(400);

    expectNoCache(response);

    expect(
      await response.json()
    ).toEqual({
      success: false,
      error: {
        code: "INVALID_REQUEST",
        message: "Malformed JSON request body.",
      },
    });
  });

  it("rejects unsupported request content types", async () => {
    const request = new Request(
      "http://localhost/swipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
        },
        body: JSON.stringify({
          profileId: admirerId,
          action: "like",
        }),
      }
    );

    const response =
      await postSwipeRoute(request);

    expect(response.status).toBe(400);

    expect(
      await response.json()
    ).toMatchObject({
      success: false,
      error: {
        code: "INVALID_REQUEST",
      },
    });
  });

  it("rejects unknown profiles and self-swipes", async () => {
    const unknown =
      await postSwipeRoute(
        swipeRequest({
          profileId: "unknown-profile",
          action: "like",
        })
      );

    expect(unknown.status).toBe(404);

    expect(
      await unknown.json()
    ).toMatchObject({
      success: false,
      error: {
        code: "PROFILE_NOT_FOUND",
      },
    });

    const self =
      await postSwipeRoute(
        swipeRequest({
          profileId: DEMO_VIEWER_ID,
          action: "like",
        })
      );

    expect(self.status).toBe(400);

    expect(
      await self.json()
    ).toMatchObject({
      success: false,
      error: {
        code: "SELF_SWIPE_NOT_ALLOWED",
      },
    });
  });

  it("does not silently create a missing application database", async () => {
    const missingPath = join(
      directory,
      "missing.sqlite"
    );

    vi.stubEnv(
      "COY_DATABASE_PATH",
      missingPath
    );

    vi.spyOn(console, "error")
      .mockImplementation(() => {});

    const response = getFeedRoute();

    expect(response.status).toBe(500);

    expectNoCache(response);

    expect(
      await response.json()
    ).toEqual({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Please try again.",
      },
    });

    expect(
      existsSync(missingPath)
    ).toBe(false);
  });

  it("sanitizes database errors and rolls back failed matching operations", async () => {
    const database = connectDatabase(databasePath);

    try {
      database.exec(`
        CREATE TRIGGER simulate_api_failure
        BEFORE INSERT ON matches
        BEGIN
          SELECT RAISE(
            ABORT,
            'PRIVATE_INTERNAL_DATABASE_ERROR'
          );
        END;
      `);
    } finally {
      database.close();
    }

    vi.spyOn(console, "error")
      .mockImplementation(() => {});

    const response = await postSwipeRoute(
      swipeRequest({
        profileId: admirerId,
        action: "like",
      })
    );

    expect(response.status).toBe(500);

    expectNoCache(response);

    const body = await response.text();

    expect(body)
      .not.toContain(
        "PRIVATE_INTERNAL_DATABASE_ERROR"
      );

    expect(body)
      .not.toContain(databasePath);

    expect(JSON.parse(body)).toEqual({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Please try again.",
      },
    });

    const feed =
      await getFeedRoute().json();

    expect(feed.profiles)
      .toHaveLength(30);

    expect(
      await getMatchesRoute().json()
    ).toEqual({
      matches: [],
    });
  });

});
