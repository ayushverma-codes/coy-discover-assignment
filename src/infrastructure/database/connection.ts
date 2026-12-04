import "server-only";

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

import {
  SCHEMA_SQL,
  SCHEMA_VERSION,
} from "./schema";

export const DEFAULT_DATABASE_PATH = resolve(
  process.cwd(),
  "data",
  "coy.sqlite"
);

export function ensureDatabaseSchema(
  database: DatabaseSync
): void {
  database.exec("BEGIN IMMEDIATE");

  try {
    const result = database
      .prepare("PRAGMA user_version")
      .get();

    const version = Number(
      result?.user_version ?? 0
    );

    if (version > SCHEMA_VERSION) {
      throw new Error(
        `Unsupported database schema version: ${version}`
      );
    }

    if (version === 0) {
      database.exec(SCHEMA_SQL);

      database.exec(
        `PRAGMA user_version = ${SCHEMA_VERSION}`
      );
    } else if (version !== SCHEMA_VERSION) {
      throw new Error(
        `No migration available for schema version: ${version}`
      );
    }

    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function connectDatabase(
  databasePath: string = DEFAULT_DATABASE_PATH
): DatabaseSync {
  const isMemoryDatabase =
    databasePath === ":memory:";

  const location = isMemoryDatabase
    ? databasePath
    : resolve(/*turbopackIgnore: true*/ databasePath);

  if (!isMemoryDatabase) {
    mkdirSync(dirname(location), {
      recursive: true,
    });
  }

  const database = new DatabaseSync(location, {
    enableForeignKeyConstraints: true,
    timeout: 5000,
  });

  try {
    database.exec("PRAGMA foreign_keys = ON");
    database.exec("PRAGMA recursive_triggers = ON");

    if (!isMemoryDatabase) {
      database.exec("PRAGMA journal_mode = WAL");
    }

    ensureDatabaseSchema(database);

    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
