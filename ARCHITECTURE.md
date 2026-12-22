# Argxi Audience Architecture & Implementation Blueprint

## 1. Existing Codebase Inspection & Audit Summary
- Runtime stack: React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Express (`server.ts`, ESM via `tsx` in dev and `esbuild` bundle in production) + Docker Compose.
- Renamed cleanly to **Argxi Audience** across UI, API, storage, Docker Compose, docs, and exports (with automatic migration from any existing `meridian-db.json` file to `argxi-audience-db.json`).
- **Audit Hardening & Advancements Applied**:
  - Enforced strict tenant `canAccessOrg()` isolation across single-resource mutations (notifications, consent updates, DSAR exports/deletions, segments, campaigns, winners, trust cases, API keys, webhooks, retention policies).
  - Neutralized CSV formula injection (CWE-1236) on all report and segment CSV exports.
  - Added HTTPS-only public URL validation (SSRF guard) on webhook registration.
  - Upgraded the Segmentation Builder to support editable nested AND/OR groups, `EXCLUDE (NOT)` negation toggles, `between` ranges, and version history inspection/restore.
  - Upgraded Campaigns to support multi-tier rewards, saved segment linking, geo targeting allowlist, required participation actions, live entry inspection drawer, and winner claim status progression (`pending → verified → fulfilled`).
  - Upgraded Geographic Intelligence with continent quick-focus controls and a full contextual sub-national intelligence drawer (`age brackets`, `top interests`, `acquisition channels`, `active campaigns`).
  - Added live Fraud Rule Threshold tuning + status filters in Trust Queue.
  - Added Saved Report Templates management, Webhook CRUD/toggle, Retention Policy editor, and live `/api/v1/events` ingestion tester in Administration.

## 2. Requirements Coverage Matrix
All 12 interconnected engines operate over the shared Argxi Audience data store:
1. Secure Authentication & RBAC (`super_admin`, `org_admin`, `campaign_manager`, `data_analyst`).
2. Global Interactive World Map (`world-atlas/countries-110m.json` + `topojson-client` + `d3-geo`).
3. Strict First-Party vs External Population Data Separation (`UN WPP / World Bank Macro Reference`).
4. Unified Audience CDP with deterministic email deduplication, consent toggles, and DSAR export/anonymize.
5. Recursive Nested AND/OR/NOT Segmentation Builder with live size/consent preview & k-anonymity suppression.
6. Campaign & Giveaway Engine with multi-step wizard, backend eligibility gates, entry review, CSPRNG winner selection, claim tracking, and public `/c/:slug` pages.
7. Acquisition & Referral Engine with 6-stage funnel, leaderboard, and recalculable attribution (`first_touch`, `last_touch`, `linear_multi_touch`).
8. Predictive Analytics & AI Assistant (`@google/genai` `ai.interactions.create` with `gemini-helium`, strictly server-side aggregated metrics).
9. Fraud Detection & Trust Queue with configurable rule thresholds and human review/appeal workflow.
10. Multi-Scenario Campaign Simulator with transparent formulas and draft handoff.
11. 13 Enterprise Reports with saved templates, CSV/JSON export, disclosure headers, and print-to-PDF.
12. Governance Admin with orgs, workspaces, RBAC team roster, integrations registry, SHA-256 API keys (`axg_` prefix), webhooks, retention policies, and immutable audit logs.
