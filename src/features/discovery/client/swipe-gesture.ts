import type { SwipeAction } from "@/features/discovery/types";

export function getSwipeDirection(
  deltaX: number,
  deltaY: number,
  cardWidth: number
): SwipeAction | null {
  if (
    !Number.isFinite(deltaX) ||
    !Number.isFinite(deltaY) ||
    !Number.isFinite(cardWidth) ||
    cardWidth <= 0
  ) {
    return null;
  }

  const minimumSwipeDistance = Math.min(
    110,
    Math.max(72, cardWidth * 0.25)
  );

  if (Math.abs(deltaX) < minimumSwipeDistance) {
    return null;
  }

  // Avoid interpreting vertical scrolling as swiping.
  if (Math.abs(deltaX) <= Math.abs(deltaY) * 1.2) {
    return null;
  }

  return deltaX > 0 ? "like" : "pass";
}
