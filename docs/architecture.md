# System Architecture (v2 Monorepo)

Applyboard is structured as a containerized full-stack monorepo with four main components, while preserving the legacy single-file MVP (`server.js`) in the root.

## High-Level Diagram

```mermaid
flowchart LR
    Web["apps/web\nNext.js + TS + Tailwind"]
    Api["apps/api\nNestJS + Prisma + BullMQ"]
    Db["PostgreSQL 16"]
    Redis["Redis 7\n(Reminder Queue)"]
    Nlp["apps/nlp (Optional)\nFastAPI Keyword Service"]
    Files["Local Upload Store\n(StorageProvider abstraction)"]

    Web -- "REST + JWT" --> Api
    Api -- "Prisma ORM" --> Db
    Api -- "BullMQ Jobs" --> Redis
    Api -- "POST /nlp/keywords (with fallback)" --> Nlp
    Api -- "Read / Write" --> Files
```

## Components

1. **`apps/web` (Next.js 14 App Router, TypeScript, Tailwind CSS)**
   * Authenticated dashboard (`/login`, `/register`, `/`) with responsive mobile/desktop layout.
   * Views: Overview, Applications (searchable list + 10-stage drag-and-drop Kanban), Tasks (`.ics` export), Contacts, Insights (funnel, response/offer rates, avg time to response, weekly bars), and Resume Tailor.

2. **`apps/api` (NestJS 10, Prisma 5, BullMQ)**
   * JWT authentication (`passport-jwt` + `bcryptjs`), global `ValidationPipe`, `helmet`, CORS, and Swagger docs at `/docs`.
   * Owner-scoped CRUD across `User`, `Company`, `Contact`, `Application`, `Task`, `Document`, and `Note`.
   * `StorageProvider` interface with `LocalStorageProvider` for development uploads (ready for S3/GCS swap).
   * BullMQ `task-reminders` queue scheduling jobs 30 minutes before `dueAt`, with `NoopEmailProvider` integration stub.

3. **`apps/nlp` (FastAPI, Python)**
   * Optional service exposing `POST /nlp/keywords` and `GET /health`.
   * NestJS falls back to local deterministic extraction if `NLP_SERVICE_URL` is unreachable.

4. **`infra` (`infra/docker-compose.yml`)**
   * Orchestrates PostgreSQL, Redis, `api`, `web`, and `nlp` containers.
