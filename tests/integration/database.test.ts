import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "vitest";

import type { DatabaseSync } from "node:sqlite";

import {
  mkdtempSync,
  rmSync,
} from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  connectDatabase,
  ensureDatabaseSchema,
} from "@/infrastructure/database/connection";

import {
  SCHEMA_VERSION,
} from "@/infrastructure/database/schema";

function insertProfile(
  database: DatabaseSync,
  id: string,
  age = 23,
  city: string | null = "Bengaluru",
  college: string | null = null,
  interests = JSON.stringify([
    "Music",
    "Reading",
  ])
): void {
  database.prepare(`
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
  `).run(
    id,
    `Test ${id}`,
    age,
    "/profiles/placeholder.svg",
    "Fictional database test profile.",
    city,
    college,
    interests
  );
}

function insertSwipe(
  database: DatabaseSync,
  swiperId: string,
  targetId: string,
  action: string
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

function insertMatch(
  database: DatabaseSync,
  userOneId: string,
  userTwoId: string
): void {
  database.prepare(`
    INSERT INTO matches (
      user_one_id,
      user_two_id
    )
    VALUES (?, ?)
  `).run(
    userOneId,
    userTwoId
  );
}

describe("SQLite database foundation", () => {
  let database: DatabaseSync;

  beforeEach(() => {
    database = connectDatabase(":memory:");
  });

  afterEach(() => {
    database.close();
  });

  it("creates all required database tables", () => {
    const rows = database.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
      ORDER BY name
    `).all();

    expect(rows.map((row) => row.name))
      .toEqual([
        "matches",
        "profiles",
        "swipes",
      ]);
  });

  it("sets the expected schema version", () => {
    const row = database
      .prepare("PRAGMA user_version")
      .get();

    expect(row?.user_version)
      .toBe(SCHEMA_VERSION);
  });

  it("enables foreign key enforcement", () => {
    const row = database
      .prepare("PRAGMA foreign_keys")
      .get();

    expect(row?.foreign_keys).toBe(1);
  });

  it("initializes repeatedly without losing data", () => {
    insertProfile(database, "profile-a");

    ensureDatabaseSchema(database);
    ensureDatabaseSchema(database);

    const row = database.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(row?.count).toBe(1);
  });

  it("rejects unsupported future schema versions", () => {
    database.exec("PRAGMA user_version = 999");

    expect(() => ensureDatabaseSchema(database))
      .toThrow(/Unsupported database schema version/);
  });

  it("accepts a valid adult profile", () => {
    insertProfile(database, "profile-a");

    const row = database.prepare(`
      SELECT id, age
      FROM profiles
      WHERE id = ?
    `).get("profile-a");

    expect(row?.id).toBe("profile-a");
    expect(row?.age).toBe(23);
  });

  it("accepts an adult aged exactly 18", () => {
    expect(() => {
      insertProfile(database, "profile-a", 18);
    }).not.toThrow();
  });

  it("rejects profiles younger than 18", () => {
    expect(() => {
      insertProfile(database, "profile-a", 17);
    }).toThrow();
  });

  it("rejects duplicate profile IDs", () => {
    insertProfile(database, "profile-a");

    expect(() => {
      insertProfile(database, "profile-a");
    }).toThrow();
  });

  it("requires a city or college", () => {
    expect(() => {
      insertProfile(
        database,
        "profile-a",
        23,
        null,
        null
      );
    }).toThrow();
  });

  it("accepts a college without a city", () => {
    expect(() => {
      insertProfile(
        database,
        "profile-a",
        23,
        null,
        "Fictional College"
      );
    }).not.toThrow();
  });

  it("rejects invalid interests JSON", () => {
    expect(() => {
      insertProfile(
        database,
        "profile-a",
        23,
        "Delhi",
        null,
        "invalid-json"
      );
    }).toThrow();
  });

  it("rejects interests that are not an array", () => {
    expect(() => {
      insertProfile(
        database,
        "profile-a",
        23,
        "Delhi",
        null,
        '{"interest":"Music"}'
      );
    }).toThrow();
  });

  it("rejects an empty interests array", () => {
    expect(() => {
      insertProfile(
        database,
        "profile-a",
        23,
        "Delhi",
        null,
        "[]"
      );
    }).toThrow();
  });

  it("records valid like and pass actions", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");
    insertProfile(database, "profile-c");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      database,
      "profile-a",
      "profile-c",
      "pass"
    );

    const rows = database.prepare(`
      SELECT action
      FROM swipes
      ORDER BY id
    `).all();

    expect(rows.map((row) => row.action))
      .toEqual(["like", "pass"]);
  });

  it("rejects invalid swipe actions", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    expect(() => {
      insertSwipe(
        database,
        "profile-a",
        "profile-b",
        "unknown"
      );
    }).toThrow();
  });

  it("rejects self-swipes", () => {
    insertProfile(database, "profile-a");

    expect(() => {
      insertSwipe(
        database,
        "profile-a",
        "profile-a",
        "like"
      );
    }).toThrow();
  });

  it("rejects swipes referencing unknown profiles", () => {
    insertProfile(database, "profile-a");

    expect(() => {
      insertSwipe(
        database,
        "profile-a",
        "unknown-profile",
        "like"
      );
    }).toThrow();
  });

  it("rejects duplicate swipe pairs", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    expect(() => {
      insertSwipe(
        database,
        "profile-a",
        "profile-b",
        "like"
      );
    }).toThrow();
  });

  it("prevents existing swipe decisions from changing", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    expect(() => {
      database.exec(`
        UPDATE swipes
        SET action = 'pass'
      `);
    }).toThrow(
      /Swipe decisions cannot be modified/
    );
  });

  it("prevents swipe history deletion", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "pass"
    );

    expect(() => {
      database.exec("DELETE FROM swipes");
    }).toThrow(
      /Swipe decisions cannot be deleted/
    );
  });

  it("rejects a match when neither user has liked", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    expect(() => {
      insertMatch(
        database,
        "profile-a",
        "profile-b"
      );
    }).toThrow(
      /Match requires reciprocal likes/
    );
  });

  it("rejects a match based on a one-sided like", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    expect(() => {
      insertMatch(
        database,
        "profile-a",
        "profile-b"
      );
    }).toThrow(
      /Match requires reciprocal likes/
    );
  });

  it("rejects a match when one user passed", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      database,
      "profile-b",
      "profile-a",
      "pass"
    );

    expect(() => {
      insertMatch(
        database,
        "profile-a",
        "profile-b"
      );
    }).toThrow(
      /Match requires reciprocal likes/
    );
  });

  it("accepts a match with two reciprocal likes", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      database,
      "profile-b",
      "profile-a",
      "like"
    );

    expect(() => {
      insertMatch(
        database,
        "profile-a",
        "profile-b"
      );
    }).not.toThrow();

    const row = database.prepare(`
      SELECT COUNT(*) AS count
      FROM matches
    `).get();

    expect(row?.count).toBe(1);
  });

  it("rejects duplicate mutual matches", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      database,
      "profile-b",
      "profile-a",
      "like"
    );

    insertMatch(
      database,
      "profile-a",
      "profile-b"
    );

    expect(() => {
      insertMatch(
        database,
        "profile-a",
        "profile-b"
      );
    }).toThrow();
  });

  it("rejects reversed duplicate match pairs", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      database,
      "profile-b",
      "profile-a",
      "like"
    );

    insertMatch(
      database,
      "profile-a",
      "profile-b"
    );

    expect(() => {
      insertMatch(
        database,
        "profile-b",
        "profile-a"
      );
    }).toThrow();
  });

  it("rejects self-matches", () => {
    insertProfile(database, "profile-a");

    expect(() => {
      insertMatch(
        database,
        "profile-a",
        "profile-a"
      );
    }).toThrow();
  });

  it("prevents existing match pairs from changing", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");
    insertProfile(database, "profile-c");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      database,
      "profile-b",
      "profile-a",
      "like"
    );

    insertMatch(
      database,
      "profile-a",
      "profile-b"
    );

    expect(() => {
      database.exec(`
        UPDATE matches
        SET user_two_id = 'profile-c'
      `);
    }).toThrow(
      /Existing matches cannot be modified/
    );
  });

  it("rolls back a failed database transaction", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    database.exec("BEGIN IMMEDIATE");

    try {
      insertSwipe(
        database,
        "profile-a",
        "profile-b",
        "like"
      );

      insertMatch(
        database,
        "profile-a",
        "profile-b"
      );

      database.exec("COMMIT");

      throw new Error(
        "Invalid match unexpectedly accepted"
      );
    } catch (error) {
      database.exec("ROLLBACK");

      expect(String(error))
        .toContain("Match requires reciprocal likes");
    }

    const row = database.prepare(`
      SELECT COUNT(*) AS count
      FROM swipes
    `).get();

    expect(row?.count).toBe(0);
  });

  it("reports no foreign key violations", () => {
    insertProfile(database, "profile-a");
    insertProfile(database, "profile-b");

    insertSwipe(
      database,
      "profile-a",
      "profile-b",
      "like"
    );

    const violations = database.prepare(`
      PRAGMA foreign_key_check
    `).all();

    expect(violations).toEqual([]);
  });
});

describe("Persistent SQLite storage", () => {
  it("preserves swipes and matches after reopening", () => {
    const directory = mkdtempSync(
      join(tmpdir(), "coy-db-test-")
    );

    const databasePath = join(
      directory,
      "test.sqlite"
    );

    try {
      const firstConnection =
        connectDatabase(databasePath);

      try {
        insertProfile(
          firstConnection,
          "profile-a"
        );

        insertProfile(
          firstConnection,
          "profile-b"
        );

        insertSwipe(
          firstConnection,
          "profile-a",
          "profile-b",
          "like"
        );

        insertSwipe(
          firstConnection,
          "profile-b",
          "profile-a",
          "like"
        );

        insertMatch(
          firstConnection,
          "profile-a",
          "profile-b"
        );
      } finally {
        firstConnection.close();
      }

      const secondConnection =
        connectDatabase(databasePath);

      try {
        const swipes = secondConnection.prepare(`
          SELECT COUNT(*) AS count
          FROM swipes
        `).get();

        const matches = secondConnection.prepare(`
          SELECT COUNT(*) AS count
          FROM matches
        `).get();

        expect(swipes?.count).toBe(2);
        expect(matches?.count).toBe(1);
      } finally {
        secondConnection.close();
      }
    } finally {
      rmSync(directory, {
        recursive: true,
        force: true,
      });
    }
  });
});
