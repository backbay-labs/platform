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

## Supabase SQL

Run these in the Supabase SQL Editor (order recommended):
- `supabase/extensions.sql` (pg_trgm, ltree, pg_stat_statements, pg_cron, citext, vector)
- `supabase/identity-citext.sql` (case-insensitive identity columns)
- `supabase/vault-required-columns.sql` (backfill required Vault columns)
- `supabase/vault-ltree.sql` (path_ltree + triggers)
- `supabase/search-indexes.sql` (pg_trgm + hot-path indexes)
- `supabase/vector-indexes.sql` (HNSW index for `search_embeddings`)
- `supabase/maintenance-jobs.sql` (pg_cron cleanup jobs)
- `supabase/rls-lockdown.sql` (enable RLS everywhere + service role access)
- `supabase/rls-realtime.sql` (public read + member-only Vault, realtime publication)
- `supabase/storage-buckets.sql` (storage buckets + policies)

Notes:
- If `pg_stat_statements` or `pg_cron` fails, enable them in the Supabase dashboard.
- `path_ltree` is maintained by triggers and is not used by Prisma directly.
- `search_embeddings` stores `vector(1536)` embeddings; adjust the dimension in the Prisma schema before indexing if you use a different model.

## Performance tooling

Optional SQL packs (run in Supabase SQL Editor or `psql`):
- `supabase/perf/pg-stat.sql` (top query report from `pg_stat_statements`)
- `supabase/perf/rls-query-pack.sql` (EXPLAIN/ANALYZE for Vault + marketplace RLS)
- `supabase/perf/index-tweaks.sql` (optional composite indexes for hot paths)

API load test (requires BFF running locally):
```bash
API_BASE=http://localhost:3001 AUTH_TOKEN=... REALM_ID=... bun run perf:api
```

Baseline capture (API load + pg_stat + RLS pack):
```bash
DIRECT_URL=... AUTH_TOKEN=... REALM_ID=... bun run perf:baseline
```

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
