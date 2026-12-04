import {
  test,
  expect,
  type Page,
} from "@playwright/test";

import type {
  FeedResponse,
  MatchesResponse,
  PublicProfile,
  PublicMatch,
  SwipeResponse,
} from "../../src/features/discovery/types";

async function getDiscoverFeed(page: Page): Promise<PublicProfile[]> {
  const response = await page.request.get("/feed");

  expect(response.status()).toBe(200);

  const body = await response.json() as FeedResponse;

  return body.profiles;
}

async function getMutualMatches(page: Page): Promise<PublicMatch[]> {
  const response = await page.request.get("/matches");

  expect(response.status()).toBe(200);

  const body = await response.json() as MatchesResponse;

  return body.matches;
}

async function expectCurrentProfile(
  page: Page,
  profiles: PublicProfile[]
): Promise<void> {
  if (profiles.length === 0) {
    await expect(
      page.getByRole("heading", {
        name: "You're all caught up!",
      })
    ).toBeVisible();

    await expect(
      page.locator(".profile-card")
    ).toHaveCount(0);

    return;
  }

  const profile = profiles[0];

  await expect(
    page.getByRole("heading", {
      name: `${profile.name}, ${profile.age}`,
      exact: true,
    })
  ).toBeVisible();

  await expect(
    page.locator(".profile-card")
  ).toHaveCount(1);

  const noun = profiles.length === 1
    ? "profile"
    : "profiles";

  await expect(
    page.getByText(
      `${profiles.length} ${noun} remaining`,
      { exact: true }
    )
  ).toBeVisible();
}

async function touchSwipe(
  page: Page,
  deltaX: number
): Promise<void> {
  const card = page.locator(".swipe-card-motion");

  const bounds = await card.boundingBox();

  if (!bounds) {
    throw new Error("Swipe card not visible.");
  }

  const x = Math.round(bounds.x + bounds.width / 2);
  const y = Math.round(bounds.y + bounds.height / 3);

  const session = await page.context()
    .newCDPSession(page);

  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });

    for (let step = 1; step <= 8; step++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{
          x: x + deltaX * step / 8,
          y,
        }],
      });
    }

    if (Math.abs(deltaX) >= 120) {
      const stamp = page.locator(
        deltaX > 0 ? ".stamp-like" : ".stamp-pass"
      );

      await expect(stamp).toBeVisible();

      await expect(stamp).toHaveCSS(
        "opacity",
        "1"
      );
    }

    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });

  } finally {
    await session.detach();
  }
}

async function consumeProfile(
  page: Page,
  profiles: PublicProfile[],
  trigger: () => Promise<unknown>
): Promise<{
  remaining: PublicProfile[];
  match: PublicMatch | null;
}> {
  const current = profiles[0];

  const responsePromise = page.waitForResponse(
    response =>
      new URL(response.url()).pathname === "/swipe" &&
      response.request().method() === "POST"
  );

  await trigger();

  const response = await responsePromise;

  expect(response.status()).toBe(200);

  const result = await response.json() as SwipeResponse;

  expect(result.success).toBe(true);

  const remaining = profiles.slice(1);

  expect(await getDiscoverFeed(page)).toEqual(remaining);

  let match: PublicMatch | null = null;

  if (result.matched) {
    match = result.match;

    expect(match.profile.id).toBe(current.id);

    await expect(
      page.getByRole("heading", {
        name: "It's a match!",
      })
    ).toBeVisible();

    await page.getByRole("button", {
      name: "Keep discovering",
      exact: true,
    }).click();

  } else {
    expect(result.match).toBeNull();
  }

  await expectCurrentProfile(page, remaining);

  return { remaining, match };
}

test("Home is blank and navigation opens Discover", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.locator(".blank-home")
  ).toBeAttached();

  await expect(
    page.locator("main")
  ).toHaveText("");

  await expect(
    page.getByRole("navigation")
      .getByRole("link", { name: "Home" })
  ).toHaveAttribute("aria-current", "page");

  await page.getByRole("navigation")
    .getByRole("link", { name: "Discover" })
    .click();

  await expect(page).toHaveURL(/\/discover$/);

  await expect(
    page.getByRole("heading", {
      name: "Discover.",
    })
  ).toBeVisible();
});

