import { describe, it, expect } from "vitest";
import { getSwipeDirection } from "@/features/discovery/client/swipe-gesture";

describe("Swipe gesture detection", () => {
  it("recognizes a right swipe as a like", () => {
    expect(getSwipeDirection(120, 5, 320))
      .toBe("like");
  });

  it("recognizes a left swipe as a pass", () => {
    expect(getSwipeDirection(-120, 5, 320))
      .toBe("pass");
  });

  it("ignores a movement below the threshold", () => {
    expect(getSwipeDirection(79, 0, 320))
      .toBeNull();
  });

  it("accepts a movement at the threshold", () => {
    expect(getSwipeDirection(80, 0, 320))
      .toBe("like");
  });

  it("ignores predominantly vertical movements", () => {
    expect(getSwipeDirection(90, 160, 320))
      .toBeNull();
  });

  it("ignores ambiguous diagonal movements", () => {
    expect(getSwipeDirection(100, 90, 320))
      .toBeNull();
  });

  it("caps the threshold at 110 pixels on wide cards", () => {
    expect(getSwipeDirection(110, 0, 800))
      .toBe("like");
  });

  it("rejects invalid card dimensions", () => {
    expect(getSwipeDirection(150, 0, 0))
      .toBeNull();
  });

  it("rejects non-finite coordinates", () => {
    expect(getSwipeDirection(NaN, 0, 320))
      .toBeNull();
  });

  it("enforces a minimum threshold on narrow cards", () => {
    expect(getSwipeDirection(71, 0, 200))
      .toBeNull();
  });

  it("accepts the minimum threshold on narrow cards", () => {
    expect(getSwipeDirection(-72, 0, 200))
      .toBe("pass");
  });
});
