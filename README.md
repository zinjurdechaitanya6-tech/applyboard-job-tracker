# ApplyBoard: AI-Powered Job Application Tracker Portal

ApplyBoard is a full-stack job search management platform designed to help candidates organize applications, manage recruiter contacts and documents, automate follow-up reminders, track pipeline analytics, and tailor resumes to target job descriptions using Google Gemini with a deterministic local fallback.

## Executive Summary

Job seekers often track dozens of applications across scattered spreadsheets, notes, and calendar reminders. ApplyBoard unifies the entire workflow into a single authenticated workspace:

- **Pipeline Visibility:** Track every opportunity across 10 structured stages (`SAVED`, `APPLIED`, `OA`, `SCREEN`, `TECH`, `HM`, `OFFER`, `REJECT`, `WITHDRAWN`, `ACCEPTED`) in both a searchable table and a drag-and-drop Kanban board.
- **Operational Organization:** Link contacts, interview notes, tasks, and uploaded documents (resumes, cover letters, portfolios) directly to each application.
- **Automated Reminders:** Schedule task reminders 30 minutes prior to due times via BullMQ and Redis, and export upcoming reminders as `.ics` calendar files.
- **AI Resume Tailoring:** Extract job description skills, compute a heuristic resume-match score, review matched vs. missing keywords, and generate a structured tailored resume draft powered by Google Gemini without fabricating experience.
- **Data-Driven Insights:** Monitor total applications, response rate, offer rate, average time to response, stage conversion funnel, and weekly application volume.

## Architecture

ApplyBoard is organized as a monorepo with clear separation between the frontend, backend API, optional Python NLP microservice, and container infrastructure:

```text
applyboard/
├── apps/
│   ├── web/    # Next.js 14 (App Router), TypeScript, Tailwind CSS
│   ├── api/    # NestJS 10 REST API, Prisma ORM, BullMQ, Swagger (/docs)
│   └── nlp/    # Optional FastAPI keyword extraction service
├── infra/
│   └── docker-compose.yml  # PostgreSQL 16, Redis 7, API, Web, NLP
├── docs/       # Architecture, data flow, deployment, and audit logs
└── images/     # Project screenshots linked in this README
```

## Technology Stack

- **Frontend (`apps/web`):** Next.js 14.2, React 18, TypeScript, Tailwind CSS
- **Backend (`apps/api`):** NestJS 10, Prisma 5, PostgreSQL 16, Redis 7, BullMQ, Passport JWT, `bcryptjs`, `helmet`, `class-validator`, Swagger/OpenAPI
- **AI & NLP:** Google Gemini REST API (`gemini-3.5-flash-lite` default) with fallback to `apps/nlp` (FastAPI) and a local deterministic extractor
- **Infrastructure:** Docker, Docker Compose, npm workspaces

## Core Features

1. **Authentication and Security:**
   - User registration, login, logout, and session verification using `HttpOnly; SameSite=Lax` JWT cookies (plus Bearer token support for API clients).
   - Owner-scoped authorization across all user records (`User`, `Company`, `Contact`, `Application`, `Task`, `Document`, `Note`).
   - Helmet security headers, explicit CORS configuration, CSRF Origin validation on cookie-authenticated mutations, rate limiting, `ParseUUIDPipe`, and magic-byte upload validation.
2. **Applications, Contacts, Notes, and Documents:**
   - Full CRUD for applications with per-user company deduplication, stage history timestamps (`appliedAt`, `respondedAt`, `stageUpdatedAt`), status notes, tags, and salary notes.
   - Contact management with create, edit, delete, and application linking/unlinking.
   - Local document upload/download (`RESUME`, `COVER_LETTER`, `PORTFOLIO`, `OTHER`) behind a `StorageProvider` abstraction ready for cloud object storage.
3. **Tasks, Reminders, and Calendar Export:**
   - BullMQ jobs scheduled 30 minutes before task due times, resilient to task edits, completion, and deletion.
   - Downloadable iCalendar (`.ics`) feed via `GET /tasks/calendar.ics`.
   - Pluggable `EmailProvider` interface (`NoopEmailProvider` stub by default; no external SMTP credentials required).
4. **CSV Import and Quick Add:**
   - Bulk CSV import with row-level validation reporting (`imported`, `rejected`, and per-row error reasons).
   - Quick Add by job URL and optional pasted job description (no server-side third-party scraping).
5. **AI Resume Tailor:**
   - Upload `.txt`, `.md`, `.docx`, or text-based `.pdf` resumes to extract text.
   - Extract key skills from job descriptions, view matched vs. missing keywords, inspect a heuristic match score (explicitly labeled as non-ATS), and generate a tailored Markdown resume draft that preserves original experience and places missing skills only in recommendations.

## Database Models

Defined in `apps/api/prisma/schema.prisma`:

