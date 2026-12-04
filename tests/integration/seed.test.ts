import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "vitest";

import type { DatabaseSync } from "node:sqlite";

import {
  connectDatabase,
} from "@/infrastructure/database/connection";

import {
  DEMO_VIEWER_ID,
  REQUIRED_PROFILE_COUNT,
  INITIAL_ADMIRER_COUNT,
} from "@/features/discovery/server/settings";

import {
  DEMO_DATASET,
  DISCOVERY_PROFILES,
  DEMO_VIEWER,
} from "@/features/discovery/server/seed/profiles";

import {
  checkDemoProfiles,
} from "@/features/discovery/server/seed/validate";

import {
  populateDemoData,
} from "@/features/discovery/server/seed/seed";

describe("Mock profile dataset", () => {

  it("contains 30 valid adult discovery profiles", () => {
    expect(DISCOVERY_PROFILES)
      .toHaveLength(REQUIRED_PROFILE_COUNT);

    expect(() =>
      checkDemoProfiles(DEMO_DATASET)
    ).not.toThrow();

    for (const profile of DISCOVERY_PROFILES) {
      expect(profile.age)
        .toBeGreaterThanOrEqual(18);

      expect(profile.name.length)
        .toBeGreaterThan(0);

      expect(profile.bio.length)
        .toBeGreaterThan(0);

      expect(profile.interests.length)
        .toBeGreaterThan(0);

      expect(
        profile.city || profile.college
      ).toBeTruthy();

      expect(profile.photoUrl).toBe(
        `/profiles/${profile.id}.svg`
      );
    }
  });

  it("contains unique profile identifiers", () => {
    const ids = DEMO_DATASET.map(
      (profile) => profile.id
    );

    expect(new Set(ids).size)
      .toBe(ids.length);

    expect(
      DISCOVERY_PROFILES.some(
        (profile) => profile.id === DEMO_VIEWER_ID
      )
    ).toBe(false);
  });

  it("rejects underage profiles", () => {
    const invalid = DEMO_DATASET.map(
      (profile, index) =>
        index === 1
          ? { ...profile, age: 17 }
          : profile
    );

    expect(() =>
      checkDemoProfiles(invalid)
    ).toThrow();
  });

  it("requires exactly one demo user", () => {
    expect(() =>
      checkDemoProfiles(DISCOVERY_PROFILES)
    ).toThrow(/Exactly one demo user/);
  });

  it("rejects duplicate profile IDs", () => {
    expect(() =>
      checkDemoProfiles([
        ...DEMO_DATASET,
        DISCOVERY_PROFILES[0],
      ])
    ).toThrow(/Duplicate profile IDs/);
  });

  it("rejects insufficient discoverable profiles", () => {
    expect(() =>
      checkDemoProfiles(
        DEMO_DATASET.slice(0, -1)
      )
    ).toThrow(/At least 30/);
  });

  it("rejects private fields in public profile data", () => {
    const invalid = [
      {
        ...DEMO_VIEWER,
        likedYou: true,
      },
      ...DISCOVERY_PROFILES,
    ];

    expect(() =>
      checkDemoProfiles(invalid)
    ).toThrow();
  });

});

