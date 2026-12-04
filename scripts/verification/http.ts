import assert from "node:assert/strict";

import {
  spawn,
  type ChildProcess,
} from "node:child_process";

import {
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";

import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import {
  connectDatabase,
  DEFAULT_DATABASE_PATH,
} from "../../src/infrastructure/database/connection";

import {
  populateDemoData,
} from "../../src/features/discovery/server/seed/seed";

import {
  DEMO_VIEWER_ID,
} from "../../src/features/discovery/server/settings";

import type {
  FeedResponse,
  MatchesResponse,
  SwipeAction,
  SwipeResponse,
  ApiErrorResponse,
} from "../../src/features/discovery/types";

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

const HOST = "127.0.0.1";

type SwipeBody =
  SwipeResponse | ApiErrorResponse;

type SwipeResult = {
  status: number;
  body: SwipeBody;
};

function hashFile(path: string): string {
  return createHash("sha256")
    .update(readFileSync(path))
    .digest("hex");
}

function getAvailablePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();

    server.once("error", reject);

    server.listen(0, HOST, () => {
      const address = server.address();

      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not allocate local port."));
        return;
      }

      const port = address.port;

      server.close(error => {
        if (error) {
          reject(error);
        } else {
          resolvePort(port);
        }
      });
    });
  });
}

function hasExited(child: ChildProcess): boolean {
  return (
    child.pid === undefined ||
    child.exitCode !== null ||
    child.signalCode !== null
  );
}

async function stopServer(
  child: ChildProcess
): Promise<void> {
  if (hasExited(child)) {
    return;
  }

  child.kill("SIGTERM");

  for (let i = 0; i < 50; i++) {
    if (hasExited(child)) {
      return;
    }

    await delay(100);
  }

  child.kill("SIGKILL");

  for (let i = 0; i < 30; i++) {
    if (hasExited(child)) {
      return;
    }

    await delay(100);
  }

  throw new Error("Could not stop audit server.");
}

async function startServer(
  port: number,
  databasePath: string
): Promise<ChildProcess> {

  const child = spawn(
    process.execPath,
    [
      resolve("node_modules/next/dist/bin/next"),
      "start",
      "--hostname",
      HOST,
      "--port",
      String(port),
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: "production",
        COY_DATABASE_PATH: databasePath,
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let logs = "";
  let launchError: Error | null = null;

  child.on("error", error => {
    launchError = error;
  });

  child.stdout?.on("data", chunk => {
    logs = (logs + String(chunk)).slice(-8000);
  });

  child.stderr?.on("data", chunk => {
    logs = (logs + String(chunk)).slice(-8000);
  });

  const base = `http://${HOST}:${port}`;

  try {
    for (let i = 0; i < 100; i++) {
      if (launchError) {
        throw launchError;
      }

      if (hasExited(child)) {
        throw new Error("Production server exited early.");
      }

      try {
        const response = await fetch(`${base}/feed`, {
          signal: AbortSignal.timeout(1000),
          cache: "no-store",
        });

        const status = response.status;

        await response.text();

        if (status === 200 && !hasExited(child)) {
          return child;
        }
      } catch {
        // The server may still be starting.
      }

      await delay(100);
    }

    throw new Error("Production server did not become ready.");

  } catch (error) {
    console.error(logs);
    await stopServer(child);
    throw error;
  }
}

function assertNoCache(response: Response): void {
  assert.ok(
    response.headers
      .get("cache-control")
      ?.includes("no-store")
  );

  assert.ok(
    response.headers
      .get("content-type")
      ?.includes("application/json")
  );
}

async function getDiscoverFeed(
  base: string
): Promise<FeedResponse> {
  const response = await fetch(`${base}/feed`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  assert.equal(response.status, 200);
  assertNoCache(response);

  const body = await response.json() as FeedResponse;

  assert.deepEqual(Object.keys(body), ["profiles"]);

  for (const profile of body.profiles) {
    assert.deepEqual(
      Object.keys(profile).sort(),
      PUBLIC_PROFILE_KEYS
    );

    assert.notEqual(profile.id, DEMO_VIEWER_ID);
    assert.ok(profile.age >= 18);
  }

  return body;
}

async function getMutualMatches(
  base: string
): Promise<MatchesResponse> {
  const response = await fetch(`${base}/matches`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  assert.equal(response.status, 200);
  assertNoCache(response);

  const body =
    await response.json() as MatchesResponse;

  assert.deepEqual(Object.keys(body), ["matches"]);

  for (const match of body.matches) {
    assert.deepEqual(
      Object.keys(match).sort(),
      ["createdAt", "id", "profile"]
    );

    assert.deepEqual(
      Object.keys(match.profile).sort(),
      PUBLIC_PROFILE_KEYS
    );
  }

  return body;
}

async function swipe(
  base: string,
  profileId: string,
  action: SwipeAction
): Promise<SwipeResult> {
  const response = await fetch(`${base}/swipe`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      profileId,
      action,
    }),
    signal: AbortSignal.timeout(10000),
  });

  assertNoCache(response);

  const body = await response.json() as SwipeBody;

  return {
    status: response.status,
    body,
  };
}

function assertNoMatch(result: SwipeResult): void {
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, NO_MATCH);
}

