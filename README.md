# TripSplit

Live URL: **https://YOUR-VERCEL-DOMAIN.vercel.app**

TripSplit is a mobile-first collaborative trip planner for routes, shared expenses, temporal eligibility, live balances, and minimized settlements. It uses Supabase for authentication, data storage, and realtime updates.

## Core Features

- Supabase Email/password authentication with protected routes
- Create, preview, and join trips with 6-character invite codes
- Trip dashboard, route stops, members, expenses, and settlements
- Equal and exact expense splits
- Live Realtime sync across browsers
- Mid-trip joiner and early-leaver eligibility
- Trip admin override and guest/member management
- Printable and shareable settlement summary

## Extra Features

- Realtime multi-user Supabase synchronization
- Interactive OpenStreetMap route map with numbered markers and polylines
- Nominatim geocoding with a 4-second timeout and graceful fallback
- One-click pre-filled Rajasthan demo trip
- Copy WhatsApp settlement summary
- Export / Print PDF via browser print

## Tech Stack

- Vite + React + TypeScript
- Tailwind CSS v4
- Supabase Auth, Postgres, RPC, Row-Level Security, Realtime
- React Router
- Recharts
- Leaflet / React Leaflet
- OpenStreetMap + Nominatim
- Lucide Icons
- Vitest

## Local Setup

1. Install Node.js 20 or later.
2. Clone the repository and install dependencies:

```bash
npm install
```

3. Copy the environment template:

```bash
cp .env.example .env
```

4. Set the public Supabase values in `.env`:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Never commit `.env` or add service-role keys to this Vite project.

5. Apply `supabase/schema.sql` in the Supabase SQL editor, configure an auth redirect URL, and enable Realtime on the schema tables if not already enabled.
6. Start the app:

```bash
npm run dev
```

## Authentication / Deployment

Email confirmation and SMTP-based password recovery are intentionally disabled in the live demo for frictionless testing and to stay within Supabase's free-tier email limits. These features can be enabled for production by connecting a custom SMTP provider in Supabase Auth.

## Vercel Deployment

1. Import the GitHub repository in Vercel.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` under Project Settings → Environment Variables.
3. Deploy using the Vite preset (`npm run build`, output `dist`).
4. `vercel.json` rewrites browser routes to `index.html`, including `/join/:code` and `/trip/:tripId` refreshes.

## Deterministic Financial Algorithms

### Temporal Eligibility and Admin Override

Before a normal expense split, TripSplit compares each member's `joined_at` and `left_at` against the expense date/time. Fixed-cost expenses include every member. An admin may manually override membership for an ineligible person, making mid-trip joiners and early leavers fully controllable.

### Integer Minor-Unit Rounding

All money is stored and calculated as integer minor units (`Math.round(amount * 100)`). This avoids floating-point split errors. For ₹100 split across 3 people:

- 10000 paise ÷ 3 = base 3333 paise
- remainder = 1 paise
- shares = 3334, 3333, 3333 paise
- exact sum = 10000 paise

### Fractional Stop Positioning

Stops use floating-point fractional `position` values. Mid-route insertion uses the average of neighboring positions: `(previous + next) / 2`. Insert-at-start uses `first.position - 1000`, and insert-at-end uses `last.position + 1000`. This keeps concurrent route edits collision-safe while remaining simple and sortable.

### Greedy Minimum-Transaction Debt Simplification

Balances are paired by repeatedly matching the largest debtor with the largest creditor. A circular example may begin as:

- A = +1000, B = -400, C = -600

The plan becomes C pays A ₹600, then B pays A ₹400. Pure circular balances that sum to zero require no transfers.

## Testing & Quality

TripSplit enforces strict linting (`oxlint` with React, TypeScript, and `jsx-a11y` rules), strict TypeScript checking, automated Vitest + Testing Library + `axe-core` accessibility tests, and production bundle verification:

```bash
npm run lint           # Run oxlint (React, TypeScript, OXC, jsx-a11y)
npx tsc --noEmit       # Verify TypeScript project references
npm run test:run       # Run the full Vitest test suite once
npm run test:coverage  # Run tests with V8 code coverage report
npm run build          # Typecheck (tsc -b) and build production assets
```

## Screenshots

### Desktop

![TripSplit screenshot 1](./screenshots/screenshot-1.png)

![TripSplit screenshot 2](./screenshots/screenshot-2.png)

![TripSplit screenshot 3](./screenshots/screenshot-3.png)

![TripSplit screenshot 4](./screenshots/screenshot-4.png)

![TripSplit screenshot 5](./screenshots/screenshot-5.png)

![TripSplit screenshot 6](./screenshots/screenshot-6.png)

![TripSplit screenshot 7](./screenshots/screenshot-7.png)

![TripSplit screenshot 8](./screenshots/screenshot-8.png)

![TripSplit screenshot 9](./screenshots/screenshot-9.png)

![TripSplit screenshot 10](./screenshots/screenshot-10.png)


