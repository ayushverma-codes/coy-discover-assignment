# Coy Discover

A mobile-first, swipe-based **Discover** tab for the Coy SDE Intern assignment. Swipe right to like, left to pass, and see **It's a match!** only when both people have liked each other. The **Home** tab is intentionally blank.

- **Part A** (two product recommendations): [docs/part-a.md](docs/part-a.md)
- **Part B** (this app): below

![Discover](docs/screenshots/discover.png) ![Match](docs/screenshots/match.png) ![Matches](docs/screenshots/matches.png) ![Empty feed](docs/screenshots/empty-feed.png)

## Features

- 30 fictional profiles (name, age, photo, bio, city/college, interests). Six of them have already liked the demo user, so matches are easy to trigger.
- One card at a time: drag gestures on mobile, Like/Pass buttons on desktop, animated exits with LIKE/PASS feedback.
- Swiped profiles never come back, even after reloads or server restarts.
- Mutual-match screen and a **Matches** view.
- Loading, error/retry and empty-feed states.
- Incoming likes stay hidden until mutual: the API only returns allowlisted public fields.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS · Motion · Next.js route handlers · SQLite (`node:sqlite`) · Zod · Vitest + Playwright

No accounts, API keys or external services are needed.

## Quick start

Requires **Node 24** (see `.nvmrc`) and npm.

```bash
git clone https://github.com/ayushverma-codes/coy-discover-assignment.git
cd coy-discover-assignment
npm ci
npm run db:seed   # creates data/coy.sqlite
npm run dev
```

Open <http://localhost:3000> and tap **Discover** (or go straight to `/discover`).

Production: `npm run build && npm start`.

## API

All routes return JSON. The server decides who the viewer is; clients only send the target and decision.

| Route | Description |
| --- | --- |
| `GET /feed` | Profiles not yet swiped on |
| `POST /swipe` | Body `{ "profileId": "profile-001", "action": "like" \| "pass" }`. Returns `{ success, matched, match }` |
| `GET /matches` | Mutual matches, newest first |

Errors: `400` invalid request, `404` unknown profile, `409` conflicting decision, `500` unexpected.

## How it works

- **Persistence:** SQLite tables `profiles`, `swipes` (one immutable like/pass per pair) and `matches` (one row per pair).
- **Matching:** a swipe and any resulting match are saved in a single transaction. A database trigger rejects a match unless both sides liked.
- **Privacy:** a pass never checks incoming interest, and a one-sided like returns the same response as any non-match.
- **Layout:** routes → services → repositories → SQLite, under `src/features/discovery/`.

## Tests

```bash
npx playwright install chromium   # once
npm run lint && npm run typecheck && npm test
npm run build && npm run test:e2e && npm run audit:http
```

Covers schema, seed data, repositories, services, API responses, gesture thresholds, the full browser flow (desktop and mobile), and an HTTP audit of privacy and persistence. The e2e tests need port 3107 free.

## Limitations

This is a prototype: a single simulated user shared by every browser, no authentication, undo or messaging. Swipes are permanent, so use a fresh checkout for a clean demo. Keep the database on a durable filesystem if deploying.