describe("Database seeding", () => {
  let database: DatabaseSync;

  beforeEach(() => {
    database = connectDatabase(":memory:");
  });

  afterEach(() => {
    database.close();
  });

  it("seeds all profiles including the demo user", () => {
    const result = populateDemoData(database);

    expect(result.status)
      .toBe("initialized");

    expect(result.totalProfiles)
      .toBe(31);

    expect(result.discoverableProfiles)
      .toBe(30);

    const row = database.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(row?.count).toBe(31);

    const demo = database.prepare(`
      SELECT id
      FROM profiles
      WHERE id = ?
    `).get(DEMO_VIEWER_ID);

    expect(demo?.id)
      .toBe(DEMO_VIEWER_ID);
  });

  it("creates six distinct private incoming likes", () => {
    populateDemoData(database);

    const rows = database.prepare(`
      SELECT swiper_id, target_id, action
      FROM swipes
    `).all();

    expect(rows)
      .toHaveLength(INITIAL_ADMIRER_COUNT);

    expect(
      new Set(
        rows.map((row) => row.swiper_id)
      ).size
    ).toBe(INITIAL_ADMIRER_COUNT);

    for (const row of rows) {
      expect(row.target_id)
        .toBe(DEMO_VIEWER_ID);

      expect(row.swiper_id)
        .not.toBe(DEMO_VIEWER_ID);

      expect(row.action)
        .toBe("like");

      expect(
        DISCOVERY_PROFILES.some(
          (profile) => profile.id === row.swiper_id
        )
      ).toBe(true);
    }
  });

  it("starts without outgoing swipes or matches", () => {
    populateDemoData(database);

    const outgoing = database.prepare(`
      SELECT COUNT(*) AS count
      FROM swipes
      WHERE swiper_id = ?
    `).get(DEMO_VIEWER_ID);

    const matches = database.prepare(`
      SELECT COUNT(*) AS count
      FROM matches
    `).get();

    expect(outgoing?.count).toBe(0);
    expect(matches?.count).toBe(0);
  });

  it("preserves original incoming likes on reseeding", () => {
    populateDemoData(database);

    const first = database.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    const result = populateDemoData(database);

    expect(result.status)
      .toBe("already-initialized");

    const second = database.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    expect(second).toEqual(first);

    const profiles = database.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(profiles?.count).toBe(31);
  });

  it("preserves existing swipes and mutual matches", () => {
    populateDemoData(database);

    const incoming = database.prepare(`
      SELECT swiper_id
      FROM swipes
      WHERE target_id = ?
      LIMIT 1
    `).get(DEMO_VIEWER_ID);

    expect(incoming).toBeDefined();

    const profileId = String(incoming?.swiper_id);

    database.prepare(`
      INSERT INTO swipes (
        swiper_id,
        target_id,
        action
      )
      VALUES (?, ?, 'like')
    `).run(
      DEMO_VIEWER_ID,
      profileId
    );

    const anotherProfile = DISCOVERY_PROFILES.find(
      (profile) => profile.id !== profileId
    );

    expect(anotherProfile).toBeDefined();

    database.prepare(`
      INSERT INTO swipes (
        swiper_id,
        target_id,
        action
      )
      VALUES (?, ?, 'pass')
    `).run(
      DEMO_VIEWER_ID,
      anotherProfile!.id
    );

    const [firstId, secondId] = [
      DEMO_VIEWER_ID,
      profileId,
    ].sort();

    database.prepare(`
      INSERT INTO matches (
        user_one_id,
        user_two_id
      )
      VALUES (?, ?)
    `).run(firstId, secondId);

    const swipesBefore = database.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    const matchesBefore = database.prepare(`
      SELECT *
      FROM matches
      ORDER BY id
    `).all();

    populateDemoData(database);

    const swipesAfter = database.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    const matchesAfter = database.prepare(`
      SELECT *
      FROM matches
      ORDER BY id
    `).all();

    expect(swipesAfter)
      .toEqual(swipesBefore);

    expect(matchesAfter)
      .toEqual(matchesBefore);

    expect(matchesAfter)
      .toHaveLength(1);
  });

  it("rejects a partially initialized database", () => {
    database.exec(`
      INSERT INTO profiles (
        id,
        name,
        age,
        photo_url,
        bio,
        city,
        interests
      )
      VALUES (
        'incomplete-profile',
        'Test',
        23,
        '/profiles/placeholder.svg',
        'Incomplete database test',
        'Delhi',
        '["Music"]'
      )
    `);

    expect(() =>
      populateDemoData(database)
    ).toThrow(/expected seed dataset/);

    const rows = database.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(rows?.count).toBe(1);
  });

  it("rolls back all records if seeding fails", () => {
    database.exec(`
      CREATE TRIGGER simulate_seed_failure
      BEFORE INSERT ON swipes
      BEGIN
        SELECT RAISE(
          ABORT,
          'Simulated seed failure'
        );
      END;
    `);

    expect(() =>
      populateDemoData(database)
    ).toThrow(/Simulated seed failure/);

    const profiles = database.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    const swipes = database.prepare(`
      SELECT COUNT(*) AS count
      FROM swipes
    `).get();

    expect(profiles?.count).toBe(0);
    expect(swipes?.count).toBe(0);
  });

});
