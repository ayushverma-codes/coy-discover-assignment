import "server-only";

import { z } from "zod";

import type {
  SwipeRequest,
} from "@/features/discovery/types";

import {
  ServiceError,
} from "@/features/discovery/server/services/errors";

const swipeDecisionSchema = z.object({
  profileId: z.string()
    .min(1)
    .max(128)
    .refine(value => value === value.trim()),

  action: z.enum([
    "like",
    "pass",
  ]),
}).strict();

export function parseSwipeDecision(
  input: unknown
): SwipeRequest {
  const result =
    swipeDecisionSchema.safeParse(input);

  if (!result.success) {
    throw new ServiceError(
      "INVALID_REQUEST",
      400,
      "Provide a valid profileId and an action of like or pass."
    );
  }

  return result.data;
}
