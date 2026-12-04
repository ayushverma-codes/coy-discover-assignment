import "server-only";

import { existsSync } from "node:fs";
import { resolve } from "node:path";

import type {
  DatabaseSync,
} from "node:sqlite";

import {
  connectDatabase,
  DEFAULT_DATABASE_PATH,
} from "@/infrastructure/database/connection";

import {
  DEMO_VIEWER_ID,
} from "@/features/discovery/server/settings";

import {
  sendJson,
  sendApiError,
} from "./responses";

function resolveDatabasePath(): string {
  return resolve(
    process.env.COY_DATABASE_PATH ||
    DEFAULT_DATABASE_PATH
  );
}

export function usingDatabase<T>(
  operation: (database: DatabaseSync) => T
): T {
  const databasePath = resolveDatabasePath();

  // Do not silently create an empty application database.
  if (!existsSync(databasePath)) {
    throw new Error(
      "Application database has not been initialized."
    );
  }

  const database = connectDatabase(databasePath);

  try {
    const currentUser = database.prepare(`
      SELECT id
      FROM profiles
      WHERE id = ?
    `).get(DEMO_VIEWER_ID);

    if (!currentUser) {
      throw new Error(
        "Application database has not been seeded."
      );
    }

    return operation(database);

  } finally {
    database.close();
  }
}

export function respondWithDatabase<T>(
  operation: (database: DatabaseSync) => T
): Response {
  try {
    const result = usingDatabase(operation);

    return sendJson(result);

  } catch (error) {
    return sendApiError(error);
  }
}
