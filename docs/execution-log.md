# Execution & Validation Log

This file tracks all implementation steps, architectural changes, and validation results as work progresses.

---

## Baseline — 2026-12-02

* **Action:** Initial workspace audit and creation of the `docs/` technical documentation folder.
* **Code changes:** None (read-only review + documentation folder creation).
* **Observed baseline state:**
  * 8 workspace source files (`package.json`, `server.js`, `index.html`, `styles.css`, `extra.css`, `app.js`, `features.js`, `README.md`).
  * No test suite or automated validation scripts present.
  * Identified issues to address in upcoming execution phases: `features.js` `fetch` monkey-patch (Enter-key form submit drops extra fields), duplicate `#applicationForm` / `[data-stage]` listeners, missing Edit Application & Delete Task UI, Kanban board stage coverage and stale cache, full-file `PUT` concurrency risks, URL scheme sanitization, and missing request size limits / `400` error handling.
* **Validation:** Verified all documented endpoints, schemas, and behaviors directly against the current workspace files.

---

## Monorepo Implementation — 2026-12-02

* **Action:** Implemented the full Applyboard monorepo (`apps/web`, `apps/api`, `apps/nlp`, `infra`) while preserving the legacy MVP files in the root (`legacy:start`).
* **Implemented:**
  * **Root & Docs:** `package.json` (npm workspaces), `.gitignore`, `.env.example`, `README.md`, and `docs/` technical docs.
  * **Database (`apps/api/prisma/`):** `schema.prisma` (`User`, `Company`, `Contact`, `Application`, `Task`, `Document`, `Note`, `ApplicationStage` enum with all 10 stages, `DocumentKind` enum, owner scoping & `(userId, normalizedName)` company uniqueness), initial SQL migration `20261202000000_init/migration.sql`, and idempotent `seed.ts`.
  * **Backend (`apps/api/src/`):** NestJS modules for `auth` (JWT + `bcryptjs` + `JwtAuthGuard`), `applications` (CRUD, stage updates with `statusNote` & `respondedAt`, notes CRUD), `contacts`, `docs` (`StorageProvider` interface + `LocalStorageProvider`, MIME & size limits), `tasks` (BullMQ `task-reminders` queue scheduled 30 min before `dueAt`, `NoopEmailProvider` integration point, `/tasks/calendar.ics` export), `import` (CSV import with imported/rejected counts & row errors, Quick Add without server-side scraping), `reports` (funnel, response rate, offer rate, avg time to response, weekly counts), and `nlp` (FastAPI client with local deterministic fallback).
  * **NLP (`apps/nlp/`):** FastAPI service (`POST /nlp/keywords`, `GET /health`), heuristic keyword & match-score extractor with disclaimer, `unittest` suite.
  * **Frontend (`apps/web/`):** Next.js 14 App Router + TypeScript + Tailwind CSS (`/login`, `/register`, `/` dashboard with Overview, Applications list & 10-stage drag-and-drop Kanban board, Application Detail modal, CSV Import & Quick Add modals, Tasks + `.ics` download, Contacts, Insights analytics, and Resume Tailor).
  * **Infra (`infra/`):** Dockerfiles for `api`, `web`, `nlp` and `infra/docker-compose.yml` for PostgreSQL 16, Redis 7, API, Web, and NLP.
* **Validation:**
  * `apps/nlp`: `python3 -m unittest discover -s tests -v` passed (1 test), `py_compile` passed.
  * All JSON config files validated via `python3 -m json.tool`.
  * **Environment Blockers:** `node`, `npm`, and `docker` are not installed on this machine, so `npm install`, `prisma generate/migrate`, `tsc`, `eslint`, `jest`, and `docker compose` could not be executed here.

---

## UI & API Gap Closure — 2026-12-02

* **Changed files:**
  * API: `apps/api/src/applications/dto/create-application.dto.ts`, `apps/api/src/contacts/contacts.service.ts`, `apps/api/src/docs/docs.service.ts`, `apps/api/src/tasks/tasks.service.ts`, `apps/api/src/tasks/reminders.processor.ts`
  * API Tests: `apps/api/src/applications/applications.service.spec.ts`, `apps/api/src/docs/docs.service.spec.ts`, `apps/api/src/tasks/reminders.processor.spec.ts`
  * Web: `apps/web/src/lib/types.ts`, `apps/web/src/components/ApplicationModal.tsx`, `apps/web/src/components/ApplicationDetailModal.tsx`, `apps/web/src/app/page.tsx`
