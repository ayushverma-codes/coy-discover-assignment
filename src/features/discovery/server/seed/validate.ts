import "server-only";

import { z } from "zod";

import {
  DEMO_VIEWER_ID,
  MINIMUM_AGE,
  REQUIRED_PROFILE_COUNT,
} from "@/features/discovery/server/settings";

import type { PublicProfile } from "@/features/discovery/types";

const nonEmptyString = z.string().trim().min(1);

const profileSchema = z.object({
  id: nonEmptyString,
  name: nonEmptyString,
  age: z.number().int().min(MINIMUM_AGE),
  photoUrl: nonEmptyString,
  bio: nonEmptyString,
  city: nonEmptyString.nullable(),
  college: nonEmptyString.nullable(),
  interests: z.array(nonEmptyString).min(1),
})
.strict()
.refine(
  (profile) =>
    profile.city !== null || profile.college !== null,
  {
    message: "A city or college is required.",
  }
)
.refine(
  (profile) =>
    profile.photoUrl === `/profiles/${profile.id}.svg`,
  {
    message: "Invalid profile image path.",
  }
)
.refine(
  (profile) =>
    profile.id === DEMO_VIEWER_ID ||
    /^profile-[0-9]{3}$/.test(profile.id),
  {
    message: "Invalid profile identifier.",
  }
);

export function checkDemoProfiles(
  profiles: PublicProfile[]
): void {
  z.array(profileSchema).parse(profiles);

  const ids = profiles.map((profile) => profile.id);

  if (new Set(ids).size !== ids.length) {
    throw new Error("Duplicate profile IDs in seed data.");
  }

  const demoUsers = profiles.filter(
    (profile) => profile.id === DEMO_VIEWER_ID
  );

  if (demoUsers.length !== 1) {
    throw new Error("Exactly one demo user is required.");
  }

  if (profiles.length - 1 < REQUIRED_PROFILE_COUNT) {
    throw new Error(
      "At least 30 discoverable profiles are required."
    );
  }
}
