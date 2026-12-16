# OJT Journey repository guide

This repository contains a TanStack Start frontend (`blogsite-frontend/`) and a strict Supabase Edge Functions backend (`blogsite-backend/`). The frontend has zero direct database/PostgREST queries and communicates exclusively through Edge Functions over an ECDH P-256 + AES-256-GCM encrypted transport layer.

## Project structure

- `blogsite-frontend/src/routes` contains the TanStack file-based route tree.
- `blogsite-frontend/src/app` contains application providers and the root layout.
- `blogsite-frontend/src/features` contains feature screens and workflow logic.
- `blogsite-frontend/src/components` contains reusable UI primitives.
- `blogsite-frontend/src/services` contains the AES-256-GCM transport client, Edge Function API adapters, and React store.
- `blogsite-frontend/src/types` contains shared domain types.
- `blogsite-frontend/package.json` owns frontend dependencies and tooling.
- `blogsite-backend/supabase/migrations` owns PostgreSQL schema, RLS, storage buckets, and transactional RPCs.
- `blogsite-backend/supabase/functions` owns the strict Supabase Edge Functions and shared cryptography/validation modules.
- `blogsite-backend/scripts/seed.mjs` owns environment-driven owner account seeding.

## Commands

```sh
npm install
npm run dev
npm run build
npm run lint
npm run format
npm run test:chromium
```

The development server uses port `8443` by default. Install Playwright browsers with `npm run playwright:install`. Playwright can manage its own server through `npm test`.

## Styling and UI fidelity

The frontend uses React, TanStack Start, Vite, and Tailwind CSS v4. Preserve the existing layout, content, spacing, colors, typography, interaction states, and responsive behavior unless a task explicitly requests a UI change.

## Code quality

Use `oxfmt` for formatting and `oxlint` for linting. Keep feature logic close to its feature, keep shared behavior in focused modules, and avoid growing a single application component into a cross-feature dependency hub. Keep files readable and comfortably below the project’s 600–700 line ceiling. Use double quotes for strings containing apostrophes, close all JSX tags, and keep TypeScript types explicit where they improve maintainability.