test("Complete desktop and mobile discovery journey", async ({
  page,
  browser,
  baseURL,
}) => {

  let profiles: PublicProfile[] = [];
  const establishedMatches: PublicMatch[] = [];

  await test.step("Initial discovery feed", async () => {
    await page.goto("/discover");

    profiles = await getDiscoverFeed(page);

    expect(profiles).toHaveLength(30);
    expect(await getMutualMatches(page)).toEqual([]);

    await expectCurrentProfile(page, profiles);
  });

  await test.step("Incomplete mouse drag does not consume a profile", async () => {
    const card = page.locator(".swipe-card-motion");

    const bounds = await card.boundingBox();

    if (!bounds) {
      throw new Error("Profile card not visible.");
    }

    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 3;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 25, y, { steps: 5 });
    await page.mouse.up();

    await expect(card).toHaveCSS(
      "transform",
      "matrix(1, 0, 0, 1, 0, 0)"
    );

    expect(await getDiscoverFeed(page)).toEqual(profiles);

    await expectCurrentProfile(page, profiles);
  });

  await test.step("Desktop Pass button records one decision", async () => {
    const result = await consumeProfile(
      page,
      profiles,
      () => page.getByRole("button", {
        name: `Pass on ${profiles[0].name}`,
        exact: true,
      }).click()
    );

    expect(result.match).toBeNull();

    profiles = result.remaining;

    expect(profiles).toHaveLength(29);
  });

  await test.step("Desktop Like button records one decision", async () => {
    const result = await consumeProfile(
      page,
      profiles,
      () => page.getByRole("button", {
        name: `Like ${profiles[0].name}`,
        exact: true,
      }).click()
    );

    profiles = result.remaining;

    if (result.match) {
      establishedMatches.push(result.match);
    }

    expect(profiles).toHaveLength(28);
  });

  const mobileContext = await browser.newContext({
    baseURL,
    viewport: {
      width: 390,
      height: 844,
    },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });

  const mobile = await mobileContext.newPage();

  try {
    await test.step("Mobile layout and persisted discovery state", async () => {
      await mobile.goto("/discover");

      await expectCurrentProfile(mobile, profiles);

      const navigation = await mobile.locator(
        ".bottom-nav"
      ).boundingBox();

      const controls = await mobile.locator(
        ".swipe-actions"
      ).boundingBox();

      expect(navigation).not.toBeNull();
      expect(controls).not.toBeNull();

      expect(
        controls!.y + controls!.height
      ).toBeLessThanOrEqual(navigation!.y);
    });

    await test.step("Short touch movement snaps back", async () => {
      await touchSwipe(mobile, 25);

      await expect(
        mobile.locator(".swipe-card-motion")
      ).toHaveCSS(
        "transform",
        "matrix(1, 0, 0, 1, 0, 0)"
      );

      expect(await getDiscoverFeed(mobile)).toEqual(profiles);
    });

    await test.step("Mobile left swipe passes a profile", async () => {
      const result = await consumeProfile(
        mobile,
        profiles,
        () => touchSwipe(mobile, -140)
      );

      expect(result.match).toBeNull();

      profiles = result.remaining;

      expect(profiles).toHaveLength(27);
    });

    await test.step("Mobile right swipe likes a profile", async () => {
      const result = await consumeProfile(
        mobile,
        profiles,
        () => touchSwipe(mobile, 140)
      );

      profiles = result.remaining;

      if (result.match) {
        establishedMatches.push(result.match);
      }

      expect(profiles).toHaveLength(26);
    });

    await test.step("Obtain a mutual match through the actual UI", async () => {
      while (
        establishedMatches.length === 0 &&
        profiles.length > 0
      ) {
        const result = await consumeProfile(
          mobile,
          profiles,
          () => mobile.getByRole("button", {
            name: `Like ${profiles[0].name}`,
            exact: true,
          }).click()
        );

        profiles = result.remaining;

        if (result.match) {
          establishedMatches.push(result.match);
        }
      }

      expect(establishedMatches.length)
        .toBeGreaterThan(0);
    });

    await test.step("Mutual matches view", async () => {
      await mobile.getByRole("button", {
        name: /^Matches/,
      }).click();

      await expect(
        mobile.getByRole("heading", {
          name: "Matches.",
        })
      ).toBeVisible();

      await expect(
        mobile.locator(".match-card")
      ).toHaveCount(establishedMatches.length);

      for (const match of establishedMatches) {
        await expect(
          mobile.getByRole("heading", {
            name: `${match.profile.name}, ${match.profile.age}`,
            exact: true,
          })
        ).toBeVisible();
      }

      await mobile.getByRole("button", {
        name: "Discover",
        exact: true,
      }).click();

      await expectCurrentProfile(mobile, profiles);
    });

    await test.step("Browser reload preserves swipes and matches", async () => {
      const matchesBefore = await getMutualMatches(mobile);

      await mobile.reload();

      await expectCurrentProfile(mobile, profiles);

      expect(await getDiscoverFeed(mobile)).toEqual(profiles);

      expect(await getMutualMatches(mobile)).toEqual(matchesBefore);
    });

    await test.step("Exhaust the feed through profile controls", async () => {
      while (profiles.length > 0) {
        const result = await consumeProfile(
          mobile,
          profiles,
          () => mobile.getByRole("button", {
            name: `Pass on ${profiles[0].name}`,
            exact: true,
          }).click()
        );

        expect(result.match).toBeNull();

        profiles = result.remaining;
      }

      expect(await getDiscoverFeed(mobile)).toEqual([]);

      await expectCurrentProfile(mobile, []);
    });

    await test.step("Empty feed and mutual matches persist after reload", async () => {
      await mobile.reload();

      await expectCurrentProfile(mobile, []);

      await mobile.getByRole("button", {
        name: "View matches",
        exact: true,
      }).click();

      await expect(
        mobile.locator(".match-card")
      ).toHaveCount(establishedMatches.length);

      expect(await getMutualMatches(mobile))
        .toHaveLength(establishedMatches.length);
    });

  } finally {
    await mobileContext.close();
  }

});
