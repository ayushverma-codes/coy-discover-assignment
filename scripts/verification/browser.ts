import assert from "node:assert/strict";

import {
  mkdtempSync,
  rmSync,
  existsSync,
  readFileSync,
} from "node:fs";

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { connectDatabase } from "../../src/infrastructure/database/connection";
import { populateDemoData } from "../../src/features/discovery/server/seed/seed";

function hash(path: string): string | null {
  if (!existsSync(path)) {
    return null;
  }

  return createHash("sha256")
    .update(readFileSync(path))
    .digest("hex");
}

function main(): void {
  const protectedPaths = [
    "data/coy.sqlite",
  ];

  const before = protectedPaths.map(hash);

  const directory = mkdtempSync(
    join(tmpdir(), "coy-browser-tests-")
  );

  const databasePath = join(
    directory,
    "browser.sqlite"
  );

  try {
    const database = connectDatabase(databasePath);

    try {
      const result = populateDemoData(database);

      assert.equal(result.discoverableProfiles, 30);
      assert.equal(result.incomingLikes, 6);

      console.log("========== BROWSER TEST SETUP ==========");
      console.log("Isolated database initialized.");
      console.log("Discoverable profiles: 30");
      console.log("Private incoming likes: 6");
    } finally {
      database.close();
    }

    const result = spawnSync(
      process.execPath,
      [
        resolve("node_modules/@playwright/test/cli.js"),
        "test",
        "--config",
        "playwright.e2e.config.ts",
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          COY_DATABASE_PATH: databasePath,
          COY_E2E_RUN: "1",
        },
      }
    );

    if (result.error) {
      throw result.error;
    }

    assert.equal(
      result.status,
      0,
      "Browser tests failed."
    );

    console.log("BROWSER TESTS: PASS");

  } finally {
    rmSync(directory, {
      recursive: true,
      force: true,
    });

    assert.deepEqual(
      protectedPaths.map(hash),
      before,
      "Existing application databases were modified."
    );

    console.log("Temporary database removed.");
    console.log("Original database preserved: PASS");
  }
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
