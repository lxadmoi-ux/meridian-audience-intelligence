# Meridian Architecture & Implementation Blueprint

## 1. Existing Codebase Inspection
- Runtime stack: React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Express (`server.ts`, ESM via `tsx` in dev and `esbuild` bundle in production) + Docker Compose.
- Previously hosted the Forma Brand Suite prototype; updated cleanly to host **Meridian** while preserving lightweight single-container startup on port 3000.

## 2. Requirements Coverage Matrix
All 12 interconnected engines are implemented end-to-end:
1. Secure Authentication & RBAC (`super_admin`, `org_admin`, `campaign_manager`, `data_analyst`) with `scrypt`, HMAC Bearer tokens held in browser memory only, tenant `organizationId` scoping, and first-run Super Admin claim flow.
2. Global Interactive World Map (`world-atlas/countries-110m.json` + `topojson-client` + `d3-geo` Natural Earth projection) with zoom/pan, 8 metric layers, city bubble overlays, and clickable drill-down (`Country → State/Province/Region → City/LGA`).
3. Strict Data Separation between first-party registered platform audience and bundled external demographic estimates (`UN WPP / World Bank Macro Reference`, always displayed with source, vintage, confidence, and coverage note).
4. Unified Audience CDP with deterministic email deduplication (IP is never used to merge identities), consent toggles, activity timelines, and DSAR export/anonymization.
5. Visual Nested AND/OR Segmentation Builder with live backend size estimation, consent exclusion counts, k-anonymity cohort privacy suppression (`cohortMinSize`), versioning, duplication, and CSV export.
6. Campaign & Giveaway Management Engine with multi-step creation wizard, backend eligibility enforcement (18+ default / guardian consent option, geo gates, verification, consent), CSPRNG winner selection, and live unauthenticated `/c/:slug` entry pages supporting `?ref=CODE`.
7. Acquisition & Referral Engine with 6-stage funnel (`click → registration_start → completed → verified → qualified → retained`), ambassador leaderboard, and recalculable attribution (`first_touch`, `last_touch`, `linear_multi_touch`).
8. Predictive Analytics & AI Assistant featuring behavioral clustering, cohort retention matrix, bounded linear forecasting, rolling z-score anomaly detection, and server-side `@google/genai` (`ai.interactions.create`, `gemini-helium`) fed strictly aggregated tenant metrics.
9. Fraud Detection & Trust Queue flagging disposable emails, shared device hashes, and registration velocity bursts for manual human review (clear / suspend / appeal — never auto-terminates from a single score).
10. Multi-Scenario Campaign Simulator with transparent formulas, historical cohort baselines, confidence bounds, and draft creation handoff.
11. 13 Enterprise Reports with disclosure headers, privacy suppression notices, CSV downloads, and print-to-PDF support.
12. Governance Administration with multi-org/workspace isolation, SHA-256 hashed API keys (shown once), webhooks, retention policies, immutable audit logs, and public API-key authenticated `/api/v1/events` ingestion.

## 3. Data Model
- **Production Relational + Spatial Schema**: `/db/schema.sql` (PostgreSQL 16 + PostGIS 3.4, partitioned `user_events`, GIST spatial indexes, separated `external_demographics`, immutable `audit_logs`).
- **Lightweight Runtime Store**: `/server/store.ts` persists atomically to `data/meridian-db.json` (excluded from Git) so the app runs instantly in Docker or local dev without requiring an external DB daemon.

## 4. Dependencies Added
- `d3-geo`, `topojson-client`, `world-atlas` (zero-CDN vector world boundaries)
- `recharts` (responsive data visualization)
- `zod` (strict runtime API validation)
- `vitest` (automated engine test suite)

## 5. Geospatial & Demographic Providers
- Bundled boundaries: Natural Earth `110m` via `world-atlas`.
- Bundled reference population estimates: UN WPP / World Bank 2024 reference (clearly labeled as external reference estimates, never blended with first-party counts).
- External live providers (SMS, Email, WhatsApp, CRM, Ads, KYC, Warehouse) are registered in the Integrations registry with explicit `unconfigured` status until server env credentials are supplied.

## 6. Scaling & Technical Risks
- File-backed store is suited for single-instance demos and small teams; enable the `enterprise` Docker Compose profile (`postgres-postgis` + `redis`) and migrate persistence to `/db/schema.sql` for high-volume multi-node production.
- Countries outside the synthetic demo cohort accurately show `0` first-party users.
- k-anonymity suppression protects small cohorts from re-identification on exports and segment previews.