* **Behavior implemented:**
  * Contact selector in application create/edit modal, linked contact display & change/clear in application detail view, and owner-scoped `contactId` validation.
  * `DocumentKind` selector (`RESUME`, `COVER_LETTER`, `PORTFOLIO`, `OTHER`) in upload flows, server-side enum validation, kind badges in detail view, and preserved download behavior.
  * Full Contact CRUD (Create, Edit, Delete) on the Contacts page and company update/clear support in `ContactsService.update`.
  * BullMQ `RemindersProcessor` guards against stale `reminderJobId`, changed `dueAtIso`, and premature execution (>30m before `dueAt`), plus `reminderSentAt` reset when `dueAt` changes.
* **Validation:**
  * `apps/nlp` unit test passed (`1 test OK`).
  * `npm` and `docker` remain unavailable in this environment (`which npm docker` returned nothing), blocking `npm install`, `prisma generate/migrate`, `tsc`, `eslint`, `jest`, `next build`, and `docker compose config`.

---

## Corrected Validation Log — 2026-12-02

* **Environment:** `node` (`v24.22.3` at `/Applications/ChatGPT.app/Contents/Resources/node`) and `python3` (`/usr/bin/python3`) are available; `npm`, `pnpm`, `yarn`, and `docker` are unavailable.
* **Passed:**
  * `/Applications/ChatGPT.app/Contents/Resources/node --check server.js` — passed.
  * `/Applications/ChatGPT.app/Contents/Resources/node --check app.js` — passed.
  * `/Applications/ChatGPT.app/Contents/Resources/node --check features.js` — passed.
  * `cd apps/nlp && /usr/bin/python3 -m unittest discover -s tests -v` — 1 test passed (`OK`).
* **Pending (Blocked by missing `npm`/`pnpm`/`yarn` and `docker`):**
  * Workspace dependency installation (`npm install`)
  * Prisma client generation, schema validation, and PostgreSQL migrations
  * API and Web typechecks, lint, API Jest suite, and Next.js production build
  * Docker Compose configuration validation and service startup

---

## Node & npm Validation Run — 2026-12-02

* **Environment:** `node` (`v26.14.0` at `/opt/homebrew/bin/node`) and `npm` (`11.21.3` at `/opt/homebrew/bin/npm`) are available. Docker CLI (`29.10.1`) is now present, but the `docker compose` plugin and standalone `docker-compose` binary are unavailable, and the Docker daemon is not running (`/var/run/docker.sock` is absent).
* **Passed:**
  * `npm install` — added 962 packages.
  * `npm run db:generate` — generated Prisma Client (`v5.22.0`).
  * `DATABASE_URL=... npx --workspace=apps/api prisma validate` — schema valid.
  * `npm run typecheck` — `apps/api` and `apps/web` `tsc --noEmit` passed.
  * `npm run lint` — `apps/api` ESLint and `apps/web` `next lint` passed (0 warnings/errors).
  * `npm --workspace=apps/api run test` — Jest passed: 5/5 suites, 11/11 tests (`docs.service.spec.ts`, `applications.service.spec.ts`, `import.service.spec.ts`, `contacts.service.spec.ts`, `reminders.processor.spec.ts`).
  * `npm --workspace=apps/api run build` (`nest build`) and `npm --workspace=apps/web run build` (`next build`, 6/6 static pages) — passed.
* **Pending (Blocked by missing Compose support / PostgreSQL / Redis):**
  * `npm run db:migrate` & `npm run db:seed`
  * `docker compose -f infra/docker-compose.yml config` & `up --build` (`docker` reports `unknown command: docker compose`; daemon unavailable)

---

## Independent Validation — 2026-12-02

* **Passed:** `npm run typecheck`, `npm run lint`, `npm --workspace=apps/api run test -- --runInBand` (5 suites, 11 tests), `npm run build`, `npm run db:generate`, and `DATABASE_URL=... npx --workspace=apps/api prisma validate`.
* **Docker validation:** Docker CLI is installed, but Compose config/startup could not run because Compose is not installed and the daemon is unavailable. PostgreSQL migrations and seed remain pending because no PostgreSQL service is running.

---

## Live Stack Startup (Homebrew PostgreSQL + Redis) — 2026-12-02

* **Database & Cache:** PostgreSQL (`localhost:5432`) and Redis (`localhost:6379`) running via Homebrew services.
* **Migrations & Seed:**
  * `npx --workspace=apps/api prisma migrate deploy` — applied `20261202000000_init`.
  * `DATABASE_URL=... npm run db:seed` — seeded `demo@applyboard.local` and sample records.
* **Fix:** Excluded `prisma` in `apps/api/tsconfig.build.json` so `nest build` emits `dist/main.js` directly.
* **Running Services:**
  * `apps/web`: `http://localhost:3000`
  * `apps/api`: `http://localhost:4000` (Swagger at `http://localhost:4000/docs`)

