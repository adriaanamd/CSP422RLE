# OJT Journey

A Practicum II attendance ledger, adviser monitoring portal, public landing page, and internship vlog CMS backed by strict Supabase Edge Functions in `blogsite-backend/`.

## Run locally

```sh
npm install
npm run dev
npm run lint
npm run build
```

The root `package.json` only delegates workspace commands. Frontend dependencies belong to `blogsite-frontend/` and backend seeding/test tooling belongs to `blogsite-backend/`.

Open `/login` to sign in with your seeded owner credentials or register via an email-bound adviser invitation link.

## Architecture

- `blogsite-frontend/src/routes` owns TanStack Start file-based routing.
- `blogsite-frontend/src/app` owns providers and the root layout.
- `blogsite-frontend/src/features` owns screens and workflows.
- `blogsite-frontend/src/services` owns the ECDH + AES-256-GCM transport client and Edge Function API adapters (strictly no direct database queries on the frontend).
- `blogsite-backend/supabase/migrations` owns PostgreSQL tables, RLS policies, private storage buckets, and transactional RPCs.
- `blogsite-backend/supabase/functions` owns strict Supabase Edge Functions (`transport-handshake`, `auth`, `workspace`, `attendance`, `evidence`, `settings`, `vlog`, `reports`).
- `blogsite-backend/scripts/seed.mjs` seeds the owner account from `.env` without committing credentials.

## Persistence and privacy

- Every network request and response between the frontend and Edge Functions is encrypted with AES-256-GCM using an ephemeral ECDH P-256 + HKDF-SHA-256 channel.
- Stored domain payloads and evidence/media blobs are encrypted at rest with AES-256-GCM (`DATA_ENCRYPTION_KEY`); passwords use PBKDF2-SHA-256, tokens use SHA-256, and lookup keys use HMAC-SHA-256 blind indexes.
- Times are entered in Asia/Manila and serialized in UTC. The ledger tracks logged and credited minutes separately.

## Playwright

```sh
npm run playwright:install
npm test
```

The test runner produces an HTML report and retains traces and screenshots on failure. Use `pnpm test:chromium` for the installed Chromium project.
