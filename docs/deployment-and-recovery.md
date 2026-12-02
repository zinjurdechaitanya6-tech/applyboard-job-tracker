# Deployment, Migrations, Backup & Recovery

## 1. Required Production Environment Variables

In `NODE_ENV=production`, `apps/api` fails fast on startup (`validateEnv` in `apps/api/src/config/env.validation.ts`) if any of the following are missing or insecure:

| Variable | Requirement |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_HOST` / `REDIS_PORT` | Redis host and port for BullMQ |
| `JWT_SECRET` | Random secret **>= 32 characters**, no placeholder words (`change-me`, `dev-only`, `insecure`, `secret`, `example`) |
| `CORS_ORIGIN` | Explicit comma-separated origin(s), e.g. `https://applyboard.example.com` (never `*`) |
| `UPLOAD_DIR` | Persistent directory (or mounted volume) for uploaded documents |
| `MAX_UPLOAD_SIZE_BYTES` | Max upload size in bytes (default `5242880` = 5 MB) |
| `NEXT_PUBLIC_API_URL` | Public HTTPS URL of the API for `apps/web` |

## 2. Migrations & Deployment

1. Build API and Web:
   ```sh
   npm run build
   ```
2. Apply pending Prisma migrations (never use `migrate dev` in production):
   ```sh
   npx --workspace=apps/api prisma migrate deploy
   ```
3. Start services (or use `infra/docker-compose.yml` in an environment with Docker Compose):
   ```sh
   npm --workspace=apps/api run start:prod
   npm --workspace=apps/web run start
   ```

## 3. Reminders & Email Delivery

* Task reminders are scheduled via **BullMQ + Redis** for 30 minutes before `dueAt` and exported via `GET /tasks/calendar.ics`.
* Real email delivery is **not** enabled by default (`NoopEmailProvider` logs reminder events). To enable real email in production, implement `EmailProvider` (`apps/api/src/tasks/email-provider.interface.ts`) with SMTP/Resend/SendGrid and bind `EMAIL_PROVIDER` in `TasksModule`.

## 4. Backup & Recovery

### PostgreSQL Backup (`pg_dump`)
```sh
pg_dump "$DATABASE_URL" --format=custom --file="applyboard-$(date +%Y%m%d-%H%M%S).dump"
```

### PostgreSQL Restore (`pg_restore`)
```sh
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" applyboard-YYYYMMDD-HHMMSS.dump
```

### Uploaded Documents Backup
Back up `UPLOAD_DIR` (e.g. `tar -czf uploads-backup.tar.gz ./uploads` or snapshot the Docker `uploads` volume) alongside each PostgreSQL dump so `Document.storageKey` references remain consistent.