---

## Production Hardening & Live E2E Validation — 2026-12-02

* **Hardening implemented:**
  * `apps/api/src/config/env.validation.ts`: fail-fast in `NODE_ENV=production` for weak/placeholder `JWT_SECRET` (<32 chars or placeholder markers) and missing/wildcard `CORS_ORIGIN`.
  * `apps/api/src/auth/auth.controller.ts` & `jwt.strategy.ts` + `apps/web/src/lib/api.ts`: switched web auth to `HttpOnly; SameSite=Lax` cookie (`applyboard_token`, `credentials: 'include'`, `POST /auth/logout`), removing `localStorage` JWT storage.
  * `apps/api/src/common/guards/rate-limit.guard.ts`: rate limiting on `/auth/register` (10 req/min) and `/auth/login` (15 req/min) with `X-RateLimit-*` headers.
  * `apps/api/src/docs/docs.service.ts`: file signature (magic-byte) validation for PDF/DOC/DOCX/TXT/MD, non-empty/max-size enforcement, and filename sanitization.
  * `apps/web/src/app/page.tsx`: explicitly labeled reminders as in-app / BullMQ + `.ics` export (no email delivery configured).
  * `docs/deployment-and-recovery.md`: documented production env vars, `prisma migrate deploy`, `pg_dump`/`pg_restore`, and `UPLOAD_DIR` backup.
* **Passed:**
  * `npm run typecheck`, `npm run lint`, `npm --workspace=apps/api run test` (7 suites, 16 tests), `npm run build` (`nest build` + `next build`), and `npm --workspace=apps/api run test:e2e` against live PostgreSQL + Redis.
* **Pending (Blocked):**
  * `docker compose` validation & containerized startup remain blocked because Docker Compose support and the Docker daemon are unavailable on this machine.

---

## Hardening Follow-Up (CSRF, Cookie E2E, Cleanup, Advisories) — 2026-12-02

* **Changes:**
  * Added `CsrfOriginGuard` (`apps/api/src/common/guards/csrf-origin.guard.ts`) + `csrf-origin.guard.spec.ts` enforcing `Origin`/`Referer` matching `CORS_ORIGIN` on cookie-authenticated state-changing requests (`POST`/`PUT`/`PATCH`/`DELETE`).
  * Updated `apps/api/test/e2e-live.mjs` to authenticate via `HttpOnly` cookie only, test `403` CSRF rejection on mismatched `Origin`, test `POST /auth/logout` + `401` after logout, and wrap test user/record cleanup in `try/finally` via `PrismaClient`.
  * Upgraded `next` & `eslint-config-next` to `14.2.35` and ran `npm audit fix`.
* **Validation:**
  * `npm run typecheck`, `npm run lint`, `npm --workspace=apps/api run test` (8/8 suites, 21/21 tests), `npm run build` (`nest build` + `next build` 14.2.35), `npx --workspace=apps/api prisma migrate status` (`Database schema is up to date!`), and `npm --workspace=apps/api run test:e2e` (run twice consecutively, 0 leftover `e2e-user*` rows in PostgreSQL).
  * Remaining audit advisories require breaking major upgrades (`next@16`, `@nestjs/core@12`, `multer@2.5.0`, `@nestjs/swagger@12`).
  * Single-instance constraints remain: in-memory `RateLimitGuard` and `LocalStorageProvider`. Docker Compose remains pending until Compose and Docker daemon are available.

---

## Final E2E Cleanup & CookieJar Verification — 2026-12-02

* **Updated `apps/api/test/e2e-live.mjs`:**
  * Added `CookieJar` to store and send cookies like a browser, assert `Set-Cookie` expiration attributes (`applyboard_token=;`, `Path=/`, `Expires=Thu, 01 Jan 1970`) on `POST /auth/logout`, confirm `applyboard_token` is removed from the jar, and confirm subsequent `GET /auth/me` returns `401`.
  * Updated `finally` block to delete created tasks (`DELETE /tasks/:id`, cancelling BullMQ reminders) and documents (`DELETE /docs/:id`, unlinking uploaded files) via the API before `prisma.user.deleteMany`.
* **Verification:**
  * Ran `npm --workspace=apps/api run test:e2e` twice consecutively (`PASS`), cleaned 2 orphaned Redis reminder keys from pre-`finally` runs, and re-ran `test:e2e` (`PASS`).
  * Confirmed `0` `e2e-user*` rows, `0` `Document` rows, `0` uploaded files in `apps/api/uploads`, and `1` Redis reminder key (the seeded demo task only).
