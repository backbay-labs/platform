# Backbay BFF (Backend-for-Frontend)

Bun + Elysia API for `apps/backbay/client/web/`.

## Dev

```bash
cd apps/backbay/services/bff
bun install
cp .env.example .env
bun run dev
```

## Modes

- **Stub mode (default):** omit `DATABASE_URL` and the BFF will boot with stub data for `/api/v1/*` routes.
- **DB-backed mode:** set `DATABASE_URL` (and `DIRECT_URL` for Prisma ops), then run:
  - `bun run db:generate`
  - `bun run db:push` (fast prototyping) or `bun run db:migrate` (real migrations)

## Vault storage (Supabase)

Vault uploads use Supabase Storage when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set.

## Ingest auth

Set `INGEST_TOKEN` and send `x-backbay-ingest-token: $INGEST_TOKEN` for ingest routes:

- `POST /api/v1/live/events`
- `POST /api/v1/nodes`
- `POST /api/v1/verify/receipts/ingest`
- `PATCH /api/v1/ops/jobs/:id`
- `POST /api/v1/ops/jobs/:id/logs`

Open:
- `http://localhost:$PORT/health`
- `http://localhost:$PORT/docs`
- `http://localhost:$PORT/api/v1/system/health`

## Auth headers

Send one of the following in `Authorization`:

- `Bearer <supabase_jwt>` (Supabase session)
- `Bearer membrane:<sessionToken>` (Membrane SIWE session)
- `Bearer controller:<sessionId>` (Membrane Controller session)
- `Bearer wallet:<address>:<sessionId>` (wallet session via Membrane Controller)
