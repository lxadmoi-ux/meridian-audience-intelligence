# Argxi Audience — Audience Intelligence, Acquisition & Campaign Platform

Enterprise-ready platform unifying global geospatial market intelligence, first-party Audience CDP, recursive nested AND/OR/NOT segmentation, acquisition & referral attribution, campaign & giveaway management (with live public `/c/:slug` pages), fraud trust review & configurable rules, predictive analytics, server-side Gemini AI querying, and 13 exportable enterprise reports.

## Quick Start (Local Development)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. On first run (when `PLATFORM_ADMIN_PASSCODE` is not set), Argxi Audience presents the **Claim Super Admin Account** flow.

## Docker Deployment

```bash
# Lightweight standalone container (atomic file-backed store)
docker compose up --build

# Optional enterprise profile (PostgreSQL 16 + PostGIS 3.4 + Redis 7)
docker compose --profile enterprise up --build
```

## Key Environment Variables

See `.env.example`:
- `GEMINI_API_KEY` — optional server-side key enabling live natural-language analytics queries (`POST /api/ai/query`)
- `PLATFORM_ADMIN_PASSCODE` & `PLATFORM_ADMIN_EMAIL` — optional startup bootstrap credentials
- `SESSION_SECRET` — recommended 32+ char secret for HMAC session tokens in production
- `COHORT_MIN_SIZE` — k-anonymity suppression threshold (default `5`)
- `DATABASE_URL` / `REDIS_URL` — for PostgreSQL/PostGIS & Redis enterprise deployment

## Testing & Verification

```bash
npx vitest run
npm run lint
npm run build
```

## Data Notice

By default, Argxi Audience seeds a deterministic **Demo Seed Dataset — Synthetic Cohort** (641 profiles across 2 organizations, 6 campaigns, referral funnel events, and 18 flagged trust cases) alongside bundled **UN WPP / World Bank** macro population reference estimates. First-party audience metrics and external population estimates are strictly separated across the UI, API, and reports.