* **Release Blockers Remaining:**
  * **8 production dependency advisories** (`npm audit --omit=dev`: 1 moderate, 6 high, 1 critical — requiring breaking major upgrades to `multer@2.5.0`, `@nestjs/*@12`, `next@16`).
  * **Single-instance constraints:** in-memory `RateLimitGuard` and `LocalStorageProvider`.
  * **Docker Compose validation:** pending until Compose plugin and Docker daemon are available.

---

## Optional Gemini Keyword Extraction — 2026-12-02

* **Changes:**
  * Updated `apps/api/src/nlp/nlp.controller.ts` to optionally call Google Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL`) with job description + resume text when `GEMINI_API_KEY` is configured server-side, falling back to `NLP_SERVICE_URL` and then `local-fallback`.
  * Added `apps/api/src/nlp/nlp.controller.spec.ts` covering Gemini structured output and graceful fallback.
  * Added empty `GEMINI_API_KEY=` and `GEMINI_MODEL=gemini-2.5-flash` placeholders to `.env.example` and `apps/api/.env.example` (no real keys committed).
* **Validation:**
  * `npm run typecheck`, `npm run lint`, `npm --workspace=apps/api run test` (9/9 suites, 23/23 tests), and `npm --workspace=apps/api run build` passed.

---

## Live Chrome Browser E2E (Resume Tailor + Gemini) — 2026-12-02

* **Tested at:** `http://localhost:3000` (Next.js `14.2.35`) + `http://localhost:4000` (NestJS API + Gemini `gemini-3.5-flash-lite`).
* **Passed:**
  1. Login as `demo@applyboard.local` (`POST /auth/login` -> `201`) and navigation to **Resume tailor**.
  2. Inline validation error (`"Paste at least 20 characters of job description text."`) for short JD input.
  3. Resume upload (`sample-resume.txt` via `POST /nlp/extract-resume` -> `201`), `"Loaded: sample-resume.txt"`, and extracted text population.
  4. Gemini keyword analysis (`POST /nlp/keywords` -> `201`, `"Source: gemini"`): `"Heuristic resume-match score: 61% (11/18 keywords)"`, 11 matched keywords, 7 missing keywords, and heuristic disclaimer.
  5. Tailored resume generation (`POST /nlp/tailor` -> `201`, `"Source: gemini"`): 3 suggestions, tailored markdown resume draft, and review disclaimer.
* **Minor findings:** `GET /favicon.ico` returned `404` on `/login` (cosmetic); no React/JS runtime errors or NLP API failures.

---

## Final Production-Readiness Audit — 2026-12-02

* **Fixes applied:**
  * **API Validation & Security:** Added `ParseUUIDPipe` to `:id` / `:noteId` route params in `applications.controller.ts`, `tasks.controller.ts`, `contacts.controller.ts`, and `docs.controller.ts`; added `@RateLimit(20, 60_000)` to `NlpController`; enabled `app.enableShutdownHooks()` in `apps/api/src/main.ts` for graceful Prisma/Redis/HTTP teardown.
  * **Web Accessibility & UI:** Added `apps/web/src/app/icon.svg` (eliminates `/favicon.ico` 404) and `autoComplete` attributes on `/login` and `/register` inputs.
  * **Tests:** Added unit tests for `NlpController.extractResume` and `NlpController.tailor` in `apps/api/src/nlp/nlp.controller.spec.ts`.
* **Verified Commands (post-fix):**
  * `npm run typecheck` — passed (`apps/api` & `apps/web`).
  * `npm run lint` — passed (`eslint` & `next lint`, 0 warnings/errors).
  * `npm --workspace=apps/api run test` — passed (**9/9 suites, 25/25 tests**).
  * `cd apps/nlp && /usr/bin/python3 -m unittest discover -s tests -v` — passed (1/1 test).
  * `npm --workspace=apps/api run build` & `npm --workspace=apps/web run build` (`7/7` static pages) — passed.
  * `npm --workspace=apps/api run test:e2e` — passed against live PostgreSQL + Redis + Gemini.
* **Remaining Blockers for Public / Multi-Instance Production:**
  * **8 production dependency advisories (`npm audit --omit=dev`):** require breaking major upgrades (`multer@2.5.0`, `@nestjs/*@12`, `next@16`) or formal triage.
  * **Single-instance limits:** `RateLimitGuard` uses an in-memory `Map` and `LocalStorageProvider` uses local disk (`UPLOAD_DIR`).
  * **Docker Compose:** `infra/docker-compose.yml` remains pending until Docker Compose plugin and Docker daemon are available.