- `User`: Account credentials, profile name, and weekly application goal.
- `Company`: Per-user deduplicated company records (`userId`, `normalizedName`).
- `Contact`: Recruiter or referral details optionally linked to a company and applications.
- `Application`: Core opportunity record with stage enum, URL, location, source, salary notes, job description, tags, and timestamps.
- `Task`: Follow-up or prep items linked to BullMQ `reminderJobId`.
- `Document`: Uploaded file metadata (`DocumentKind`, MIME type, byte size, `storageProvider`, `storageKey`).
- `Note`: Timestamped interview and recruiter notes per application.

## API Endpoints Overview

Interactive Swagger documentation is available at `http://localhost:4000/docs` when the API is running.

- `GET /`, `GET /health`: Service status and health check.
- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`: Authentication.
- `GET/POST /applications`, `GET/PATCH/DELETE /applications/:id`, `PATCH /applications/:id/stage`: Application management.
- `POST /applications/:id/notes`, `DELETE /applications/:id/notes/:noteId`: Application notes.
- `GET/POST /tasks`, `PATCH/DELETE /tasks/:id`, `GET /tasks/calendar.ics`: Tasks and ICS export.
- `GET/POST /contacts`, `PATCH/DELETE /contacts/:id`: Contacts CRUD.
- `GET /docs`, `POST /docs/upload`, `GET /docs/:id/download`, `DELETE /docs/:id`: Document storage.
- `POST /import/csv`, `POST /import/quick-add`: Bulk and quick import.
- `GET /reports/summary`: Funnel, response rate, offer rate, average time to response, and weekly volume.
- `POST /nlp/extract-resume`, `POST /nlp/keywords`, `POST /nlp/tailor`: Resume text extraction, keyword analysis, and tailoring.

## Screenshots

### Web Interface

#### Dashboard Overview
![Dashboard Overview](images/Web%20Interface/Dashboard%20screenshot.png)

#### Applications Pipeline
![Applications Pipeline](images/Web%20Interface/Application%20screenshot.png)

#### Tasks and Reminders
![Tasks and Reminders](images/Web%20Interface/Task%20Sceenshot.png)

#### AI Resume Tailor
![AI Resume Tailor](images/Web%20Interface/Resume%20Tailor%20Screenshot.png)

### Swagger API Documentation

![Swagger API 1](images/Swagger%20API/API%201.png)
![Swagger API 2](images/Swagger%20API/API%202.png)
![Swagger API 3](images/Swagger%20API/API%203.png)
![Swagger API 4](images/Swagger%20API/API%204.png)
![Swagger API 5](images/Swagger%20API/API%205.png)

### GitHub Repository

![GitHub Repository](images/Github/Github%20Screenshot.png)

## Local Setup and Installation

### Prerequisites

- Node.js 20 or newer and npm 10 or newer
- PostgreSQL 16 and Redis 7 (via Docker Compose or local installation such as Homebrew)
- Python 3.11+ (optional, only if running `apps/nlp` outside Docker)

### 1. Configure Environment Files

Copy the example templates and set your local values (never commit `.env` files):

```sh
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Update `JWT_SECRET` in `apps/api/.env` with a strong random string (at least 32 characters in production). To enable Gemini-powered keyword extraction and resume tailoring, add your key to `apps/api/.env`:

```sh
GEMINI_API_KEY=your-google-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 2. Install Dependencies and Initialize the Database

```sh
npm install
npm run db:generate
npx --workspace=apps/api prisma migrate deploy
npm run db:seed
```

### 3. Run the Application

Build and start the API and Web servers:

```sh
npm run build
npm --workspace=apps/api run start:prod
npm --workspace=apps/web run start
```

Or run in watch mode for development:

```sh
npm run dev:api
npm run dev:web
```

- Web App: `http://localhost:3000`
- NestJS API: `http://localhost:4000`
- Swagger API Docs: `http://localhost:4000/docs`

### 4. Docker Compose (Optional)

If Docker and Docker Compose are installed:

```sh
docker compose -f infra/docker-compose.yml --env-file .env up --build
```

## Testing and Validation

```sh
npm run typecheck
npm run lint
npm --workspace=apps/api run test
npm --workspace=apps/api run test:e2e
```

For the optional Python NLP service:

```sh
cd apps/nlp
python3 -m unittest discover -s tests -v
```

## Security Notes

- All `.env`, `.env.local`, `uploads/`, and `data/` directories are excluded via `.gitignore`.
- In `NODE_ENV=production`, startup validation rejects placeholder or short `JWT_SECRET` values and wildcard `CORS_ORIGIN` settings.
- Legacy single-file MVP files (`server.js`, `index.html`, `app.js`, `features.js`, `styles.css`, `extra.css`) are preserved in the root and can be run via `npm run legacy:start`.