async function main(): Promise<void> {
  console.log("========== PRODUCTION HTTP AUDIT ==========");

  const originalHash = hashFile(DEFAULT_DATABASE_PATH);

  const directory = mkdtempSync(
    join(tmpdir(), "coy-http-audit-")
  );

  const testDatabase = join(
    directory,
    "isolated.sqlite"
  );

  let child: ChildProcess | undefined;

  try {
    const database = connectDatabase(testDatabase);

    let admirers: string[] = [];
    let ordinary: string[] = [];

    try {
      const result = populateDemoData(database);

      assert.equal(result.totalProfiles, 31);
      assert.equal(result.incomingLikes, 6);

      admirers = database.prepare(`
        SELECT swiper_id
        FROM swipes
        WHERE target_id = ?
          AND action = 'like'
        ORDER BY swiper_id
      `).all(DEMO_VIEWER_ID)
        .map(row => String(row.swiper_id));

      ordinary = database.prepare(`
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
      `).all(
        DEMO_VIEWER_ID,
        DEMO_VIEWER_ID
      ).map(row => String(row.id));

      assert.equal(admirers.length, 6);
      assert.equal(ordinary.length, 24);

    } finally {
      database.close();
    }

    console.log("[PASS] Isolated database initialized");

    // Private identities are used only internally
    // to construct controlled test scenarios.
    // They are never printed.

    const port = await getAvailablePort();
    const base = `http://${HOST}:${port}`;

    child = await startServer(port, testDatabase);

    console.log("[PASS] Production server started");

    // --------------------------------------------------
    // 1. Initial feed and privacy
    // --------------------------------------------------

    const initialFeed = await getDiscoverFeed(base);

    assert.equal(initialFeed.profiles.length, 30);
    assert.deepEqual(await getMutualMatches(base), {
      matches: [],
    });

    console.log("[PASS] Initial feed and public field privacy");

    // --------------------------------------------------
    // 2. Pass responses must not expose incoming interest
    // --------------------------------------------------

    const admirerPass = await swipe(
      base,
      admirers[0],
      "pass"
    );

    const ordinaryPass = await swipe(
      base,
      ordinary[0],
      "pass"
    );

    assertNoMatch(admirerPass);
    assertNoMatch(ordinaryPass);

    assert.deepEqual(admirerPass, ordinaryPass);

    console.log("[PASS] Admirer and non-admirer pass privacy");

    // --------------------------------------------------
    // 3. One-sided like
    // --------------------------------------------------

    assertNoMatch(
      await swipe(base, ordinary[1], "like")
    );

    assert.deepEqual(await getMutualMatches(base), {
      matches: [],
    });

    console.log("[PASS] One-sided like creates no match");

    // --------------------------------------------------
    // 4. Concurrent identical mutual-like requests
    // --------------------------------------------------

    const duplicateResults = await Promise.all(
      Array.from(
        { length: 8 },
        () => swipe(base, admirers[1], "like")
      )
    );

    const first = duplicateResults[0];

    assert.equal(first.status, 200);

    assert.ok(
      first.body.success && first.body.matched
    );

    const originalMatch = first.body.match;

    assert.equal(
      originalMatch.profile.id,
      admirers[1]
    );

    for (const result of duplicateResults) {
      assert.deepEqual(result, first);
    }

    assert.deepEqual(
      await getMutualMatches(base),
      { matches: [originalMatch] }
    );

    console.log("[PASS] Eight concurrent identical requests");
    console.log("[PASS] Exactly one mutual match");

    // --------------------------------------------------
    // 5. Concurrent conflicting decisions
    // --------------------------------------------------

    const conflicts = await Promise.all([
      swipe(base, ordinary[2], "like"),
      swipe(base, ordinary[2], "pass"),
    ]);

    assert.deepEqual(
      conflicts.map(result => result.status).sort(),
      [200, 409]
    );

    const accepted = conflicts.find(
      result => result.status === 200
    );

    const rejected = conflicts.find(
      result => result.status === 409
    );

    assert.ok(accepted);
    assert.ok(rejected);

    assertNoMatch(accepted);

    assert.deepEqual(rejected.body, {
      success: false,
      error: {
        code: "SWIPE_CONFLICT",
        message: "This profile has already been swiped on.",
      },
    });

    console.log("[PASS] Concurrent conflicting decisions");

    // --------------------------------------------------
    // 6. Feed state before restart
    // --------------------------------------------------

    const consumed = new Set([
      admirers[0],
      ordinary[0],
      ordinary[1],
      admirers[1],
      ordinary[2],
    ]);

    const feedBeforeRestart = await getDiscoverFeed(base);

    assert.equal(
      feedBeforeRestart.profiles.length,
      25
    );

    assert.deepEqual(
      feedBeforeRestart.profiles,
      initialFeed.profiles.filter(
        profile => !consumed.has(profile.id)
      )
    );

    const matchesBeforeRestart =
      await getMutualMatches(base);

    console.log("[PASS] Swiped profiles permanently excluded");

    // --------------------------------------------------
    // 7. Verify persistence after process restart
    // --------------------------------------------------

    await stopServer(child);
    child = undefined;

    child = await startServer(port, testDatabase);

    assert.deepEqual(
      await getDiscoverFeed(base),
      feedBeforeRestart
    );

    assert.deepEqual(
      await getMutualMatches(base),
      matchesBeforeRestart
    );

    const replay = await swipe(
      base,
      admirers[1],
      "like"
    );

    assert.deepEqual(replay, first);

    console.log("[PASS] Feed persists after server restart");
    console.log("[PASS] Matches persist after server restart");
    console.log("[PASS] Idempotency persists after restart");

    // --------------------------------------------------
    // 8. Exhaust the remaining feed
    // --------------------------------------------------

    for (const profile of feedBeforeRestart.profiles) {
      assertNoMatch(
        await swipe(base, profile.id, "pass")
      );
    }

    assert.deepEqual(
      await getDiscoverFeed(base),
      { profiles: [] }
    );

    assert.deepEqual(
      await getMutualMatches(base),
      matchesBeforeRestart
    );

    console.log("[PASS] Empty feed after all 30 profiles");

    // --------------------------------------------------
    // 9. Verify final database integrity
    // --------------------------------------------------

    await stopServer(child);
    child = undefined;

    const finalDb = connectDatabase(testDatabase);

    try {
      const outgoing = finalDb.prepare(`
        SELECT COUNT(*) AS count
        FROM swipes
        WHERE swiper_id = ?
      `).get(DEMO_VIEWER_ID);

      const incoming = finalDb.prepare(`
        SELECT COUNT(*) AS count
        FROM swipes
        WHERE target_id = ?
          AND action = 'like'
      `).get(DEMO_VIEWER_ID);

      const matches = finalDb.prepare(`
        SELECT COUNT(*) AS count
        FROM matches
      `).get();

      const integrity = finalDb.prepare(
        "PRAGMA integrity_check"
      ).get();

      const violations = finalDb.prepare(
        "PRAGMA foreign_key_check"
      ).all();

      assert.equal(outgoing?.count, 30);
      assert.equal(incoming?.count, 6);
      assert.equal(matches?.count, 1);

      assert.equal(
        integrity?.integrity_check,
        "ok"
      );

      assert.equal(violations.length, 0);

      console.log("[PASS] Outgoing swipes: 30");
      console.log("[PASS] Private incoming likes: 6");
      console.log("[PASS] Mutual matches: 1");
      console.log("[PASS] Database integrity");
      console.log("[PASS] Zero foreign key violations");

    } finally {
      finalDb.close();
    }

  } finally {
    if (child) {
      await stopServer(child);
    }

    rmSync(directory, {
      recursive: true,
      force: true,
    });

    console.log("Temporary database cleaned up");

    assert.equal(
      hashFile(DEFAULT_DATABASE_PATH),
      originalHash,
      "Original application database was modified."
    );

    console.log("[PASS] Original database SHA-256 unchanged");
  }

  console.log("");
  console.log("========== PRODUCTION HTTP AUDIT: PASS ==========");
}

main().catch(error => {
  console.error("PRODUCTION HTTP AUDIT: FAILED");
  console.error(error);
  process.exitCode = 1;
});
