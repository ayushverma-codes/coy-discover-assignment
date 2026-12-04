import {
  existsSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";

import { join, resolve } from "node:path";

import {
  connectDatabase,
  DEFAULT_DATABASE_PATH,
} from "../../src/infrastructure/database/connection";

import {
  DEMO_DATASET,
} from "../../src/features/discovery/server/seed/profiles";

import {
  checkDemoProfiles,
} from "../../src/features/discovery/server/seed/validate";

import {
  populateDemoData,
} from "../../src/features/discovery/server/seed/seed";

const colors = [
  ["#E7DFFF", "#A291CF"],
  ["#FFE2ED", "#CE86A3"],
  ["#FFE2D2", "#CD997A"],
  ["#DCECE5", "#86B09C"],
  ["#DCE8FC", "#8CA4CE"],
  ["#FFF0C5", "#C6A457"],
];

function ensureProfileImages(): number {
  const directory = resolve(
    process.cwd(),
    "public",
    "profiles"
  );

  mkdirSync(directory, { recursive: true });

  DEMO_DATASET.forEach((profile, index) => {
    const [background, foreground] =
      colors[index % colors.length];

    const initial = profile.name
      .charAt(0)
      .toUpperCase()
      .replace(/[^A-Z]/g, "") || "?";

    const filePath = join(
      directory,
      `${profile.id}.svg`
    );

    // Preserve existing or subsequently improved images.
    if (existsSync(filePath)) {
      return;
    }

    const svg = `
<svg xmlns="http://www.w3.org/2000/svg"
     width="600"
     height="800"
     viewBox="0 0 600 800">

  <rect width="600" height="800"
        fill="${background}"/>

  <circle cx="300" cy="260" r="125"
          fill="${foreground}"/>

  <path d="M65 800 V680
           Q65 430 300 430
           Q535 430 535 680
           V800 Z"
        fill="${foreground}"/>

  <circle cx="510" cy="110" r="45"
          fill="#FFFFFF" opacity="0.35"/>

  <circle cx="95" cy="140" r="25"
          fill="#FFFFFF" opacity="0.35"/>

  <text x="300" y="650"
        text-anchor="middle"
        font-family="Arial, sans-serif"
        font-size="120"
        font-weight="bold"
        fill="#FFFFFF">${initial}</text>
</svg>
`.trim();

    writeFileSync(filePath, svg, "utf8");
  });

  return DEMO_DATASET.filter((profile) =>
    existsSync(
      join(directory, `${profile.id}.svg`)
    )
  ).length;
}

function main(): void {
  console.log(
    "========== COY DATABASE INITIALIZATION =========="
  );

  checkDemoProfiles(DEMO_DATASET);

  const avatarCount = ensureProfileImages();

  if (avatarCount !== DEMO_DATASET.length) {
    throw new Error("Profile image generation incomplete.");
  }

  const database = connectDatabase();

  try {
    const result = populateDemoData(database);

    const matches = database.prepare(`
      SELECT COUNT(*) AS count
      FROM matches
    `).get();

    const integrity = database.prepare(`
      PRAGMA integrity_check
    `).get();

    const violations = database.prepare(`
      PRAGMA foreign_key_check
    `).all();

    if (
      integrity?.integrity_check !== "ok" ||
      violations.length > 0
    ) {
      throw new Error("Database integrity verification failed.");
    }

    console.log("Database:", DEFAULT_DATABASE_PATH);

    console.log(
      "Initialization status:",
      result.status
    );

    console.log(
      "Total profiles:",
      result.totalProfiles
    );

    console.log(
      "Discoverable profiles:",
      result.discoverableProfiles
    );

    console.log(
      "Seeded incoming likes:",
      result.incomingLikes
    );

    console.log(
      "Local avatar assets:",
      avatarCount
    );

    console.log(
      "Existing matches:",
      Number(matches?.count ?? 0)
    );

    console.log(
      "Database integrity:",
      integrity.integrity_check
    );

    console.log(
      "Foreign key violations:",
      violations.length
    );

    console.log("INITIALIZATION: PASS");
  } finally {
    database.close();
  }
}

try {
  main();
} catch (error) {
  console.error("INITIALIZATION: FAILED");
  console.error(error);
  process.exitCode = 1;
}
