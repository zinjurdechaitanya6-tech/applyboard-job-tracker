# Modules & API Reference (v2 Monorepo)

## Workspace Structure

| Path | Role |
| :--- | :--- |
| `package.json` | Root npm workspaces (`apps/api`, `apps/web`) and scripts (`dev`, `build`, `lint`, `typecheck`, `test`, `db:*`, `legacy:start`). |
| `apps/api/prisma/schema.prisma` | PostgreSQL schema (`User`, `Company`, `Contact`, `Application`, `Task`, `Document`, `Note`, `ApplicationStage`, `DocumentKind`). |
| `apps/api/src/auth/` | `/auth/register`, `/auth/login`, `/auth/me`, JWT strategy & guard. |
| `apps/api/src/applications/` | `/applications` CRUD, `PATCH /applications/:id/stage` (with `statusNote`), and `/applications/:id/notes`. |
| `apps/api/src/tasks/` | `/tasks` CRUD, `GET /tasks/calendar.ics`, BullMQ `RemindersProcessor`, `NoopEmailProvider`. |
| `apps/api/src/contacts/` | `/contacts` CRUD with company deduplication. |
| `apps/api/src/docs/` | `/docs/upload`, `/docs/:id/download`, `/docs/:id` delete via `StorageProvider`. |
| `apps/api/src/reports/` | `GET /reports/summary` (funnel, responseRate, offerRate, avgTimeToResponseDays, perWeek). |
| `apps/api/src/import/` | `POST /import/csv` (imported/rejected counts + row errors) and `POST /import/quick-add`. |
| `apps/api/src/nlp/` | `POST /nlp/keywords` proxying to `apps/nlp` with local deterministic fallback. |
| `apps/web/src/` | Next.js pages (`/`, `/login`, `/register`), `lib/api.ts`, `lib/types.ts`, and modals (`ApplicationModal`, `ApplicationDetailModal`, `ImportModals`). |
| `apps/nlp/app/` | FastAPI keyword & heuristic match-score extractor (`main.py`, `extractor.py`). |
| `infra/docker-compose.yml` | Docker Compose stack for `postgres`, `redis`, `api`, `web`, and `nlp`. |
